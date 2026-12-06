//! The timer popup window: show / hide (only while the day is tracked), bottom-right position.
//! Desktop only. On mobile there is no popup window (notifications take its place, see
//! `notify.rs`), so `show` and `hide` do nothing there and callers need no cfg.

#[cfg(desktop)]
use crate::commands::{err, lock, AppState};
#[cfg(desktop)]
use crate::popup_monitor;
#[cfg(desktop)]
use crate::tracking;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::AppHandle;
#[cfg(desktop)]
use tauri::{Emitter, LogicalSize, Manager, PhysicalPosition};

/// The manual override: set when the user closes the popup (the "×" or the shortcut). While it is
/// set, nothing shows the popup by itself. Cleared by opening the popup by hand (header button,
/// shortcut or `--show-popup` while it is hidden, starting the day), and when a tracked task is
/// paused (a new break) or reaches its planned time (a new reminder).
static OVERRIDE: AtomicBool = AtomicBool::new(false);

/// A new break or time-up reminder: it is not affected by an earlier manual close.
pub fn reset_override() {
    OVERRIDE.store(false, Ordering::SeqCst);
}

/// The global key that shows or hides the popup on Windows, where the app registers it itself.
/// Elsewhere the key is bound in the desktop's own settings (see `get_popup_shortcut`).
pub const WINDOWS_SHORTCUT: &str = "Ctrl+Shift+Q";

/// Registers the popup's global key. A key that another program already holds is only logged:
/// the app still starts, and the header button still opens the popup.
#[cfg(windows)]
pub fn register_shortcut(app: &AppHandle) {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

    let result = app
        .global_shortcut()
        .on_shortcut(WINDOWS_SHORTCUT, |app, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                let _ = toggle(app);
            }
        });
    if let Err(e) = result {
        crate::logs::record(
            app,
            "error",
            "backend",
            format!("could not register the popup shortcut {WINDOWS_SHORTCUT}: {e}"),
        );
    }
}

#[cfg(desktop)]
const POPUP_MARGIN: f64 = 16.0;
#[cfg(desktop)]
const POPUP_SIZE: (f64, f64) = (380.0, 90.0);
/// The size while the popup's onboarding hints show: taller, with the bar still at the bottom.
#[cfg(desktop)]
const EXPANDED_SIZE: (f64, f64) = (380.0, 240.0);

/// Set while the popup's hints show (`set_popup_expanded`).
static EXPANDED: AtomicBool = AtomicBool::new(false);

/// The popup's logical size now.
#[cfg(desktop)]
fn popup_size() -> (f64, f64) {
    if EXPANDED.load(Ordering::SeqCst) {
        EXPANDED_SIZE
    } else {
        POPUP_SIZE
    }
}

/// Moves the popup to the bottom-right corner of the chosen monitor's work area (the primary
/// one unless Settings says otherwise).
#[cfg(desktop)]
pub(crate) fn position_bottom_right<R: tauri::Runtime>(app: &impl Manager<R>) -> tauri::Result<()> {
    let Some(popup) = app.get_webview_window("popup") else {
        return Ok(());
    };
    let Some(monitor) = popup_monitor::pick_monitor(app) else {
        return Ok(());
    };

    let scale = monitor.scale_factor();
    let margin = (POPUP_MARGIN * scale).round() as i32;
    let work_area = monitor.work_area();
    let (width, height) = popup_size();
    // Not `resizable: false` in the config: GTK then freezes the window at its natural
    // size (200px high) instead of the configured 90. The limits are lifted first so a change
    // between the normal and the expanded size is never outside them.
    let size = LogicalSize::new(width, height);
    popup.set_min_size(None::<LogicalSize<f64>>)?;
    popup.set_max_size(None::<LogicalSize<f64>>)?;
    popup.set_size(size)?;
    popup.set_min_size(Some(size))?;
    popup.set_max_size(Some(size))?;

    // From the size just set rather than inner_size(), which lags behind a resize (and outer_size()
    // is not reliable before the window is mapped; the popup is undecorated anyway).
    let physical = ((width * scale).round() as u32, (height * scale).round() as u32);
    let (x, y) = popup_monitor::physical_bottom_right(
        (
            work_area.position.x,
            work_area.position.y,
            work_area.size.width,
            work_area.size.height,
        ),
        physical,
        margin,
    );
    popup.set_position(PhysicalPosition::new(x, y))?;
    Ok(())
}

/// Where the popup's top-left should be in logical px (what KWin rules expect), on the same
/// monitor as `position_bottom_right`. On Wayland the work area may not exclude
/// panels, so the margin is the only clearance.
#[cfg(target_os = "linux")]
pub(crate) fn logical_position<R: tauri::Runtime>(app: &impl Manager<R>) -> Option<(i32, i32)> {
    let monitor = popup_monitor::pick_monitor(app)?;
    let area = monitor.work_area();
    Some(popup_monitor::logical_bottom_right(
        (
            area.position.x,
            area.position.y,
            area.size.width,
            area.size.height,
        ),
        monitor.scale_factor(),
        popup_size(),
        POPUP_MARGIN,
    ))
}

/// Automatic show (time up, a new state, the popup's own re-shows). Does nothing while the manual
/// override is set (the user closed the popup by hand; only `show_manual` or a reset clears it),
/// and nothing while the day is not being tracked. The window manager forgets the popup's
/// position and always-on-top state while it is hidden, so both are applied again once it is
/// mapped. It is never given focus. "popup-shown" tells the popup it came back (only when it was
/// hidden, so the popup showing itself cannot loop).
#[cfg(desktop)]
pub fn show<R: tauri::Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    if OVERRIDE.load(Ordering::SeqCst) {
        return Ok(());
    }
    show_now(app)
}

/// The user opens the popup (header button, shortcut, starting the day): clears the manual close.
#[cfg(desktop)]
pub fn show_manual<R: tauri::Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    reset_override();
    show_now(app)
}

/// The user closes the popup ("×" or shortcut): it stays closed until the override is cleared.
#[cfg(desktop)]
pub fn dismiss<R: tauri::Runtime>(app: &AppHandle<R>) {
    OVERRIDE.store(true, Ordering::SeqCst);
    hide(app);
}

#[cfg(desktop)]
fn show_now<R: tauri::Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let popup = app.get_webview_window("popup").ok_or("popup window not found")?;
    let running = lock(&app.state::<AppState>())?.day_running(&tracking::today_key());
    if !running {
        return Ok(());
    }
    let was_hidden = !popup.is_visible().map_err(err)?;
    // Before `show` so it does not flash at the old spot, and after it because some window managers
    // move a window that was just mapped.
    position_bottom_right(app).map_err(err)?;
    popup.show().map_err(err)?;
    position_bottom_right(app).map_err(err)?;
    popup.set_always_on_top(true).map_err(err)?;
    if was_hidden {
        app.emit("popup-shown", ()).map_err(err)?;
    }
    Ok(())
}

/// Hides the popup (when the day stops).
#[cfg(desktop)]
pub fn hide<R: tauri::Runtime>(app: &AppHandle<R>) {
    if let Some(popup) = app.get_webview_window("popup") {
        let _ = popup.hide();
    }
}

/// The keyboard shortcut's action: hides the popup while it is shown, shows it while it is hidden
/// (`show` still applies its own rules, so nothing appears while the day is not tracked).
#[cfg(desktop)]
pub fn toggle<R: tauri::Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let popup = app.get_webview_window("popup").ok_or("popup window not found")?;
    if popup.is_visible().map_err(err)? {
        dismiss(app);
        Ok(())
    } else {
        show_manual(app)
    }
}

/// Mobile: there is no popup, so these do nothing (and there is no manual close to record).
#[cfg(mobile)]
mod stubs {
    use tauri::AppHandle;

    pub fn show<R: tauri::Runtime>(_app: &AppHandle<R>) -> Result<(), String> {
        Ok(())
    }

    pub fn show_manual<R: tauri::Runtime>(_app: &AppHandle<R>) -> Result<(), String> {
        Ok(())
    }

    pub fn hide<R: tauri::Runtime>(_app: &AppHandle<R>) {}

    pub fn dismiss<R: tauri::Runtime>(_app: &AppHandle<R>) {}
}
#[cfg(mobile)]
pub use stubs::*;

/// The header button: a manual open.
#[tauri::command]
pub fn show_popup(app: AppHandle) -> Result<(), String> {
    show_manual(&app)
}

/// The popup's own automatic shows (time up, a new state): ignored after a manual close.
#[tauri::command]
pub fn auto_show_popup(app: AppHandle) -> Result<(), String> {
    show(&app)
}

/// The popup's "×".
#[tauri::command]
pub fn dismiss_popup(app: AppHandle) {
    dismiss(&app);
}

/// The popup's hints: grows the popup upwards to the expanded size (its bottom-right corner stays) while
/// they show, and back to the normal size after.
#[tauri::command]
pub fn set_popup_expanded(app: AppHandle, expanded: bool) -> Result<(), String> {
    EXPANDED.store(expanded, Ordering::SeqCst);
    #[cfg(desktop)]
    position_bottom_right(&app).map_err(err)?;
    #[cfg(mobile)]
    let _ = app;
    Ok(())
}

/// The popup's built-in global key, for Settings > Shortcuts. `None` where the app registers no
/// key itself (Linux: Settings shows the command to bind in the desktop's settings instead).
#[tauri::command]
pub fn get_popup_shortcut() -> Option<&'static str> {
    cfg!(windows).then_some(WINDOWS_SHORTCUT)
}
