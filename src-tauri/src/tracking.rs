//! The task timer and the day tracker: both keep tracking state and tell every window about it.
//! Every operation runs through `changes::apply` (timer lock, then store lock, one save, then the
//! events from `changes::announce`), so the helpers here only change the `Ctx` and record into it.

use crate::changes::{apply, apply_unrecorded, Changes, Ctx};
use crate::commands::{err, lock, quoted_title, AppState};
use crate::day::{short_break_secs, BreakEnd, DayTracker, Rollover};
use crate::store::Task;
use crate::timer::Timer;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, Runtime, State};

pub struct TimerState(pub Mutex<Option<Timer>>);

impl TimerState {
    pub fn get(&self) -> Result<Option<Timer>, String> {
        Ok(self.0.lock().map_err(err)?.clone())
    }
}

/// Records the tasks a midnight split touched (old task, removed id, new task).
fn record_rollover(changes: &mut Changes, r: &Rollover) {
    changes.updated.extend(r.old.clone());
    changes.deleted.extend(r.removed_id.clone());
    changes.created.push(r.created.clone());
}

/// Splits the running timer at midnight when the day tracker is from an earlier date (see
/// `Store::roll_over`).
pub(crate) fn roll_over_if_new_day<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    apply_unrecorded(app, |c| {
        let Some(running) = c.timer.clone() else {
            return Ok(());
        };
        let Some(r) = c.store.roll_over(&running, crate::clock::now()) else {
            return Ok(());
        };
        c.set_timer(Some(r.timer.clone()));
        record_rollover(&mut c.changes, &r);
        c.changes.day = true;
        if !r.timer.is_break {
            c.log(format!(
                "continued tracking \"{}\" into the new day",
                r.created.title
            ));
        }
        Ok(())
    })
}

/// The task's duration is the source of truth for a running timer's planned time.
pub(crate) fn sync_planned_time(c: &mut Ctx, task: &Task) {
    let has_timer = c
        .timer
        .as_ref()
        .is_some_and(|t| t.times_task(&task.id) && !t.is_break);
    if has_timer && task.duration > 0.0 {
        let planned_secs = (task.duration * 3600.0).round().max(1.0) as u64;
        if let Some(t) = c.timer.as_mut() {
            t.set_planned_secs(planned_secs);
        }
        c.changes.timer = true;
    }
}

#[tauri::command]
pub fn get_timer(state: State<TimerState>) -> Result<Option<Timer>, String> {
    state.get()
}

/// Logs that a session under the minimum was not credited: its `own` seconds go to `to`.
fn log_micro_session(c: &mut Ctx, id: &str, own: u64, to: &str) {
    let message = format!(
        "{} was tracked for {own} s, under the minimum: the time goes to {to}",
        quoted_title(c.store, id)
    );
    c.log(message);
}

/// Writes tracked time (as of `at`) to the task's duration. A deleted task is skipped.
fn credit_task(c: &mut Ctx, id: &str, secs: u64, at: chrono::DateTime<chrono::Local>) {
    if let Some(task) = c.store.credit_tracked(id, secs, at) {
        c.changes.record_updated(task);
    }
}

/// Seconds of the timed task's current session: its elapsed time (less `backdated_secs`, which
/// belong to the task started next) past the task's credited total. The late-start seconds and
/// those handed over from a short break count, as they are part of `elapsed_secs`. None if the task
/// is gone.
fn session_secs(c: &Ctx, timer: &Timer, backdated_secs: u64) -> Option<u64> {
    let task = c.store.task(&timer.task_id)?;
    Some(
        timer
            .secs_before(backdated_secs)
            .saturating_sub(task.tracked_secs),
    )
}

/// The session of the ordinary task timer `timer` if it is under the minimum segment (0 turns the
/// rule off): its seconds.
fn micro_session(c: &Ctx, timer: &Timer, backdated_secs: u64, min_secs: u64) -> Option<u64> {
    if timer.is_break {
        return None;
    }
    session_secs(c, timer, backdated_secs).filter(|own| *own < min_secs)
}

/// Discards the session of the task `timer` runs on: nothing is credited to it.
fn discard_session(c: &mut Ctx, timer: &Timer) {
    let task = c
        .store
        .discard_session(&timer.task_id, timer.prior_duration, timer.planned_secs);
    c.changes.updated.extend(task);
}

/// Starts (or continues) the task's timer; `backdated_secs` are already counted for a new task,
/// `extra_secs` is what a break that just ended gives it (see `Store::begin_timing`).
fn run_timer(c: &mut Ctx, task_id: &str, backdated_secs: u64, extra_secs: u64) -> Result<(), String> {
    // Timing a task only makes sense inside a running day, so start (or resume) the day too.
    begin_day(c);
    let start = c
        .store
        .begin_timing(task_id, backdated_secs, extra_secs, &today_key())?;
    let mut timer = Timer::started(task_id.to_string(), &start);
    timer.continues = crate::blocks::continues(&c.store, &timer, crate::clock::now().fixed_offset());
    c.set_timer(Some(timer));
    c.changes.updated.extend(start.task);
    Ok(())
}

pub(crate) fn start_timer_with<R: Runtime>(
    app: &AppHandle<R>,
    task_id: String,
    elapsed_secs: Option<u64>,
) -> Result<(), String> {
    let min_secs = crate::settings::min_segment_secs(app);
    apply(app, |c| {
        let backdated = elapsed_secs.unwrap_or(0);
        let mut extra = 0;
        let mut resume = None;
        // A task with the Break tag is always timed as a break.
        let is_break = c.store.task(&task_id).is_some_and(|t| c.store.is_break(t));
        if let Some(prev) = c.timer.clone() {
            if prev.times_task(&task_id) {
                return Ok(());
            }
            if prev.is_break {
                extra = settle_break(c, &prev, !is_break, backdated);
                resume = prev.resume_task_id.clone();
            } else {
                resume = Some(prev.task_id.clone());
                // A session under the minimum segment is not credited: its seconds `s` go to the
                // new task like a short break's. With a back-dated start of `b` seconds the new
                // task counts `b` itself and the old one only `E - b` (`E` = session so far), so
                // `s = E - b` is handed over and the new task has `s + b = E`: the wall time since
                // the session began, once. A Break-tagged task takes no handed-over seconds.
                let micro = micro_session(c, &prev, backdated, min_secs).filter(|_| !is_break);
                if let Some(own) = micro {
                    discard_session(c, &prev);
                    extra = own;
                    let to = quoted_title(c.store, &task_id);
                    log_micro_session(c, &prev.task_id, own, &to);
                } else {
                    // Time given to the new task is not credited to the one switched away from.
                    // It ends where the backdated start of the new task begins.
                    let now = crate::clock::now();
                    let ended = now - chrono::Duration::seconds(backdated as i64);
                    credit_task(c, &prev.task_id, prev.secs_before(backdated), ended);
                    log_tracking(c, "stopped", &prev.task_id);
                }
            }
        }
        if is_break {
            run_break(c, &task_id, resume, backdated)?;
        } else {
            run_timer(c, &task_id, backdated, extra)?;
        }
        log_tracking(c, "started", &task_id);
        Ok(())
    })
}

/// Times an existing break task as a break (see `Store::resume_break_task`): it continues from its
/// exact time, returns to `resume_task_id` when it ends, and takes no late-start minutes.
fn run_break(
    c: &mut Ctx,
    task_id: &str,
    resume_task_id: Option<String>,
    backdated_secs: u64,
) -> Result<(), String> {
    begin_day(c);
    let task = c.store.resume_break_task(task_id, &today_key())?;
    let mut brk = Timer::new_break(task.id.clone(), resume_task_id);
    brk.elapsed_secs = task.tracked_secs + backdated_secs;
    c.changes.record_updated(task);
    c.set_timer(Some(brk));
    Ok(())
}

/// Logs a stop/start for a task.
fn log_tracking(c: &mut Ctx, verb: &str, task_id: &str) {
    let message = format!("{verb} tracking {}", quoted_title(c.store, task_id));
    c.log(message);
}

/// Where a break's start comes from.
enum BreakFrom<'a> {
    /// `tracked` is credited (None: nothing was tracked, or its task is being deleted) and the
    /// break returns to its task, if any.
    Credited(Option<&'a Timer>),
    /// The session was already settled (discarded as under the minimum, or credited by the
    /// caller): it only gives the break its task to return to.
    Settled(&'a Timer),
    /// The break takes over the time of the task (about to be deleted), see
    /// `Store::start_break_taking_over`; it returns to no task.
    TakingOver(&'a Timer),
}

/// Starts a break: a break task takes over the timer (the day clock keeps running), starting at
/// `carried_secs`. `from` says what is credited and which task the break returns to.
fn begin_break(c: &mut Ctx, from: BreakFrom, carried_secs: u64) {
    let now = crate::clock::now();
    let (started, return_to) = match from {
        BreakFrom::Credited(tracked) => {
            let credit = tracked.map(|t| (t.task_id.as_str(), t.elapsed_secs));
            (c.store.start_break(credit, now), tracked)
        }
        BreakFrom::Settled(t) => (c.store.start_break(None, now), Some(t)),
        BreakFrom::TakingOver(t) => (
            c.store.start_break_taking_over(&t.task_id, t.elapsed_secs, now),
            None,
        ),
    };
    if return_to.is_some() {
        crate::popup::reset_override();
    }
    c.changes.day = true;
    c.changes.updated.extend(started.credited);
    let mut brk = Timer::new_break(started.brk.id.clone(), return_to.map(|t| t.task_id.clone()));
    brk.elapsed_secs = carried_secs;
    c.changes.created.push(started.brk);
    c.set_timer(Some(brk));
}

/// Pauses the tracked task as a break (a no-op during one); with nothing tracked the break has
/// no task to return to.
pub(crate) fn pause_timer_with<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let min_secs = crate::settings::min_segment_secs(app);
    apply(app, |c| {
        let prev = c.timer.clone();
        if prev.as_ref().is_some_and(|t| t.is_break) {
            return Ok(());
        }
        // A session under the minimum is not credited: its seconds start the break (like
        // `carried_secs` of a deleted task), so a short break hands them on to the next task.
        let micro = prev.as_ref().and_then(|t| micro_session(c, t, 0, min_secs));
        if let (Some(own), Some(prev)) = (micro, prev.as_ref()) {
            discard_session(c, prev);
            begin_break(c, BreakFrom::Settled(prev), own);
            log_micro_session(c, &prev.task_id, own, "\"Break\"");
            return Ok(());
        }
        begin_break(c, BreakFrom::Credited(prev.as_ref()), 0);
        if let Some(prev) = prev {
            log_tracking(c, "stopped", &prev.task_id);
        }
        Ok(())
    })
}

/// Pauses the tracked task into a break that began `back_secs` ago (the automatic breaks of
/// `auto_break`; `why` ends the log line): the task is credited up to then and the break starts
/// with those seconds, so on the timeline the task's stretch ends, and the break begins,
/// `back_secs` in the past. Never further back than the task's current session. A session left
/// under the minimum segment is discarded and the break starts where it began. The break returns
/// to the task, as a pause does. A no-op during a break or with nothing timed.
#[cfg(desktop)]
pub(crate) fn pause_timer_back_with<R: Runtime>(
    app: &AppHandle<R>,
    back_secs: u64,
    why: &str,
) -> Result<(), String> {
    let min_secs = crate::settings::min_segment_secs(app);
    apply(app, |c| {
        let Some(prev) = c.timer.clone().filter(|t| !t.is_break) else {
            return Ok(());
        };
        pause_back(c, &prev, back_secs, min_secs);
        c.log(format!("break started automatically: {why}"));
        Ok(())
    })
}

/// `pause_timer_back_with` on the locked state.
fn pause_back(c: &mut Ctx, prev: &Timer, back_secs: u64, min_secs: u64) {
    let session = session_secs(c, prev, 0).unwrap_or(0);
    let back = back_secs.min(session);
    // All of the session idle, or what is left under the minimum: the session is not credited.
    if back == session || micro_session(c, prev, back, min_secs).is_some() {
        discard_session(c, prev);
        begin_break(c, BreakFrom::Settled(prev), session);
        if back < session {
            log_micro_session(c, &prev.task_id, session - back, "\"Break\"");
        }
        return;
    }
    let ended = crate::clock::now() - chrono::Duration::seconds(back as i64);
    credit_task(c, &prev.task_id, prev.secs_before(back), ended);
    begin_break(c, BreakFrom::Settled(prev), back);
    log_tracking(c, "stopped", &prev.task_id);
}

/// Ends a break: its task is finalised. The back-dated seconds of a task started next belong to
/// that task, so the break is shortened by them (not below zero) and ends at `now - backdated`.
/// With `to_task` (a task is started next) a short break (`short_break_secs`) is removed and its
/// seconds are returned for that task. The arithmetic: the break keeps `kept = E - b`, hands
/// `kept` over and the task also counts `b` itself, so the task gets `kept + b = E`, the wall
/// time since the break began, counted once.
fn settle_break(c: &mut Ctx, brk: &Timer, to_task: bool, backdated: u64) -> u64 {
    let kept = brk.secs_before(backdated);
    let ended = crate::clock::now() - chrono::Duration::seconds(backdated as i64);
    let outcome = c.store.end_break(&brk.task_id, kept, to_task, ended);
    c.changes.day = true;
    match outcome {
        BreakEnd::Done(task) => c.changes.record_updated(*task),
        BreakEnd::Removed => c.changes.deleted.push(brk.task_id.clone()),
        BreakEnd::Gone => return 0,
    }
    if to_task {
        short_break_secs(kept)
    } else {
        0
    }
}

/// Ends the break and goes back to the task that was paused. A break with no task to return to
/// (or whose task is gone) keeps running: ending it would leave the day tracked with no timer.
pub(crate) fn resume_timer_with<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    apply(app, |c| {
        let Some(brk) = c.timer.clone().filter(|t| t.is_break) else {
            return Ok(());
        };
        let Some(id) = brk.resume_task_id.clone().filter(|id| c.store.task(id).is_some()) else {
            return Ok(());
        };
        let extra = settle_break(c, &brk, true, 0);
        run_timer(c, &id, 0, extra)?;
        log_tracking(c, "started", &id);
        Ok(())
    })
}

/// Ends the timer of a task about to be deleted. A tracked task is replaced by a break with no
/// task to return to, which takes over all the time tracked on the task (true is returned, so the
/// caller leaves nothing else behind); the break task of a break just stops.
pub(crate) fn end_timer_of_deleted(c: &mut Ctx, id: &str) -> bool {
    // A break that would return to the deleted task has nothing to return to any more.
    if let Some(brk) = c
        .timer
        .as_mut()
        .filter(|t| t.is_break && t.resume_task_id.as_deref() == Some(id))
    {
        brk.resume_task_id = None;
        c.changes.timer = true;
    }
    let Some(ended) = c.timer.clone().filter(|t| t.task_id == id) else {
        return false;
    };
    if ended.is_break {
        c.set_timer(None);
        return false;
    }
    log_tracking(c, "stopped", &ended.task_id);
    begin_break(c, BreakFrom::TakingOver(&ended), ended.elapsed_secs);
    true
}

/// After an import replaced the tasks: ends the timer if its task is gone. A break's day stays
/// frozen, as when its break task is deleted.
pub(crate) fn end_timer_without_task(c: &mut Ctx) {
    let gone = c
        .timer
        .as_ref()
        .is_some_and(|t| c.store.task(&t.task_id).is_none());
    if gone {
        c.set_timer(None);
    }
}

/// Answers the "tracking was interrupted" question: `extend` counts the time the app was away
/// as tracked, otherwise the task ends at the moment of the crash.
pub(crate) fn resolve_interrupted_with<R: Runtime>(app: &AppHandle<R>, extend: bool) -> Result<(), String> {
    let taken = {
        let oops = app.state::<crate::oops::OopsState>();
        let mut list = oops.0.lock().map_err(err)?;
        let pos = list
            .iter()
            .position(|o| matches!(o, crate::oops::Oops::InterruptedTracking { .. }));
        pos.map(|i| list.remove(i))
    };
    let Some(crate::oops::Oops::InterruptedTracking {
        task_id,
        title,
        stopped_at,
        elapsed_secs,
    }) = taken
    else {
        return Ok(());
    };
    apply_unrecorded(app, |c| {
        let res = crate::startup::resolve_interruption(
            c.store,
            c.timer.is_none(),
            &task_id,
            &stopped_at,
            elapsed_secs,
            extend,
            crate::clock::now(),
        );
        if res.timer.is_some() {
            *c.timer = res.timer;
        }
        c.changes.updated.extend(res.credited);
        if let Some(r) = &res.rollover {
            record_rollover(&mut c.changes, r);
        }
        c.changes.day = true;
        c.changes.timer = true;
        if extend && c.timer.is_some() {
            c.log(format!("resumed tracking \"{title}\" (extended to now)"));
        } else {
            c.log(format!("stopped tracking \"{title}\" at {stopped_at}"));
        }
        Ok(())
    })
}

#[tauri::command]
pub fn resolve_interrupted_tracking(app: AppHandle, extend: bool) -> Result<(), String> {
    resolve_interrupted_with(&app, extend)
}

pub(crate) fn today_key() -> String {
    crate::day::date_key(crate::clock::now())
}

#[tauri::command]
pub fn get_day(state: State<AppState>) -> Result<Option<DayTracker>, String> {
    Ok(lock(&state)?.day(&today_key()).cloned())
}

/// Starts (or continues) the day; always announces the day.
pub(crate) fn begin_day(c: &mut Ctx) {
    let started = c.store.start_day(crate::clock::now());
    c.changes.day = true;
    if started {
        c.log("started time tracking");
    }
}

/// The day button's Start: starts the day, or continues it after a stop (the time since the stop
/// is not counted), and times a break. A no-op while the day is running. Shows the popup.
pub(crate) fn start_day_with<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let started = apply(app, |c| {
        if c.store.day_running(&today_key()) {
            return Ok(false);
        }
        begin_day(c);
        if c.timer.is_none() {
            begin_break(c, BreakFrom::Credited(None), 0);
        }
        Ok(true)
    })?;
    if started {
        let _ = crate::popup::show_manual(app);
    }
    Ok(())
}

/// The day button's Stop: whatever is timed (task or break) is credited and ended, no break is
/// created, the day clock stops until the next start and the popup goes away. A no-op unless the
/// day is running.
pub(crate) fn stop_day_with<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let stopped = apply(app, |c| {
        if !c.store.day_running(&today_key()) {
            return Ok(false);
        }
        if let Some(running) = c.timer.clone() {
            if running.is_break {
                settle_break(c, &running, false, 0);
            } else {
                credit_task(c, &running.task_id, running.elapsed_secs, crate::clock::now());
                log_tracking(c, "stopped", &running.task_id);
            }
        }
        c.store.stop_day(crate::clock::now());
        c.changes.day = true;
        c.set_timer(None);
        c.log("stopped time tracking");
        Ok(true)
    })?;
    if stopped {
        crate::popup::hide(app);
    }
    Ok(())
}

#[tauri::command]
pub fn start_timer(app: AppHandle, task_id: String, elapsed_secs: Option<u64>) -> Result<(), String> {
    start_timer_with(&app, task_id, elapsed_secs)
}

#[tauri::command]
pub fn pause_timer(app: AppHandle) -> Result<(), String> {
    pause_timer_with(&app)
}

#[tauri::command]
pub fn resume_timer(app: AppHandle) -> Result<(), String> {
    resume_timer_with(&app)
}

#[tauri::command]
pub fn start_day(app: AppHandle) -> Result<(), String> {
    start_day_with(&app)
}

/// The day button's Stop (see `stop_day_with`).
#[tauri::command]
pub fn stop_day(app: AppHandle) -> Result<(), String> {
    stop_day_with(&app)
}

#[cfg(test)]
mod tests;
