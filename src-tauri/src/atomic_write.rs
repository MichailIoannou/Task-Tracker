//! Replaces a file so that a crash, a power cut or a full disk leaves either the old contents or
//! the new ones, never a truncated mix: the data file (`Store::save`) and `settings.json` go
//! through here.
//!
//! The text goes to `<path>.tmp` beside the target and is flushed to the disk (`sync_all`) before
//! the rename over the target. Without that flush the rename can reach the disk before the data
//! does (ext4 with delayed allocation, phones that lose power), and the file is then empty after
//! a restart even though the rename "succeeded". On Unix the directory is flushed too, so the
//! rename itself survives; Windows has no directory handle to flush, and its rename of a flushed
//! file is already durable enough here.

use std::fs::File;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

/// Writes `contents` to `path` all at once (see the module comment). The parent directory must
/// exist. A failure leaves the old file as it was (a stray `.tmp` may stay beside it; the next
/// write replaces it).
pub fn write(path: &Path, contents: impl AsRef<[u8]>) -> io::Result<()> {
    let tmp = tmp_path(path);
    let mut file = File::create(&tmp)?;
    file.write_all(contents.as_ref())?;
    file.sync_all()?;
    drop(file);
    std::fs::rename(&tmp, path)?;
    sync_dir(path);
    Ok(())
}

/// `<path>.tmp`: the same directory, so the rename never crosses file systems.
fn tmp_path(path: &Path) -> PathBuf {
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    PathBuf::from(tmp)
}

/// Flushes the directory entry of a rename. Best effort: the new contents are already safe in
/// the file, and some file systems refuse to open or sync a directory.
#[cfg(unix)]
fn sync_dir(path: &Path) {
    if let Some(dir) = path.parent().filter(|d| !d.as_os_str().is_empty()) {
        let _ = File::open(dir).and_then(|d| d.sync_all());
    }
}

#[cfg(not(unix))]
fn sync_dir(_path: &Path) {}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("tt-atomic-{name}-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn writes_a_new_file_and_leaves_no_tmp() {
        let dir = temp_dir("new");
        let path = dir.join("data.json");
        write(&path, "{\"a\":1}").unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{\"a\":1}");
        assert!(!tmp_path(&path).exists());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn replaces_an_existing_file_entirely() {
        let dir = temp_dir("replace");
        let path = dir.join("data.json");
        std::fs::write(&path, "a much longer old text than the new one").unwrap();
        write(&path, b"new").unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "new");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn overwrites_a_stale_tmp_left_by_a_crash() {
        let dir = temp_dir("stale");
        let path = dir.join("data.json");
        std::fs::write(tmp_path(&path), "half-written garbage from last time").unwrap();
        write(&path, "fresh").unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "fresh");
        assert!(!tmp_path(&path).exists());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_failed_write_keeps_the_old_file() {
        let dir = temp_dir("fail");
        let path = dir.join("data.json");
        std::fs::write(&path, "old").unwrap();
        // A directory where the tmp file goes makes `File::create` fail.
        std::fs::create_dir(tmp_path(&path)).unwrap();
        assert!(write(&path, "new").is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "old");
        std::fs::remove_dir_all(dir).unwrap();
    }
}
