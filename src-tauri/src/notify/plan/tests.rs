use super::*;
use chrono::TimeZone;

fn now() -> DateTime<Local> {
    Local.with_ymd_and_hms(2026, 10, 9, 14, 0, 0).unwrap()
}

fn task(planned: u64, elapsed: u64) -> Timer {
    Timer::new("t".into(), planned, elapsed)
}

#[test]
fn nothing_timed_or_day_not_running_shows_nothing() {
    assert_eq!(plan(None, None, true, now()), NotificationPlan::default());
    let t = task(1800, 0);
    assert_eq!(
        plan(Some(&t), Some("Write"), false, now()),
        NotificationPlan::default()
    );
}

#[test]
fn a_task_shows_when_its_time_ends_and_schedules_time_up() {
    // 30 min planned, 10 min done: ends 14:20.
    let p = plan(Some(&task(1800, 600)), Some("Write report"), true, now());
    let o = p.ongoing.unwrap();
    assert_eq!(
        (o.title.as_str(), o.body.as_str()),
        ("Write report", "Until 14:20")
    );
    assert_eq!(o.detail.as_deref(), Some("Until 14:20\nPlanned 30 min"));
    assert_eq!(o.color, COLOR_OK);
    // Counts down to 14:20, bar 600 of 1800 s, the button pauses.
    assert_eq!(o.when_ms, (now() + Duration::seconds(1200)).timestamp_millis());
    assert!(o.count_down);
    assert_eq!((o.progress_max_secs, o.progress_done_secs), (1800, 600));
    assert_eq!(o.button, Some(ButtonAction::Pause));
    assert!(!o.progress_repeats);
    // From 14:20 on it looks as the over-time variant does.
    let after = o.after_end.unwrap();
    assert_eq!(after.body, "Over time since 14:20");
    assert_eq!(
        after.detail.as_deref(),
        Some("Over time since 14:20\nPlanned 30 min")
    );
    assert_eq!(after.color, COLOR_ALERT);
    let t = p.time_up.unwrap();
    assert_eq!(t.at, now() + Duration::seconds(1200));
    assert_eq!(t.task_title, "Write report");
    assert!(!p.over_time);
}

#[test]
fn a_task_over_time_says_since_when_and_schedules_nothing() {
    // planned 30 min, 45 done: the time ended 15 minutes ago, 13:45.
    let p = plan(Some(&task(1800, 2700)), Some("Write"), true, now());
    let o = p.ongoing.unwrap();
    assert_eq!(o.body, "Over time since 13:45");
    assert_eq!(o.detail.as_deref(), Some("Over time since 13:45\nPlanned 30 min"));
    assert_eq!(o.color, COLOR_ALERT);
    // Counts up from 13:45, the bar is full.
    assert_eq!(o.when_ms, (now() - Duration::seconds(900)).timestamp_millis());
    assert!(!o.count_down);
    assert_eq!((o.progress_max_secs, o.progress_done_secs), (1800, 1800));
    assert_eq!(o.button, Some(ButtonAction::Pause));
    assert!(o.after_end.is_none());
    assert!(p.time_up.is_none() && p.over_time);
}

#[test]
fn the_planned_time_just_reached_counts_as_over_time() {
    let p = plan(Some(&task(900, 900)), Some("A"), true, now());
    assert_eq!(p.ongoing.unwrap().body, "Over time since 14:00");
    assert!(p.over_time && p.time_up.is_none());
}

#[test]
fn a_break_says_since_when_and_never_schedules() {
    let mut b = Timer::new_break("u".into(), Some("t".into()));
    b.elapsed_secs = 300;
    let p = plan(Some(&b), Some("Break"), true, now());
    let o = p.ongoing.unwrap();
    assert_eq!((o.title.as_str(), o.body.as_str()), ("Break", "Since 13:55"));
    assert_eq!((o.detail.clone(), o.color), (None, COLOR_ALERT));
    // Counts up from 13:55, a 15-minute bar that starts again, the button resumes.
    assert_eq!(o.when_ms, (now() - Duration::seconds(300)).timestamp_millis());
    assert!(!o.count_down);
    assert_eq!((o.progress_max_secs, o.progress_done_secs), (900, 300));
    assert!(o.progress_repeats && o.after_end.is_none());
    assert_eq!(o.button, Some(ButtonAction::Resume));
    assert!(p.time_up.is_none() && !p.over_time);
}

#[test]
fn a_break_bar_starts_again_every_quarter_hour() {
    let mut b = Timer::new_break("u".into(), Some("t".into()));
    b.elapsed_secs = 2 * 900 + 60;
    let o = plan(Some(&b), None, true, now()).ongoing.unwrap();
    assert_eq!((o.progress_max_secs, o.progress_done_secs), (900, 60));
}

#[test]
fn a_break_with_nothing_to_return_to_has_no_button() {
    let b = Timer::new_break("u".into(), None);
    let o = plan(Some(&b), None, true, now()).ongoing.unwrap();
    assert_eq!(o.button, None);
    assert_eq!(o.title, "Break");
}

#[test]
fn the_button_codes_round_trip() {
    assert_eq!(ButtonAction::from_code(1), Some(ButtonAction::Pause));
    assert_eq!(ButtonAction::from_code(2), Some(ButtonAction::Resume));
    assert_eq!(ButtonAction::from_code(0), None);
    assert_eq!(ButtonAction::Pause.name(), "pause");
    assert_eq!(ButtonAction::Resume.name(), "resume");
}

#[test]
fn a_missing_title_falls_back() {
    let p = plan(Some(&task(900, 0)), None, true, now());
    assert_eq!(p.ongoing.unwrap().title, "Task");
}

#[test]
fn planned_times_read_naturally() {
    assert_eq!(duration_text(45 * 60), "45 min");
    assert_eq!(duration_text(2 * 3600), "2 h");
    assert_eq!(duration_text(5400), "1 h 30 min");
    assert_eq!(duration_text(0), "0 min");
}

fn schedule_for(secs_from_now: i64) -> Option<DateTime<Local>> {
    Some(now() + Duration::seconds(secs_from_now))
}

#[test]
fn time_left_schedules_and_replaces_an_earlier_schedule() {
    let p = plan(Some(&task(1800, 0)), Some("A"), true, now());
    let at = now() + Duration::seconds(1800);
    assert_eq!(time_up_action(&p, None, now()), TimeUpAction::Schedule(at));
    assert_eq!(
        time_up_action(&p, schedule_for(60), now()),
        TimeUpAction::Schedule(at)
    );
}

#[test]
fn reaching_the_planned_time_while_running_leaves_the_scheduled_alert_alone() {
    // The tick thread reached it a moment before / after the alarm was due.
    let p = plan(Some(&task(900, 900)), Some("A"), true, now());
    assert_eq!(time_up_action(&p, schedule_for(-1), now()), TimeUpAction::Leave);
    assert_eq!(time_up_action(&p, schedule_for(1), now()), TimeUpAction::Leave);
}

#[test]
fn catching_up_after_a_freeze_leaves_the_alert_that_fired_meanwhile() {
    let p = plan(Some(&task(900, 4000)), Some("A"), true, now());
    assert_eq!(
        time_up_action(&p, schedule_for(-3000), now()),
        TimeUpAction::Leave
    );
}

#[test]
fn a_schedule_far_ahead_is_stale_once_over_time() {
    // The planned time was shortened below the elapsed time.
    let p = plan(Some(&task(600, 900)), Some("A"), true, now());
    assert_eq!(time_up_action(&p, schedule_for(900), now()), TimeUpAction::Cancel);
}

#[test]
fn over_time_with_nothing_scheduled_makes_no_alert() {
    let p = plan(Some(&task(600, 900)), Some("A"), true, now());
    assert_eq!(time_up_action(&p, None, now()), TimeUpAction::Cancel);
}

#[test]
fn a_break_no_timer_or_stopped_day_cancels_even_right_at_the_time() {
    let b = Timer::new_break("u".into(), None);
    let on_break = plan(Some(&b), None, true, now());
    assert_eq!(
        time_up_action(&on_break, schedule_for(1), now()),
        TimeUpAction::Cancel
    );
    let none = plan(None, None, true, now());
    assert_eq!(
        time_up_action(&none, schedule_for(1), now()),
        TimeUpAction::Cancel
    );
    let stopped = plan(Some(&task(900, 10)), Some("A"), false, now());
    assert_eq!(
        time_up_action(&stopped, schedule_for(890), now()),
        TimeUpAction::Cancel
    );
}
