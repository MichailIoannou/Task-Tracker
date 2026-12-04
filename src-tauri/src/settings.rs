//! Per-device settings kept in their own `settings.json` (not in the data file) because Rust needs
//! them at start-up, before any window script runs. One file on every platform (the app data dir):
//! the popup monitor and the decorations are read on desktop only, the minimum segment on all of them. The whole file is
//! loaded once into `SettingsState`; commands change the state and rewrite the file, and the
//! tracking code reads the state, never the file.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{Manager, Runtime};

/// A stretch shorter than this many seconds is given to the task switched to (0: off).
pub const DEFAULT_MIN_SEGMENT_SECS: u64 = 60;
pub const MAX_MIN_SEGMENT_SECS: u64 = 3600;

/// The automatic breaks (desktop, `auto_break.rs`): a break when the screen is locked (the task
/// continues on unlock) and one after `idle_mins` without keyboard or mouse input, dated back to
/// when the input stopped.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct AutoBreak {
    pub on_lock: bool,
    pub on_idle: bool,
    pub idle_mins: u64,
}

pub const DEFAULT_IDLE_MINS: u64 = 10;
pub const MAX_IDLE_MINS: u64 = 240;

impl Default for AutoBreak {
    fn default() -> Self {
        AutoBreak {
            on_lock: true,
            on_idle: true,
            idle_mins: DEFAULT_IDLE_MINS,
        }
    }
}

/// The onboarding hints (the frontend's `hints/state.ts`): on / off and the ids of the hint sequences
/// already seen. Rust only keeps them; the frontend decides what they mean.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Hints {
    pub on: bool,
    pub seen: Vec<String>,
}

fn default_min_segment_secs() -> u64 {
    DEFAULT_MIN_SEGMENT_SECS
}

fn default_true() -> bool {
    true
}

/// A missing field takes its default, so older files load unchanged.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    /// `null` / absent means the primary monitor. Only read on desktop.
    #[serde(default)]
    pub popup_monitor: Option<String>,
    #[serde(default = "default_min_segment_secs")]
    pub min_segment_secs: u64,
    /// The main window's native title bar and borders (desktop). Off: the page draws its own bar.
    #[serde(default = "default_true")]
    pub native_decorations: bool,
    /// Skip a tab's opening animation if it ran in the last 30 minutes.
    #[serde(default = "default_true")]
    pub skip_recent_animations: bool,
    /// Long status lists scale and fade toward the viewport edges like a picker wheel.
    #[serde(default = "default_true")]
    pub wheel_effect: bool,
    /// A dragged task card also carries its text line, so other programs can take it (a text-file icon shows beside the pointer).
    #[serde(default)]
    pub drag_as_text: bool,
    #[serde(default)]
    pub auto_break: AutoBreak,
    /// Look for a new version at start and every few hours (the page runs the checks).
    #[serde(default = "default_true")]
    pub auto_check_updates: bool,
    /// Open What's new once on the first start of a new version.
    #[serde(default = "default_true")]
    pub whats_new_after_update: bool,
    /// The app version that last started on this device; absent on a fresh install.
    #[serde(default)]
    pub last_seen_version: Option<String>,
    /// The version the last update came from (What's new tags it "Updated from").
    #[serde(default)]
    pub updated_from: Option<String>,
    /// A version the user chose to skip: background checks do not announce it.
    #[serde(default)]
    pub skipped_version: Option<String>,
    /// Absent until the frontend's first start decides (a fresh install gets the welcome; a file from
    /// before hints existed belongs to someone who knows the app).
    #[serde(default)]
    pub hints: Option<Hints>,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            popup_monitor: None,
            min_segment_secs: DEFAULT_MIN_SEGMENT_SECS,
            native_decorations: true,
            skip_recent_animations: true,
            wheel_effect: true,
            drag_as_text: false,
            auto_break: AutoBreak::default(),
            auto_check_updates: true,
            whats_new_after_update: true,
            last_seen_version: None,
            updated_from: None,
            skipped_version: None,
            hints: None,
        }
    }
}

pub struct SettingsState {
    path: Option<PathBuf>,
    pub settings: Mutex<Settings>,
}

impl SettingsState {
    /// Loads the file (see `load`). The error, when the file was damaged, is returned for the caller
    /// to log once the log state exists.
    pub fn load(path: Option<PathBuf>) -> (Self, Option<String>) {
        let (settings, error) = match path.as_deref() {
            Some(p) => load(p, chrono::Local::now()),
            None => (Settings::default(), None),
        };
        let state = SettingsState {
            path,
            settings: Mutex::new(settings),
        };
        (state, error)
    }

    /// Reads one value out of the settings.
    pub fn read<T>(&self, f: impl FnOnce(&Settings) -> T) -> Result<T, String> {
        let s = self.settings.lock().map_err(|e| e.to_string())?;
        Ok(f(&s))
    }

    /// Changes the settings and rewrites the file; the state keeps the change even if writing fails.
    pub fn update(&self, f: impl FnOnce(&mut Settings)) -> Result<(), String> {
        let mut s = self.settings.lock().map_err(|e| e.to_string())?;
        f(&mut s);
        match &self.path {
            Some(path) => save(path, &s),
            None => Err("no app data dir".into()),
        }
    }
}

pub fn settings_path<R: Runtime>(app: &impl Manager<R>) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("settings.json"))
}

/// A missing file gives the defaults, silently. One that cannot be read or parsed gives the
/// defaults too, and is renamed to `settings.broken-<ts>.json` beside it so the next change does not
/// overwrite it; the error says what happened.
fn load(path: &Path, now: chrono::DateTime<chrono::Local>) -> (Settings, Option<String>) {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return (Settings::default(), None),
        Err(e) => {
            let error = set_aside(path, now, format!("could not be read ({e})"));
            return (Settings::default(), Some(error));
        }
    };
    match serde_json::from_str(&text) {
        Ok(settings) => (settings, None),
        Err(e) => {
            let error = set_aside(path, now, format!("could not be parsed ({e})"));
            (Settings::default(), Some(error))
        }
    }
}

/// Moves a damaged settings file aside and describes it, `reason` being why it was not loaded.
fn set_aside(path: &Path, now: chrono::DateTime<chrono::Local>, reason: String) -> String {
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("settings");
    let name = format!("{stem}.broken-{}.json", now.format("%Y-%m-%d-%H-%M-%S"));
    let target = path.with_file_name(name);
    match std::fs::rename(path, &target) {
        Ok(()) => format!(
            "{} {reason}; using the defaults, the file was moved to {}",
            path.display(),
            target.display()
        ),
        Err(e) => format!(
            "{} {reason}; using the defaults, and the file could not be moved aside ({e}), so the next settings change replaces it",
            path.display()
        ),
    }
}

fn save(path: &Path, settings: &Settings) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    // Write beside the target, flush, then rename, like the data file.
    crate::atomic_write::write(path, text).map_err(|e| e.to_string())
}

/// Reads one value out of the managed settings; `None` without managed state (bare test apps) or when the lock is poisoned.
fn peek<R: Runtime, T>(app: &impl Manager<R>, f: impl FnOnce(&Settings) -> T) -> Option<T> {
    let state = app.try_state::<SettingsState>()?;
    let s = state.settings.lock().ok()?;
    Some(f(&s))
}

/// The chosen popup monitor's name (desktop).
#[cfg(desktop)]
pub fn popup_monitor<R: Runtime>(app: &impl Manager<R>) -> Option<String> {
    peek(app, |s| s.popup_monitor.clone()).flatten()
}

/// The one accessor the tracking code uses: the minimum segment in seconds (state, no file read).
/// Without managed state (bare test apps) the default.
pub fn min_segment_secs<R: Runtime>(app: &impl Manager<R>) -> u64 {
    peek(app, |s| s.min_segment_secs).unwrap_or(DEFAULT_MIN_SEGMENT_SECS)
}

/// Start-up: creates the main window (`"create": false` in tauri.conf.json) already without its native frame
/// when the setting is off. tao only turns on client-side decorations on Wayland while it builds the window
/// (platform_impl/linux/window.rs); a later `set_decorations` is not honoured there.
#[cfg(desktop)]
pub fn create_main_window<R: Runtime>(app: &impl Manager<R>) -> tauri::Result<()> {
    let native = peek(app, |s| s.native_decorations).unwrap_or(true);
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "main")
        .cloned();
    let Some(config) = config else {
        return Err(tauri::Error::Io(std::io::Error::other(
            "no window labelled \"main\" in tauri.conf.json",
        )));
    };
    tauri::WebviewWindowBuilder::from_config(app, &config)?
        .decorations(native)
        .build()?;
    Ok(())
}

/// Whether the main window really has its native frame now (it can differ from the setting until a restart).
/// The page draws its own title bar when it has not.
#[tauri::command]
pub fn get_window_decorated(app: tauri::AppHandle) -> bool {
    #[cfg(desktop)]
    if let Some(main) = app.get_webview_window("main") {
        return main.is_decorated().unwrap_or(true);
    }
    #[cfg(mobile)]
    let _ = app;
    true
}

/// Applies the native frame setting at once to the main window where the platform allows (the popup
/// is always frameless); on Wayland and the phone it is only stored and the window follows it at the
/// next start.
fn apply_native_decorations(app: &tauri::AppHandle, on: bool) -> Result<(), String> {
    #[cfg(all(desktop, target_os = "linux"))]
    let live = !crate::kwin::is_wayland();
    #[cfg(all(desktop, not(target_os = "linux")))]
    let live = true;
    #[cfg(desktop)]
    if let Some(main) = app.get_webview_window("main").filter(|_| live) {
        main.set_decorations(on).map_err(|e| e.to_string())?;
    }
    #[cfg(mobile)]
    let _ = (app, on);
    Ok(())
}

/// The automatic-break settings the watcher reads every round (state, no file read).
#[cfg(desktop)]
pub fn auto_break<R: Runtime>(app: &impl Manager<R>) -> AutoBreak {
    peek(app, |s| s.auto_break).unwrap_or_default()
}

/// A change to some of the settings: each field that is present replaces the stored one. The popup
/// monitor is not here (`popup_monitor::set_popup_monitor`, which checks the name).
#[derive(Deserialize, Default, Debug)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SettingsPatch {
    /// Takes effect on the next switch. Clamped to 0..=3600.
    pub min_segment_secs: Option<u64>,
    /// Applied live where the platform allows (see `apply_native_decorations`).
    pub native_decorations: Option<bool>,
    pub skip_recent_animations: Option<bool>,
    pub wheel_effect: Option<bool>,
    pub drag_as_text: Option<bool>,
    /// The whole automatic-break group; takes effect within the watcher's next round. The idle
    /// time is clamped to 1..=240 minutes.
    pub auto_break: Option<AutoBreak>,
    pub auto_check_updates: Option<bool>,
    pub whats_new_after_update: Option<bool>,
    /// The version strings are set, never cleared (a later version replaces them).
    pub last_seen_version: Option<String>,
    pub updated_from: Option<String>,
    pub skipped_version: Option<String>,
    /// Replaces the whole hints state.
    pub hints: Option<Hints>,
}

impl Settings {
    /// Applies `patch`, clamping what has a range.
    pub fn apply(&mut self, patch: SettingsPatch) {
        if let Some(secs) = patch.min_segment_secs {
            self.min_segment_secs = secs.min(MAX_MIN_SEGMENT_SECS);
        }
        if let Some(on) = patch.native_decorations {
            self.native_decorations = on;
        }
        if let Some(on) = patch.skip_recent_animations {
            self.skip_recent_animations = on;
        }
        if let Some(on) = patch.wheel_effect {
            self.wheel_effect = on;
        }
        if let Some(on) = patch.drag_as_text {
            self.drag_as_text = on;
        }
        if let Some(value) = patch.auto_break {
            let idle_mins = value.idle_mins.clamp(1, MAX_IDLE_MINS);
            self.auto_break = AutoBreak { idle_mins, ..value };
        }
        if let Some(on) = patch.auto_check_updates {
            self.auto_check_updates = on;
        }
        if let Some(on) = patch.whats_new_after_update {
            self.whats_new_after_update = on;
        }
        if let Some(v) = patch.last_seen_version {
            self.last_seen_version = Some(v);
        }
        if let Some(v) = patch.updated_from {
            self.updated_from = Some(v);
        }
        if let Some(v) = patch.skipped_version {
            self.skipped_version = Some(v);
        }
        if let Some(hints) = patch.hints {
            self.hints = Some(hints);
        }
    }
}

// Uses `read`, not `peek`: as a command it always has the managed state, and `read` returns a
// poisoned-lock error to the caller, where `peek` would quietly hand back the default.
/// All the settings as stored.
#[tauri::command]
pub fn get_settings(state: tauri::State<SettingsState>) -> Result<Settings, String> {
    state.read(|s| s.clone())
}

/// Changes the settings named in `patch` (clamped), rewrites the file and returns all the settings
/// as they now are. A new window-frame setting is applied first (a failure there changes nothing).
#[tauri::command]
pub fn update_settings(
    app: tauri::AppHandle,
    state: tauri::State<SettingsState>,
    patch: SettingsPatch,
) -> Result<Settings, String> {
    if let Some(on) = patch.native_decorations {
        apply_native_decorations(&app, on)?;
    }
    let mut updated = Settings::default();
    state.update(|s| {
        s.apply(patch);
        updated = s.clone();
    })?;
    Ok(updated)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_fields_take_their_defaults() {
        let s: Settings = serde_json::from_str("{}").unwrap();
        assert!(s.skip_recent_animations && s.wheel_effect && !s.drag_as_text);
        assert_eq!((s.popup_monitor, s.min_segment_secs), (None, 60));
        let s: Settings = serde_json::from_str(r#"{"popupMonitor":"DP-2"}"#).unwrap();
        assert_eq!(
            (s.popup_monitor.as_deref(), s.min_segment_secs),
            (Some("DP-2"), 60)
        );
        let s: Settings = serde_json::from_str(r#"{"minSegmentSecs":0}"#).unwrap();
        assert_eq!(s.min_segment_secs, 0);
    }

    #[test]
    fn auto_break_defaults_on_with_ten_minutes_and_loads_partly() {
        let s: Settings = serde_json::from_str("{}").unwrap();
        assert_eq!(
            s.auto_break,
            AutoBreak {
                on_lock: true,
                on_idle: true,
                idle_mins: 10
            }
        );
        let s: Settings = serde_json::from_str(r#"{"autoBreak":{"onIdle":false}}"#).unwrap();
        assert_eq!(
            s.auto_break,
            AutoBreak {
                on_lock: true,
                on_idle: false,
                idle_mins: 10
            }
        );
    }

    #[test]
    fn native_decorations_default_on_and_load_off() {
        assert!(Settings::default().native_decorations);
        let s: Settings = serde_json::from_str(r#"{"popupMonitor":"DP-2"}"#).unwrap();
        assert!(s.native_decorations);
        let s: Settings = serde_json::from_str(r#"{"nativeDecorations":false}"#).unwrap();
        assert!(!s.native_decorations);
    }

    #[test]
    fn a_change_is_written_and_keeps_the_other_fields() {
        let path = std::env::temp_dir().join(format!("task-tracker-settings-{}.json", uuid::Uuid::new_v4()));
        std::fs::write(&path, r#"{"popupMonitor":"DP-2"}"#).unwrap();
        let (state, error) = SettingsState::load(Some(path.clone()));
        assert_eq!(error, None);
        state.update(|s| s.min_segment_secs = 30).unwrap();
        let (again, _) = load(&path, chrono::Local::now());
        let _ = std::fs::remove_file(&path);
        assert_eq!(
            (again.popup_monitor.as_deref(), again.min_segment_secs),
            (Some("DP-2"), 30)
        );
    }

    fn temp_dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("tt-settings-{name}-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn a_good_file_loads_as_it_is() {
        let dir = temp_dir("good");
        let path = dir.join("settings.json");
        std::fs::write(&path, r#"{"minSegmentSecs":5,"wheelEffect":false}"#).unwrap();
        let (state, error) = SettingsState::load(Some(path.clone()));
        let s = state.read(|s| s.clone()).unwrap();
        assert_eq!((s.min_segment_secs, s.wheel_effect, error), (5, false, None));
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_missing_file_gives_the_defaults_silently() {
        let dir = temp_dir("missing");
        let (state, error) = SettingsState::load(Some(dir.join("settings.json")));
        assert_eq!(state.read(|s| s.clone()).unwrap(), Settings::default());
        assert_eq!(error, None);
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_broken_file_is_moved_aside_and_reported() {
        let dir = temp_dir("broken");
        let path = dir.join("settings.json");
        std::fs::write(&path, b"{ not json").unwrap();
        let (state, error) = SettingsState::load(Some(path.clone()));
        assert_eq!(state.read(|s| s.clone()).unwrap(), Settings::default());
        let error = error.expect("an error");
        assert!(error.contains("could not be parsed"), "{error}");
        assert!(!path.exists());
        let moved: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .map(|e| e.unwrap().path())
            .collect();
        assert_eq!(moved.len(), 1);
        let name = moved[0].file_name().unwrap().to_string_lossy().into_owned();
        assert!(
            name.starts_with("settings.broken-") && name.ends_with(".json"),
            "{name}"
        );
        assert!(error.contains(&name), "{error}");
        assert_eq!(std::fs::read(&moved[0]).unwrap(), b"{ not json");
        // The next change writes a fresh file and leaves the broken copy alone.
        state.update(|s| s.wheel_effect = false).unwrap();
        assert_eq!(std::fs::read(&moved[0]).unwrap(), b"{ not json");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_patch_changes_only_its_fields_and_clamps() {
        let mut s = Settings {
            popup_monitor: Some("DP-2".into()),
            ..Settings::default()
        };
        let patch: SettingsPatch =
            serde_json::from_str(r#"{"minSegmentSecs":99999,"wheelEffect":false}"#).unwrap();
        s.apply(patch);
        assert_eq!(s.min_segment_secs, MAX_MIN_SEGMENT_SECS);
        assert!(!s.wheel_effect);
        let untouched = Settings {
            popup_monitor: Some("DP-2".into()),
            min_segment_secs: MAX_MIN_SEGMENT_SECS,
            wheel_effect: false,
            ..Settings::default()
        };
        assert_eq!(s, untouched);
        let patch: SettingsPatch = serde_json::from_str(
            r#"{"autoBreak":{"onLock":false,"onIdle":true,"idleMins":0},"dragAsText":true}"#,
        )
        .unwrap();
        s.apply(patch);
        assert_eq!(
            (s.auto_break, s.drag_as_text),
            (
                AutoBreak {
                    on_lock: false,
                    on_idle: true,
                    idle_mins: 1
                },
                true
            )
        );
        let patch: SettingsPatch =
            serde_json::from_str(r#"{"autoBreak":{"onLock":true,"onIdle":true,"idleMins":999}}"#).unwrap();
        s.apply(patch);
        assert_eq!(s.auto_break.idle_mins, MAX_IDLE_MINS);
        assert!(serde_json::from_str::<SettingsPatch>(r#"{"popupMonitor":"x"}"#).is_err());
    }

    #[test]
    fn update_settings_default_on_and_versions_absent() {
        let s: Settings = serde_json::from_str("{}").unwrap();
        assert!(s.auto_check_updates && s.whats_new_after_update);
        assert_eq!(
            (s.last_seen_version, s.updated_from, s.skipped_version),
            (None, None, None)
        );
        let mut s = Settings::default();
        let patch: SettingsPatch = serde_json::from_str(
            r#"{"autoCheckUpdates":false,"lastSeenVersion":"1.06","updatedFrom":"1.05a"}"#,
        )
        .unwrap();
        s.apply(patch);
        assert!(!s.auto_check_updates && s.whats_new_after_update);
        assert_eq!(s.last_seen_version.as_deref(), Some("1.06"));
        assert_eq!(s.updated_from.as_deref(), Some("1.05a"));
        // Absent from a patch: kept.
        s.apply(serde_json::from_str(r#"{"skippedVersion":"1.07"}"#).unwrap());
        assert_eq!(
            (s.last_seen_version.as_deref(), s.skipped_version.as_deref()),
            (Some("1.06"), Some("1.07"))
        );
    }

    #[test]
    fn hints_start_undecided_and_a_patch_replaces_them() {
        let mut s: Settings = serde_json::from_str(r#"{"wheelEffect":false}"#).unwrap();
        assert_eq!(s.hints, None);
        let patch: SettingsPatch =
            serde_json::from_str(r#"{"hints":{"on":true,"seen":["firstRun"]}}"#).unwrap();
        s.apply(patch);
        let hints = Hints {
            on: true,
            seen: vec!["firstRun".into()],
        };
        assert_eq!(s.hints.as_ref(), Some(&hints));
        // A patch without hints, or with null, leaves them.
        s.apply(serde_json::from_str(r#"{"hints":null}"#).unwrap());
        assert_eq!(s.hints.as_ref(), Some(&hints));
        let text = serde_json::to_string(&s).unwrap();
        assert!(
            text.contains(r#""hints":{"on":true,"seen":["firstRun"]}"#),
            "{text}"
        );
    }
}
