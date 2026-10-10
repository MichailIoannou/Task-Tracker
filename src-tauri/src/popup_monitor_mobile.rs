//! Mobile stand-in for `popup_monitor.rs`: there is no popup window, hence no monitor to choose.
//! The commands stay registered so the frontend's calls do not fail.

/// No monitors: the frontend hides the setting.
#[tauri::command]
pub fn get_popup_monitors() -> Result<Vec<String>, String> {
    Ok(Vec::new())
}

#[tauri::command]
pub fn set_popup_monitor(_name: Option<String>) -> Result<(), String> {
    Ok(())
}
