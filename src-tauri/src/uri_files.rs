//! Export / import through a `content://` address (Android). The system file pickers hand out
//! such addresses, which `std::fs` cannot open; the fs plugin's Rust API opens them through the
//! content resolver (and needs no JS permission). Desktop uses the path-based commands instead.

use crate::commands::{err, import_text, lock, AppState};
use std::fs::File;
use tauri::{AppHandle, State};

/// Opens the picked `uri` for reading or for (truncating) writing.
fn open_uri(app: &AppHandle, uri: &str, write: bool) -> Result<File, String> {
    #[cfg(mobile)]
    {
        use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};
        let mut options = OpenOptions::new();
        if write {
            options.read(false).write(true).truncate(true);
        } else {
            options.read(true);
        }
        let url = uri.parse().map_err(err)?;
        app.fs().open(FilePath::Url(url), options).map_err(err)
    }
    #[cfg(not(mobile))]
    {
        let _ = (app, uri, write);
        Err("content addresses exist on Android only".to_string())
    }
}

#[tauri::command]
pub fn export_to_uri(app: AppHandle, state: State<AppState>, uri: String) -> Result<(), String> {
    use std::io::Write;
    let text = lock(&state)?.to_json()?;
    let mut file = open_uri(&app, &uri, true)?;
    file.write_all(text.as_bytes()).map_err(err)?;
    file.flush().map_err(err)
}

#[tauri::command]
pub fn import_from_uri(app: AppHandle, uri: String) -> Result<(), String> {
    use std::io::Read;
    let mut text = String::new();
    open_uri(&app, &uri, false)?
        .read_to_string(&mut text)
        .map_err(err)?;
    import_text(&app, &text)
}
