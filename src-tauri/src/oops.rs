use crate::store::Store;

use chrono::{DateTime, Local};
use serde::Serialize;
use std::path::Path;
use std::sync::Mutex;
use tauri::State;

/// A problem the user is told about in a popup; the frontend mirrors this union.
#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Oops {
    /// `path` is where the damaged file was moved to (or where it still is, if it could not be moved).
    CorruptData { path: String, reason: String },
    /// Tracking was running when the app stopped, over an hour ago; `stopped_at` is RFC 3339.
    InterruptedTracking {
        task_id: String,
        title: String,
        stopped_at: String,
        elapsed_secs: u64,
    },
}

impl Oops {
    fn kind(&self) -> &'static str {
        match self {
            Oops::CorruptData { .. } => "corruptData",
            Oops::InterruptedTracking { .. } => "interruptedTracking",
        }
    }
}

pub struct OopsState(pub Mutex<Vec<Oops>>);

/// Loads the store; a damaged file is renamed aside (never deleted) and an empty store is used.
#[cfg(test)]
pub fn load_or_set_aside(path: &Path, now: DateTime<Local>) -> (Store, Option<Oops>) {
    load_with_policy(path, now, !cfg!(debug_assertions))
}

/// With `set_aside` false (debug builds) a damaged file is left untouched and saving to it is
/// blocked until restart, so the empty store never overwrites it.
#[cfg(test)]
pub fn load_with_policy(path: &Path, now: DateTime<Local>, set_aside: bool) -> (Store, Option<Oops>) {
    let (store, oops, _) = load_noting(path, now, set_aside);
    (store, oops)
}

/// The startup load: like `load_or_set_aside`, plus log lines for what the load-time stretch
/// merge joined. When that changed a tracked total, the file as it is on disk is first copied to
/// `data.pre-merge-<ts>.json` (before anything can be saved); a failed copy is only logged.
pub fn load_for_startup(path: &Path, now: DateTime<Local>) -> (Store, Option<Oops>, Vec<String>) {
    let (store, oops, notes) = load_noting(path, now, !cfg!(debug_assertions));
    let mut lines: Vec<String> = notes.iter().map(|n| n.log_line()).collect();
    if crate::store::needs_pre_merge_copy(&notes) {
        let name = format!("{}.json", pre_merge_stem(path, now));
        let target = path.with_file_name(name);
        lines.push(match std::fs::copy(path, &target) {
            Ok(_) => format!(
                "copied data.json to {} before the merge is saved",
                target.display()
            ),
            Err(e) => format!(
                "could not copy data.json to {} before the merge: {e}",
                target.display()
            ),
        });
    }
    (store, oops, lines)
}

fn pre_merge_stem(path: &Path, now: DateTime<Local>) -> String {
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("data");
    format!("{stem}.pre-merge-{}", now.format("%Y-%m-%d-%H-%M-%S"))
}

fn load_noting(
    path: &Path,
    now: DateTime<Local>,
    set_aside: bool,
) -> (Store, Option<Oops>, Vec<crate::store::MergeNote>) {
    let reason = match read_store(path) {
        Ok((store, notes)) => return (store, None, notes),
        Err(reason) => reason,
    };
    if !set_aside {
        crate::store::block_saving(path);
        let oops = Oops::CorruptData {
            path: path.display().to_string(),
            reason: format!(
                "{reason} (debug build: the file was left untouched and saving is disabled until restart)"
            ),
        };
        return (Store::default().migrated(), Some(oops), vec![]);
    }
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("data");
    let name = format!("{stem}.broken-{}.json", now.format("%Y-%m-%d-%H-%M-%S"));
    let target = path.with_file_name(name);
    // If it cannot be moved aside (or could not even be read, e.g. locked by antivirus or a sync
    // tool) the file may still hold good data: block saving so the empty store never replaces it.
    let (shown, reason) = match std::fs::rename(path, &target) {
        Ok(()) => (target, reason),
        Err(e) => {
            crate::store::block_saving(path);
            (
                path.to_path_buf(),
                format!(
                    "{reason} (the file could not be moved aside either: {e}; it was left untouched, and changes are not saved until the app restarts)"
                ),
            )
        }
    };
    let oops = Oops::CorruptData {
        path: shown.display().to_string(),
        reason,
    };
    (Store::default().migrated(), Some(oops), vec![])
}

fn read_store(path: &Path) -> Result<(Store, Vec<crate::store::MergeNote>), String> {
    if !path.exists() {
        return Ok(Store::default().migrated_noting());
    }
    let text = std::fs::read_to_string(path).map_err(|e| format!("could not read the file: {e}"))?;
    Store::from_json_noting(&text)
}

#[tauri::command]
pub fn get_oops(state: State<OopsState>) -> Vec<Oops> {
    state.0.lock().map(|v| v.clone()).unwrap_or_default()
}

#[tauri::command]
pub fn dismiss_oops(state: State<OopsState>, kind: String) {
    if let Ok(mut v) = state.0.lock() {
        v.retain(|o| o.kind() != kind);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("tt-oops-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn garbage_file_is_moved_aside() {
        let dir = temp_dir("garbage");
        let path = dir.join("data.json");
        std::fs::write(&path, b"{ not json").unwrap();
        let (store, oops) = load_with_policy(&path, Local::now(), true);
        assert!(store.tasks.is_empty());
        assert!(!path.exists());
        let Some(Oops::CorruptData { path: moved, reason }) = oops else {
            panic!("no oops")
        };
        assert!(!reason.is_empty());
        assert!(moved.contains("data.broken-"));
        assert_eq!(std::fs::read(&moved).unwrap(), b"{ not json");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_pre_merge_copy_is_made_only_when_a_total_changed() {
        use crate::store::{NewTask, Stretch, TaskStatus};
        let overlapping_store = |overlap: bool| {
            let mut s = Store::default();
            let t = s.create_task(NewTask {
                title: "Loop 1".into(),
                date: Some("2026-01-02".into()),
                duration: 1.0,
                status: TaskStatus::Todo,
                tag_ids: vec![],
            });
            let sp = |a: &str, b: &str| {
                Stretch::tracked(format!("2026-03-10T{a}+00:00"), format!("2026-03-10T{b}+00:00"))
            };
            let k = s.tasks.iter_mut().find(|k| k.id == t.id).unwrap();
            k.stretches = vec![
                sp("09:00:00", "09:40:00"),
                sp(if overlap { "09:30:00" } else { "09:40:00" }, "10:00:00"),
            ];
            k.tracked_secs = if overlap { 3000 } else { 3600 };
            s
        };
        let dir = temp_dir("premerge");
        let path = dir.join("data.json");
        std::fs::write(&path, serde_json::to_string(&overlapping_store(true)).unwrap()).unwrap();
        let before = std::fs::read(&path).unwrap();
        let (store, _, lines) = load_for_startup(&path, Local::now());
        assert_eq!(store.tasks[0].stretches.len(), 1);
        assert!(lines[0].contains("overlapped"));
        assert_eq!(std::fs::read(&path).unwrap(), before);
        let copies: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().contains(".pre-merge-"))
            .collect();
        assert_eq!(copies.len(), 1);
        assert_eq!(std::fs::read(copies[0].path()).unwrap(), before);
        let _ = std::fs::remove_dir_all(&dir);

        let dir = temp_dir("premerge-touch");
        let path = dir.join("data.json");
        std::fs::write(&path, serde_json::to_string(&overlapping_store(false)).unwrap()).unwrap();
        let (_, _, lines) = load_for_startup(&path, Local::now());
        assert_eq!(lines.len(), 1);
        assert!(lines[0].contains("unchanged"));
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn valid_file_loads_untouched() {
        let dir = temp_dir("valid");
        let path = dir.join("data.json");
        Store::default().save(&path).unwrap();
        let before = std::fs::read(&path).unwrap();
        let (_, oops) = load_or_set_aside(&path, Local::now());
        assert!(oops.is_none());
        assert_eq!(std::fs::read(&path).unwrap(), before);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_file_is_empty_store() {
        let dir = temp_dir("missing");
        let path = dir.join("data.json");
        let (store, oops) = load_or_set_aside(&path, Local::now());
        assert!(store.tasks.is_empty() && oops.is_none());
        assert!(!path.exists());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_optional_field_loads() {
        let dir = temp_dir("optfield");
        let path = dir.join("data.json");
        let json = r#"{"tasks":[{"id":"a","title":"t","status":"todo","createdAt":"x","updatedAt":"x"}],
            "tags":[],"day":{"date":"2026-01-01","startedAt":"2026-01-01T08:00:00+00:00"}}"#;
        std::fs::write(&path, json).unwrap();
        let (store, oops) = load_with_policy(&path, Local::now(), true);
        assert!(oops.is_none());
        assert_eq!(store.tasks.len(), 1);
        assert_eq!(store.day.unwrap().frozen_since, None);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn broken_day_is_dropped_tasks_kept() {
        let dir = temp_dir("badday");
        let path = dir.join("data.json");
        let json = r#"{"tasks":[{"id":"a","title":"t","date":null,"duration":1.0,"status":"todo","tagIds":[],
            "completedAt":null,"createdAt":"x","updatedAt":"x"}],"tags":[],"day":{"date":5},"timer":"junk"}"#;
        std::fs::write(&path, json).unwrap();
        let (store, oops) = load_with_policy(&path, Local::now(), true);
        assert!(oops.is_none());
        assert_eq!(store.tasks.len(), 1);
        assert!(store.day.is_none() && store.timer.is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_file_that_cannot_be_moved_aside_blocks_saving() {
        let dir = temp_dir("stuck");
        let path = dir.join("data.json");
        std::fs::write(&path, b"{ not json").unwrap();
        let now = Local::now();
        // A non-empty directory where the broken copy would go makes the rename fail.
        let target = dir.join(format!("data.broken-{}.json", now.format("%Y-%m-%d-%H-%M-%S")));
        std::fs::create_dir_all(target.join("x")).unwrap();
        let (store, oops) = load_with_policy(&path, now, true);
        let Some(Oops::CorruptData { path: shown, reason }) = oops else {
            panic!("no oops")
        };
        assert_eq!(shown, path.display().to_string());
        assert!(reason.contains("not saved until the app restarts"), "{reason}");
        store.save(&path).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"{ not json");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn no_set_aside_leaves_file_and_blocks_saving() {
        let dir = temp_dir("noaside");
        let path = dir.join("data.json");
        std::fs::write(&path, b"{ not json").unwrap();
        let (store, oops) = load_with_policy(&path, Local::now(), false);
        assert!(matches!(oops, Some(Oops::CorruptData { .. })));
        store.save(&path).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"{ not json");
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
