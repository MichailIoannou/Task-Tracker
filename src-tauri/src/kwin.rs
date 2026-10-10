//! KDE Plasma on Wayland ignores client-side window positions and always-on-top, so the
//! timer popup is pinned by a KWin window rule that the app installs into `kwinrulesrc`.

use std::path::{Path, PathBuf};
use std::process::Command;

/// Fixed id so the rule can be found again on the next launch.
const RULE_ID: &str = "7c1f5e0a-4d6b-4e0f-9a52-7a5c7e1d2b01";
/// Must equal the popup's `title` in tauri.conf.json. Matched exactly: on Wayland both
/// windows share the app id, and the app id differs between dev and bundled builds.
pub(crate) const POPUP_TITLE: &str = "Task Timer";

/// Wayland session (a user-set GDK_BACKEND=x11 respected): the frame can only be chosen at creation.
pub(crate) fn is_wayland() -> bool {
    let var = |k: &str| std::env::var(k).unwrap_or_default();
    (var("XDG_SESSION_TYPE").eq_ignore_ascii_case("wayland") || std::env::var_os("WAYLAND_DISPLAY").is_some())
        && var("GDK_BACKEND") != "x11"
}

/// True on a native KDE Plasma Wayland session (not XWayland-forced).
pub(crate) fn is_kde_wayland() -> bool {
    let kde = std::env::var("XDG_CURRENT_DESKTOP")
        .unwrap_or_default()
        .split(':')
        .any(|d| d.eq_ignore_ascii_case("KDE"));
    kde && is_wayland()
}

fn rules_path() -> Option<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))?;
    Some(base.join("kwinrulesrc"))
}

/// The keys the rule forces. Rule value 2 = Force, match value 1 = exact.
fn desired(pos: (i32, i32)) -> Vec<(&'static str, String)> {
    vec![
        ("Description", "Task Tracker timer popup".to_string()),
        // The popup may take keyboard focus when clicked, but focus stealing prevention
        // (Extreme, forced) keeps it from being activated when it appears on its own.
        ("acceptfocus", "true".into()),
        ("acceptfocusrule", "2".into()),
        ("fsplevel", "4".into()),
        ("fsplevelrule", "2".into()),
        ("above", "true".into()),
        ("aboverule", "2".into()),
        ("position", format!("{},{}", pos.0, pos.1)),
        ("positionrule", "2".into()),
        ("skippager", "true".into()),
        ("skippagerrule", "2".into()),
        ("skipswitcher", "true".into()),
        ("skipswitcherrule", "2".into()),
        ("skiptaskbar", "true".into()),
        ("skiptaskbarrule", "2".into()),
        ("title", POPUP_TITLE.into()),
        ("titlematch", "1".into()),
    ]
}

fn header(line: &str) -> Option<&str> {
    line.trim().strip_prefix('[')?.strip_suffix(']')
}

/// Section body as a line range `(first_line_after_header, end_exclusive)`.
fn section(lines: &[String], name: &str) -> Option<(usize, usize)> {
    let start = lines.iter().position(|l| header(l) == Some(name))? + 1;
    let end = lines[start..]
        .iter()
        .position(|l| header(l).is_some())
        .map_or(lines.len(), |i| start + i);
    Some((start, end))
}

/// Sets `key=value` inside the section, returning whether anything changed.
fn set_key(lines: &mut Vec<String>, name: &str, key: &str, value: &str) -> bool {
    let (start, end) = section(lines, name).expect("section exists");
    let new = format!("{key}={value}");
    for l in &mut lines[start..end] {
        if l.split_once('=').is_some_and(|(k, _)| k.trim() == key) {
            if *l == new {
                return false;
            }
            *l = new;
            return true;
        }
    }
    // Insert before trailing blank lines so the section stays tidy.
    let mut at = end;
    while at > start && lines[at - 1].trim().is_empty() {
        at -= 1;
    }
    lines.insert(at, new);
    true
}

/// Pure: returns the rules file with the popup rule present and positioned at `pos`
/// (logical px), plus whether the text changed. Everything else is preserved.
pub(crate) fn ensure_rule(text: &str, pos: (i32, i32)) -> (String, bool) {
    let mut lines: Vec<String> = text.lines().map(str::to_string).collect();
    let mut changed = false;

    if section(&lines, RULE_ID).is_none() {
        if lines.last().is_some_and(|l| !l.trim().is_empty()) {
            lines.push(String::new());
        }
        lines.push(format!("[{RULE_ID}]"));
        changed = true;
    }
    for (k, v) in desired(pos) {
        changed |= set_key(&mut lines, RULE_ID, k, &v);
    }

    if section(&lines, "General").is_none() {
        lines.push(String::new());
        lines.push("[General]".into());
        changed = true;
    }
    let (start, end) = section(&lines, "General").unwrap();
    let mut ids: Vec<String> = lines[start..end]
        .iter()
        .find_map(|l| l.strip_prefix("rules="))
        .map(|r| {
            r.split(',')
                .filter(|s| !s.is_empty())
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();
    if !ids.iter().any(|i| i == RULE_ID) {
        ids.push(RULE_ID.to_string());
        changed |= set_key(&mut lines, "General", "count", &ids.len().to_string());
        changed |= set_key(&mut lines, "General", "rules", &ids.join(","));
    }

    if !changed {
        return (text.to_string(), false);
    }
    (lines.join("\n") + "\n", true)
}

/// Asks KWin to reload its rules. Tries each D-Bus client that may be installed.
fn reconfigure_kwin() -> Result<(), String> {
    let attempts: [(&str, &[&str]); 4] = [
        ("qdbus6", &["org.kde.KWin", "/KWin", "org.kde.KWin.reconfigure"]),
        ("qdbus", &["org.kde.KWin", "/KWin", "org.kde.KWin.reconfigure"]),
        (
            "gdbus",
            &[
                "call",
                "--session",
                "--dest",
                "org.kde.KWin",
                "--object-path",
                "/KWin",
                "--method",
                "org.kde.KWin.reconfigure",
            ],
        ),
        (
            "dbus-send",
            &[
                "--session",
                "--dest=org.kde.KWin",
                "/KWin",
                "org.kde.KWin.reconfigure",
            ],
        ),
    ];
    for (bin, args) in attempts {
        if Command::new(bin)
            .args(args)
            .output()
            .is_ok_and(|o| o.status.success())
        {
            return Ok(());
        }
    }
    Err("no D-Bus client (qdbus6, qdbus, gdbus, dbus-send) could reach KWin".into())
}

fn apply(path: &Path, pos: (i32, i32)) -> Result<bool, String> {
    let text = match std::fs::read_to_string(path) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(e) => return Err(format!("read {}: {e}", path.display())),
    };
    let (new, changed) = ensure_rule(&text, pos);
    if changed {
        std::fs::write(path, new).map_err(|e| format!("write {}: {e}", path.display()))?;
        reconfigure_kwin()?;
    }
    Ok(changed)
}

/// Installs or updates the popup's KWin rule; logs the outcome. Never fails the caller.
pub(crate) fn install_popup_rule(app: &tauri::AppHandle, pos: (i32, i32)) {
    let Some(path) = rules_path() else { return };
    match apply(&path, pos) {
        Ok(true) => crate::logs::info(app, format!("KWin popup rule updated ({},{})", pos.0, pos.1)),
        Ok(false) => {}
        Err(e) => eprintln!("warning: KWin popup rule: {e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const OTHER: &str = "[abc]\nDescription=x\nabove=true\n\n[General]\ncount=1\nrules=abc\n";

    #[test]
    fn empty_file() {
        let (t, c) = ensure_rule("", (10, 20));
        assert!(c);
        assert!(t.contains(&format!("[{RULE_ID}]")));
        assert!(t.contains("position=10,20\n"));
        assert!(t.contains(&format!("[General]\ncount=1\nrules={RULE_ID}\n")));
    }

    #[test]
    fn keeps_other_rules() {
        let (t, c) = ensure_rule(OTHER, (1, 2));
        assert!(c);
        assert!(t.starts_with("[abc]\nDescription=x\nabove=true\n\n"));
        assert!(t.contains(&format!("count=2\nrules=abc,{RULE_ID}\n")));
    }

    #[test]
    fn identical_is_noop() {
        let (t, _) = ensure_rule(OTHER, (1, 2));
        let (t2, c) = ensure_rule(&t, (1, 2));
        assert!(!c);
        assert_eq!(t, t2);
    }

    #[test]
    fn rule_blocks_focus_stealing() {
        let (t, _) = ensure_rule("", (1, 2));
        assert!(t.contains("acceptfocus=true\nacceptfocusrule=2\n"));
        assert!(t.contains("fsplevel=4\nfsplevelrule=2\n"));
    }

    #[test]
    fn stale_refusing_rule_is_corrected() {
        let old = format!(
            "[{RULE_ID}]\nDescription=Task Tracker timer popup\nacceptfocus=false\nacceptfocusrule=2\nposition=1,2\n\n[General]\ncount=1\nrules={RULE_ID}\n"
        );
        let (t, c) = ensure_rule(&old, (1, 2));
        assert!(c);
        assert!(!t.contains("acceptfocus=false"));
        assert!(t.contains("acceptfocus=true\n"));
        assert!(t.contains("fsplevel=4\n"));
        assert_eq!(t.matches("acceptfocus=").count(), 1);
    }

    #[test]
    fn position_updated_in_place() {
        let (t, _) = ensure_rule(OTHER, (1, 2));
        let (t2, c) = ensure_rule(&t, (30, 40));
        assert!(c);
        assert!(t2.contains("position=30,40\n") && !t2.contains("position=1,2\n"));
        assert_eq!(t2.matches(&format!("[{RULE_ID}]")).count(), 1);
        assert!(t2.contains(&format!("count=2\nrules=abc,{RULE_ID}\n")));
    }

    #[test]
    fn general_missing() {
        let (t, c) = ensure_rule("[abc]\nabove=true\n", (1, 2));
        assert!(c);
        assert!(t.contains(&format!("[General]\ncount=1\nrules={RULE_ID}")));
    }

    #[test]
    fn rule_group_exists_but_unlisted() {
        let src = format!("[{RULE_ID}]\nposition=1,2\n\n[General]\ncount=0\nrules=\n");
        let (t, c) = ensure_rule(&src, (1, 2));
        assert!(c);
        assert!(t.contains(&format!("count=1\nrules={RULE_ID}\n")));
    }
}
