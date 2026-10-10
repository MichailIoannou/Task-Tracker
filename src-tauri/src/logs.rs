use chrono::{DateTime, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    /// RFC 3339
    pub time: String,
    /// "info" | "warn" | "error"
    pub level: String,
    /// "main" | "popup" | "backend" | "system" (captured stderr of this process and WebKit)
    pub source: String,
    pub message: String,
}

pub struct LogState {
    pub entries: Mutex<Vec<LogEntry>>,
    pub db_path: PathBuf,
    pub dir: PathBuf,
}

/// Dev builds log into the project's own `logs` folder, release builds into the app log dir.
pub fn log_dir(app: &impl Manager<tauri::Wry>) -> tauri::Result<PathBuf> {
    if cfg!(debug_assertions) {
        let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
        Ok(manifest.parent().unwrap_or(manifest).join("logs"))
    } else {
        app.path().app_log_dir()
    }
}

impl LogState {
    pub fn load(db_path: PathBuf, dir: PathBuf) -> Self {
        let entries = fs::read_to_string(&db_path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        LogState {
            entries: Mutex::new(entries),
            db_path,
            dir,
        }
    }
}

pub fn format_line(e: &LogEntry) -> String {
    format!(
        "{} [{}] {}: {}",
        e.time,
        e.level.to_uppercase(),
        e.source,
        e.message
    )
}

fn is_today(time: &str) -> bool {
    DateTime::parse_from_rfc3339(time)
        .map(|t| t.with_timezone(&Local).date_naive() == Local::now().date_naive())
        .unwrap_or(false)
}

fn append_line(path: &Path, line: &str) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(f, "{line}");
    }
}

fn daily_file(dir: &Path) -> PathBuf {
    dir.join(format!("{}.log", Local::now().format("%Y-%m-%d")))
}

const ERRORS_KEEP_DAYS: i64 = 7;

/// Archive name for an `errors.log` last written on `file_day`, or None when it is from `today`.
pub fn errors_archive_name(file_day: NaiveDate, today: NaiveDate) -> Option<String> {
    (file_day < today).then(|| format!("errors-{}.log", file_day.format("%Y-%m-%d")))
}

/// True for an `errors-YYYY-MM-DD.log` archive older than `ERRORS_KEEP_DAYS`.
/// Daily `YYYY-MM-DD.log` files never start with `errors-`, so they never match.
pub fn is_expired_archive(name: &str, today: NaiveDate) -> bool {
    name.strip_prefix("errors-")
        .and_then(|rest| rest.strip_suffix(".log"))
        .and_then(|day| NaiveDate::parse_from_str(day, "%Y-%m-%d").ok())
        .is_some_and(|day| (today - day).num_days() > ERRORS_KEEP_DAYS)
}

/// Archives an `errors.log` left over from an earlier day as `errors-YYYY-MM-DD.log`
/// and deletes the archives that have expired.
fn roll_errors(dir: &Path, today: NaiveDate) {
    let current = dir.join("errors.log");
    let Ok(modified) = fs::metadata(&current).and_then(|m| m.modified()) else {
        return;
    };
    let file_day = DateTime::<Local>::from(modified).date_naive();
    let Some(archive) = errors_archive_name(file_day, today) else {
        return;
    };
    let _ = fs::rename(&current, dir.join(archive));
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            if is_expired_archive(&entry.file_name().to_string_lossy(), today) {
                let _ = fs::remove_file(entry.path());
            }
        }
    }
}

/// File-only write, usable from the panic hook (no state access).
pub fn write_files(dir: &Path, entry: &LogEntry) {
    let line = format_line(entry);
    append_line(&daily_file(dir), &line);
    if entry.level == "warn" || entry.level == "error" {
        roll_errors(dir, Local::now().date_naive());
        append_line(&dir.join("errors.log"), &line);
    }
}

fn save_db(path: &Path, entries: &[LogEntry]) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string(entries) {
        let _ = fs::write(path, json);
    }
}

pub fn append(state: &LogState, entry: LogEntry) {
    if let Ok(mut entries) = state.entries.lock() {
        entries.push(entry.clone());
        save_db(&state.db_path, &entries);
    }
    write_files(&state.dir, &entry);
}

/// Records an entry in the files and the log database and tells the Logs tab. Never fails the caller.
pub fn record<R: tauri::Runtime>(app: &AppHandle<R>, level: &str, source: &str, message: impl Into<String>) {
    let entry = LogEntry {
        time: Local::now().to_rfc3339(),
        level: level.into(),
        source: source.into(),
        message: message.into(),
    };
    if let Some(state) = app.try_state::<LogState>() {
        append(&state, entry.clone());
    }
    let _ = app.emit("log-added", &entry);
}

pub fn info<R: tauri::Runtime>(app: &AppHandle<R>, message: impl Into<String>) {
    record(app, "info", "backend", message);
}

/// The webview's warning on every `tauri dev` restart or page reload; harmless, so it is not recorded.
const DEV_IPC_FALLBACK_NOISE: &str =
    "IPC custom protocol failed, Tauri will now use the postMessage interface instead";

/// True for the webview IPC fallback warning when `debug` (a development build); never in release.
pub fn is_dev_ipc_noise(message: &str, debug: bool) -> bool {
    debug && message.starts_with(DEV_IPC_FALLBACK_NOISE)
}

#[tauri::command]
pub fn log_message(app: AppHandle, level: String, source: String, message: String) {
    if is_dev_ipc_noise(&message, cfg!(debug_assertions)) {
        return;
    }
    record(&app, &level, &source, message);
}

#[tauri::command]
pub fn get_logs(state: State<LogState>) -> Result<Vec<LogEntry>, String> {
    let entries = state.entries.lock().map_err(|e| e.to_string())?;
    Ok(entries.iter().filter(|e| is_today(&e.time)).cloned().collect())
}

#[tauri::command]
pub fn clear_logs(app: AppHandle, state: State<LogState>) -> Result<(), String> {
    let mut entries = state.entries.lock().map_err(|e| e.to_string())?;
    entries.clear();
    save_db(&state.db_path, &entries);
    if cfg!(debug_assertions) {
        let _ = fs::remove_file(daily_file(&state.dir));
    }
    app.emit("logs-cleared", ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_line() {
        let e = LogEntry {
            time: "2026-01-02T03:04:05+00:00".into(),
            level: "warn".into(),
            source: "main".into(),
            message: "hi".into(),
        };
        assert_eq!(format_line(&e), "2026-01-02T03:04:05+00:00 [WARN] main: hi");
    }

    #[test]
    fn errors_log_rolls_over_on_a_new_day() {
        let d = |s: &str| NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap();
        assert_eq!(
            errors_archive_name(d("2026-10-08"), d("2026-10-09")).as_deref(),
            Some("errors-2026-10-08.log")
        );
        assert_eq!(errors_archive_name(d("2026-10-09"), d("2026-10-09")), None);
    }

    #[test]
    fn old_error_archives_expire_but_daily_logs_are_kept() {
        let today = NaiveDate::from_ymd_opt(2026, 10, 9).unwrap();
        assert!(!is_expired_archive("errors-2026-10-02.log", today));
        assert!(is_expired_archive("errors-2026-10-01.log", today));
        assert!(!is_expired_archive("2026-10-01.log", today));
        assert!(!is_expired_archive("errors.log", today));
        assert!(!is_expired_archive("errors-garbage.log", today));
    }

    #[test]
    fn dev_ipc_fallback_warning_is_dropped_only_in_debug_builds() {
        let msg =
            "IPC custom protocol failed, Tauri will now use the postMessage interface instead\nLoad failed";
        assert!(is_dev_ipc_noise(msg, true));
        assert!(!is_dev_ipc_noise(msg, false));
        assert!(!is_dev_ipc_noise("something else", true));
    }

    #[test]
    fn today_filter() {
        assert!(is_today(&Local::now().to_rfc3339()));
        assert!(!is_today("2001-01-01T00:00:00+00:00"));
        assert!(!is_today("garbage"));
    }
}
