//! The timer popup window: show / hide (only while the day is tracked), bottom-right position.
//! Desktop only. On mobile there is no popup window (notifications take its place, see
//! `notify.rs`), so `show` and `hide` do nothing there and callers need no cfg.

#[cfg(desktop)]
use crate::commands::{err, lock, AppState};
#[cfg(desktop)]
use crate::popup_monitor;
#[cfg(desktop)]
use crate::tracking;
use tauri::AppHandle;
#[cfg(desktop)]
use tauri::{Emitter, LogicalSize, Manager, PhysicalPosition};

#[cfg(desktop)]
const POPUP_MARGIN: f64 = 16.0;
#[cfg(desktop)]
const POPUP_SIZE: (f64, f64) = (340.0, 140.0);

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

    let margin = (POPUP_MARGIN * monitor.scale_factor()).round() as i32;
    let work_area = monitor.work_area();
    // outer_size() is not reliable before the window is mapped; the popup is undecorated anyway.
    let size = popup.inner_size()?;

    let (x, y) = popup_monitor::physical_bottom_right(
        (
            work_area.position.x,
            work_area.position.y,
            work_area.size.width,
            work_area.size.height,
        ),
        (size.width, size.height),
        margin,
    );
    popup.set_position(PhysicalPosition::new(x, y))?;
    // Not `resizable: false` in the config: GTK then freezes the window at its natural
    // size (200px high) instead of the configured 140.
    let size = LogicalSize::new(POPUP_SIZE.0, POPUP_SIZE.1);
    popup.set_min_size(Some(size))?;
    popup.set_max_size(Some(size))?;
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
        POPUP_SIZE,
        POPUP_MARGIN,
    ))
}

/// Shows the popup, unless the day is not being tracked. The window manager forgets the popup's
/// position and always-on-top state while it is hidden, so both are applied again once it is
/// mapped. It is never given focus. "popup-shown" tells the popup it came back (only when it was
/// hidden, so the popup showing itself cannot loop).
#[cfg(desktop)]
pub fn show<R: tauri::Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let popup = app.get_webview_window("popup").ok_or("popup window not found")?;
    let running = lock(&app.state::<AppState>())?.day_running(&tracking::today_key());
    if !running {
        return Ok(());
    }
    let was_hidden = !popup.is_visible().map_err(err)?;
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

/// Mobile: there is no popup.
#[cfg(mobile)]
pub fn show<R: tauri::Runtime>(_app: &AppHandle<R>) -> Result<(), String> {
    Ok(())
}

/// Mobile: there is no popup.
#[cfg(mobile)]
pub fn hide<R: tauri::Runtime>(_app: &AppHandle<R>) {}

#[tauri::command]
pub fn show_popup(app: AppHandle) -> Result<(), String> {
    show(&app)
}
