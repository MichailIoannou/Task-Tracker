use super::*;
use crate::test_util::{at, new_task, span};

#[test]
fn minute_floor() {
    assert_eq!(floor_minute(at(10, 8, 2, 30)), at(10, 8, 2, 0));
    assert_eq!(floor_minute(at(10, 8, 25, 0)), at(10, 8, 25, 0));
    assert_eq!(floor_minute(at(10, 8, 59, 59)), at(10, 8, 59, 0));
}

#[test]
fn the_day_starts_on_the_minute_and_the_first_task_starts_from_zero() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 23, 40));
    let d = s.day("2026-03-10").unwrap();
    assert_eq!(d.started_at, at(10, 8, 23, 0).to_rfc3339());
    assert!(s.tasks.is_empty());
    let a = s.create_task(new_task(TaskStatus::Todo)); // planned 1:30
    let start = s.begin_timing(&a.id, 0, 0, "2026-03-10").unwrap();
    assert_eq!((start.planned_secs, start.elapsed_secs), (5400, 0));
    assert!(start.task.is_none()); // nothing changes on the task
    assert_eq!(s.tasks[0].duration, 1.5);
}

#[test]
fn day_start_break_does_not_pause_the_clock() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 2, 0));
    let d = s.day("2026-03-10").unwrap().clone();
    assert_eq!(d.started_at, at(10, 8, 2, 0).to_rfc3339());

    s.start_day(at(10, 8, 5, 0)); // already running: no-op
    assert_eq!(s.day("2026-03-10"), Some(&d));

    let b = s.start_break(None, at(10, 10, 0, 0));
    assert!(s.day("2026-03-10").unwrap().frozen_since.is_none());
    s.end_break(&b.brk.id, 20 * 60, false, at(10, 12, 0, 0));
    let d = s.day("2026-03-10").unwrap();
    // The clock ran through the break, nothing was taken out of it.
    assert_eq!(d.frozen_since, None);
    assert_eq!(d.started_at, at(10, 8, 2, 0).to_rfc3339());
}

#[test]
fn start_day_reports_whether_it_changed() {
    let mut s = Store::default();
    assert!(s.start_day(at(10, 8, 0, 0))); // new
    assert!(!s.start_day(at(10, 8, 5, 0))); // already running
    s.day.as_mut().unwrap().frozen_since = Some(at(10, 9, 0, 0).to_rfc3339());
    assert!(s.start_day(at(10, 9, 5, 0))); // frozen
    assert!(!s.start_day(at(10, 9, 6, 0)));
    assert!(s.start_day(at(11, 8, 0, 0))); // yesterday's tracker is replaced
}

#[test]
fn a_stopped_day_continues_without_the_time_between() {
    let mut s = Store::default();
    assert!(!s.stop_day(at(10, 8, 0, 0))); // no day yet
    s.start_day(at(10, 8, 0, 0));
    assert!(s.day_running("2026-03-10"));
    assert!(s.stop_day(at(10, 12, 0, 0)));
    assert!(!s.stop_day(at(10, 12, 5, 0))); // already stopped
    assert!(!s.day_running("2026-03-10"));
    assert!(!s.day_running("2026-03-11"));
    assert!(s.start_day(at(10, 13, 0, 0)));
    let d = s.day("2026-03-10").unwrap();
    assert!(s.day_running("2026-03-10"));
    assert_eq!(d.started_at, at(10, 8, 0, 0).to_rfc3339());
}

#[test]
fn old_day_is_ignored_and_replaced() {
    let mut s = Store::default();
    s.start_day(at(9, 8, 0, 0));
    assert!(s.day("2026-03-10").is_none());
    s.start_break(None, at(10, 9, 0, 0)); // yesterday's tracker is untouched
    assert!(s.day.as_ref().unwrap().frozen_since.is_none());
    s.start_day(at(10, 9, 7, 0));
    let d = s.day("2026-03-10").unwrap();
    assert_eq!(d.started_at, at(10, 9, 7, 0).to_rfc3339());
}

#[test]
fn credit_rounds_to_nearest_minute_and_marks_tracked() {
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::InProgress));
    assert!(!t.tracked);
    assert_eq!(
        s.credit_tracked(&t.id, 35 * 60 + 29, at(10, 12, 0, 0))
            .unwrap()
            .duration,
        2100.0 / 3600.0
    );
    assert_eq!(
        s.credit_tracked(&t.id, 29, at(10, 12, 0, 0)).unwrap().duration,
        0.0
    );
    let credited = s.credit_tracked(&t.id, 39 * 60 + 30, at(10, 12, 0, 0)).unwrap();
    assert_eq!((credited.duration, credited.tracked), (2400.0 / 3600.0, true));
    assert!(s.credit_tracked("nope", 60, at(10, 12, 0, 0)).is_none());
}

#[test]
fn begin_timing_a_never_tracked_task_uses_plan_and_backdate() {
    const TODAY: &str = "2026-03-10";
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo)); // 1.5 h
    let start = s.begin_timing(&t.id, 120, 0, TODAY).unwrap();
    assert_eq!((start.planned_secs, start.elapsed_secs), (5400, 120));
    assert!(start.task.is_none());
    assert_eq!(s.tasks[0].duration, 1.5);

    let empty = s.create_task(NewTask {
        duration: 0.0,
        ..new_task(TaskStatus::Todo)
    });
    assert_eq!(
        s.begin_timing(&empty.id, 0, 0, TODAY).unwrap().planned_secs,
        25 * 60
    );
    assert!(s.begin_timing("nope", 0, 0, TODAY).is_err());
}

#[test]
fn begin_timing_dates_an_undated_task_only() {
    let mut s = Store::default();
    let undated = s.create_task(NewTask {
        date: None,
        ..new_task(TaskStatus::Todo)
    });
    let start = s.begin_timing(&undated.id, 0, 0, "2026-03-10").unwrap();
    assert_eq!(start.task.unwrap().date.as_deref(), Some("2026-03-10"));
    assert_eq!(s.tasks[0].date.as_deref(), Some("2026-03-10"));

    let dated = s.create_task(new_task(TaskStatus::Todo));
    s.begin_timing(&dated.id, 0, 0, "2026-03-10").unwrap();
    assert_eq!(s.tasks[1].date.as_deref(), Some("2026-01-02"));
}

#[test]
fn begin_timing_tracked_continues_with_fifteen_more_minutes() {
    const TODAY: &str = "2026-03-10";
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&t.id, 15 * 60, at(10, 12, 0, 0));
    let start = s.begin_timing(&t.id, 0, 0, TODAY).unwrap();
    assert_eq!((start.planned_secs, start.elapsed_secs), (30 * 60, 15 * 60));
    assert_eq!(start.task.unwrap().duration, 0.5);
    assert_eq!(s.tasks[0].duration, 0.5);
}

/// Runs `id`'s timer for `secs`, then pauses it the way switching away does.
fn track(s: &mut Store, id: &str, secs: u64) {
    let start = s.begin_timing(id, 0, 0, "2026-03-10").unwrap();
    s.credit_tracked(id, start.elapsed_secs + secs, at(10, 12, 0, 0));
}

#[test]
fn alternating_two_tasks_every_five_minutes_keeps_every_second() {
    let mut s = Store::default();
    let a = s.create_task(new_task(TaskStatus::InProgress));
    let b = s.create_task(new_task(TaskStatus::InProgress));
    for _ in 0..3 {
        track(&mut s, &a.id, 300);
        track(&mut s, &b.id, 300);
    }
    for t in &s.tasks {
        assert_eq!((t.tracked_secs, t.duration), (900, 0.25));
    }
}

#[test]
fn resuming_continues_from_the_exact_time() {
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&t.id, 14 * 60, at(10, 12, 0, 0));
    let start = s.begin_timing(&t.id, 0, 0, "2026-03-10").unwrap();
    // Planned 15 minutes past the rounded 0:14; the timer starts at the exact 14:00.
    assert_eq!((start.planned_secs, start.elapsed_secs), (29 * 60, 14 * 60));
    assert_eq!(s.tasks[0].tracked_secs, 14 * 60);
}

/// Ends a break by starting `id`, as the tracking commands do: a short break goes to the task,
/// which then runs for `secs` more and is paused.
fn end_break_into(s: &mut Store, brk: &Task, break_secs: u64, id: &str, secs: u64) {
    s.end_break(&brk.id, break_secs, true, at(10, 12, 0, 0));
    let start = s
        .begin_timing(id, 0, short_break_secs(break_secs), "2026-03-10")
        .unwrap();
    s.credit_tracked(id, start.elapsed_secs + secs, at(10, 12, 0, 0));
}

#[test]
fn a_days_tasks_and_breaks_add_up_to_the_elapsed_time() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 0, 0));
    let a = s.create_task(new_task(TaskStatus::InProgress));
    let b = s.create_task(new_task(TaskStatus::InProgress));
    let day = 3600 + 450; // the day ends at 9:07:30
                          // a runs 13:20, b 2:10, a break of 20:07 goes to a task, one of 3:00
                          // ends with no task, a runs on to the end of the day.
    let start = s.begin_timing(&a.id, 0, 0, "2026-03-10").unwrap();
    s.credit_tracked(&a.id, start.elapsed_secs + 800, at(10, 12, 0, 0));
    track(&mut s, &b.id, 130);
    let brk = s.start_break(None, at(10, 8, 15, 30)).brk;
    end_break_into(&mut s, &brk, 20 * 60 + 7, &a.id, 600);
    let brk = s.start_break(None, at(10, 8, 40, 0)).brk;
    s.end_break(&brk.id, 180, false, at(10, 12, 0, 0));
    let spent: u64 = s.tasks.iter().filter(|t| t.tracked).map(|t| t.tracked_secs).sum();
    track(&mut s, &b.id, day - spent);
    let secs: u64 = s.tasks.iter().filter(|t| t.tracked).map(|t| t.tracked_secs).sum();
    assert_eq!(secs, day);
    assert_eq!(round_minute_secs(secs), 4080);
}

#[test]
fn roll_over_splits_the_exact_seconds() {
    let mut s = Store::default();
    let mut t = tracked_since(&mut s, 3600);
    t.elapsed_secs = 40 * 60 + 7;
    let r = s.roll_over(&t, at(11, 0, 10, 0)).unwrap();
    let old = r.old.unwrap();
    assert_eq!((old.tracked_secs, old.duration), (30 * 60 + 7, 0.5));
    assert_eq!((r.created.tracked, r.created.tracked_secs), (false, 0));
}

fn running_break(s: &mut Store) -> (Task, BreakStart) {
    s.start_day(at(10, 8, 0, 0));
    let work = s.create_task(new_task(TaskStatus::InProgress));
    let b = s.start_break(Some((&work.id, 14 * 60)), at(10, 9, 0, 0));
    (work, b)
}

#[test]
fn break_start_credits_and_creates_a_break_task_without_pausing_the_day() {
    let mut s = Store::default();
    let (work, b) = running_break(&mut s);
    assert_eq!(b.credited.unwrap().duration, 840.0 / 3600.0);
    assert_eq!(
        s.tasks.iter().find(|t| t.id == work.id).unwrap().duration,
        840.0 / 3600.0
    );
    assert_eq!(
        (b.brk.title.as_str(), b.brk.status, b.brk.duration),
        ("Break", TaskStatus::InProgress, 0.0)
    );
    assert_eq!(b.brk.tag_ids, [s.tags[0].id.clone()]);
    assert_eq!((s.tags[0].name.as_str(), s.tags[0].track), ("Break", false));
    assert!(s.is_break(&b.brk));
    let d = s.day("2026-03-10").unwrap();
    assert_eq!(d.frozen_since, None);
}

#[test]
fn a_break_ending_on_a_task_keeps_all_its_time_when_it_is_long() {
    let mut s = Store::default();
    let (_, b) = running_break(&mut s);
    // 8:00 is not short, so it stays whole (nothing moves to the next task)
    assert_eq!(short_break_secs(8 * 60), 0);
    let BreakEnd::Done(task) = s.end_break(&b.brk.id, 20 * 60 + 7, true, at(10, 12, 0, 0)) else {
        panic!("expected a Done task");
    };
    assert_eq!((task.duration, task.tracked_secs), (1200.0 / 3600.0, 20 * 60 + 7));
    assert_eq!(task.status, TaskStatus::Done);
    assert!(task.completed_at.is_some());
    let d = s.day("2026-03-10").unwrap();
    assert_eq!(d.frozen_since, None);
    // resuming the day afterwards records no second break
    assert!(!s.start_day(at(10, 9, 21, 0)));
    assert_eq!(s.tasks.iter().filter(|t| t.title == "Break").count(), 1);
}

#[test]
fn a_short_break_hands_its_exact_time_to_the_task_and_is_removed() {
    let mut s = Store::default();
    let (_, b) = running_break(&mut s);
    // 7:29 is short (from 7:30 a break is kept)
    assert_eq!(
        (short_break_secs(7 * 60 + 29), short_break_secs(7 * 60 + 30)),
        (449, 0)
    );
    let ended = s.end_break(&b.brk.id, 7 * 60 + 29, true, at(10, 12, 0, 0));
    assert!(matches!(ended, BreakEnd::Removed));
    assert!(s.tasks.iter().all(|t| t.id != b.brk.id));

    // the next task starts with those exact seconds, planned time grown by the same
    let next = s.create_task(NewTask {
        duration: 0.5,
        ..new_task(TaskStatus::Todo)
    });
    let start = s
        .begin_timing(&next.id, 0, short_break_secs(7 * 60 + 29), "2026-03-10")
        .unwrap();
    assert_eq!((start.elapsed_secs, start.planned_secs), (449, 1800 + 449));
}

#[test]
fn a_break_ending_with_no_task_keeps_its_exact_time() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 0, 0));
    let b = s.start_break(None, at(10, 9, 0, 0));
    assert!(b.credited.is_none());
    assert_eq!(b.brk.status, TaskStatus::InProgress);
    assert_eq!(s.day("2026-03-10").unwrap().frozen_since, None);
    let BreakEnd::Done(task) = s.end_break(&b.brk.id, 20 * 60 + 7, false, at(10, 12, 0, 0)) else {
        panic!("expected a Done task");
    };
    assert_eq!((task.duration, task.tracked_secs), (1200.0 / 3600.0, 20 * 60 + 7));

    // Even a minute is kept; only no time at all removes the task.
    let b = s.start_break(None, at(10, 10, 0, 0));
    let BreakEnd::Done(short) = s.end_break(&b.brk.id, 60, false, at(10, 12, 0, 0)) else {
        panic!("expected a Done task");
    };
    assert_eq!((short.duration, short.tracked_secs), (60.0 / 3600.0, 60));
    let b = s.start_break(None, at(10, 11, 0, 0));
    assert!(matches!(
        s.end_break(&b.brk.id, 0, false, at(10, 12, 0, 0)),
        BreakEnd::Removed
    ));
    assert!(matches!(
        s.end_break(&b.brk.id, 0, false, at(10, 12, 0, 0)),
        BreakEnd::Gone
    ));
}

#[test]
fn the_rest_of_a_break_starts_the_task_ahead() {
    const TODAY: &str = "2026-03-10";
    let mut s = Store::default();
    // A task planned 0:30 after a 20-minute break: 5:00 elapsed of 35:00, the plan shown as such.
    let planned = s.create_task(NewTask {
        duration: 0.5,
        ..new_task(TaskStatus::Todo)
    });
    let start = s.begin_timing(&planned.id, 0, 300, TODAY).unwrap();
    assert_eq!((start.planned_secs, start.elapsed_secs), (35 * 60, 5 * 60));
    assert_eq!(s.tasks[0].duration, 35.0 / 60.0);
    // A tracked task at 12:00 (duration 0:12) continues at 17:00, planned 15:00 past it plus 5:00.
    let t = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&t.id, 12 * 60, at(10, 12, 0, 0));
    let start = s.begin_timing(&t.id, 0, 300, TODAY).unwrap();
    assert_eq!((start.planned_secs, start.elapsed_secs), (32 * 60, 17 * 60));
    assert_eq!(s.tasks[1].duration, 32.0 / 60.0);
    assert_eq!(s.tasks[1].tracked_secs, 12 * 60); // the timer's total is credited on pause
}

#[test]
fn deleting_a_task_keeps_its_tracked_time_as_a_break() {
    let mut s = Store::default();
    let planned = s.create_task(new_task(TaskStatus::Todo));
    let a = s.create_task(NewTask {
        date: None,
        ..new_task(TaskStatus::Done)
    });
    let c = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&a.id, 14 * 60 + 5, at(10, 12, 0, 0));
    // never tracked: nothing left
    assert!(s.delete_task_keeping_time(&planned.id, true).unwrap().is_none());
    // tracked: a break in its place, Done, tagged Break, with the exact time
    let kept = s.delete_task_keeping_time(&a.id, true).unwrap().unwrap();
    assert_eq!(s.tasks.len(), 2);
    assert_eq!(s.tasks[0].id, kept.id);
    assert_eq!((kept.title.as_str(), kept.status), ("Break", TaskStatus::Done));
    assert_eq!((kept.tracked_secs, kept.duration), (14 * 60 + 5, 840.0 / 3600.0));
    assert_eq!(kept.tag_ids, [s.tags[0].id.clone()]);
    assert!(kept.date.is_some()); // the undated task's time lands on today
                                  // deleting the break really drops its time
    assert!(s.delete_task_keeping_time(&kept.id, true).unwrap().is_none());
    assert_eq!(s.tasks.len(), 1);
    // the live break took the time over: nothing else is left
    s.credit_tracked(&c.id, 900, at(10, 12, 0, 0));
    assert!(s.delete_task_keeping_time(&c.id, false).unwrap().is_none());
    assert!(s.tasks.is_empty());
    assert!(s.delete_task_keeping_time("nope", true).is_err());
}

#[test]
fn resuming_a_frozen_day_adds_the_frozen_time_and_creates_no_task() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 0, 0));
    s.day.as_mut().unwrap().frozen_since = Some(at(10, 9, 0, 0).to_rfc3339());
    assert!(s.start_day(at(10, 10, 0, 0)));
    assert_eq!(s.day("2026-03-10").unwrap().frozen_since, None);
    assert!(s.tasks.is_empty());
}

#[test]
fn old_data_with_paused_field_names_loads_into_the_frozen_fields() {
    let json = r#"{"date":"2026-03-10","startedAt":"x","pausedSecs":42,"pausedSince":"z"}"#;
    let d: DayTracker = serde_json::from_str(json).unwrap();
    assert_eq!(d.frozen_since.as_deref(), Some("z"));
}

#[test]
fn old_data_with_an_idle_since_field_loads() {
    let json = r#"{"date":"2026-03-10","startedAt":"x","pausedSecs":0,"pausedSince":null,"idleSince":"y"}"#;
    let d: DayTracker = serde_json::from_str(json).unwrap();
    assert_eq!(d.frozen_since, None);
}

fn tracked_since(s: &mut Store, planned: u64) -> Timer {
    let task = s.create_task(NewTask {
        title: "Work".into(),
        date: Some("2026-03-10".into()),
        duration: planned as f64 / 3600.0,
        status: TaskStatus::InProgress,
        tag_ids: vec!["tag".into()],
    });
    s.start_day(at(10, 8, 0, 0));
    Timer::new(task.id, planned, 0)
}

#[test]
fn roll_over_splits_the_timer_at_midnight() {
    let mut s = Store::default();
    let mut t = tracked_since(&mut s, 3600);
    t.elapsed_secs = 40 * 60; // tracked from 23:20, now 00:00 + 10 min
    let r = s.roll_over(&t, at(11, 0, 10, 0)).unwrap();
    // 30 min before midnight.
    assert_eq!(r.old.unwrap().duration, 0.5);
    assert_eq!(
        (r.created.title.as_str(), r.created.date.as_deref()),
        ("Work", Some("2026-03-11"))
    );
    assert_eq!(
        (r.created.status, r.created.tracked, r.created.tag_ids.len()),
        (TaskStatus::InProgress, false, 1)
    );
    // 60 - 30 min remaining.
    assert_eq!(r.created.duration, 0.5);
    assert_eq!(
        (
            r.timer.planned_secs,
            r.timer.elapsed_secs,
            r.timer.task_id.as_str()
        ),
        (1800, 600, r.created.id.as_str())
    );
    let d = s.day("2026-03-11").unwrap();
    assert_eq!(d.started_at, at(11, 0, 0, 0).to_rfc3339());
    assert_eq!(s.tasks.len(), 2);
}

#[test]
fn roll_over_gives_at_least_a_quarter_hour_and_covers_the_new_time() {
    let mut s = Store::default();
    let mut t = tracked_since(&mut s, 1800);
    t.elapsed_secs = 3600 + 600; // already over its time
    let r = s.roll_over(&t, at(11, 0, 10, 0)).unwrap();
    assert_eq!(r.timer.planned_secs, 900);
    let mut s = Store::default();
    let mut t = tracked_since(&mut s, 1800);
    t.elapsed_secs = 1500;
    t.planned_secs = 1800;
    let r = s.roll_over(&t, at(11, 0, 20, 0)).unwrap(); // 5 min before, 20 after
    assert_eq!(r.timer.planned_secs, 1500);
}

#[test]
fn roll_over_needs_a_timer_and_an_old_day() {
    let mut s = Store::default();
    let t = tracked_since(&mut s, 900);
    assert!(s.roll_over(&t, at(10, 12, 0, 0)).is_none());
    s.day = None;
    assert!(s.roll_over(&t, at(11, 0, 1, 0)).is_none());
    let mut s = Store::default();
    let mut t = tracked_since(&mut s, 900);
    t.task_id = "gone".into();
    assert!(s.roll_over(&t, at(11, 0, 1, 0)).is_none());
    assert_eq!(s.tasks.len(), 1);
}

#[test]
fn roll_over_after_a_restart_the_next_day() {
    let mut s = Store::default();
    let mut t = tracked_since(&mut s, 7200);
    t.elapsed_secs = 3 * 3600 + 1800 + 4 * 3600; // closed for hours: 7.5 h elapsed, 4 h after midnight
    let r = s.roll_over(&t, at(11, 4, 0, 0)).unwrap();
    assert_eq!(r.old.unwrap().duration, 3.5);
    assert_eq!((r.timer.planned_secs, r.timer.elapsed_secs), (4 * 3600, 4 * 3600));
}

#[test]
fn roll_over_continues_a_break() {
    let mut s = Store::default();
    let mut t = tracked_since(&mut s, 900);
    let brk = s.start_break(Some((&t.task_id, 100)), at(10, 23, 50, 0)).brk;
    t = Timer::new_break(brk.id.clone(), Some(t.task_id.clone()));
    t.elapsed_secs = 20 * 60;
    let r = s.roll_over(&t, at(11, 0, 10, 0)).unwrap();
    assert_eq!(r.old.unwrap().status, TaskStatus::Done);
    assert_eq!(
        (r.timer.resume_task_id.is_some(), r.timer.elapsed_secs),
        (true, 600)
    );
    assert!(s.day("2026-03-11").unwrap().frozen_since.is_none());
}

#[test]
fn ending_a_break_leaves_the_day_clock_alone() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 0, 0));
    let b = s.start_break(None, at(10, 8, 0, 0));
    s.stop_day(at(10, 9, 0, 0));
    // an old file's break on a halted day: ending the break does not resume the day
    s.end_break(&b.brk.id, 600, false, at(10, 12, 0, 0));
    assert_eq!(
        s.day("2026-03-10").unwrap().frozen_since,
        Some(at(10, 9, 0, 0).to_rfc3339())
    );
}

#[test]
fn stopping_the_day_during_a_break_leaves_it_stopped_in_either_order() {
    for stop_first in [true, false] {
        let mut s = Store::default();
        s.start_day(at(10, 8, 0, 0));
        let b = s.start_break(None, at(10, 8, 0, 0));
        if stop_first {
            assert!(s.stop_day(at(10, 9, 0, 0)));
            s.end_break(&b.brk.id, 600, false, at(10, 12, 0, 0));
        } else {
            s.end_break(&b.brk.id, 600, false, at(10, 12, 0, 0));
            assert!(s.stop_day(at(10, 9, 0, 0)));
        }
        assert!(!s.day_running("2026-03-10"));
        assert_eq!(
            s.day("2026-03-10").unwrap().frozen_since,
            Some(at(10, 9, 0, 0).to_rfc3339())
        );
    }
}

#[test]
fn resuming_a_break_task_makes_it_in_progress_and_dates_it() {
    let mut s = Store::default();
    let (_, b) = running_break(&mut s);
    let BreakEnd::Done(done) = s.end_break(&b.brk.id, 20 * 60, false, at(10, 12, 0, 0)) else {
        panic!("kept");
    };
    s.tasks.iter_mut().find(|t| t.id == done.id).unwrap().date = None;
    let back = s.resume_break_task(&done.id, "2026-03-10").unwrap();
    assert_eq!(
        (
            back.status,
            back.date.as_deref(),
            back.tracked_secs,
            back.completed_at
        ),
        (TaskStatus::InProgress, Some("2026-03-10"), 20 * 60, None)
    );
    assert!(s.resume_break_task("nope", "2026-03-10").is_err());
}

// ---- stretches ----

fn stretches_of(s: &Store, id: &str) -> Vec<Stretch> {
    s.tasks.iter().find(|t| t.id == id).unwrap().stretches.clone()
}

#[test]
fn crediting_records_a_stretch_and_the_next_one_joins_it_when_it_starts_where_it_ended() {
    let mut s = Store::default();
    let a = s.create_task(new_task(TaskStatus::Todo));
    // switch away at 9:10 after 10 minutes
    s.credit_tracked(&a.id, 600, at(10, 9, 10, 0));
    assert_eq!(stretches_of(&s, &a.id), [span(at(10, 9, 0, 0), at(10, 9, 10, 0))]);
    // later work (break 9:10-9:40 in between), resumed: 5 more minutes ending 9:45
    s.credit_tracked(&a.id, 900, at(10, 9, 45, 0));
    assert_eq!(
        stretches_of(&s, &a.id),
        [
            span(at(10, 9, 0, 0), at(10, 9, 10, 0)),
            span(at(10, 9, 40, 0), at(10, 9, 45, 0))
        ]
    );
    // an immediate pause / resume: the next one starts within a second of where the last ended and
    // joins it (the second too many is trimmed so the sum never exceeds the total)
    s.credit_tracked(&a.id, 1200, at(10, 9, 50, 1));
    assert_eq!(stretches_of(&s, &a.id).len(), 2);
    assert_eq!(
        stretches_of(&s, &a.id)[1],
        span(at(10, 9, 40, 0), at(10, 9, 50, 0))
    );
    // the total is unchanged: no time, no stretch
    s.credit_tracked(&a.id, 1200, at(10, 9, 55, 0));
    assert_eq!(stretches_of(&s, &a.id).len(), 2);
    assert_eq!(s.tasks[0].tracked_secs, 1200);
    s.assert_stretches_disjoint();
}

#[test]
fn a_session_a_few_seconds_after_the_last_stretch_continues_it_and_the_gap_counts() {
    let mut s = Store::default();
    let a = s.create_task(new_task(TaskStatus::Todo));
    // 9:00:00-9:10:00, then the day is stopped and started again at once, and A goes on: the
    // timer ticked 600 more seconds by 9:20:03, so counted back the session starts at 9:10:03.
    s.credit_tracked(&a.id, 600, at(10, 9, 10, 0));
    let credited = s.credit_tracked(&a.id, 1200, at(10, 9, 20, 3)).unwrap();
    assert_eq!(stretches_of(&s, &a.id), [span(at(10, 9, 0, 0), at(10, 9, 20, 3))]);
    // The three seconds of the gap count: the tracked time stays the stretch sum.
    assert_eq!(credited.tracked_secs, 1203);
    assert_eq!(credited.tracked_secs as i64, s.tasks[0].stretch_secs());

    // The limit is five seconds: a session that starts later than that is a stretch of its own.
    s.credit_tracked(&a.id, 1203 + 600, at(10, 9, 30, 9));
    assert_eq!(
        stretches_of(&s, &a.id),
        [
            span(at(10, 9, 0, 0), at(10, 9, 20, 3)),
            span(at(10, 9, 20, 9), at(10, 9, 30, 9))
        ]
    );
    assert_eq!(s.tasks[0].tracked_secs, 1803);
    s.assert_stretches_disjoint();
}

#[test]
fn a_session_does_not_continue_a_stretch_across_another_tasks_time() {
    let mut s = Store::default();
    let a = s.create_task(new_task(TaskStatus::Todo));
    let b = s.create_task(new_task(TaskStatus::Todo));
    // A 9:00:00-9:10:00, B 9:10:00-9:10:03 (the minimum segment is off), then A again.
    s.credit_tracked(&a.id, 600, at(10, 9, 10, 0));
    s.credit_tracked(&b.id, 3, at(10, 9, 10, 3));
    s.credit_tracked(&a.id, 1200, at(10, 9, 20, 3));
    assert_eq!(
        stretches_of(&s, &a.id),
        [
            span(at(10, 9, 0, 0), at(10, 9, 10, 0)),
            span(at(10, 9, 10, 3), at(10, 9, 20, 3))
        ]
    );
    assert_eq!(s.tasks[0].tracked_secs, 1200);
    s.assert_stretches_disjoint();
}

#[test]
fn a_break_task_gets_stretches_and_a_short_break_hands_its_start_to_the_task() {
    let mut s = Store::default();
    s.start_day(at(10, 9, 0, 0));
    let a = s.create_task(new_task(TaskStatus::Todo));
    // A tracked 9:00-9:10, then paused: a 30 minute break
    let b = s.start_break(Some((&a.id, 600)), at(10, 9, 10, 0));
    s.end_break(&b.brk.id, 1800, true, at(10, 9, 40, 0));
    assert_eq!(
        stretches_of(&s, &b.brk.id),
        [span(at(10, 9, 10, 0), at(10, 9, 40, 0))]
    );
    // A resumed 9:40, paused 9:45, then a 5 minute break handed to A, A stops at 9:55
    s.begin_timing(&a.id, 0, 0, "2026-03-10").unwrap();
    let b2 = s.start_break(Some((&a.id, 900)), at(10, 9, 45, 0));
    assert!(matches!(
        s.end_break(&b2.brk.id, 300, true, at(10, 9, 50, 0)),
        BreakEnd::Removed
    ));
    let start = s.begin_timing(&a.id, 0, 300, "2026-03-10").unwrap();
    assert_eq!(start.elapsed_secs, 1200);
    s.credit_tracked(&a.id, 1200 + 300, at(10, 9, 55, 0));
    // the stretch starts where the deleted break began and joins the one ending there
    assert_eq!(
        stretches_of(&s, &a.id),
        [
            span(at(10, 9, 0, 0), at(10, 9, 10, 0)),
            span(at(10, 9, 40, 0), at(10, 9, 55, 0))
        ]
    );
    s.assert_stretches_disjoint();
}

#[test]
fn a_late_first_start_and_a_back_dated_start_have_exact_stretches() {
    let mut s = Store::default();
    // day and first task at 8:23
    s.start_day(at(10, 8, 23, 0));
    let a = s.create_task(new_task(TaskStatus::Todo));
    let start = s.begin_timing(&a.id, 0, 0, "2026-03-10").unwrap();
    assert_eq!(start.elapsed_secs, 0);
    // B is started at 8:58 back-dated 2 minutes: A, worked on from 8:23, ends at 8:56
    s.credit_tracked(&a.id, 33 * 60, at(10, 8, 56, 0));
    assert_eq!(
        stretches_of(&s, &a.id),
        [span(at(10, 8, 23, 0), at(10, 8, 56, 0))]
    );
    let b = s.create_task(new_task(TaskStatus::Todo));
    let start = s.begin_timing(&b.id, 120, 0, "2026-03-10").unwrap();
    assert_eq!(start.elapsed_secs, 120);
    s.credit_tracked(&b.id, 120 + 300, at(10, 9, 3, 0));
    assert_eq!(stretches_of(&s, &b.id), [span(at(10, 8, 56, 0), at(10, 9, 3, 0))]);
    s.assert_stretches_disjoint();
}

#[test]
fn a_break_tagged_card_timed_again_adds_a_stretch_to_its_own() {
    let mut s = Store::default();
    let (_, b) = running_break(&mut s);
    s.end_break(&b.brk.id, 600, false, at(10, 9, 10, 0));
    assert_eq!(
        stretches_of(&s, &b.brk.id),
        [span(at(10, 9, 0, 0), at(10, 9, 10, 0))]
    );
    // resumed from its exact time (600 s), 5 more minutes
    s.resume_break_task(&b.brk.id, "2026-03-10").unwrap();
    s.end_break(&b.brk.id, 900, false, at(10, 9, 30, 0));
    assert_eq!(
        stretches_of(&s, &b.brk.id),
        [
            span(at(10, 9, 0, 0), at(10, 9, 10, 0)),
            span(at(10, 9, 25, 0), at(10, 9, 30, 0))
        ]
    );
    s.assert_stretches_disjoint();
}

#[test]
fn roll_over_ends_yesterdays_stretch_at_midnight_and_starts_the_copys_there() {
    let mut s = Store::default();
    let mut t = tracked_since(&mut s, 7200);
    s.credit_tracked(&t.task_id, 0, at(10, 8, 0, 0));
    t.elapsed_secs = 90 * 60; // tracked from 22:40, now 00:10
    let r = s.roll_over(&t, at(11, 0, 10, 0)).unwrap();
    let old = r.old.unwrap();
    assert_eq!(old.stretches, [span(at(10, 22, 40, 0), at(11, 0, 0, 0))]);
    assert!(r.created.stretches.is_empty());
    // the copy is timed on from 00:10 (600 s elapsed) for 20 minutes
    s.credit_tracked(&r.created.id, 600 + 1200, at(11, 0, 30, 0));
    assert_eq!(
        stretches_of(&s, &r.created.id),
        [span(at(11, 0, 0, 0), at(11, 0, 30, 0))]
    );
    s.assert_stretches_disjoint();
}

#[test]
fn roll_over_splits_a_break_the_same_way() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 0, 0));
    let b = s.start_break(None, at(10, 23, 0, 0)).brk;
    let mut t = Timer::new_break(b.id.clone(), None);
    t.elapsed_secs = 70 * 60; // from 23:00, now 00:10
    let r = s.roll_over(&t, at(11, 0, 10, 0)).unwrap();
    assert_eq!(
        r.old.unwrap().stretches,
        [span(at(10, 23, 0, 0), at(11, 0, 0, 0))]
    );
    assert!(r.created.stretches.is_empty() && r.created.tracked_secs == 0);
    s.assert_stretches_disjoint();
}

#[test]
fn a_break_taking_over_a_deleted_task_keeps_its_stretches() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 0, 0));
    let a = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&a.id, 600, at(10, 9, 10, 0));
    // A runs on from 9:10 (600 s) to 9:30, then is deleted: its break carries 1800 s
    let b = s.start_break_taking_over(&a.id, 1800, at(10, 9, 30, 0));
    assert_eq!(b.brk.tracked_secs, 1800);
    s.delete_task_keeping_time(&a.id, false).unwrap();
    assert_eq!(
        stretches_of(&s, &b.brk.id),
        [span(at(10, 9, 0, 0), at(10, 9, 30, 0))]
    );
    // the break runs on 10 minutes
    s.end_break(&b.brk.id, 2400, false, at(10, 9, 40, 0));
    assert_eq!(
        stretches_of(&s, &b.brk.id),
        [span(at(10, 9, 0, 0), at(10, 9, 40, 0))]
    );
    s.assert_stretches_disjoint();
}

#[test]
fn deleting_a_task_keeps_its_time_and_stretches_on_the_break_it_leaves() {
    let mut s = Store::default();
    let a = s.create_task(new_task(TaskStatus::Done));
    s.credit_tracked(&a.id, 900, at(10, 9, 15, 0));
    let kept = s.delete_task_keeping_time(&a.id, true).unwrap().unwrap();
    assert_eq!(
        (kept.tracked_secs, kept.stretches),
        (900, vec![span(at(10, 9, 0, 0), at(10, 9, 15, 0))])
    );
}

/// A tracked task with one stretch `from..to` (minutes after 08:00 on the 10th).
fn tracked_task(s: &mut Store, from: i64, to: i64) -> String {
    let t = s.create_task(new_task(TaskStatus::Done));
    let task = s.tasks.iter_mut().find(|k| k.id == t.id).unwrap();
    let base = at(10, 8, 0, 0);
    task.stretches = vec![Stretch::tracked(
        (base + Duration::minutes(from)).to_rfc3339(),
        (base + Duration::minutes(to)).to_rfc3339(),
    )];
    task.tracked_secs = ((to - from) * 60) as u64;
    task.tracked = true;
    t.id
}

#[test]
fn day_starts_at_its_first_stretch() {
    let now = at(10, 12, 0, 0);
    let mut s = Store::default();
    s.start_day(at(10, 8, 0, 0));
    let a = tracked_task(&mut s, 0, 30);
    let b = tracked_task(&mut s, 30, 60);
    let started = |s: &Store| s.day("2026-03-10").unwrap().started_at.clone();
    // Nothing to trim while the first stretch is where the day started.
    assert!(!s.trim_day_start(&None, now));
    // Deleting the first task leaves a break in its place: the day still starts there.
    let kept = s.delete_task_keeping_time(&a, true).unwrap().unwrap();
    assert!(!s.trim_day_start(&None, now));
    assert_eq!(started(&s), at(10, 8, 0, 0).to_rfc3339());
    // Deleting that break too moves the start to the next stretch.
    s.delete_task_keeping_time(&kept.id, true).unwrap();
    assert!(s.trim_day_start(&None, now));
    assert_eq!(started(&s), at(10, 8, 30, 0).to_rfc3339());
    assert!(!s.trim_day_start(&None, now));
    // The last stretch going away keeps the start.
    s.delete_task_keeping_time(&b, false).unwrap();
    assert!(!s.trim_day_start(&None, now));
    assert_eq!(started(&s), at(10, 8, 30, 0).to_rfc3339());
}

#[test]
fn trimming_the_day_start_follows_the_first_stretch_and_leaves_other_days() {
    let mut s = Store::default();
    s.start_day(at(10, 8, 23, 0)); // starts 08:23
    tracked_task(&mut s, 23, 40); // the break or task started at 08:23
    assert!(!s.trim_day_start(&None, at(10, 12, 0, 0)));
    assert_eq!(
        s.day("2026-03-10").unwrap().started_at,
        at(10, 8, 23, 0).to_rfc3339()
    );
    // A first stretch starting later trims the start to it.
    s.tasks[0].stretches[0].start = at(10, 8, 30, 0).to_rfc3339();
    assert!(s.trim_day_start(&None, at(10, 12, 0, 0)));
    assert_eq!(
        s.day("2026-03-10").unwrap().started_at,
        at(10, 8, 30, 0).to_rfc3339()
    );
    // Another date's tracker is not touched.
    assert!(!s.trim_day_start(&None, at(11, 12, 0, 0)));
}

#[test]
fn day_start_follows_the_first_stretch_earlier() {
    let now = at(10, 12, 0, 0);
    let mut s = Store::default();
    s.start_day(at(10, 9, 0, 0));
    tracked_task(&mut s, 60, 90); // 09:00-09:30
    s.tasks[0].stretches[0].start = at(10, 8, 0, 0).to_rfc3339();
    assert!(s.trim_day_start(&None, now));
    assert_eq!(
        s.day("2026-03-10").unwrap().started_at,
        at(10, 8, 0, 0).to_rfc3339()
    );
    assert!(!s.trim_day_start(&None, now));
}
