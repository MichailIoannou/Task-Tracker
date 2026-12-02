//! The tick thread: advances the running timer once a second, tells the windows (`timer-tick`,
//! `timer-elapsed`), splits tracking at midnight and saves a heartbeat of the timer every minute.

use crate::{changes, clock, commands, popup, timer, tracking};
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
                let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(timer) = guard.as_mut() {
                    timer.advance(before);
                }
            }
            secs_now = after;
            let _ = tracking::roll_over_if_new_day(&app);
        }
        let state = app.state::<tracking::TimerState>();
        let Ok(mut guard) = state.0.lock() else {
            continue;
        };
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
            if let Ok(mut store) = app_state.store.lock() {
                store.timer = Some(saved);
                let _ = store.save(&app_state.path);
            };
        }
        if elapsed {
            popup::reset_override();
            let _ = app.emit("timer-elapsed", &*guard);
            changes::notify_current(&app, &guard);
        }
    });
}
