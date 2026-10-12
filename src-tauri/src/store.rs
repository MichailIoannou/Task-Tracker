use crate::blocks::local_date;
use crate::day::DayTracker;
use crate::timer::{round_quarter_secs, SavedTimer, Timer};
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
    /// Only time tracked since stretches exist has one; a timeline edit settles `tracked_secs` to the
    /// sum of the tracked parts (`start..end`) of these.
    #[serde(default)]
    pub stretches: Vec<Stretch>,
}

/// One stretch of a task on the timeline, tracked, planned after, or fully planned: RFC 3339 local
/// timestamps.
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub struct Stretch {
    pub start: String,
    pub end: String,
    /// The end of the planned range `start..plan_end`, when it reaches past the tracked `end`
    /// (a fully planned segment has `start == end`; a running one is tracked up to now, planned
    /// after). Missing in older files and never saved when there is no plan beyond `end`.
    #[serde(default, rename = "planEnd", skip_serializing_if = "Option::is_none")]
    pub plan_end: Option<String>,
}

/// The stretch spawned for a task with no time left to track (tracked >= plan).
pub(crate) const FALLBACK_SECS: i64 = 15 * 60;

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

/// A parsed RFC 3339 time, with its offset.
pub(crate) type Time = DateTime<chrono::FixedOffset>;

pub(crate) fn parse_time(s: &str) -> Option<Time> {
    DateTime::parse_from_rfc3339(s).ok()
}

/// A time as saved: RFC 3339 in the local offset.
pub(crate) fn fmt_time(t: Time) -> String {
    t.with_timezone(&Local).to_rfc3339()
}

impl Stretch {
    /// A tracked stretch `[start, end]` (RFC 3339) with no plan beyond it.
    pub(crate) fn tracked(start: String, end: String) -> Self {
        Stretch {
            start,
            end,
            plan_end: None,
        }
    }

    /// A stretch with the tracked range `start..end` and the planned end `plan` (see `set_plan`).
    pub(crate) fn spanning(start: Time, end: Time, plan: Option<Time>) -> Self {
        let mut s = Stretch::tracked(String::new(), String::new());
        s.set_span(start, end, plan);
        s
    }

    /// Sets the tracked range `start..end` and the planned end (`set_plan`, after `end`).
    pub(crate) fn set_span(&mut self, start: Time, end: Time, plan: Option<Time>) {
        self.start = fmt_time(start);
        self.end = fmt_time(end);
        self.set_plan(plan);
    }

    /// Sets the planned end: kept only when it lies after the tracked `end` (set `end` first),
    /// otherwise there is no plan beyond `end` and `plan_end` is None.
    pub(crate) fn set_plan(&mut self, plan: Option<Time>) {
        let end = parse_time(&self.end);
        self.plan_end = plan.filter(|&p| end.is_some_and(|e| p > e)).map(fmt_time);
    }

    /// The end of its planned range: `plan_end` when it lies after `end`, otherwise `end`.
    pub(crate) fn planned_end(&self) -> Option<Time> {
        let end = parse_time(&self.end)?;
        Some(
            self.plan_end
                .as_deref()
                .and_then(parse_time)
                .map_or(end, |p| p.max(end)),
        )
    }

    /// Its length in whole seconds (0 when a time does not parse, or it runs backwards).
    pub(crate) fn secs(&self) -> i64 {
        match (parse_time(&self.start), parse_time(&self.end)) {
            (Some(a), Some(b)) => (b - a).num_seconds().max(0),
            _ => 0,
        }
    }
}

impl Task {
    /// The seconds planned and not yet tracked: duration minus tracked time (zero or less when none is left).
    pub(crate) fn left_secs(&self) -> i64 {
        (self.duration * 3600.0).round() as i64 - self.tracked_secs as i64
    }

    /// The time to give a placed stretch: `left_secs`, or `FALLBACK_SECS` when none is left.
    pub(crate) fn remaining_secs(&self) -> i64 {
        Some(self.left_secs()).filter(|&l| l > 0).unwrap_or(FALLBACK_SECS)
    }

    /// The seconds in all the stretches.
    pub(crate) fn stretch_secs(&self) -> i64 {
        self.stretches.iter().map(Stretch::secs).sum()
    }

    /// Puts the stretches in order of their start.
    pub(crate) fn sort_stretches(&mut self) {
        self.stretches.sort_by_key(|s| parse_time(&s.start));
    }

    /// A task at rest: its duration is its tracked time rounded to 15 minutes, as crediting sets it
    /// (a timed task keeps its plan, so callers skip this for it).
    pub(crate) fn rederive_duration(&mut self) {
        self.set_duration_from_secs(self.tracked_secs);
    }

    /// Sets the duration to `secs` rounded to 15 minutes (what crediting does with the exact time).
    pub(crate) fn set_duration_from_secs(&mut self, secs: u64) {
        self.duration = round_quarter_secs(secs) as f64 / 3600.0;
    }

    /// The seconds planned beyond the tracked ends: each stretch's `planned_end - end`.
    pub(crate) fn plan_ahead_secs(&self) -> i64 {
        self.stretches
            .iter()
            .filter_map(|s| Some((s.planned_end()? - parse_time(&s.end)?).num_seconds()))
            .sum()
    }

    /// A task at rest after a timeline edit keeps its plan: planned time need not be on the timeline
    /// and planned segments never change it. Only tracked time grown past the plan raises the plan
    /// to the tracked time, exactly (not rounded to 15 minutes).
    pub(crate) fn fit_duration(&mut self) {
        self.duration = self.duration.max(self.tracked_secs as f64 / 3600.0);
    }

    /// Moves the tracked time by `d` seconds. The timed task's elapsed time moves by the same (the
    /// `elapsed` passed in, returns true: the timer moved); a task at rest gets its duration from
    /// the tracked time (`fit_duration`: kept, raised to the tracked time; false).
    pub(crate) fn retime(&mut self, d: i64, elapsed: Option<&mut u64>) -> bool {
        shift_secs(&mut self.tracked_secs, d);
        match elapsed {
            Some(e) => {
                shift_secs(e, d);
                true
            }
            None => {
                self.fit_duration();
                false
            }
        }
    }

    /// Records that `delta` more seconds were tracked, ending at `at`: a stretch `[at - delta, at]`,
    /// or the last stretch extended to `at` when the new one starts where it ended (within a second).
    /// Tracking adds its stretches here; the timeline edits instead save theirs with `add_span`, push them
    /// (`add_planned`) or change the existing ones in place (move, resize).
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
        self.stretches
            .push(Stretch::tracked(start.to_rfc3339(), at.to_rfc3339()));
    }

    /// Saves a stretch `[start, end]` among the others, oldest first; nothing else is
    /// touched (not `tracked_secs`, not neighbours, not touching stretches: callers carve the
    /// space free and settle the totals). Ignored when `end` is not after `start`.
    pub(crate) fn add_span(&mut self, start: Time, end: Time) {
        if end <= start {
            return;
        }
        let at = self
            .stretches
            .iter()
            .position(|x| parse_time(&x.start).is_some_and(|t| t > start))
            .unwrap_or(self.stretches.len());
        self.stretches
            .insert(at, Stretch::tracked(fmt_time(start), fmt_time(end)));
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
            .filter_map(|s| {
                let plan = s.plan_end.as_deref().and_then(parse_time);
                Some((parse_time(&s.start)?, parse_time(&s.end)?, plan))
            })
            .collect();
        // A stretch that cannot be read stays as it is; nothing is merged around it.
        if parsed.len() != self.stretches.len() {
            return None;
        }
        parsed.sort_by_key(|&(a, ..)| a);
        let joins =
            |end: Time, next: Time, first: Time| touches(end, next) && local_date(first) == local_date(next);
        let mut out: Vec<(_, _, Option<Time>)> = vec![];
        let mut first = None;
        for (a, b, p) in parsed {
            match out.last_mut() {
                Some((_, end, plan)) if joins(*end, a, first.unwrap_or(a)) => {
                    if b > *end {
                        *end = b;
                    }
                    *plan = (*plan).max(p);
                }
                _ => {
                    first = Some(a);
                    out.push((a, b, p));
                }
            }
        }
        if out.len() == self.stretches.len() {
            return None;
        }
        let before = self.stretch_secs();
        self.stretches = out
            .into_iter()
            .map(|(a, b, p)| {
                let mut s = Stretch::tracked(
                    a.with_timezone(&Local).to_rfc3339(),
                    b.with_timezone(&Local).to_rfc3339(),
                );
                s.set_plan(p);
                s
            })
            .collect();
        Some(self.stretch_secs() - before)
    }

    /// Shortens the stretches from the end until their sum is at most `total` seconds.
    pub fn trim_stretches(&mut self, total: u64) {
        let mut excess = self.stretch_secs() - total as i64;
        while excess > 0 {
            // A fully planned stretch has no tracked time to take.
            let Some(i) = self.stretches.iter().rposition(|s| s.secs() > 0) else {
                break;
            };
            let last = &mut self.stretches[i];
            let len = last.secs();
            match parse_time(&last.start) {
                Some(start) if len > excess => {
                    last.end = (start + Duration::seconds(len - excess)).to_rfc3339();
                    break;
                }
                _ => {
                    excess -= len;
                    self.stretches.remove(i);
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

#[derive(Serialize, Deserialize, Default, Clone, Debug)]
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
/// taken from its duration. A task saved with the field keeps it, 0 included (a tracked task whose
/// stretches were all removed must not get its time back without a stretch).
fn migrated_tasks<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<Task>, D::Error> {
    let values = Vec::<serde_json::Value>::deserialize(d)?;
    values
        .into_iter()
        .map(|v| {
            let older = v.get("trackedSecs").is_none();
            let mut t = Task::deserialize(v).map_err(serde::de::Error::custom)?;
            if older && t.tracked {
                t.tracked_secs = round_secs(t.duration);
            }
            Ok(t)
        })
        .collect()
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
        *date = Some(crate::clock::now().format(crate::day::DATE_FMT).to_string());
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

/// Moves a seconds counter (`tracked_secs`, the timer's `elapsed_secs`) by `d`, not below zero: the
/// one shift every tracked-time change applies.
pub(crate) fn shift_secs(secs: &mut u64, d: i64) {
    *secs = (*secs as i64 + d).max(0) as u64;
}

/// What `merge_stretches_noting` did: the tasks that changed, a note per changed task, and
/// whether the timer's elapsed time moved.
#[derive(Debug, Default)]
pub(crate) struct MergeReport {
    pub(crate) changed: Vec<Task>,
    pub(crate) notes: Vec<MergeNote>,
    pub(crate) moved: bool,
}

/// Whether a load-time merge changed any tracked total, so the file on disk deserves a copy.
pub(crate) fn needs_pre_merge_copy(notes: &[MergeNote]) -> bool {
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
        Store::from_json_noting(text).map(|(store, _)| store)
    }

    pub fn migrated(self) -> Store {
        self.migrated_noting().0
    }

    /// `migrated`, plus what the load-time stretch merge joined (empty for a clean file).
    pub(crate) fn migrated_noting(mut self) -> (Store, Vec<MergeNote>) {
        let notes = self.migrate();
        (self, notes)
    }

    /// `from_json` that also returns what the load-time stretch merge joined.
    pub(crate) fn from_json_noting(text: &str) -> Result<(Store, Vec<MergeNote>), String> {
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
        let timed = saved.as_mut().map(|r| (r.task_id.as_str(), &mut r.elapsed_secs));
        let mut notes = self.merge_stretches_noting(timed).notes;
        // `tracked_secs` is the stretch sum of a task that has stretches: a file where it is not
        // (an edit that grew it) is repaired, the timer's elapsed time moving with it.
        for t in self.tasks.iter_mut().filter(|t| !t.stretches.is_empty()) {
            let sum = t.stretch_secs();
            let d = sum - t.tracked_secs as i64;
            if d == 0 {
                continue;
            }
            shift_secs(&mut t.tracked_secs, d);
            t.tracked |= sum > 0;
            if let Some(r) = saved.as_mut().filter(|r| r.task_id == t.id) {
                shift_secs(&mut r.elapsed_secs, d);
            }
            notes.push(MergeNote {
                title: t.title.clone(),
                joined: 0,
                d,
            });
        }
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

    /// The merge behind `merge_adjacent_stretches`, over the timed task's id and elapsed time (a
    /// `Timer` or a `SavedTimer`, so load can use it too); also says, per changed task, what it
    /// joined, and whether the elapsed time moved.
    pub(crate) fn merge_stretches_noting(&mut self, mut timed: Option<(&str, &mut u64)>) -> MergeReport {
        let mut changed = vec![];
        let mut notes = vec![];
        let mut moved = false;
        for t in self.tasks.iter_mut() {
            let count = t.stretches.len();
            let Some(d) = t.merge_stretches() else { continue };
            notes.push(MergeNote {
                title: t.title.clone(),
                joined: count - t.stretches.len() + 1,
                d,
            });
            if d != 0 {
                let elapsed = timed
                    .as_mut()
                    .filter(|(id, _)| *id == t.id)
                    .map(|(_, e)| &mut **e);
                moved |= t.retime(d, elapsed);
            }
            t.updated_at = now();
            changed.push(t.clone());
        }
        MergeReport {
            changed,
            notes,
            moved,
        }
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

    /// Like `create_task`, but a task named like another task of its day (see `find_day_twin`) is
    /// merged into that one instead (its plan adds nothing); returns the surviving task and the
    /// id of the created task that was absorbed, if any.
    pub fn create_or_merge_task(
        &mut self,
        new: NewTask,
        timer: &mut Option<Timer>,
    ) -> (Task, Option<String>) {
        let created = self.create_task(new);
        let Some(twin) = self
            .find_day_twin(&created.id, &created.title)
            .map(|t| t.id.clone())
        else {
            return (created, None);
        };
        let set_duration = |store: &mut Self, secs: f64| {
            if let Some(t) = store.tasks.iter_mut().find(|t| t.id == created.id) {
                t.duration = secs;
            }
        };
        // The new task brings no time of its own to the merge.
        set_duration(self, 0.0);
        match self.merge_tasks(&twin, &created.id, timer) {
            Ok(kept) => (kept, Some(created.id)),
            Err(_) => {
                set_duration(self, created.duration);
                (created, None)
            }
        }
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
        // The exact time is only changed by tracking, or by editing the duration of a task at rest
        // down: an edit never adds tracked time, which would have no stretch on the timeline.
        // Stretches belong to the backend (the caller's copy may be stale); an edit that shrinks the
        // exact time shortens them from the end, one that grows it leaves them alone. A task with
        // stretches then has their sum as tracked time: a longer duration is only the plan.
        let edited = old.tracked && !running && round_secs(task.duration) != round_secs(old.duration);
        let secs = if edited {
            round_secs(task.duration).min(old.tracked_secs)
        } else {
            old.tracked_secs
        };
        task.stretches = old.stretches.clone();
        task.trim_stretches(secs);
        task.tracked_secs = if task.stretches.is_empty() {
            secs
        } else {
            task.stretch_secs() as u64
        };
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

mod merge;
pub(crate) use merge::MergeNote;
#[cfg(test)]
mod tests;
