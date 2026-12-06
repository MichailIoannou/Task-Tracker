mod atomic_write;
#[cfg(desktop)]
mod auto_break;
mod batch;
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
mod ticker;
mod timeline;
mod timer;
mod tracking;
mod uri_files;

use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use tauri::{App, Manager, WindowEvent};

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
    // Desktop: in-app updates from the GitHub releases (endpoint and public key in tauri.conf.json),
    // and the restart into the installed version.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());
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
        .setup(move |app| setup(app, &panic_dir))
        .invoke_handler(tauri::generate_handler![
            commands::get_tasks,
            commands::create_task,
            commands::update_task,
            commands::find_day_twin,
            commands::merge_tasks,
            commands::delete_task,
            commands::move_task,
            batch::apply_batch,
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
            popup::set_popup_expanded,
            popup::get_popup_shortcut,
            popup_monitor::get_popup_monitors,
            popup_monitor::set_popup_monitor,
            settings::get_settings,
            settings::update_settings,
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

/// Start-up, step by step and in this order: each step relies on what the ones before it put in
/// place (the settings before the windows, the log state before anything is logged, the timer
/// state before the threads that read it).
fn setup(app: &mut App, panic_dir: &OnceLock<PathBuf>) -> Result<(), Box<dyn std::error::Error>> {
    let settings_error = open_windows(app)?;
    let loaded = load_data(app)?;
    start_logs(app, panic_dir)?;
    report_oops(app, loaded.oops, settings_error);
    start_platform_hooks(app);
    log_restart(
        app,
        loaded.load_lines,
        loaded.resumed_title,
        loaded.continued_title,
    );
    start_tracking(app, loaded.timer);
    show_popup_window(app);
    Ok(())
}

/// The settings, then the main window and the popup's position (both read them), then notifications.
/// Returns why a damaged settings file was not loaded, for `report_oops` to log.
fn open_windows(app: &App) -> tauri::Result<Option<String>> {
    // First: the popup position below reads the monitor choice from it.
    let (settings, settings_error) = settings::SettingsState::load(settings::settings_path(app));
    app.manage(settings);
    #[cfg(desktop)]
    settings::create_main_window(app)?;
    #[cfg(desktop)]
    popup::position_bottom_right(app)?;
    notify::start(app.handle());
    Ok(settings_error)
}

/// What `load_data` found, for the later steps to report and run.
struct Loaded {
    timer: Option<timer::Timer>,
    oops: Vec<oops::Oops>,
    /// Log lines from loading the data file.
    load_lines: Vec<String>,
    /// The task whose timer was restored (not a break).
    resumed_title: Option<String>,
    /// The task split at midnight and continued into the new day (not a break).
    continued_title: Option<String>,
}

/// Loads `data.json`, runs the start-up decision on the saved timer (saving when it changed the
/// store) and manages the store.
fn load_data(app: &App) -> Result<Loaded, Box<dyn std::error::Error>> {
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
    let continued_title = rolled.filter(|r| !r.timer.is_break).map(|r| r.created.title);
    app.manage(commands::AppState {
        store: Mutex::new(store),
        path,
    });
    Ok(Loaded {
        timer,
        oops,
        load_lines,
        resumed_title,
        continued_title,
    })
}

/// The log state, and the folder the panic hook writes to from now on.
fn start_logs(app: &App, panic_dir: &OnceLock<PathBuf>) -> tauri::Result<()> {
    let dir = logs::log_dir(app)?;
    let _ = panic_dir.set(dir.clone());
    app.manage(logs::LogState::load(
        app.path().app_data_dir()?.join("logs.json"),
        dir,
    ));
    Ok(())
}

/// Logs the start-up problems (and a damaged settings file, which only the log tells about) and
/// keeps the oopses for the page to ask about.
fn report_oops(app: &App, oops: Vec<oops::Oops>, settings_error: Option<String>) {
    if let Some(error) = settings_error {
        logs::record(app.handle(), "error", "backend", error);
    }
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
}

/// The popup's global key (Windows) and the stderr capture (desktop Unix). After the log state: a
/// failure to register the key is logged.
fn start_platform_hooks(app: &App) {
    #[cfg(windows)]
    popup::register_shortcut(app.handle());
    #[cfg(all(unix, not(target_os = "android")))]
    stderr_capture::start(app.handle().clone());
    #[cfg(not(any(windows, all(unix, not(target_os = "android")))))]
    let _ = app;
}

/// Logs what loading found and what happened to the saved timer.
fn log_restart(
    app: &App,
    load_lines: Vec<String>,
    resumed_title: Option<String>,
    continued_title: Option<String>,
) {
    for line in load_lines {
        logs::info(app.handle(), line);
    }
    if let Some(title) = resumed_title {
        logs::info(
            app.handle(),
            format!("resumed tracking \"{title}\" after restart"),
        );
    }
    if let Some(title) = continued_title {
        logs::info(
            app.handle(),
            format!("continued tracking \"{title}\" into the new day"),
        );
    }
}

/// Manages the timer and the undo history, brings the notifications in line with the timer and
/// starts the threads that read it (the tick, and the auto breaks on desktop).
fn start_tracking(app: &App, timer: Option<timer::Timer>) {
    app.manage(tracking::TimerState(Mutex::new(timer)));
    app.manage(history::HistoryState::default());
    // The notification's Pause / Resume button can reach the commands from here on.
    #[cfg(target_os = "android")]
    ongoing_notification::ready(app.handle());
    // Bring the notifications in line with the restored timer (no-op on desktop).
    if let Ok(timer) = app.state::<tracking::TimerState>().0.lock() {
        changes::notify_current(app.handle(), &timer);
    }
    ticker::spawn_timer_thread(app.handle().clone());
    // Breaks on lock and after idle time (desktop); reads the timer state managed above.
    #[cfg(desktop)]
    auto_break::spawn(app.handle().clone());
}

/// The KWin rule that pins the popup (KDE on Wayland), then the popup itself.
fn show_popup_window(app: &App) {
    #[cfg(target_os = "linux")]
    if kwin::is_kde_wayland() {
        if let Some(pos) = popup::logical_position(app.handle()) {
            kwin::install_popup_rule(app.handle(), pos);
        }
    }
    // The popup starts hidden (tauri.conf.json); it appears only while the day is tracked.
    let _ = popup::show(app.handle());
}
