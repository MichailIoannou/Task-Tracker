//! Time tracking rules: the workday tracker, breaks and the midnight rollover.

use crate::blocks::local_date;
use crate::store::{
    fmt_time, now, parse_time, round_secs, NewTask, Store, Stretch, Task, TaskStatus, BREAK_NAME,
    SESSION_GAP_MS, TOUCH_GAP_MS,
};
use crate::timer::{round_minute_secs, Timer, QUARTER_SECS};
use chrono::{DateTime, Duration, Local, NaiveDate, Timelike};
use serde::{Deserialize, Serialize};

/// How far the day's start may differ from a stretch's start: the start is on the minute, the
/// stretches on the second, and the open block's start comes from the timer, a second off either way.
const START_SLACK_SECS: i64 = 1;

/// The plan of a timer on a task with no duration: 25 minutes.
const DEFAULT_PLAN_SECS: u64 = 25 * 60;

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DayTracker {
    /// Local YYYY-MM-DD
    pub date: String,
    /// RFC 3339: rounded down to the minute when the day starts, then kept at the start of
    /// the day's earliest tracked stretch (`Store::trim_day_start`)
    pub started_at: String,
    // Older files may carry `frozenSecs` / `pausedSecs` (the seconds the clock was halted, which
    // nothing read); serde ignores them.
    /// When the day clock stopped; None while it runs. One field, two meanings:
    /// - **stopped** by the user (`Store::stop_day`, the day button), at the moment of the click;
    /// - **frozen** by start-up (`Store::freeze_day_at`), at the moment the app stopped running,
    ///   because tracking was interrupted for over an hour.
    ///
    /// Nothing saved tells them apart: a frozen day is the one with a pending
    /// `Oops::InterruptedTracking` (see `Store::day_frozen`). Either way `Store::start_day` resumes
    /// it; "Extend to now" undoes a freeze (`Store::unfreeze_day` with `only_at`).
    #[serde(default, alias = "pausedSince")]
    pub frozen_since: Option<String>,
    // Older files may carry `lateSecs` (the odd minutes of a late first start, from when the day
    // started on the quarter hour); serde ignores it.
}

/// The `YYYY-MM-DD` format of a task's `date`.
pub const DATE_FMT: &str = "%Y-%m-%d";

/// Local YYYY-MM-DD.
pub fn date_key(t: DateTime<Local>) -> String {
    t.format(DATE_FMT).to_string()
}

/// Rounds down to the whole minute (8:25:40 -> 8:25).
pub fn floor_minute(t: DateTime<Local>) -> DateTime<Local> {
    t - Duration::seconds(i64::from(t.second())) - Duration::nanoseconds(i64::from(t.nanosecond()))
}

/// The timer figures for starting a task.
pub struct TimerStart {
    pub planned_secs: u64,
    pub elapsed_secs: u64,
    /// The task, if starting it changed it (a new date or duration).
    pub task: Option<Task>,
    /// The duration before this call changed it, if it did to an untracked task (see
    /// `Timer::prior_duration`).
    pub prior_duration: Option<f64>,
}

/// What `Store::start_break` did.
pub struct BreakStart {
    /// The task that was tracked, with its time credited.
    pub credited: Option<Task>,
    /// The new break task (titled and tagged "Break") the break runs on.
    pub brk: Task,
}

/// What `Store::end_break` did to the break task.
pub enum BreakEnd {
    /// The task no longer exists (deleted during the break).
    Gone,
    /// Nothing to record (the break had no time, or a short one gave all of it to the next
    /// task): the task was removed.
    Removed,
    Done(Box<Task>),
}

/// What `Store::roll_over` did when tracking passed midnight.
pub struct Rollover {
    /// Yesterday's task (or break) with its time up to midnight.
    pub old: Option<Task>,
    /// Set when yesterday's break was too short to keep.
    pub removed_id: Option<String>,
    /// Today's continuation of it.
    pub created: Task,
    pub timer: Timer,
}

/// The exact time of a short break (under 7.5 minutes, half a quarter hour), which starting a task
/// moves onto that task; 0 for a longer break.
pub fn short_break_secs(secs: u64) -> u64 {
    if secs < QUARTER_SECS / 2 {
        secs
    } else {
        0
    }
}

impl DayTracker {
    /// A running tracker for `date` that started at `started_at`.
    fn starting(date: String, started_at: DateTime<Local>) -> DayTracker {
        DayTracker {
            date,
            started_at: started_at.to_rfc3339(),
            frozen_since: None,
        }
    }

    /// The clock is not running: the day was stopped or frozen (see `frozen_since`).
    pub fn is_halted(&self) -> bool {
        self.frozen_since.is_some()
    }
}

impl Store {
    /// The tracker, only if it belongs to `today` (YYYY-MM-DD); an older one counts as none.
    pub fn day(&self, today: &str) -> Option<&DayTracker> {
        self.day.as_ref().filter(|d| d.date == today)
    }

    /// The tracker for changing it, only if it belongs to the date of `now`.
    fn day_mut(&mut self, now: DateTime<Local>) -> Option<&mut DayTracker> {
        let today = date_key(now);
        self.day.as_mut().filter(|d| d.date == today)
    }

    /// Whether the session being credited to task `i` (`delta` seconds that ended at `at`)
    /// continues a stretch of the task across a gap, and which: the last stretch starting by then
    /// (later planned ones may follow it). Counted back from `at`, the session starts more
    /// than a second (closer than that, `Task::add_stretch` joins the two anyway) and at most
    /// `SESSION_GAP_MS` after that stretch ended, on the same local day, and no other task has
    /// tracked time in the gap. That is a task picked up again at once: after a short break or a
    /// short session of another task that was handed to it, or after the day was stopped and
    /// started again straight away.
    fn continued_stretch(&self, i: usize, delta: u64, at: DateTime<Local>) -> Option<usize> {
        let start = at.fixed_offset() - Duration::seconds(delta as i64);
        let (si, last_end) = self.tasks[i]
            .stretches
            .iter()
            .enumerate()
            .rev()
            .find_map(|(si, s)| {
                let (a, b) = (parse_time(&s.start)?, parse_time(&s.end)?);
                (a <= start).then_some((si, b))
            })?;
        let gap = (start - last_end).num_milliseconds();
        if delta == 0 || gap <= TOUCH_GAP_MS || gap > SESSION_GAP_MS {
            return None;
        }
        if local_date(last_end) != local_date(start) {
            return None;
        }
        let in_gap = |s: &Stretch| {
            matches!(
                (parse_time(&s.start), parse_time(&s.end)),
                (Some(a), Some(b)) if a < start && b > last_end
            )
        };
        let busy = self
            .tasks
            .iter()
            .enumerate()
            .any(|(k, t)| k != i && t.stretches.iter().any(in_gap));
        (!busy).then_some(si)
    }

    /// Sets the task's exact tracked time to `secs` (a timer on it starts from that time, so this
    /// is the total, not an addition), its duration to that rounded to the nearest minute,
    /// and marks it tracked. The seconds added since its previous total were tracked until `at`
    /// and are recorded as a stretch (`Task::add_stretch`), so all tracked time passes through here
    /// (and `end_break`). A session that continues a stretch of the task across a gap of a few
    /// seconds (`continued_stretch`) extends that stretch to `at` instead, and the gap counts as
    /// tracked: the total is then `secs` plus the gap. None if the task no longer exists.
    pub fn credit_tracked(&mut self, id: &str, secs: u64, at: DateTime<Local>) -> Option<Task> {
        let i = self.task_pos(id).ok()?;
        let delta = secs.saturating_sub(self.tasks[i].tracked_secs);
        let continued = self.continued_stretch(i, delta, at);
        let task = &mut self.tasks[i];
        match continued.and_then(|si| task.stretches.get_mut(si)) {
            Some(last) => {
                let before = last.secs();
                last.end = fmt_time(at.fixed_offset());
                // The gap is already in the stretch, so recording the new total adds none.
                let total = task.tracked_secs + (last.secs() - before).max(0) as u64;
                task.tracked_secs = total;
                task.record_tracked(total, at);
            }
            None => task.record_tracked(secs, at),
        }
        task.updated_at = now();
        Some(task.clone())
    }

    /// Figures for a timer on the task, which also gets `today` as its date if it has none. A
    /// tracked task continues from its exact time, planned 15 minutes past its duration; otherwise
    /// it starts at `backdated_secs` of its planned duration, 25 minutes if it has none.
    /// `extra_secs` (the rest of a break that ended by starting this task) count as elapsed at once and are added to the plan, and so to the duration,
    /// so the time remaining is unchanged.
    pub fn begin_timing(
        &mut self,
        id: &str,
        backdated_secs: u64,
        extra_secs: u64,
        today: &str,
    ) -> Result<TimerStart, String> {
        let i = self.task_pos(id)?;
        let task = &mut self.tasks[i];
        let dated = task.date.is_none();
        if dated {
            task.date = Some(today.to_string());
        }
        let secs = round_secs(task.duration);
        let (planned_secs, elapsed_secs) = if task.tracked {
            (secs + QUARTER_SECS + extra_secs, task.tracked_secs + extra_secs)
        } else {
            (
                if secs > 0 { secs } else { DEFAULT_PLAN_SECS } + extra_secs,
                backdated_secs + extra_secs,
            )
        };
        let changed = dated || task.tracked || extra_secs > 0;
        let prior_duration = (!task.tracked && extra_secs > 0).then_some(task.duration);
        if task.tracked || extra_secs > 0 {
            task.duration = planned_secs as f64 / 3600.0;
        }
        if changed {
            task.updated_at = now();
        }
        Ok(TimerStart {
            planned_secs,
            elapsed_secs,
            task: changed.then(|| task.clone()),
            prior_duration,
        })
    }

    /// Takes back what starting a timer on the task did to its duration, when the session is
    /// discarded as under the minimum (see `Settings::min_segment_secs`): nothing is credited, so
    /// `tracked_secs`, the stretches and the `tracked` flag stay as they were. A tracked task's
    /// duration goes back to its exact time rounded, which is what crediting it would set; an
    /// untracked one gets `prior` back, unless the duration was edited meanwhile (it no longer
    /// equals the timer's plan). The date a first start gave stays. None if the task is gone.
    pub fn discard_session(&mut self, id: &str, prior: Option<f64>, planned_secs: u64) -> Option<Task> {
        let task = self.task_mut(id)?;
        if task.tracked {
            task.rederive_duration();
        } else if let Some(prior) = prior.filter(|_| round_secs(task.duration) == planned_secs) {
            task.duration = prior;
        }
        task.updated_at = now();
        Some(task.clone())
    }

    /// Starts today's tracker, or resumes it if frozen. The day starts on the minute it is started (no quarter-hour rounding, so
    /// no late minutes to hand to the first task). False when the day was already running and
    /// nothing changed.
    pub fn start_day(&mut self, now: DateTime<Local>) -> bool {
        if let Some(changed) = self.day_mut(now).map(|d| d.frozen_since.is_some()) {
            self.unfreeze_day(None, now);
            return changed;
        }
        self.day = Some(DayTracker::starting(date_key(now), floor_minute(now)));
        true
    }

    /// Keeps the day starting where its first tracked stretch (a break counts) starts: when
    /// the stretches at the start of the day are deleted or cut away, the start moves to the next
    /// one; when the first one is resized or moved (or back-dated) to before the start, the start
    /// follows it earlier. It leaves the start when nothing is tracked yet (the next change
    /// trims it). Run after every change by `changes::normalise` (from `changes::apply`). True when the start moved.
    pub fn trim_day_start(&mut self, timer: &Option<Timer>, now: DateTime<Local>) -> bool {
        let Some(day) = self.day(&date_key(now)) else {
            return false;
        };
        let Ok(started) = DateTime::parse_from_rfc3339(&day.started_at) else {
            return false;
        };
        let Ok(date) = NaiveDate::parse_from_str(&day.date, DATE_FMT) else {
            return false;
        };
        let Some(first) = crate::blocks::first_start(self, timer, now, date) else {
            return false;
        };
        if (first - started).abs() <= Duration::seconds(START_SLACK_SECS) {
            return false;
        }
        if let Some(d) = self.day_mut(now) {
            d.started_at = first.to_rfc3339();
        }
        true
    }

    /// Creates a task titled and tagged "Break".
    pub(crate) fn new_break_task(&mut self, date: Option<String>, duration: f64, status: TaskStatus) -> Task {
        // The Break tag is on every loaded store; the fallback is for a bare `Store::default()`.
        let tag = self.break_tag_id().unwrap_or_else(|| self.ensure_break_tag());
        self.create_task(NewTask {
            title: BREAK_NAME.to_string(),
            date,
            duration,
            status,
            tag_ids: vec![tag],
        })
    }

    /// A Done break task that holds `secs` of exact time.
    fn record_break(&mut self, date: Option<String>, secs: u64, stretches: Vec<Stretch>) -> Task {
        self.new_break_task(date, round_minute_secs(secs) as f64 / 3600.0, TaskStatus::Done);
        let task = self.tasks.last_mut().expect("just created");
        task.tracked = true;
        task.tracked_secs = secs;
        task.stretches = stretches;
        task.clone()
    }

    /// Deletes a task. With `keep_time`, one with tracked time leaves a Done break task in
    /// its place (same date, an undated one gets today) holding that exact time, so the day still
    /// adds up; the new task is returned. A task never tracked, and a break (the way to
    /// drop that time on purpose), leave nothing.
    pub fn delete_task_keeping_time(&mut self, id: &str, keep_time: bool) -> Result<Option<Task>, String> {
        let at = self.task_pos(id).ok();
        let task = at.map(|i| self.tasks[i].clone());
        self.delete_task(id)?;
        let (Some(at), Some(task)) = (at, task) else {
            return Ok(None);
        };
        if !keep_time || task.tracked_secs == 0 || self.is_break(&task) {
            return Ok(None);
        }
        let kept = self.record_break(task.date, task.tracked_secs, task.stretches);
        // The new task was appended: move it to the deleted task's place.
        let last = self.tasks.len() - 1;
        self.tasks[at.min(last)..].rotate_right(1);
        Ok(Some(kept))
    }

    /// Starts a break: credits the tracked task (`tracked` is its id and seconds; None when
    /// nothing was tracked or the task is being deleted) and creates the break task the
    /// break runs on. The day clock keeps running.
    pub fn start_break(&mut self, tracked: Option<(&str, u64)>, now: DateTime<Local>) -> BreakStart {
        let credited = tracked.and_then(|(id, secs)| self.credit_tracked(id, secs, now));
        let brk = self.new_break_task(Some(date_key(now)), 0.0, TaskStatus::InProgress);
        BreakStart { credited, brk }
    }

    /// Starts a break that takes over all of the time tracked on the task `id` (`secs`, running
    /// time included), which is about to be deleted: the break task gets the task's total and its
    /// stretches, so what is timed on from here is recorded after them.
    pub fn start_break_taking_over(&mut self, id: &str, secs: u64, now: DateTime<Local>) -> BreakStart {
        let source = self.credit_tracked(id, secs, now);
        let mut started = self.start_break(None, now);
        if let Some(source) = source {
            if let Some(brk) = self.task_mut(&started.brk.id) {
                brk.tracked_secs = source.tracked_secs;
                brk.stretches = source.stretches;
                started.brk = brk.clone();
            }
        }
        started
    }

    /// Makes an existing break task (one with the Break tag, e.g. moved out of Done) the live break:
    /// In Progress again, dated `today` if it had no date. Its exact time is the break's start
    /// (`Timer::elapsed_secs`); `end_break` writes it back.
    pub fn resume_break_task(&mut self, id: &str, today: &str) -> Result<Task, String> {
        let i = self.task_pos(id)?;
        let task = &mut self.tasks[i];
        task.status = TaskStatus::InProgress;
        task.completed_at = None;
        task.date.get_or_insert_with(|| today.to_string());
        task.updated_at = now();
        Ok(task.clone())
    }

    /// Freezes today's running day clock at `at` (the moment the app stopped).
    pub fn freeze_day_at(&mut self, at: DateTime<Local>, now: DateTime<Local>) -> bool {
        match self.day_mut(now) {
            Some(d) if d.frozen_since.is_none() => {
                d.frozen_since = Some(at.to_rfc3339());
                true
            }
            _ => false,
        }
    }

    /// Resumes a stopped or frozen day clock. With `only_at`, only a freeze at exactly that moment
    /// (undoing `freeze_day_at`) is lifted.
    pub fn unfreeze_day(&mut self, only_at: Option<&str>, now: DateTime<Local>) {
        if let Some(d) = self
            .day_mut(now)
            .filter(|d| only_at.is_none() || d.frozen_since.as_deref() == only_at)
        {
            d.frozen_since = None;
        }
    }

    /// Ends a break of `secs`: the break task becomes Done with that exact time, or is removed if
    /// there is none. With `to_task` (the break ends by starting a task) a short break (see
    /// `short_break_secs`) hands its exact time to that task, the caller's to give, and is removed
    /// as it has nothing left; a longer one keeps all its time. The time added since the break task's
    /// previous total was tracked until `at` (see `credit_tracked`). The day clock is not touched.
    pub fn end_break(&mut self, break_id: &str, secs: u64, to_task: bool, at: DateTime<Local>) -> BreakEnd {
        let Ok(i) = self.task_pos(break_id) else {
            return BreakEnd::Gone;
        };
        let kept = if to_task {
            secs - short_break_secs(secs)
        } else {
            secs
        };
        if kept == 0 {
            self.tasks.remove(i);
            return BreakEnd::Removed;
        }
        let task = &mut self.tasks[i];
        task.record_tracked(kept, at);
        task.status = TaskStatus::Done;
        task.completed_at = Some(now());
        task.updated_at = now();
        BreakEnd::Done(Box::new(task.clone()))
    }

    /// Splits the running timer at local midnight when the day tracker is from an earlier date
    /// (tracking passed midnight, or the app was closed over it). Yesterday's task is credited
    /// its time up to midnight; a copy dated today continues with the rest, and today's day
    /// tracker starts at 00:00. A break is split the same way on its break task, which keeps
    /// its exact time up to midnight (no task takes the rest).
    /// None (and no change) when nothing applies.
    pub fn roll_over(&mut self, timer: &Timer, now: DateTime<Local>) -> Option<Rollover> {
        let today = date_key(now);
        if self.day.as_ref().is_none_or(|d| d.date >= today) {
            return None;
        }
        let task = self.task(&timer.task_id)?.clone();
        let midnight = crate::blocks::midnight(now.date_naive())?.with_timezone(&Local);
        let after = (now - midnight).num_seconds().max(0) as u64;
        let before = timer.elapsed_secs.saturating_sub(after);
        let (old, removed_id, mut copy, new_timer) = if timer.is_break {
            let (old, removed_id) = match self.end_break(&task.id, before, false, midnight) {
                BreakEnd::Done(t) => (Some(*t), None),
                BreakEnd::Removed => (None, Some(task.id.clone())),
                BreakEnd::Gone => (None, None),
            };
            let mut brk = Timer::new_break(String::new(), timer.resume_task_id.clone());
            brk.elapsed_secs = after;
            (old, removed_id, task, brk)
        } else {
            let old = self.credit_tracked(&task.id, before, midnight);
            let remaining = round_minute_secs(timer.planned_secs.saturating_sub(before));
            let planned = remaining.max(after.div_ceil(60) * 60).max(QUARTER_SECS);
            (old, None, task, Timer::new(String::new(), planned, after))
        };
        let stamp = crate::store::now();
        copy.id = uuid::Uuid::new_v4().to_string();
        copy.date = Some(today.clone());
        copy.status = TaskStatus::InProgress;
        copy.completed_at = None;
        copy.created_at = stamp.clone();
        copy.updated_at = stamp;
        copy.tracked = false;
        copy.tracked_secs = 0;
        copy.stretches = vec![];
        copy.duration = if timer.is_break {
            0.0
        } else {
            new_timer.planned_secs as f64 / 3600.0
        };
        let mut timer = new_timer;
        timer.task_id = copy.id.clone();
        self.tasks.push(copy.clone());
        self.day = Some(DayTracker::starting(today, midnight));
        Some(Rollover {
            old,
            removed_id,
            created: copy,
            timer,
        })
    }

    /// Whether today's tracker exists and its clock is running (not stopped, not frozen).
    pub fn day_running(&self, today: &str) -> bool {
        self.day(today).is_some_and(|d| !d.is_halted())
    }

    /// The day button's Stop: stops today's day clock at `now`; the time until `start_day` is not
    /// counted. False when there is no running day. Independent
    /// of ending a break, in either order.
    pub fn stop_day(&mut self, now: DateTime<Local>) -> bool {
        self.freeze_day_at(now, now)
    }
}

#[cfg(test)]
mod tests;
