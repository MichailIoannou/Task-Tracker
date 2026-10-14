//! The pure decision: what the Android ongoing and "Time is up" notifications should say
//! (`plan`, `time_up_action` and the types they return). Tested on desktop.

use crate::timer::{Timer, QUARTER_SECS};
use chrono::{DateTime, Duration, Local};

/// How close to the scheduled moment a "planned time reached" call must be for the scheduled
/// notification to count as the alert for it (see `time_up_action`).
#[cfg_attr(not(mobile), allow(dead_code))]
const ALARM_SLACK_SECS: i64 = 5;

/// Nord green: a task within its time. Nord red: a break, over time, "Time is up" (as the popup's dot).
pub(super) const COLOR_OK: &str = "#A3BE8C";
pub(super) const COLOR_ALERT: &str = "#BF616A";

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
const BREAK_CYCLE_SECS: u64 = QUARTER_SECS;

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

#[cfg(test)]
mod tests;
