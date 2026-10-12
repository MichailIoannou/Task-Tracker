use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Timer {
    pub task_id: String,
    pub planned_secs: u64,
    pub elapsed_secs: u64,
    /// A break: the timer runs on a break task (`task_id`) with no planned time.
    pub is_break: bool,
    /// The task that resumes when a break ends; None when nothing was tracked before it.
    pub resume_task_id: Option<String>,
    /// The duration the task had before starting it changed it (only when it was untracked and got
    /// seconds handed over): what discarding a too-short session puts back. Never saved or sent;
    /// after a restart the duration simply stays.
    #[serde(skip)]
    pub prior_duration: Option<f64>,
}

/// Rounds seconds to the nearest 15 minutes.
pub fn round_quarter_secs(secs: u64) -> u64 {
    (secs + 450) / 900 * 900
}

/// The timer as kept in `data.json`, with the moment it was saved so the time the app was
/// closed (or killed) can be added back on startup.
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SavedTimer {
    pub task_id: String,
    #[serde(default)]
    pub planned_secs: u64,
    #[serde(default)]
    pub elapsed_secs: u64,
    /// Old files marked a break by its `resume_task_id` alone.
    #[serde(default)]
    pub is_break: bool,
    #[serde(default)]
    pub resume_task_id: Option<String>,
    /// Only read from old files, where a paused timer was kept; it is dropped on restore.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub paused: bool,
    /// RFC 3339
    pub saved_at: String,
}

impl SavedTimer {
    pub fn capture(timer: &Timer, now: DateTime<Local>) -> Self {
        SavedTimer {
            task_id: timer.task_id.clone(),
            planned_secs: timer.planned_secs,
            elapsed_secs: timer.elapsed_secs,
            is_break: timer.is_break,
            resume_task_id: timer.resume_task_id.clone(),
            paused: false,
            saved_at: now.to_rfc3339(),
        }
    }
}

/// The timer as it should be after a restart: it kept counting through the time the app was
/// closed (for a break that time is break time). None if there was none, its task is gone, or
/// it is a paused timer from an old file.
pub fn restore_timer(saved: Option<&SavedTimer>, now: DateTime<Local>, task_exists: bool) -> Option<Timer> {
    let saved = saved.filter(|s| task_exists && !s.paused)?;
    let gap = DateTime::parse_from_rfc3339(&saved.saved_at)
        .map(|at| (now.fixed_offset() - at).num_seconds().max(0) as u64)
        .unwrap_or(0);
    Some(Timer {
        task_id: saved.task_id.clone(),
        planned_secs: saved.planned_secs,
        elapsed_secs: saved.elapsed_secs + gap,
        is_break: saved.is_break || saved.resume_task_id.is_some(),
        resume_task_id: saved.resume_task_id.clone(),
        prior_duration: None,
    })
}

/// How many seconds the once-a-second thread adds after `gap` of wall-clock time since its
/// previous iteration. Normally one. With `catch_up` (mobile, where the OS freezes a backgrounded
/// app) a gap of more than 2 seconds is added whole, so the frozen time counts as tracked; on
/// desktop it never is (a suspended laptop does not count its suspended time).
pub fn tick_secs(gap: Duration, catch_up: bool) -> u64 {
    if catch_up && gap > Duration::from_secs(2) {
        gap.as_secs()
    } else {
        1
    }
}

/// Whether going from `before` to `after` elapsed seconds crossed a full minute (the heartbeat
/// save is due), even if a jump skipped the exact boundary.
pub fn crosses_minute(before: u64, after: u64) -> bool {
    before / 60 != after / 60
}

/// Splits `secs` to add into (before the midnight roll-over, after it). `Store::roll_over` splits
/// the timer at midnight from its elapsed time, which must therefore already include the time
/// up to now; the last second is added afterwards, to the new day's timer, as it always was.
pub fn split_for_rollover(secs: u64, new_day: bool) -> (u64, u64) {
    if new_day {
        (secs.saturating_sub(1), secs.min(1))
    } else {
        (0, secs)
    }
}

impl Timer {
    pub fn new(task_id: String, planned_secs: u64, elapsed_secs: u64) -> Self {
        Timer {
            task_id,
            planned_secs,
            elapsed_secs,
            is_break: false,
            resume_task_id: None,
            prior_duration: None,
        }
    }

    /// The timer of the task `task_id` as `Store::begin_timing` set it up.
    pub fn started(task_id: String, start: &crate::day::TimerStart) -> Self {
        Timer {
            prior_duration: start.prior_duration,
            ..Timer::new(task_id, start.planned_secs, start.elapsed_secs)
        }
    }

    /// A break on the break task `break_id`, after which `resume_task_id` (if any) continues.
    pub fn new_break(break_id: String, resume_task_id: Option<String>) -> Self {
        Timer {
            is_break: true,
            resume_task_id,
            ..Timer::new(break_id, 0, 0)
        }
    }

    /// Advances by `secs`, also past the planned time. Returns true exactly when this step
    /// reaches or crosses the planned time (elapsed was below it, is now at or above it); a
    /// break has no planned time and never does.
    pub fn advance(&mut self, secs: u64) -> bool {
        let before = self.elapsed_secs;
        self.elapsed_secs += secs;
        !self.is_break && before < self.planned_secs && self.elapsed_secs >= self.planned_secs
    }

    /// Advances one second (see `advance`). The tick thread uses `advance` directly; this is the
    /// one-second step the tests count with.
    #[cfg_attr(not(test), allow(dead_code))]
    pub fn tick(&mut self) -> bool {
        self.advance(1)
    }

    /// Elapsed time minus `backdated_secs`, which were already given to a new task when
    /// switching to it, so only the rest is credited to this one.
    pub fn secs_before(&self, backdated_secs: u64) -> u64 {
        self.elapsed_secs.saturating_sub(backdated_secs)
    }

    pub fn set_planned_secs(&mut self, secs: u64) {
        self.planned_secs = secs;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(secs: i64) -> DateTime<Local> {
        use chrono::TimeZone;
        Local.timestamp_opt(1_800_000_000 + secs, 0).unwrap()
    }

    fn saved(is_break: bool) -> SavedTimer {
        let mut t = Timer::new("t".into(), 1800, 100);
        if is_break {
            t = Timer::new_break("t".into(), Some("prev".into()));
            t.elapsed_secs = 100;
        }
        SavedTimer::capture(&t, at(0))
    }

    #[test]
    fn restore_adds_the_closed_time_to_a_running_timer() {
        let t = restore_timer(Some(&saved(false)), at(60), true).unwrap();
        assert_eq!((t.elapsed_secs, t.planned_secs, t.is_break), (160, 1800, false));
    }

    #[test]
    fn restore_keeps_a_break_counting_through_the_closed_time() {
        let t = restore_timer(Some(&saved(true)), at(600), true).unwrap();
        assert_eq!((t.elapsed_secs, t.resume_task_id.as_deref()), (700, Some("prev")));
    }

    #[test]
    fn restore_drops_a_paused_timer_from_an_old_file() {
        let json = r#"{"taskId":"t","plannedSecs":900,"elapsedSecs":900,"paused":true,"savedAt":"x"}"#;
        let old: SavedTimer = serde_json::from_str(json).unwrap();
        assert_eq!(restore_timer(Some(&old), at(1), true), None);
    }

    #[test]
    fn restore_reads_an_old_break_marked_by_its_return_task() {
        let json = r#"{"taskId":"u","plannedSecs":0,"elapsedSecs":5,"resumeTaskId":"t","savedAt":"x"}"#;
        let old: SavedTimer = serde_json::from_str(json).unwrap();
        assert!(restore_timer(Some(&old), at(1), true).unwrap().is_break);
    }

    #[test]
    fn restore_ignores_a_clock_that_went_backwards() {
        let t = restore_timer(Some(&saved(false)), at(-50), true).unwrap();
        assert_eq!(t.elapsed_secs, 100);
    }

    #[test]
    fn restore_drops_a_missing_task_or_missing_timer() {
        assert_eq!(restore_timer(Some(&saved(false)), at(1), false), None);
        assert_eq!(restore_timer(None, at(1), true), None);
    }

    fn timer(planned: u64) -> Timer {
        Timer::new("t".into(), planned, 0)
    }

    #[test]
    fn rounds_to_nearest_quarter_hour() {
        let cases = [
            (0, 0),
            (449, 0),
            (450, 900),
            (14 * 60, 900),
            (3 * 60, 0),
            (23 * 60, 1800),
        ];
        for (secs, rounded) in cases {
            assert_eq!(round_quarter_secs(secs), rounded, "{secs}");
        }
    }

    #[test]
    fn ticks_advance_elapsed() {
        let mut t = timer(3);
        assert!(!t.tick());
        assert_eq!(t.elapsed_secs, 1);
    }

    #[test]
    fn can_start_with_time_already_elapsed() {
        let mut t = Timer::new("t".into(), 900, 600);
        t.tick();
        assert_eq!(t.elapsed_secs, 601);
    }

    #[test]
    fn a_break_counts_up_and_never_elapses() {
        let mut t = Timer::new_break("u".into(), Some("t".into()));
        assert!((0..5).all(|_| !t.tick()));
        assert_eq!(t.elapsed_secs, 5);
    }

    #[test]
    fn finishes_exactly_once_and_keeps_counting() {
        let mut t = timer(2);
        let finished: Vec<bool> = (0..5).map(|_| t.tick()).collect();
        assert_eq!(finished, [false, true, false, false, false]);
        assert_eq!(t.elapsed_secs, 5);
    }

    #[test]
    fn adding_time_past_elapsed_finishes_again() {
        let mut t = timer(1);
        assert!(t.tick());
        t.set_planned_secs(3);
        assert!(!t.tick());
        assert!(t.tick());
        assert_eq!(t.elapsed_secs, 3);
    }

    #[test]
    fn advance_reaches_or_crosses_the_planned_time_once() {
        let mut t = timer(100);
        assert!(!t.advance(0));
        assert!(!t.advance(99));
        assert!(t.advance(1));
        assert!(!t.advance(50));
        let mut jump = timer(100);
        assert!(jump.advance(500));
        assert_eq!(jump.elapsed_secs, 500);
        assert!(!jump.advance(1));
    }

    #[test]
    fn advance_never_finishes_a_break_or_a_timer_already_over() {
        let mut b = Timer::new_break("u".into(), None);
        assert!(!b.advance(10_000));
        let mut over = Timer::new("t".into(), 100, 150);
        assert!(!over.advance(60));
    }

    #[test]
    fn tick_secs_is_one_unless_catching_up_over_two_seconds() {
        let s = Duration::from_secs;
        assert_eq!(tick_secs(Duration::from_millis(1010), true), 1);
        assert_eq!(tick_secs(s(2), true), 1);
        assert_eq!(tick_secs(Duration::from_millis(2500), true), 2);
        assert_eq!(tick_secs(s(3 * 3600), true), 10_800);
        assert_eq!(tick_secs(Duration::ZERO, true), 1);
        // desktop: never more than one
        assert_eq!(tick_secs(s(3 * 3600), false), 1);
        assert_eq!(tick_secs(s(3), false), 1);
    }

    #[test]
    fn a_jump_over_a_minute_boundary_still_saves() {
        assert!(crosses_minute(59, 60));
        assert!(crosses_minute(50, 500));
        assert!(!crosses_minute(60, 61));
        assert!(!crosses_minute(61, 119));
    }

    #[test]
    fn the_gap_is_added_before_the_rollover_except_the_last_second() {
        assert_eq!(split_for_rollover(3600, true), (3599, 1));
        assert_eq!(split_for_rollover(1, true), (0, 1));
        assert_eq!(split_for_rollover(3600, false), (0, 3600));
        assert_eq!(split_for_rollover(1, false), (0, 1));
    }

    #[test]
    fn switching_away_credits_elapsed_minus_backdated() {
        let t = Timer::new("t".into(), 900, 600);
        assert_eq!(t.secs_before(120), 480);
        assert_eq!(t.secs_before(900), 0);
    }

    #[test]
    fn setting_planned_secs_replaces_the_plan() {
        let mut t = timer(900);
        t.set_planned_secs(180);
        assert_eq!(t.planned_secs, 180);
    }

    #[test]
    fn adding_time_while_over_the_limit_does_not_refire_until_crossed() {
        let mut t = timer(1);
        t.tick();
        t.tick();
        t.set_planned_secs(2);
        assert!(!t.tick());
    }
}
