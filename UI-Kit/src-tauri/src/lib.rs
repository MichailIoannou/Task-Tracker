use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};

/// The project folder this build was compiled from (holds `kits/`: `kits/default`, `kits/kit`, imported kits).
fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("..")
}

/// The kit folder `kit` names, inside the project this build was compiled from: `kits/<slug>`.
/// Anything else (the shipped `kits/default/` included) is refused, so the default kit is never written.
fn kit_dir(kit: &str) -> Result<PathBuf, String> {
    let root = root();
    match kit.strip_prefix("kits/") {
        Some(slug)
            if !slug.is_empty()
                && slug != "default"
                && !slug.starts_with('-')
                && slug
                    .chars()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') =>
        {
            Ok(root.join("kits").join(slug))
        }
        _ => Err(format!("refused kit: {kit}")),
    }
}

/// Writes each file (`path` -> content) into the kit folder. Only plain relative paths are accepted.
/// `replace` empties the folder first (imported kits only).
#[tauri::command]
fn save_kit_files(kit: String, files: HashMap<String, String>, replace: Option<bool>) -> Result<(), String> {
    let dir = kit_dir(&kit)?;
    for path in files.keys() {
        if Path::new(path)
            .components()
            .any(|c| !matches!(c, Component::Normal(_)))
        {
            return Err(format!("refused path: {path}"));
        }
    }
    if replace.unwrap_or(false) {
        if kit == "kits/kit" {
            return Err("refused replace: kits/kit".into());
        }
        if dir.exists() {
            std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
        }
    }
    for (path, content) in files {
        let target = dir.join(path);
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        std::fs::write(&target, content).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Deletes an imported kit (`kits/<slug>`); `kits/kit/` and `kits/default/` cannot be deleted.
#[tauri::command]
fn delete_kit(kit: String) -> Result<(), String> {
    if kit == "kits/kit" {
        return Err("refused kit: kits/kit".into());
    }
    let dir = kit_dir(&kit)?;
    if dir.exists() {
        std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Adds the kit files of `dir` (`manifest.json`, `values/*.json`, `components/*.svelte`) to `out`, keyed by
/// their path from the project folder (`kits/x/values/colors.json`).
fn read_kit_dir(root: &Path, dir: &str, out: &mut HashMap<String, String>) {
    for (sub, ext) in [("", "json"), ("values", "json"), ("components", "svelte")] {
        let Ok(entries) = std::fs::read_dir(root.join(dir).join(sub)) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() || path.extension().and_then(|e| e.to_str()) != Some(ext) {
                continue;
            }
            let (Some(name), Ok(content)) = (
                path.file_name().and_then(|n| n.to_str()),
                std::fs::read_to_string(&path),
            ) else {
                continue;
            };
            let key = if sub.is_empty() {
                format!("{dir}/{name}")
            } else {
                format!("{dir}/{sub}/{name}")
            };
            out.insert(key, content);
        }
    }
}

/// The files of every `kits/<slug>/` as they are on disk now, so a built showcase sees saved and
/// imported values without a rebuild (`kits/default/` is built in and never changes).
#[tauri::command]
fn read_kits() -> HashMap<String, String> {
    let root = root();
    let mut out = HashMap::new();
    if let Ok(entries) = std::fs::read_dir(root.join("kits")) {
        for entry in entries.flatten() {
            if let Some(slug) = entry.file_name().to_str() {
                // Only folders `kit_dir` accepts (valid slugs), like the showcase's own kit list.
                let dir = format!("kits/{slug}");
                if entry.path().is_dir() && kit_dir(&dir).is_ok() {
                    read_kit_dir(&root, &dir, &mut out);
                }
            }
        }
    }
    out
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_kit_files, delete_kit, read_kits])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
