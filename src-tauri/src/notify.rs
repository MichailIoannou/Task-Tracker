//! Platform notifications that mirror the tracking state. On Android they take the place of the
//! timer popup: an ongoing notification says what is being timed, and a scheduled "Time is up"
//! notification fires when the planned time ends, even while the app is frozen. Desktop has
//! neither; there `tracking_changed` does nothing.
//!
//! What to show is decided by pure functions (`plan`, `time_up_action`, in `notify/plan.rs`). Only
//! the `platform` module at the bottom (mobile only) talks to the notification plugin (the "Time is
//! up" one) and, on Android, to the app's own Kotlin plugin for the ongoing one
//! (`ongoing_notification.rs`: running clock, progress bar, Pause / Resume button).

use crate::timer::Timer;
use tauri::{AppHandle, Runtime};

mod plan;
#[cfg_attr(not(mobile), allow(unused_imports))]
pub use plan::*;

/// Fixed id, so the notification replaces itself instead of piling up (the ongoing one has id 1,
/// in `OngoingNotifier.kt`).
#[cfg_attr(not(mobile), allow(dead_code))]
const TIME_UP_ID: i32 = 2;

/// The status-bar glyph, a drawable in `gen/android/app/src/main/res/drawable/`.
#[cfg_attr(not(mobile), allow(dead_code))]
const ICON: &str = "ic_stat_timer";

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
    use chrono::{DateTime, Duration, Local};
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
