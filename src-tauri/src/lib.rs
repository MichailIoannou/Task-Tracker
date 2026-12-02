#[cfg(desktop)]
mod auto_break;
mod blocks;
mod changes;
mod clock;
mod commands;
mod crossday;
mod day;
mod history;
// The popup window, its monitor choice and its KWin rule exist on desktop only.
#[cfg(target_os = "linux")]
mod kwin;
mod logs;
mod notify;
#[cfg(target_os = "android")]
mod ongoing_notification;
mod oops;
mod popup;
#[cfg(desktop)]
mod popup_monitor;
#[cfg(mobile)]
#[path = "popup_monitor_mobile.rs"]
mod popup_monitor;
mod settings;
mod startup;
mod stats;
// Redirects the process's stderr with libc: not on Android.
#[cfg(all(unix, not(target_os = "android")))]
mod stderr_capture;
mod store;
#[cfg(test)]
mod test_util;
mod timeline;
mod timer;
mod tracking;
mod uri_files;

use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager, WindowEvent};

/// Whether the tick thread adds a whole gap of wall-clock time at once (mobile: the OS freezes a
/// backgrounded app, and the time it was frozen still counts) or always one second (desktop).
const CATCH_UP: bool = cfg!(mobile);

/// Ticks the timer once a second and tells the windows about it. After a pause of the thread
/// (mobile only) it adds the whole gap, see `timer::tick_secs`. It sleeps until the next tick is
/// due rather than a full second each time, so the timer does not run slow (`timer::next_tick`).
fn spawn_timer_thread(app: tauri::AppHandle) {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // The app runs natively on Wayland (a user-set GDK_BACKEND is respected). Wayland
    // compositors ignore client-side positioning and always-on-top, so on KDE Plasma the popup
    // is pinned by a KWin window rule installed at startup (see kwin.rs).

    // Fallback dir for panics that happen before setup has resolved the real one.
    let panic_dir: std::sync::Arc<std::sync::OnceLock<std::path::PathBuf>> = Default::default();
    let hook_dir = panic_dir.clone();
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        if let Some(dir) = hook_dir.get() {
            logs::write_files(
                dir,
                &logs::LogEntry {
                    time: clock::now().to_rfc3339(),
                    level: "error".into(),
                    source: "backend".into(),
                    message: info.to_string().replace('\n', " "),
                },
            );
        }
        previous(info);
    }));

    let builder = tauri::Builder::default();
    // Must be registered first. Runs in the already-running instance.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
        if args.iter().any(|a| a == "--show-popup") {
            let _ = popup::toggle(app);
        } else if let Some(main) = app.get_webview_window("main") {
            let _ = main.unminimize();
            let _ = main.show();
            let _ = main.set_focus();
        }
    }));
    // Windows: the popup's global key (Linux binds its own, see Settings > Shortcuts). The key is
    // registered in setup, not here: a key that is taken would otherwise stop the app from starting.
    #[cfg(windows)]
    let builder = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());
    // Mobile: notifications take the popup's place (notify.rs). Once the page has loaded the
    // Kotlin side of the plugin is up and channels / permission can be set up.
    #[cfg(mobile)]
    let builder = builder
        .plugin(tauri_plugin_notification::init())
        // Its Rust API opens the `content://` addresses of the file pickers (uri_files.rs); no
        // capability grants the page any of its commands.
        .plugin(tauri_plugin_fs::init())
        .on_page_load(|webview, payload| {
            if payload.event() == tauri::webview::PageLoadEvent::Finished {
                notify::webview_ready(webview.app_handle());
            }
        });
    // Android: the ongoing notification is posted by the app's own Kotlin plugin.
    #[cfg(target_os = "android")]
    let builder = builder.plugin(ongoing_notification::init());
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            // First: the popup position below reads the monitor choice from it.
            app.manage(settings::SettingsState::load(settings::settings_path(app)));
            #[cfg(desktop)]
            settings::create_main_window(app)?;
            #[cfg(desktop)]
            popup::position_bottom_right(app)?;
            notify::start(app.handle());
            let path = app.path().app_data_dir()?.join("data.json");
            let (mut store, oops, load_lines) = oops::load_for_startup(&path, clock::now());
            let startup = startup::start_up(&mut store, clock::now());
            if startup.changed {
                store.save(&path)?;
            }
            let startup::Startup { timer, rolled, .. } = startup;
            let oops: Vec<oops::Oops> = oops.into_iter().chain(startup.oops).collect();
            let resumed_title = timer
                .as_ref()
                .filter(|t| !t.is_break)
                .and_then(|t| store.task(&t.task_id))
                .map(|k| k.title.clone());
            app.manage(commands::AppState {
                store: Mutex::new(store),
                path,
            });
            let dir = logs::log_dir(app)?;
            let _ = panic_dir.set(dir.clone());
            app.manage(logs::LogState::load(
                app.path().app_data_dir()?.join("logs.json"),
                dir,
            ));
            for o in &oops {
                match o {
                    oops::Oops::CorruptData { path, reason } => logs::record(
                        app.handle(),
                        "error",
                        "backend",
                        format!("data file is damaged ({path}): {reason}"),
                    ),
                    oops::Oops::InterruptedTracking {
                        title, stopped_at, ..
                    } => logs::info(
                        app.handle(),
                        format!("tracking \"{title}\" was interrupted at {stopped_at}; waiting for a choice"),
                    ),
                }
            }
            app.manage(oops::OopsState(Mutex::new(oops)));
            // After the log state: a failure to register the key is logged.
            #[cfg(windows)]
            popup::register_shortcut(app.handle());
            #[cfg(all(unix, not(target_os = "android")))]
            stderr_capture::start(app.handle().clone());
            for line in load_lines {
                logs::info(app.handle(), line);
            }
            if let Some(title) = resumed_title {
                logs::info(
                    app.handle(),
                    format!("resumed tracking \"{title}\" after restart"),
                );
            }
            if let Some(r) = rolled.filter(|r| !r.timer.is_break) {
                logs::info(
                    app.handle(),
                    format!("continued tracking \"{}\" into the new day", r.created.title),
                );
            }
            app.manage(tracking::TimerState(Mutex::new(timer)));
            app.manage(history::HistoryState::default());
            // The notification's Pause / Resume button can reach the commands from here on.
            #[cfg(target_os = "android")]
            ongoing_notification::ready(app.handle());
            // Bring the notifications in line with the restored timer (no-op on desktop).
            if let Ok(timer) = app.state::<tracking::TimerState>().0.lock() {
                changes::notify_current(app.handle(), &timer);
            }
            spawn_timer_thread(app.handle().clone());
            // Breaks on lock and after idle time (desktop); reads the timer state managed above.
            #[cfg(desktop)]
            auto_break::spawn(app.handle().clone());
            #[cfg(target_os = "linux")]
            if kwin::is_kde_wayland() {
                if let Some(pos) = popup::logical_position(app.handle()) {
                    kwin::install_popup_rule(app.handle(), pos);
                }
            }
            // The popup starts hidden (tauri.conf.json); it appears only while the day is tracked.
            let _ = popup::show(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_tasks,
            commands::create_task,
            commands::update_task,
            commands::find_day_twin,
            commands::merge_tasks,
            commands::delete_task,
            commands::move_task,
            crossday::get_hidden_titles,
            crossday::get_task_days,
            crossday::rename_task_everywhere,
            crossday::merge_tasks_everywhere,
            crossday::split_task_days,
            crossday::set_tag_everywhere,
            crossday::set_task_hidden,
            stats::get_stats,
            history::undo,
            history::redo,
            commands::get_tags,
            commands::create_tag,
            commands::update_tag,
            commands::delete_tag,
            tracking::get_timer,
            tracking::start_timer,
            tracking::pause_timer,
            tracking::resume_timer,
            tracking::get_day,
            tracking::start_day,
            tracking::stop_day,
            timeline::resize_stretch,
            timeline::move_stretch,
            timeline::delete_stretch,
            timeline::place_task_at,
            timeline::add_break_at,
            timeline::resize_planned_end,
            timeline::set_stretch_range,
            commands::export_data,
            commands::import_data,
            uri_files::export_to_uri,
            uri_files::import_from_uri,
            popup::show_popup,
            popup::auto_show_popup,
            popup::dismiss_popup,
            popup::get_popup_shortcut,
            popup_monitor::get_popup_monitors,
            popup_monitor::set_popup_monitor,
            settings::get_min_segment_secs,
            settings::set_min_segment_secs,
            settings::get_native_decorations,
            settings::set_native_decorations,
            settings::get_skip_recent_animations,
            settings::set_skip_recent_animations,
            settings::get_wheel_effect,
            settings::set_wheel_effect,
            settings::get_drag_as_text,
            settings::set_drag_as_text,
            settings::get_auto_break,
            settings::set_auto_break,
            settings::get_window_decorated,
            logs::log_message,
            logs::get_logs,
            logs::clear_logs,
            oops::get_oops,
            oops::dismiss_oops,
            tracking::resolve_interrupted_tracking,
        ])
        .on_window_event(|window, event| match (window.label(), event) {
            ("popup", WindowEvent::CloseRequested { api, .. }) => api.prevent_close(),
            // The timer is saved on every change and keeps counting while the app is closed.
            // Not on mobile: Android destroys and recreates the activity's window.
            #[cfg(desktop)]
            ("main", WindowEvent::Destroyed) => {
                logs::info(window.app_handle(), "app closed");
                window.app_handle().exit(0)
            }
            _ => {}
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
