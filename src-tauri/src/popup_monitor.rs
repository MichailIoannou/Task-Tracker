//! Which monitor the timer popup sits on; the choice lives in `settings.json` (see `settings.rs`).

use serde::Serialize;
use tauri::{Manager, Monitor};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    name: String,
    width: u32,
    height: u32,
    primary: bool,
    chosen: bool,
}

fn chosen_name<R: tauri::Runtime>(app: &impl Manager<R>) -> Option<String> {
    crate::settings::popup_monitor(app)
}

/// The chosen monitor if connected, else the primary, else the current or first one.
pub(crate) fn pick_monitor<R: tauri::Runtime>(app: &impl Manager<R>) -> Option<Monitor> {
    let popup = app.get_webview_window("popup")?;
    let monitors = popup.available_monitors().unwrap_or_default();
    if let Some(name) = chosen_name(app) {
        match monitors.iter().find(|m| m.name() == Some(&name)) {
            Some(m) => return Some(m.clone()),
            None => eprintln!("warning: popup monitor \"{name}\" is not connected, using the primary"),
        }
    }
    popup
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| popup.current_monitor().ok().flatten())
        .or_else(|| monitors.into_iter().next())
}

/// Top-left in physical px that puts a `size` window `margin` px from the bottom-right
/// corner of the work area `(x, y, width, height)`.
pub(crate) fn physical_bottom_right(area: (i32, i32, u32, u32), size: (u32, u32), margin: i32) -> (i32, i32) {
    (
        area.0 + area.2 as i32 - size.0 as i32 - margin,
        area.1 + area.3 as i32 - size.1 as i32 - margin,
    )
}

/// The same corner in logical px (what KWin rules expect): the physical work area divided by
/// `scale`, minus the logical popup size and margin. Only the Linux KWin path uses it; the
/// unit tests build it everywhere.
#[cfg(any(target_os = "linux", test))]
pub(crate) fn logical_bottom_right(
    area: (i32, i32, u32, u32),
    scale: f64,
    size: (f64, f64),
    margin: f64,
) -> (i32, i32) {
    let x = (area.0 as f64 + area.2 as f64) / scale - size.0 - margin;
    let y = (area.1 as f64 + area.3 as f64) / scale - size.1 - margin;
    (x.round() as i32, y.round() as i32)
}

#[tauri::command]
pub fn get_popup_monitors(app: tauri::AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let popup = app.get_webview_window("popup").ok_or("popup window not found")?;
    let monitors = popup.available_monitors().map_err(|e| e.to_string())?;
    let primary = popup.primary_monitor().ok().flatten();
    let chosen = pick_monitor(&app);
    let is = |a: &Monitor, b: &Option<Monitor>| {
        b.as_ref()
            .is_some_and(|b| b.name() == a.name() && b.position() == a.position())
    };
    Ok(monitors
        .iter()
        .enumerate()
        .map(|(i, m)| MonitorInfo {
            name: m.name().cloned().unwrap_or_else(|| format!("Monitor {}", i + 1)),
            width: m.size().width,
            height: m.size().height,
            primary: is(m, &primary),
            chosen: is(m, &chosen),
        })
        .collect())
}

/// Saves the choice (`None` = primary) and moves the popup there at once.
#[tauri::command]
pub fn set_popup_monitor(app: tauri::AppHandle, name: Option<String>) -> Result<(), String> {
    app.state::<crate::settings::SettingsState>()
        .update(|s| s.popup_monitor = name)?;
    crate::popup::position_bottom_right(&app).map_err(|e| e.to_string())?;
    #[cfg(target_os = "linux")]
    if crate::kwin::is_kde_wayland() {
        if let Some(pos) = crate::popup::logical_position(&app) {
            crate::kwin::install_popup_rule(&app, pos);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const POPUP: (u32, u32) = (340, 140);

    #[test]
    fn primary_at_origin() {
        let area = (0, 0, 1920, 1080);
        assert_eq!(physical_bottom_right(area, POPUP, 16), (1564, 924));
        assert_eq!(logical_bottom_right(area, 1.0, (340.0, 140.0), 16.0), (1564, 924));
    }

    #[test]
    fn second_monitor_to_the_right() {
        let area = (1920, 0, 2560, 1440);
        assert_eq!(physical_bottom_right(area, POPUP, 16), (4124, 1284));
        assert_eq!(
            logical_bottom_right(area, 1.0, (340.0, 140.0), 16.0),
            (4124, 1284)
        );
    }

    #[test]
    fn scaled_monitor() {
        // 2x: physical popup 680x280, margin 32; logical work area 1920x1080 at x=0.
        let area = (0, 0, 3840, 2160);
        assert_eq!(physical_bottom_right(area, (680, 280), 32), (3128, 1848));
        assert_eq!(logical_bottom_right(area, 2.0, (340.0, 140.0), 16.0), (1564, 924));
        // Offset scaled monitor: logical x is the physical origin divided by the scale too.
        assert_eq!(
            logical_bottom_right((3840, 0, 3840, 2160), 2.0, (340.0, 140.0), 16.0),
            (3484, 924)
        );
    }
}
