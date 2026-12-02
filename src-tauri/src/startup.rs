//! The start-up decision for the saved timer: restore it, split it at midnight, or flag it as interrupted.

use crate::day::Rollover;
use crate::oops::Oops;
use crate::store::{Store, Task};
use crate::timer::{restore_timer, SavedTimer, Timer};
use chrono::{DateTime, Local};

/// How long the app may be gone with a task tracked before start-up flags it as interrupted.
/// Android kills backgrounded apps all the time, so the limit there is three hours.
#[cfg(target_os = "android")]
const INTERRUPTED_AFTER_SECS: i64 = 3 * 3600;
#[cfg(not(target_os = "android"))]
const INTERRUPTED_AFTER_SECS: i64 = 3600;

/// True when a task was being tracked and the app has been gone for longer than `limit_secs`.
pub fn is_interrupted_tracking(
    saved: &SavedTimer,
    task_exists: bool,
    now: DateTime<Local>,
    limit_secs: i64,
) -> bool {
    if !task_exists || saved.paused || saved.is_break || saved.resume_task_id.is_some() {
        return false;
    }
    DateTime::parse_from_rfc3339(&saved.saved_at)
        .is_ok_and(|at| (now.fixed_offset() - at).num_seconds() > limit_secs)
}

/// What start-up decided about the saved timer.
pub struct Startup {
    /// The timer to run.
    pub timer: Option<Timer>,
    /// InterruptedTracking, if raised.
    pub oops: Option<Oops>,
    /// The midnight split, if one happened.
    pub rolled: Option<Rollover>,
    /// The store was changed and must be saved.
    pub changed: bool,
}

/// Decides what happens to the saved timer at start-up: restore it (split at midnight if needed)
/// or, when the app was gone for longer than the interrupted limit, leave it for the user to decide.
pub fn start_up(store: &mut Store, now: DateTime<Local>) -> Startup {
    start_up_within(store, now, INTERRUPTED_AFTER_SECS)
}

/// `start_up` with the interrupted limit as a parameter.
fn start_up_within(store: &mut Store, now: DateTime<Local>, limit_secs: i64) -> Startup {
    let interrupted = store.timer.as_ref().and_then(|t| {
        let task = store.task(&t.task_id)?;
        is_interrupted_tracking(t, true, now, limit_secs).then(|| (t.clone(), task.title.clone()))
    });
    if let Some((saved, title)) = interrupted {
        // Not restored: the user chooses whether the time away counts (see `resolve_interruption`).
        let at = DateTime::parse_from_rfc3339(&saved.saved_at).map(|t| t.with_timezone(&Local));
        let changed = at.is_ok_and(|at| store.freeze_day_at(at, now));
        let oops = Oops::InterruptedTracking {
            task_id: saved.task_id,
            title,
            stopped_at: saved.saved_at,
            elapsed_secs: saved.elapsed_secs,
        };
        return Startup {
            timer: None,
            oops: Some(oops),
            rolled: None,
            changed,
        };
    }
    // Tracking continues through the time the app was closed.
    let task_exists = store
        .timer
        .as_ref()
        .is_some_and(|t| store.tasks.iter().any(|k| k.id == t.task_id));
    let mut timer = restore_timer(store.timer.as_ref(), now, task_exists);
    decide_continues(store, &mut timer, now);
    // The app may have been closed over midnight: split the timer there.
    let rolled = timer.as_ref().and_then(|t| store.roll_over(t, now));
    if let Some(r) = &rolled {
        store.timer = Some(SavedTimer::capture(&r.timer, now));
        timer = Some(r.timer.clone());
    }
    let changed = rolled.is_some();
    Startup {
        timer,
        oops: None,
        rolled,
        changed,
    }
}

/// What the user's answer to an interrupted tracking did (see `resolve_interruption`).
pub struct Resolution {
    /// The restored timer (Some only when extended); the caller makes it the live timer.
    pub timer: Option<Timer>,
    /// The task credited with what was tracked up to the stop (when not extended).
    pub credited: Option<Task>,
    /// The midnight split, if the extended time away crossed midnight.
    pub rollover: Option<Rollover>,
}

/// Applies the user's answer to `Oops::InterruptedTracking` (the saved timer was not restored at
/// start-up, see `start_up`). `live_timer_is_none`: no timer has been started since.
/// - `extend` (and the saved timer is still the interrupted one, its task still there): the day is
///   unfrozen at `stopped_at`, the saved timer is restored with the time away on it and split at
///   midnight if needed.
/// - Otherwise the task is credited with `elapsed_secs` and the saved timer, if it is still the
///   interrupted one, is dropped.
///
/// The caller saves the store, emits the events and logs.
pub fn resolve_interruption(
    store: &mut Store,
    live_timer_is_none: bool,
    task_id: &str,
    stopped_at: &str,
    elapsed_secs: u64,
    extend: bool,
    now: DateTime<Local>,
) -> Resolution {
    let still_saved = live_timer_is_none && store.timer.as_ref().is_some_and(|t| t.task_id == task_id);
    let task_exists = store.task(task_id).is_some();
    if extend && still_saved && task_exists {
        store.unfreeze_day(Some(stopped_at), now);
        let mut restored = restore_timer(store.timer.as_ref(), now, true);
        decide_continues(store, &mut restored, now);
        let mut rollover = None;
        if let Some(r) = restored.as_ref().and_then(|t| store.roll_over(t, now)) {
            restored = Some(r.timer.clone());
            rollover = Some(r);
        }
        store.timer = restored.as_ref().map(|t| SavedTimer::capture(t, now));
        return Resolution {
            timer: restored,
            credited: None,
            rollover,
        };
    }
    // The task ends at the moment of the crash.
    let stopped = DateTime::parse_from_rfc3339(stopped_at).map_or(now, |t| t.with_timezone(&Local));
    let credited = store.credit_tracked(task_id, elapsed_secs, stopped);
    if still_saved {
        store.timer = None;
    }
    Resolution {
        timer: None,
        credited,
        rollover: None,
    }
}

/// A timer saved before `Timer::continues` was: whether it continues a stretch is decided now.
fn decide_continues(store: &Store, timer: &mut Option<Timer>, now: DateTime<Local>) {
    let unsaved = store.timer.as_ref().is_some_and(|s| s.continues.is_none());
    if let Some(t) = timer.as_mut().filter(|_| unsaved) {
        t.continues = crate::blocks::continues(store, t, now.fixed_offset());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(day: u32, h: u32, m: u32) -> DateTime<Local> {
        use chrono::TimeZone;
        Local.with_ymd_and_hms(2026, 3, day, h, m, 0).unwrap()
    }

    fn store_with(timer: Timer, saved: DateTime<Local>) -> (Store, String) {
        use crate::store::{NewTask, TaskStatus};
        let mut s = Store::default();
        let task = s.create_task(NewTask {
            title: "Write".into(),
            date: None,
            duration: 1.0,
            status: TaskStatus::Todo,
            tag_ids: vec![],
        });
        let timer = Timer {
            task_id: task.id.clone(),
            ..timer
        };
        s.timer = Some(SavedTimer::capture(&timer, saved));
        (s, task.id)
    }

    fn running_day(s: &mut Store, date: &str, started: DateTime<Local>) {
        s.day = Some(crate::day::DayTracker {
            date: date.into(),
            started_at: started.to_rfc3339(),
            frozen_since: None,
        });
    }

    #[test]
    fn no_saved_timer_starts_nothing() {
        let mut s = Store::default();
        let st = start_up(&mut s, at(10, 12, 0));
        assert!(st.timer.is_none() && st.oops.is_none() && st.rolled.is_none() && !st.changed);
    }

    #[test]
    fn a_recent_task_timer_is_restored_with_the_gap() {
        let (mut s, id) = store_with(Timer::new(String::new(), 3600, 300), at(10, 12, 0));
        let st = start_up(&mut s, at(10, 12, 10));
        let t = st.timer.unwrap();
        assert_eq!((t.task_id, t.elapsed_secs, t.is_break), (id, 900, false));
        assert!(st.oops.is_none() && !st.changed);
    }

    #[test]
    fn a_task_timer_gone_over_an_hour_is_interrupted_and_freezes_the_day() {
        let (mut s, id) = store_with(Timer::new(String::new(), 3600, 300), at(10, 12, 0));
        running_day(&mut s, "2026-03-10", at(10, 8, 0));
        let st = start_up(&mut s, at(10, 14, 0));
        assert!(st.timer.is_none() && st.rolled.is_none() && st.changed);
        let Some(Oops::InterruptedTracking {
            task_id,
            stopped_at,
            elapsed_secs,
            ..
        }) = st.oops
        else {
            panic!("no oops")
        };
        assert_eq!((task_id, elapsed_secs), (id, 300));
        assert_eq!(stopped_at, at(10, 12, 0).to_rfc3339());
        assert_eq!(
            s.day("2026-03-10").unwrap().frozen_since,
            Some(at(10, 12, 0).to_rfc3339())
        );
    }

    #[test]
    fn a_break_gone_for_hours_is_restored_as_a_break() {
        let (mut s, id) = store_with(Timer::new_break(String::new(), Some("p".into())), at(10, 12, 0));
        let st = start_up(&mut s, at(10, 14, 0));
        let t = st.timer.unwrap();
        assert_eq!((t.task_id, t.elapsed_secs, t.is_break), (id, 7200, true));
        assert!(st.oops.is_none());
    }

    #[test]
    fn a_task_timer_restored_after_midnight_is_split() {
        let (mut s, id) = store_with(Timer::new(String::new(), 3600, 600), at(9, 23, 50));
        running_day(&mut s, "2026-03-09", at(9, 8, 0));
        let st = start_up(&mut s, at(10, 0, 20));
        let r = st.rolled.expect("no rollover");
        let t = st.timer.unwrap();
        assert!(st.oops.is_none() && st.changed);
        assert_ne!(t.task_id, id);
        assert_eq!(t.task_id, r.created.id);
        assert_eq!(s.timer.unwrap().task_id, t.task_id);
    }

    #[test]
    fn a_saved_timer_whose_task_is_gone_is_dropped() {
        let (mut s, _) = store_with(Timer::new(String::new(), 3600, 300), at(10, 10, 0));
        s.tasks.clear();
        let st = start_up(&mut s, at(10, 14, 0));
        assert!(st.timer.is_none() && st.oops.is_none());
    }

    /// An interrupted tracking as `start_up` leaves it: a 5 minute timer saved at `saved`, the day
    /// frozen there; returns the oops' fields.
    fn interrupted_at(saved: DateTime<Local>, now: DateTime<Local>, date: &str) -> (Store, String, String) {
        let (mut s, id) = store_with(Timer::new(String::new(), 3600, 300), saved);
        running_day(&mut s, date, saved - chrono::Duration::hours(4));
        let st = start_up(&mut s, now);
        assert!(st.timer.is_none() && st.oops.is_some());
        (s, id, saved.to_rfc3339())
    }

    #[test]
    fn extending_restores_the_timer_with_the_time_away_and_unfreezes_the_day() {
        let (mut s, id, stopped) = interrupted_at(at(10, 12, 0), at(10, 14, 0), "2026-03-10");
        let r = resolve_interruption(&mut s, true, &id, &stopped, 300, true, at(10, 14, 0));
        let t = r.timer.unwrap();
        assert_eq!((t.task_id.as_str(), t.elapsed_secs), (id.as_str(), 300 + 7200));
        assert!(r.credited.is_none() && r.rollover.is_none());
        let d = s.day("2026-03-10").unwrap();
        assert_eq!(d.frozen_since, None);
        assert_eq!(s.timer.as_ref().unwrap().task_id, id);
    }

    #[test]
    fn extending_across_midnight_splits_the_task() {
        let (mut s, id, stopped) = interrupted_at(at(9, 23, 0), at(10, 0, 30), "2026-03-09");
        let r = resolve_interruption(&mut s, true, &id, &stopped, 300, true, at(10, 0, 30));
        let roll = r.rollover.expect("no rollover");
        let t = r.timer.unwrap();
        assert_eq!(t.task_id, roll.created.id);
        assert_ne!(t.task_id, id);
        assert_eq!(roll.old.unwrap().id, id);
        assert_eq!(s.timer.as_ref().unwrap().task_id, t.task_id);
        assert_eq!(s.day("2026-03-10").unwrap().started_at, at(10, 0, 0).to_rfc3339());
    }

    #[test]
    fn ending_credits_what_was_tracked_and_drops_the_saved_timer() {
        let (mut s, id, stopped) = interrupted_at(at(10, 12, 0), at(10, 14, 0), "2026-03-10");
        let r = resolve_interruption(&mut s, true, &id, &stopped, 300, false, at(10, 14, 0));
        assert!(r.timer.is_none() && r.rollover.is_none());
        let task = r.credited.unwrap();
        assert_eq!((task.id, task.tracked_secs, task.tracked), (id, 300, true));
        assert!(s.timer.is_none());
        // the day stays frozen at the stop time
        assert_eq!(
            s.day("2026-03-10").unwrap().frozen_since,
            Some(at(10, 12, 0).to_rfc3339())
        );
    }

    #[test]
    fn a_task_deleted_meanwhile_is_not_restored_or_credited() {
        let (mut s, id, stopped) = interrupted_at(at(10, 12, 0), at(10, 14, 0), "2026-03-10");
        s.tasks.clear();
        let r = resolve_interruption(&mut s, true, &id, &stopped, 300, true, at(10, 14, 0));
        assert!(r.timer.is_none() && r.credited.is_none() && r.rollover.is_none());
        assert!(s.timer.is_none());
    }

    #[test]
    fn a_saved_timer_already_replaced_is_left_alone() {
        let (mut s, id, stopped) = interrupted_at(at(10, 12, 0), at(10, 14, 0), "2026-03-10");
        // a task was started meanwhile: a live timer exists and the saved one is that timer
        let other = Timer::new("other".into(), 900, 0);
        s.timer = Some(SavedTimer::capture(&other, at(10, 14, 1)));
        for extend in [true, false] {
            let r = resolve_interruption(&mut s, false, &id, &stopped, 300, extend, at(10, 14, 2));
            assert!(r.timer.is_none() && r.rollover.is_none());
            assert_eq!(r.credited.unwrap().tracked_secs, 300);
            assert_eq!(s.timer.as_ref().unwrap().task_id, "other");
        }
    }

    use crate::test_util::span;

    #[test]
    fn ending_an_interruption_ends_the_stretch_at_the_time_of_the_crash() {
        let (mut s, id, stopped) = interrupted_at(at(10, 12, 0), at(10, 14, 0), "2026-03-10");
        let r = resolve_interruption(&mut s, true, &id, &stopped, 300, false, at(10, 14, 0));
        assert_eq!(
            r.credited.unwrap().stretches,
            [span(at(10, 11, 55), at(10, 12, 0))]
        );
        s.assert_stretches_disjoint();
    }

    #[test]
    fn a_stretch_crossing_midnight_at_start_up_ends_at_midnight_and_the_copy_starts_there() {
        let (mut s, id) = store_with(Timer::new(String::new(), 3600, 600), at(9, 23, 50));
        running_day(&mut s, "2026-03-09", at(9, 8, 0));
        let st = start_up(&mut s, at(10, 0, 20));
        let r = st.rolled.expect("no rollover");
        // 600 s + 30 min closed = 2400 s elapsed, 20 min of it after midnight
        assert_eq!(r.old.unwrap().stretches, [span(at(9, 23, 40), at(10, 0, 0))]);
        assert_eq!(r.timer.elapsed_secs, 1200);
        s.credit_tracked(&r.created.id, 1200 + 300, at(10, 0, 25));
        let copy = s.tasks.iter().find(|t| t.id == r.created.id).unwrap();
        assert_eq!(copy.stretches, [span(at(10, 0, 0), at(10, 0, 25))]);
        assert_ne!(copy.id, id);
        s.assert_stretches_disjoint();
    }

    #[test]
    fn extending_across_midnight_gives_the_copy_a_stretch_from_midnight() {
        let (mut s, id, stopped) = interrupted_at(at(9, 23, 0), at(10, 0, 30), "2026-03-09");
        let r = resolve_interruption(&mut s, true, &id, &stopped, 300, true, at(10, 0, 30));
        let roll = r.rollover.unwrap();
        // 300 s + 90 min away = 5700 s; 30 min after midnight, 65 min before
        assert_eq!(roll.old.unwrap().stretches, [span(at(9, 22, 55), at(10, 0, 0))]);
        assert_eq!(roll.timer.elapsed_secs, 1800);
    }

    /// Whether a saved task timer, away for `gap_mins`, counts as interrupted under `limit_secs`.
    fn gap_case(brk: bool, exists: bool, gap_mins: i64, limit_secs: i64) -> bool {
        use chrono::TimeZone;
        let t0 = Local.timestamp_opt(1_800_000_000, 0).unwrap();
        let timer = if brk {
            Timer::new_break("u".into(), Some("p".into()))
        } else {
            Timer::new("t".into(), 900, 5)
        };
        let saved = SavedTimer::capture(&timer, t0);
        is_interrupted_tracking(
            &saved,
            exists,
            t0 + chrono::Duration::minutes(gap_mins),
            limit_secs,
        )
    }

    #[test]
    fn interrupted_only_after_more_than_an_hour() {
        assert!(!gap_case(false, true, 59, 3600));
        assert!(!gap_case(false, true, 60, 3600));
        assert!(gap_case(false, true, 61, 3600));
    }

    #[test]
    fn interrupted_only_after_more_than_three_hours_on_android() {
        assert!(!gap_case(false, true, 2 * 60 + 59, 3 * 3600));
        assert!(gap_case(false, true, 3 * 60 + 1, 3 * 3600));
    }

    #[test]
    fn a_break_or_a_missing_task_is_never_interrupted() {
        assert!(!gap_case(true, true, 180, 3600));
        assert!(!gap_case(false, false, 180, 3600));
    }
}
