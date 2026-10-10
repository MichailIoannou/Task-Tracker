//! Platform notifications that mirror the tracking state. On Android they take the place of the
//! timer popup: an ongoing notification says what is being timed, and a scheduled "Time is up"
//! notification fires when the planned time ends, even while the app is frozen. Desktop has
//! neither; there `tracking_changed` does nothing.
//!
//! What to show is decided by pure functions (`plan`, `time_up_action`), tested on desktop. Only
//! the `platform` module at the bottom (mobile only) talks to the notification plugin (the "Time is
//! up" one) and, on Android, to the app's own Kotlin plugin for the ongoing one
//! (`ongoing_notification.rs`: running clock, progress bar, Pause / Resume button).

use crate::timer::Timer;
use chrono::{DateTime, Duration, Local};
use tauri::{AppHandle, Runtime};

/// Fixed id, so the notification replaces itself instead of piling up (the ongoing one has id 1,
/// in `OngoingNotifier.kt`).
#[cfg_attr(not(mobile), allow(dead_code))]
const TIME_UP_ID: i32 = 2;

/// How close to the scheduled moment a "planned time reached" call must be for the scheduled
/// notification to count as the alert for it (see `time_up_action`).
#[cfg_attr(not(mobile), allow(dead_code))]
const ALARM_SLACK_SECS: i64 = 5;

/// The status-bar glyph, a drawable in `gen/android/app/src/main/res/drawable/`.
#[cfg_attr(not(mobile), allow(dead_code))]
const ICON: &str = "ic_stat_timer";
/// Nord green: a task within its time. Nord red: a break, over time, "Time is up" (as the popup's dot).
const COLOR_OK: &str = "#A3BE8C";
const COLOR_ALERT: &str = "#BF616A";

/// The button on the ongoing notification.
#[derive(Debug, PartialEq, Clone, Copy)]
pub enum ButtonAction {
    /// A task is timed.
    Pause,
    /// A break runs.
    Resume,
}

impl ButtonAction {
    /// The word the Kotlin side knows it by.
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub fn name(self) -> &'static str {
        match self {
            ButtonAction::Pause => "pause",
            ButtonAction::Resume => "resume",
        }
    }

    /// The number Kotlin passes to the native `action` function.
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub fn from_code(code: i32) -> Option<Self> {
        match code {
            1 => Some(ButtonAction::Pause),
            2 => Some(ButtonAction::Resume),
            _ => None,
        }
    }
}

/// The ongoing notification: what is being timed.
#[derive(Debug, PartialEq, Clone)]
pub struct Ongoing {
    pub title: String,
    pub body: String,
    /// The expanded text: the body plus the planned time (None for a break). Nothing in it changes
    /// until the next state change, so it never goes stale.
    pub detail: Option<String>,
    /// The accent colour (hex), by the same rule as the popup's dot.
    pub color: &'static str,
    /// The clock's anchor, epoch millis: the end of the planned time (counting down to it while
    /// `count_down`, up from it once over time), or the start of a break (counting up).
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub when_ms: i64,
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub count_down: bool,
    /// The progress bar: the seconds it spans (the planned time; a break's 15 minutes) and those
    /// done (capped).
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub progress_max_secs: u64,
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub progress_done_secs: u64,
    /// The bar starts again when full (a break), counting from `when_ms`.
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub progress_repeats: bool,
    /// None: no button (a break with no task to return to).
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub button: Option<ButtonAction>,
    /// What to show from `when_ms` on, when the app cannot say so itself (a task counting down to
    /// the end of its planned time): the over-time look, counting up from the same anchor.
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub after_end: Option<AfterEnd>,
}

/// The over-time variant of a count-down notification.
#[derive(Debug, PartialEq, Clone)]
pub struct AfterEnd {
    pub body: String,
    pub detail: Option<String>,
    pub color: &'static str,
}

/// A break's bar fills over this many seconds and starts again (as the main window's bar).
const BREAK_CYCLE_SECS: u64 = 900;

/// The "Time is up" notification to schedule.
#[derive(Debug, PartialEq, Clone)]
pub struct TimeUp {
    pub at: DateTime<Local>,
    /// The task's title (the notification's body).
    pub task_title: String,
}

/// What the notifications should be for one state of the timer and the day.
#[derive(Debug, Default, PartialEq, Clone)]
pub struct NotificationPlan {
    /// None: no ongoing notification.
    pub ongoing: Option<Ongoing>,
    /// Some: a task with time left; "Time is up" is to be scheduled for then.
    pub time_up: Option<TimeUp>,
    /// A task timer at or past its planned time. Not scheduled again, but a scheduled
    /// notification for the moment it was reached must not be cancelled.
    pub over_time: bool,
}

fn clock(at: DateTime<Local>) -> String {
    at.format("%H:%M").to_string()
}

/// A planned time as "45 min", "2 h" or "1 h 30 min".
fn duration_text(secs: u64) -> String {
    let mins = (secs + 30) / 60;
    match (mins / 60, mins % 60) {
        (0, m) => format!("{m} min"),
        (h, 0) => format!("{h} h"),
        (h, m) => format!("{h} h {m} min"),
    }
}

/// The notifications for this state. `now` is passed in so it is testable. Nothing is shown when
/// nothing is timed or the day is not running.
#[cfg_attr(not(mobile), allow(dead_code))]
pub fn plan(
    timer: Option<&Timer>,
    task_title: Option<&str>,
    day_running: bool,
    now: DateTime<Local>,
) -> NotificationPlan {
    let Some(timer) = timer.filter(|_| day_running) else {
        return NotificationPlan::default();
    };
    if timer.is_break {
        let since = now - Duration::seconds(timer.elapsed_secs as i64);
        return NotificationPlan {
            ongoing: Some(Ongoing {
                title: "Break".into(),
                body: format!("Since {}", clock(since)),
                detail: None,
                color: COLOR_ALERT,
                when_ms: since.timestamp_millis(),
                count_down: false,
                progress_max_secs: BREAK_CYCLE_SECS,
                progress_done_secs: timer.elapsed_secs % BREAK_CYCLE_SECS,
                progress_repeats: true,
                // Without a task to return to, resuming would end the break for nothing.
                button: timer.resume_task_id.as_ref().map(|_| ButtonAction::Resume),
                after_end: None,
            }),
            ..Default::default()
        };
    }
    let title = task_title.unwrap_or("Task").to_string();
    // The wall-clock moment the planned time ends (in the past once over time).
    let ends = now + Duration::seconds(timer.planned_secs as i64 - timer.elapsed_secs as i64);
    let over_time = timer.elapsed_secs >= timer.planned_secs;
    let planned = format!("Planned {}", duration_text(timer.planned_secs));
    let over = AfterEnd {
        body: format!("Over time since {}", clock(ends)),
        detail: Some(format!("Over time since {}\n{planned}", clock(ends))),
        color: COLOR_ALERT,
    };
    let until = format!("Until {}", clock(ends));
    let (body, detail, color, after_end) = if over_time {
        (over.body, over.detail, over.color, None)
    } else {
        (
            until.clone(),
            Some(format!("{until}\n{planned}")),
            COLOR_OK,
            Some(over),
        )
    };
    NotificationPlan {
        ongoing: Some(Ongoing {
            title: title.clone(),
            body,
            detail,
            color,
            when_ms: ends.timestamp_millis(),
            count_down: !over_time,
            progress_max_secs: timer.planned_secs,
            progress_done_secs: timer.elapsed_secs.min(timer.planned_secs),
            progress_repeats: false,
            button: Some(ButtonAction::Pause),
            after_end,
        }),
        time_up: (!over_time).then_some(TimeUp {
            at: ends,
            task_title: title,
        }),
        over_time,
    }
}

/// What to do with the "Time is up" notification.
#[derive(Debug, PartialEq)]
#[cfg_attr(not(mobile), allow(dead_code))]
pub enum TimeUpAction {
    /// Schedule it for this moment (replaces an earlier schedule).
    Schedule(DateTime<Local>),
    /// Cancel the pending one and remove a delivered one.
    Cancel,
    /// Do nothing: the scheduled one is the alert for the planned time just reached.
    Leave,
}

/// Decides the "Time is up" notification, given the plan and the moment it is currently scheduled
/// for (None: nothing pending).
///
/// One alert exactly once: the scheduled notification fires at the planned time whether or not
/// the app runs. When the running app then reaches that time itself (or catches up after a
/// freeze), the hook is called with the timer over time while the scheduled moment is now or just
/// past, so it is left alone (`Leave`) and no second alert is made. A schedule still well in the
/// future while the timer is over time is stale (the planned time was shortened) and cancelled,
/// like one for a break, a stopped day or no timer.
#[cfg_attr(not(mobile), allow(dead_code))]
pub fn time_up_action(
    plan: &NotificationPlan,
    scheduled: Option<DateTime<Local>>,
    now: DateTime<Local>,
) -> TimeUpAction {
    if let Some(time_up) = &plan.time_up {
        return TimeUpAction::Schedule(time_up.at);
    }
    match scheduled {
        Some(at) if plan.over_time && at <= now + Duration::seconds(ALARM_SLACK_SECS) => TimeUpAction::Leave,
        _ => TimeUpAction::Cancel,
    }
}

/// Called after every change to the timer or the day (from `changes::announce`, and by the
/// once-a-second thread when the planned time is reached). `timer` is the current timer,
/// `task_title` the title of the task it times, `day_running` whether today's day clock is running.
///
/// Called synchronously with the timer lock held (and the store lock free): it must be quick and
/// must not lock the timer or the store itself. On mobile it only hands a plan to the worker
/// thread, because the plugin calls cross into Kotlin and block.
pub fn tracking_changed<R: Runtime>(
    app: &AppHandle<R>,
    timer: Option<&Timer>,
    task_title: Option<&str>,
    day_running: bool,
) {
    #[cfg(mobile)]
    platform::send(
        app,
        platform::Msg::Plan(plan(timer, task_title, day_running, crate::clock::now())),
    );
    #[cfg(not(mobile))]
    let _ = (app, timer, task_title, day_running);
}

/// Starts the worker that talks to the notification plugin (mobile; nothing on desktop).
pub fn start<R: Runtime>(app: &AppHandle<R>) {
    #[cfg(mobile)]
    platform::start(app);
    #[cfg(not(mobile))]
    let _ = app;
}

/// The page of the main window has loaded: the Kotlin plugin is up, so channels can be made and
/// the permission asked for (mobile; nothing on desktop).
#[cfg_attr(not(mobile), allow(dead_code))]
pub fn webview_ready<R: Runtime>(app: &AppHandle<R>) {
    #[cfg(mobile)]
    platform::send(app, platform::Msg::Ready);
    #[cfg(not(mobile))]
    let _ = app;
}

#[cfg(mobile)]
mod platform {
    use super::*;
    use std::sync::mpsc::{channel, Receiver, Sender};
    use std::sync::Mutex;
    use tauri::Manager;
    use tauri_plugin_notification::{NotificationExt, PermissionState};

    #[cfg(target_os = "android")]
    const TIME_UP_CHANNEL: &str = "time-up";

    pub enum Msg {
        /// The plugin can be called.
        Ready,
        Plan(NotificationPlan),
    }

    /// The way to the worker thread, kept in the app's state.
    struct Worker(Mutex<Sender<Msg>>);

    pub fn start<R: Runtime>(app: &AppHandle<R>) {
        let (tx, rx) = channel();
        app.manage(Worker(Mutex::new(tx)));
        let app = app.clone();
        std::thread::spawn(move || run(app, rx));
    }

    pub fn send<R: Runtime>(app: &AppHandle<R>, msg: Msg) {
        if let Some(worker) = app.try_state::<Worker>() {
            if let Ok(tx) = worker.0.lock() {
                let _ = tx.send(msg);
            }
        }
    }

    fn warn<R: Runtime, T>(app: &AppHandle<R>, what: &str, result: tauri_plugin_notification::Result<T>) {
        if let Err(e) = result {
            crate::logs::record(
                app,
                "warning",
                "backend",
                format!("notification: {what} failed: {e}"),
            );
        }
    }

    /// Plans wait until the plugin is up (`Ready`); only the newest one matters.
    fn run<R: Runtime>(app: AppHandle<R>, rx: Receiver<Msg>) {
        let (mut ready, mut set_up) = (false, false);
        let mut pending = None;
        let mut scheduled = None;
        for msg in rx {
            match msg {
                Msg::Ready => ready = true,
                Msg::Plan(plan) => pending = Some(plan),
            }
            if !ready {
                continue;
            }
            if !set_up {
                set_up = true;
                set_up_plugin(&app);
            }
            if let Some(plan) = pending.take() {
                show(&app, &plan, &mut scheduled);
            }
        }
    }

    /// Makes the "Time is up" channel (the ongoing notification's channel is made by the Kotlin
    /// plugin) and asks for the permission once (Android 13+). If it is denied,
    /// notifications are silently dropped by the system and nothing else is affected.
    fn set_up_plugin<R: Runtime>(app: &AppHandle<R>) {
        let n = app.notification();
        #[cfg(target_os = "android")]
        {
            use tauri_plugin_notification::{Channel, Importance};
            let time_up = Channel::builder(TIME_UP_CHANNEL, "Time is up")
                .description("The planned time of a task has ended")
                .importance(Importance::High)
                .build();
            warn(app, "create channel", n.create_channel(time_up));
        }
        // Requesting when already granted never answers on Android, so check first.
        match n.permission_state() {
            Ok(PermissionState::Granted) => {}
            _ => warn(app, "request permission", n.request_permission()),
        }
    }

    fn show<R: Runtime>(
        app: &AppHandle<R>,
        plan: &NotificationPlan,
        scheduled: &mut Option<DateTime<Local>>,
    ) {
        let n = app.notification();
        #[cfg(target_os = "android")]
        {
            let result = match &plan.ongoing {
                Some(o) => crate::ongoing_notification::show(app, o),
                None => crate::ongoing_notification::clear(app),
            };
            if let Err(e) = result {
                crate::logs::record(
                    app,
                    "warning",
                    "backend",
                    format!("notification: ongoing failed: {e}"),
                );
            }
        }
        match time_up_action(plan, *scheduled, crate::clock::now()) {
            TimeUpAction::Schedule(at) => {
                // Whole seconds, rounded up: the plugin's date format reads the fraction as
                // milliseconds.
                let secs = (at + Duration::milliseconds(999)).timestamp();
                let Ok(date) = time::OffsetDateTime::from_unix_timestamp(secs) else {
                    return;
                };
                let title = plan
                    .time_up
                    .as_ref()
                    .map(|t| t.task_title.as_str())
                    .unwrap_or_default();
                let b = n
                    .builder()
                    .id(TIME_UP_ID)
                    .title("Time is up")
                    .body(title)
                    .icon(ICON)
                    .icon_color(COLOR_ALERT)
                    .auto_cancel()
                    .schedule(tauri_plugin_notification::Schedule::At {
                        date,
                        repeating: false,
                        allow_while_idle: true,
                    });
                #[cfg(target_os = "android")]
                let b = b.channel_id(TIME_UP_CHANNEL);
                let result = b.show();
                *scheduled = result.is_ok().then_some(at);
                warn(app, "schedule", result);
            }
            TimeUpAction::Cancel => {
                *scheduled = None;
                warn(app, "cancel", n.cancel(vec![TIME_UP_ID]));
            }
            // The scheduled one is the alert; forget it so the next change cleans it up.
            TimeUpAction::Leave => *scheduled = None,
        }
    }
}

#[cfg(test)]
mod tests {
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
}
