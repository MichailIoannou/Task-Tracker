use crate::day::DayTracker;
use crate::timer::{round_quarter_secs, SavedTimer};
use chrono::{DateTime, Duration, Local};
use serde::{Deserialize, Serialize};
use std::path::Path;

/// The fixed tag (and default task title) of time not spent on a task.
pub const BREAK_NAME: &str = "Break";

const TAG_COLORS: [&str; 9] = [
    "nord11", "nord13", "nord7", "nord8", "nord9", "nord10", "nord12", "nord14", "nord15",
];

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "kebab-case")]
pub enum TaskStatus {
    Todo,
    InProgress,
    Done,
    NoStatus,
}

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub color: String,
    /// Tasks carrying a tag with this off are left out of time totals. Files without it load as on.
    #[serde(default = "yes")]
    pub track: bool,
}

fn yes() -> bool {
    true
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "kebab-case")]
pub enum PropertyType {
    Text,
    Number,
    Date,
    Checkbox,
}

/// `value` is a string, number or bool depending on `kind`; the frontend owns that.
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub struct CustomProperty {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub kind: PropertyType,
    pub value: serde_json::Value,
}

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub date: Option<String>,
    #[serde(default)]
    pub duration: f64,
    pub status: TaskStatus,
    #[serde(default)]
    pub tag_ids: Vec<String>,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub custom_properties: Vec<CustomProperty>,
    #[serde(default)]
    pub completed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    /// Its duration is time actually tracked, so starting it again continues from there.
    #[serde(default)]
    pub tracked: bool,
    /// The exact seconds tracked on it (what `duration` shows rounded to 15 minutes). Files without
    /// it load as 0 and `migrated_tasks` fills it from `duration` for a tracked task.
    #[serde(default)]
    pub tracked_secs: u64,
    /// The breakdown of `tracked_secs` into the stretches of time it was tracked in, oldest first.
    /// Only time tracked since stretches exist has one; the sum never exceeds `tracked_secs`.
    #[serde(default)]
    pub stretches: Vec<Stretch>,
}

/// One stretch of time tracked on a task: RFC 3339 local timestamps.
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub struct Stretch {
    pub start: String,
    pub end: String,
}

/// Two stretches of one task this close (or overlapping) are one stretch (`TOUCH_GAP_MS` in timelineRules.ts).
pub(crate) const TOUCH_GAP_MS: i64 = 1000;

/// Whether a stretch starting at `next_start` touches one ending at `prev_end`: no more than
/// `TOUCH_GAP_MS` after it, or before it (an overlap).
pub(crate) fn touches(
    prev_end: DateTime<chrono::FixedOffset>,
    next_start: DateTime<chrono::FixedOffset>,
) -> bool {
    (next_start - prev_end).num_milliseconds() <= TOUCH_GAP_MS
}

fn parse_time(s: &str) -> Option<DateTime<chrono::FixedOffset>> {
    DateTime::parse_from_rfc3339(s).ok()
}

impl Stretch {
    fn secs(&self) -> i64 {
        match (parse_time(&self.start), parse_time(&self.end)) {
            (Some(a), Some(b)) => (b - a).num_seconds().max(0),
            _ => 0,
        }
    }
}

impl Task {
    /// Records that `delta` more seconds were tracked, ending at `at`: a stretch `[at - delta, at]`,
    /// or the last stretch extended to `at` when the new one starts where it ended (within a second).
    /// This is the one place stretches are added.
    pub fn add_stretch(&mut self, delta: u64, at: DateTime<Local>) {
        if delta == 0 {
            return;
        }
        let start = at - Duration::seconds(delta as i64);
        if let Some(last) = self.stretches.last_mut() {
            if let Some(last_end) = parse_time(&last.end) {
                if touches(last_end, start.fixed_offset()) {
                    if at.fixed_offset() > last_end {
                        last.end = at.to_rfc3339();
                    }
                    return;
                }
            }
        }
        self.stretches.push(Stretch {
            start: start.to_rfc3339(),
            end: at.to_rfc3339(),
        });
    }

    /// Joins stretches that touch into one, from the earlier start to the later end: a stretch
    /// that starts at, or within a second of (the tolerance of `add_stretch`), or before the end of
    /// the one before it, on the same local day (the midnight split is on purpose and stays).
    /// Stretches end up oldest first. Returns the change in the stretch sum in whole seconds
    /// (a closed gap adds up to a second, an overlap counted twice before is removed), or None
    /// when nothing was joined (and nothing was touched).
    pub fn merge_stretches(&mut self) -> Option<i64> {
        let mut parsed: Vec<_> = self
            .stretches
            .iter()
            .filter_map(|s| Some((parse_time(&s.start)?, parse_time(&s.end)?)))
            .collect();
        // A stretch that cannot be read stays as it is; nothing is merged around it.
        if parsed.len() != self.stretches.len() {
            return None;
        }
        parsed.sort_by_key(|&(a, _)| a);
        let joins = |end: chrono::DateTime<chrono::FixedOffset>,
                     next: chrono::DateTime<chrono::FixedOffset>,
                     first: chrono::DateTime<chrono::FixedOffset>| {
            touches(end, next)
                && first.with_timezone(&Local).date_naive() == next.with_timezone(&Local).date_naive()
        };
        let mut out: Vec<(_, _)> = vec![];
        let mut first = None;
        for (a, b) in parsed {
            match out.last_mut() {
                Some((_, end)) if joins(*end, a, first.unwrap_or(a)) => {
                    if b > *end {
                        *end = b;
                    }
                }
                _ => {
                    first = Some(a);
                    out.push((a, b));
                }
            }
        }
        if out.len() == self.stretches.len() {
            return None;
        }
        let before: i64 = self.stretches.iter().map(Stretch::secs).sum();
        self.stretches = out
            .into_iter()
            .map(|(a, b)| Stretch {
                start: a.with_timezone(&Local).to_rfc3339(),
                end: b.with_timezone(&Local).to_rfc3339(),
            })
            .collect();
        Some(self.stretches.iter().map(Stretch::secs).sum::<i64>() - before)
    }

    /// Shortens the stretches from the end until their sum is at most `total` seconds.
    pub fn trim_stretches(&mut self, total: u64) {
        let mut excess = self.stretches.iter().map(Stretch::secs).sum::<i64>() - total as i64;
        while excess > 0 {
            let Some(last) = self.stretches.last_mut() else {
                break;
            };
            let len = last.secs();
            match parse_time(&last.start) {
                Some(start) if len > excess => {
                    last.end = (start + Duration::seconds(len - excess)).to_rfc3339();
                    break;
                }
                _ => {
                    excess -= len;
                    self.stretches.pop();
                }
            }
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NewTask {
    pub title: String,
    pub date: Option<String>,
    pub duration: f64,
    pub status: TaskStatus,
    pub tag_ids: Vec<String>,
}

#[derive(Serialize, Deserialize, Default, Debug)]
pub struct Store {
    #[serde(default, deserialize_with = "migrated_tasks")]
    pub tasks: Vec<Task>,
    #[serde(default)]
    pub tags: Vec<Tag>,
    #[serde(default, deserialize_with = "lenient")]
    pub day: Option<DayTracker>,
    /// The task timer as of its last change, so it survives a restart (see `restore_timer`).
    #[serde(default, deserialize_with = "lenient")]
    pub timer: Option<SavedTimer>,
}

/// Reads the tasks of a file written before `tracked_secs` existed: a tracked task's exact time is
/// taken from its duration.
fn migrated_tasks<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<Task>, D::Error> {
    let mut tasks = Vec::<Task>::deserialize(d)?;
    for t in tasks.iter_mut().filter(|t| t.tracked && t.tracked_secs == 0) {
        t.tracked_secs = round_secs(t.duration);
    }
    Ok(tasks)
}

/// Reads an optional section that may be damaged: one that cannot be read is dropped (and logged
/// to stderr, which the app records) so the tasks and tags beside it still load.
fn lenient<'de, D, T>(d: D) -> Result<Option<T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned,
{
    let value = Option::<serde_json::Value>::deserialize(d)?;
    Ok(value.and_then(|v| match serde_json::from_value::<T>(v) {
        Ok(t) => Some(t),
        Err(e) => {
            eprintln!("warning: dropped an unreadable section of data.json: {e}");
            None
        }
    }))
}

/// Data files the app refused to read; `save` leaves these alone so they are never overwritten.
static SAVE_BLOCKED: std::sync::Mutex<Vec<std::path::PathBuf>> = std::sync::Mutex::new(Vec::new());

/// Makes `save` to `path` a no-op until the app restarts.
pub fn block_saving(path: &Path) {
    if let Ok(mut v) = SAVE_BLOCKED.lock() {
        v.push(path.to_path_buf());
    }
}

pub fn saving_blocked(path: &Path) -> bool {
    SAVE_BLOCKED
        .lock()
        .map(|v| v.iter().any(|p| p == path))
        .unwrap_or(false)
}

/// An undated task that is started or finished belongs to the day that happened.
pub(crate) fn stamp_date(date: &mut Option<String>, status: TaskStatus) {
    if date.is_none() && matches!(status, TaskStatus::InProgress | TaskStatus::Done) {
        *date = Some(crate::clock::now().format("%Y-%m-%d").to_string());
    }
}

/// Hours as whole seconds.
pub(crate) fn round_secs(hours: f64) -> u64 {
    (hours * 3600.0).round().max(0.0) as u64
}

fn is_break_name(name: &str) -> bool {
    name.trim().eq_ignore_ascii_case(BREAK_NAME)
}

pub(crate) fn now() -> String {
    crate::clock::now().with_timezone(&chrono::Utc).to_rfc3339()
}

/// What the stretch merge did to one task: `joined` stretches became one, and the tracked time
/// changed by `d` seconds.
#[derive(Debug, Clone, PartialEq)]
pub struct MergeNote {
    pub title: String,
    pub joined: usize,
    pub d: i64,
}

impl MergeNote {
    /// The log line for a merge made on load.
    pub fn log_line(&self) -> String {
        let effect = match self.d {
            0 => "tracked time unchanged".to_string(),
            d if d < 0 => format!("tracked time \u{2212}{} s: they overlapped", -d),
            d => format!("tracked time +{d} s: a gap of up to a second closed"),
        };
        format!(
            "joined {} stretches of \"{}\" on load ({effect})",
            self.joined, self.title
        )
    }
}

/// Whether a load-time merge changed any tracked total, so the file on disk deserves a copy.
pub fn needs_pre_merge_copy(notes: &[MergeNote]) -> bool {
    notes.iter().any(|n| n.d != 0)
}

impl Store {
    /// A missing file gives an empty store. The app reads files through `from_json`; tests load them here.
    #[cfg(test)]
    pub fn load(path: &Path) -> Result<Store, String> {
        if !path.exists() {
            return Ok(Store::default().migrated());
        }
        let text = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
        Store::from_json(&text)
    }

    /// Reads a data file and brings an older one up to date (see `migrate`).
    pub fn from_json(text: &str) -> Result<Store, String> {
        let store: Store = serde_json::from_str(text).map_err(|e| e.to_string())?;
        Ok(store.migrated())
    }

    pub fn migrated(self) -> Store {
        self.migrated_noting().0
    }

    /// `migrated`, plus what the load-time stretch merge joined (empty for a clean file).
    pub fn migrated_noting(mut self) -> (Store, Vec<MergeNote>) {
        let notes = self.migrate();
        (self, notes)
    }

    /// `from_json` that also returns what the load-time stretch merge joined.
    pub fn from_json_noting(text: &str) -> Result<(Store, Vec<MergeNote>), String> {
        let store: Store = serde_json::from_str(text).map_err(|e| e.to_string())?;
        Ok(store.migrated_noting())
    }

    /// The one place old data is brought forward, run on every load and import: the Break tag
    /// exists (`ensure_break_tag`), and a task the old code made for untracked time (titled
    /// "Untracked", tagged Other) becomes a break (titled "Break", tagged Break instead of Other).
    /// The Other tag itself stays, now an ordinary tag.
    fn migrate(&mut self) -> Vec<MergeNote> {
        // Touching stretches of one task become one (see `merge_adjacent_stretches`); the saved
        // timer's task moves its elapsed time with its tracked time.
        let mut saved = self.timer.take();
        let (_, notes) =
            self.merge_adjacent_stretches_noted(|id, d| match saved.as_mut().filter(|r| r.task_id == id) {
                Some(r) => {
                    r.elapsed_secs = (r.elapsed_secs as i64 + d).max(0) as u64;
                    true
                }
                None => false,
            });
        self.timer = saved;
        let brk = self.ensure_break_tag();
        let other = self
            .tags
            .iter()
            .find(|t| t.name.eq_ignore_ascii_case("Other"))
            .map(|t| t.id.clone());
        let Some(other) = other else { return notes };
        for t in self
            .tasks
            .iter_mut()
            .filter(|t| t.title == "Untracked" && t.tag_ids.contains(&other))
        {
            t.title = BREAK_NAME.to_string();
            t.tag_ids.retain(|id| *id != other);
            if !t.tag_ids.contains(&brk) {
                t.tag_ids.push(brk.clone());
            }
        }
        notes
    }

    /// Joins the touching stretches of every task (`Task::merge_stretches`); the one rule that
    /// keeps a task from showing two back-to-back blocks, run after every change
    /// (`changes::apply`, `timeline::settle`) and on load. A closed gap or a removed overlap changes
    /// the stretch sum, and `tracked_secs` with it (it stays the stretch sum). `shift_timer(id, d)`
    /// moves the running timer's elapsed time by the same `d` when the task is the timed one (so
    /// its open block stays where it is) and says whether it did; a task not timed gets its
    /// duration re-derived. Returns the tasks that changed.
    pub fn merge_adjacent_stretches(&mut self, shift_timer: impl FnMut(&str, i64) -> bool) -> Vec<Task> {
        self.merge_adjacent_stretches_noted(shift_timer).0
    }

    /// `merge_adjacent_stretches` that also says, per changed task, what it joined.
    pub fn merge_adjacent_stretches_noted(
        &mut self,
        mut shift_timer: impl FnMut(&str, i64) -> bool,
    ) -> (Vec<Task>, Vec<MergeNote>) {
        let mut changed = vec![];
        let mut notes = vec![];
        for t in self.tasks.iter_mut() {
            let count = t.stretches.len();
            let Some(d) = t.merge_stretches() else { continue };
            notes.push(MergeNote {
                title: t.title.clone(),
                joined: count - t.stretches.len() + 1,
                d,
            });
            if d != 0 {
                t.tracked_secs = (t.tracked_secs as i64 + d).max(0) as u64;
                if !shift_timer(&t.id, d) {
                    t.duration = round_quarter_secs(t.tracked_secs) as f64 / 3600.0;
                }
            }
            t.updated_at = now();
            changed.push(t.clone());
        }
        (changed, notes)
    }

    /// The id of the Break tag, read-only. Every loaded or imported store has it (`migrate`
    /// makes it, and `delete_tag` / `update_tag` keep it), so `None` only happens for a bare
    /// `Store::default()`; callers fall back to `ensure_break_tag` then.
    pub fn break_tag_id(&self) -> Option<String> {
        self.tags
            .iter()
            .find(|t| is_break_name(&t.name))
            .map(|t| t.id.clone())
    }

    /// Makes the Break tag if missing and fixes it (named "Break", not tracked); returns its id.
    /// Run by `migrate` on every load and import. A tag made here is not announced: it is only
    /// made where the list has none, which a loaded store never is.
    pub(crate) fn ensure_break_tag(&mut self) -> String {
        if let Some(t) = self.tags.iter_mut().find(|t| is_break_name(&t.name)) {
            t.name = BREAK_NAME.to_string();
            t.track = false;
            return t.id.clone();
        }
        let tag = self.create_tag(BREAK_NAME);
        self.update_tag(Tag { track: false, ..tag })
            .expect("just created")
            .id
    }

    /// Whether the task carries the Break tag.
    pub fn is_break(&self, task: &Task) -> bool {
        self.tags
            .iter()
            .any(|g| is_break_name(&g.name) && task.tag_ids.contains(&g.id))
    }

    /// The data file's text: the whole store, pretty-printed. `save` writes it, and so does the Android export (`uri_files.rs`).
    pub fn to_json(&self) -> Result<String, String> {
        serde_json::to_string_pretty(self).map_err(|e| e.to_string())
    }

    pub fn save(&self, path: &Path) -> Result<(), String> {
        if saving_blocked(path) {
            return Ok(());
        }
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let text = self.to_json()?;
        // Write beside the target, then rename: a crash mid-write must not truncate the data file.
        let mut tmp = path.as_os_str().to_owned();
        tmp.push(".tmp");
        let tmp = std::path::PathBuf::from(tmp);
        std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, path).map_err(|e| e.to_string())
    }

    /// Test helper: the stretches of all tasks never overlap (each task's are in order).
    #[cfg(test)]
    pub fn assert_stretches_disjoint(&self) {
        let mut all: Vec<(DateTime<chrono::FixedOffset>, DateTime<chrono::FixedOffset>, &str)> = vec![];
        for t in self.tasks.iter() {
            for s in &t.stretches {
                let (a, b) = (parse_time(&s.start).unwrap(), parse_time(&s.end).unwrap());
                assert!(a <= b, "stretch of \"{}\" ends before it starts", t.title);
                all.push((a, b, &t.title));
            }
        }
        all.sort();
        for w in all.windows(2) {
            assert!(
                w[0].1 <= w[1].0,
                "stretches overlap: \"{}\" ..{} and \"{}\" {}..",
                w[0].2,
                w[0].1,
                w[1].2,
                w[1].0
            );
        }
    }

    /// Swaps in another store's tasks and tags; the day tracker and timer are not part of the user's data.
    pub fn replace_data(&mut self, other: Store) {
        self.tasks = other.tasks;
        self.tags = other.tags;
        self.migrate();
    }

    pub fn create_task(&mut self, new: NewTask) -> Task {
        let now = now();
        let mut date = new.date;
        stamp_date(&mut date, new.status);
        let task = Task {
            id: uuid::Uuid::new_v4().to_string(),
            title: new.title,
            date,
            duration: new.duration,
            status: new.status,
            tag_ids: new.tag_ids,
            description: String::new(),
            custom_properties: vec![],
            completed_at: (new.status == TaskStatus::Done).then(|| now.clone()),
            created_at: now.clone(),
            updated_at: now,
            tracked: false,
            tracked_secs: 0,
            stretches: vec![],
        };
        self.tasks.push(task.clone());
        task
    }

    /// `running`: the task's timer is running, so a changed duration is its plan, not its tracked time.
    pub fn update_task(&mut self, mut task: Task, running: bool) -> Result<Task, String> {
        let old = self
            .tasks
            .iter_mut()
            .find(|t| t.id == task.id)
            .ok_or_else(|| format!("task not found: {}", task.id))?;
        let now = now();
        stamp_date(&mut task.date, task.status);
        task.tracked |= old.tracked;
        // The exact time is only changed by tracking, or by editing the duration of a task at rest.
        let edited = old.tracked && !running && round_secs(task.duration) != round_secs(old.duration);
        task.tracked_secs = if edited {
            round_secs(task.duration)
        } else {
            old.tracked_secs
        };
        // Stretches belong to the backend (the caller's copy may be stale); an edit that shrinks the
        // exact time shortens them from the end, one that grows it leaves them alone.
        task.stretches = old.stretches.clone();
        task.trim_stretches(task.tracked_secs);
        task.created_at = old.created_at.clone();
        task.updated_at = now.clone();
        task.completed_at = match (task.status, old.status) {
            (TaskStatus::Done, TaskStatus::Done) => old.completed_at.clone().or(Some(now)),
            (TaskStatus::Done, _) => Some(now),
            _ => None,
        };
        *old = task.clone();
        Ok(task)
    }

    pub fn delete_task(&mut self, id: &str) -> Result<(), String> {
        let before = self.tasks.len();
        self.tasks.retain(|t| t.id != id);
        if self.tasks.len() == before {
            return Err(format!("task not found: {id}"));
        }
        Ok(())
    }

    /// Moves a task to just before `before_id`, or to the end when `None`. The stored order is the manual order.
    pub fn move_task(&mut self, id: &str, before_id: Option<&str>) -> Result<(), String> {
        let from = self
            .tasks
            .iter()
            .position(|t| t.id == id)
            .ok_or_else(|| format!("task not found: {id}"))?;
        if let Some(b) = before_id {
            if !self.tasks.iter().any(|t| t.id == b) {
                return Err(format!("task not found: {b}"));
            }
            if b == id {
                return Ok(());
            }
        }
        let task = self.tasks.remove(from);
        let to = match before_id {
            Some(b) => self
                .tasks
                .iter()
                .position(|t| t.id == b)
                .unwrap_or(self.tasks.len()),
            None => self.tasks.len(),
        };
        self.tasks.insert(to, task);
        Ok(())
    }

    pub fn create_tag(&mut self, name: &str) -> Tag {
        let name = name.trim();
        if let Some(existing) = self
            .tags
            .iter()
            .find(|t| t.name.to_lowercase() == name.to_lowercase())
        {
            return existing.clone();
        }
        let tag = Tag {
            id: uuid::Uuid::new_v4().to_string(),
            name: name.to_string(),
            color: TAG_COLORS[self.tags.len() % TAG_COLORS.len()].to_string(),
            track: true,
        };
        self.tags.push(tag.clone());
        tag
    }

    /// The Break tag keeps its name and stays untracked; only its colour changes. No other tag may
    /// take the name.
    pub fn update_tag(&mut self, mut tag: Tag) -> Result<Tag, String> {
        let old = self
            .tags
            .iter_mut()
            .find(|t| t.id == tag.id)
            .ok_or_else(|| format!("tag not found: {}", tag.id))?;
        if is_break_name(&old.name) {
            tag.name = BREAK_NAME.to_string();
            tag.track = false;
        } else if is_break_name(&tag.name) {
            return Err(format!("the name \"{BREAK_NAME}\" is taken by the Break tag"));
        }
        *old = tag.clone();
        Ok(tag)
    }

    pub fn delete_tag(&mut self, id: &str) -> Result<(), String> {
        if self.tags.iter().any(|t| t.id == id && is_break_name(&t.name)) {
            return Err(format!("the {BREAK_NAME} tag cannot be deleted"));
        }
        let before = self.tags.len();
        self.tags.retain(|t| t.id != id);
        if self.tags.len() == before {
            return Err(format!("tag not found: {id}"));
        }
        for task in &mut self.tasks {
            task.tag_ids.retain(|t| t != id);
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests;
