//! The ongoing tracking notification on Android, posted by the app's own Kotlin plugin
//! (`OngoingNotificationPlugin.kt`) because `tauri-plugin-notification` has no running clock,
//! progress bar or usable action buttons. `notify.rs` decides what to show (`plan`) and calls
//! `show` / `clear`.
//!
//! The other way: the notification's Pause / Resume button reaches `Java_..._OngoingNative_action`
//! (a JNI function of this library, called from the Kotlin broadcast receiver on a background
//! thread). It runs the same code as the `pause_timer` / `resume_timer` commands, after which the
//! usual `notify::tracking_changed` hook updates the notification. A press that arrives before
//! `ready` (the app is still starting) is kept and run by `ready`.

use crate::notify::{ButtonAction, Ongoing};
use crate::tracking;
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime};

struct Handle<R: Runtime>(PluginHandle<R>);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("ongoing-notification")
        .setup(|app, api| {
            let handle = api.register_android_plugin("com.mike.task_tracker", "OngoingNotificationPlugin")?;
            app.manage(Handle(handle));
            Ok(())
        })
        .build()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Payload<'a> {
    title: &'a str,
    body: &'a str,
    detail: Option<&'a str>,
    color: &'a str,
    when_ms: i64,
    count_down: bool,
    progress_max: u64,
    progress_done: u64,
    progress_repeats: bool,
    /// "pause", "resume" or "" (no button).
    action: &'static str,
    after_body: Option<&'a str>,
    after_detail: Option<&'a str>,
    after_color: Option<&'static str>,
}

pub fn show<R: Runtime>(app: &AppHandle<R>, o: &Ongoing) -> Result<(), String> {
    let handle = app.try_state::<Handle<R>>().ok_or("plugin not registered")?;
    let payload = Payload {
        title: &o.title,
        body: &o.body,
        detail: o.detail.as_deref(),
        color: o.color,
        when_ms: o.when_ms,
        count_down: o.count_down,
        progress_max: o.progress_max_secs,
        progress_done: o.progress_done_secs,
        progress_repeats: o.progress_repeats,
        action: o.button.map_or("", |b| b.name()),
        after_body: o.after_end.as_ref().map(|a| a.body.as_str()),
        after_detail: o.after_end.as_ref().and_then(|a| a.detail.as_deref()),
        after_color: o.after_end.as_ref().map(|a| a.color),
    };
    handle
        .0
        .run_mobile_plugin::<()>("show", payload)
        .map_err(|e| e.to_string())
}

pub fn clear<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let handle = app.try_state::<Handle<R>>().ok_or("plugin not registered")?;
    handle
        .0
        .run_mobile_plugin::<()>("clear", ())
        .map_err(|e| e.to_string())
}

type Runner = Arc<dyn Fn(ButtonAction) + Send + Sync>;

#[derive(Default)]
struct Button {
    runner: Option<Runner>,
    /// A press before the app was ready.
    pending: Option<ButtonAction>,
}

static BUTTON: Mutex<Button> = Mutex::new(Button {
    runner: None,
    pending: None,
});

/// From now on button presses run the commands (the store and the timer are managed).
pub fn ready<R: Runtime>(app: &AppHandle<R>) {
    let app = app.clone();
    let runner: Runner = Arc::new(move |action| {
        let result = match action {
            ButtonAction::Pause => tracking::pause_timer_with(&app),
            ButtonAction::Resume => tracking::resume_timer_with(&app),
        };
        if let Err(e) = result {
            crate::logs::record(
                &app,
                "warning",
                "backend",
                format!("notification button failed: {e}"),
            );
        }
    });
    let pending = {
        let Ok(mut b) = BUTTON.lock() else { return };
        b.runner = Some(runner.clone());
        b.pending.take()
    };
    if let Some(action) = pending {
        std::thread::spawn(move || runner(action));
    }
}

fn press(action: ButtonAction) {
    let runner = {
        let Ok(mut b) = BUTTON.lock() else { return };
        match b.runner.clone() {
            Some(r) => r,
            None => {
                b.pending = Some(action);
                return;
            }
        }
    };
    runner(action);
}

/// `OngoingNative.action(code: Int)` (Kotlin, package `com.mike.task_tracker`; `_1` is the `_`).
/// Runs on the caller's thread, which is a background one.
#[no_mangle]
pub extern "system" fn Java_com_mike_task_1tracker_OngoingNative_action(
    _env: *mut std::ffi::c_void,
    _class: *mut std::ffi::c_void,
    code: i32,
) {
    if let Some(action) = ButtonAction::from_code(code) {
        press(action);
    }
}
