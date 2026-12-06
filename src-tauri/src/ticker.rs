//! The tick thread: advances the running timer once a second, tells the windows (`timer-tick`,
//! `timer-elapsed`), splits tracking at midnight and saves a heartbeat of the timer every minute.
//! It never stops and never panics: a failed heartbeat save is logged (once per run of failures),
//! and a timer lock poisoned by a panic elsewhere is taken over (`into_inner`) and logged once.

use crate::{changes, clock, commands, logs, popup, timer, tracking};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

/// Whether the tick thread adds a whole gap of wall-clock time at once (mobile: the OS freezes a
/// backgrounded app, and the time it was frozen still counts) or always one second (desktop).
const CATCH_UP: bool = cfg!(mobile);

/// Ticks the timer once a second and tells the windows about it. After a pause of the thread
/// (mobile only) it adds the whole gap, see `timer::tick_secs`. It sleeps until the next tick is
/// due rather than a full second each time, so the timer does not run slow (`timer::next_tick`).
pub fn spawn_timer_thread(app: tauri::AppHandle) {
    let mut date = clock::now().date_naive();
    let mut last = clock::now();
    let mut due = Instant::now() + Duration::from_secs(1);
    let mut save_failures = FailureStreak::default();
    let mut poison = FailureStreak::default();
    std::thread::spawn(move || loop {
        std::thread::sleep(due.saturating_duration_since(Instant::now()));
        due = timer::next_tick(due, Instant::now());
        let now = clock::now();
        // A clock that went backwards gives a zero gap, i.e. one second.
        let gap = (now - last).to_std().unwrap_or_default();
        last = now;
        let secs = timer::tick_secs(gap, CATCH_UP);
        // Tracking that passes midnight continues on a new task (the timer lock is free here).
        // This also holds for a long gap across midnight: the gap, bar its last second, is added
        // first, because the split at midnight works from the elapsed time up to now.
        let today = now.date_naive();
        let mut secs_now = secs;
        if today != date {
            date = today;
            let (before, after) = timer::split_for_rollover(secs);
            if before > 0 {
                let state = app.state::<tracking::TimerState>();
                let mut guard = lock_timer(&app, &state.0, &mut poison);
                if let Some(timer) = guard.as_mut() {
                    timer.advance(before);
                }
            }
            secs_now = after;
            let _ = tracking::roll_over_if_new_day(&app);
        }
        let state = app.state::<tracking::TimerState>();
        let mut guard = lock_timer(&app, &state.0, &mut poison);
        let Some(timer) = guard.as_mut() else {
            continue;
        };
        let before = timer.elapsed_secs;
        let elapsed = timer.advance(secs_now);
        if timer.elapsed_secs == before {
            continue;
        }
        // A jump may skip the exact minute: save when a minute boundary was crossed.
        let heartbeat = timer::crosses_minute(before, timer.elapsed_secs)
            .then(|| timer::SavedTimer::capture(timer, clock::now()));
        let _ = app.emit("timer-tick", &*guard);
        // Heartbeat: keeps the saved time of the last run fresh, so a crash can be dated.
        if let Some(saved) = heartbeat {
            let app_state = app.state::<commands::AppState>();
            let result = match app_state.store.lock() {
                Ok(mut store) => {
                    store.timer = Some(saved);
                    store.save(&app_state.path)
                }
                Err(_) => Err("the data lock is poisoned".into()),
            };
            if save_failures.note(result.is_ok()) {
                if let Err(e) = result {
                    logs::record(
                        &app,
                        "error",
                        "backend",
                        format!("timer heartbeat: saving failed: {e}"),
                    );
                }
            }
        }
        if elapsed {
            popup::reset_override();
            let _ = app.emit("timer-elapsed", &*guard);
            changes::notify_current(&app, &guard);
        }
    });
}

/// Locks the timer, taking over a lock a panic left poisoned: the timer is plain data, and a tick
/// thread that skipped it would stop the timer for the rest of the session. Logged once.
fn lock_timer<'a, T>(
    app: &tauri::AppHandle,
    lock: &'a Mutex<T>,
    poison: &mut FailureStreak,
) -> MutexGuard<'a, T> {
    match lock.lock() {
        Ok(guard) => guard,
        Err(e) => {
            if poison.note(false) {
                logs::record(
                    app,
                    "error",
                    "backend",
                    "timer lock poisoned by a panic; the tick thread goes on",
                );
            }
            e.into_inner()
        }
    }
}

/// Tells when a run of failures starts, so a failure that repeats every minute is logged once.
#[derive(Default)]
struct FailureStreak {
    failing: bool,
}

impl FailureStreak {
    /// Notes an attempt; true for the first failure after a success (or after the start).
    fn note(&mut self, ok: bool) -> bool {
        let first = !ok && !self.failing;
        self.failing = !ok;
        first
    }
}

#[cfg(test)]
mod tests {
    use super::FailureStreak;

    #[test]
    fn a_failure_streak_is_reported_once_and_again_after_a_success() {
        let mut streak = FailureStreak::default();
        let reported: Vec<bool> = [true, false, false, false, true, false, false]
            .into_iter()
            .map(|ok| streak.note(ok))
            .collect();
        assert_eq!(reported, [false, true, false, false, false, true, false]);
    }
}
