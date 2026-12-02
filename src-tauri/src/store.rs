use crate::blocks::local_date;
use crate::day::DayTracker;
use crate::timer::{round_minute_secs, SavedTimer, Timer};
use chrono::{DateTime, Duration, Local};
use serde::{Deserialize, Serialize};
use std::path::Path;

/// The fixed tag (and default task title) of time not spent on a task.
pub const BREAK_NAME: &str = "Break";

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
    /// The exact seconds tracked on it (what `duration` shows rounded to the minute). Files without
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

/// The shortest stretch a placed task spawns: a task with less than this left to track gets this much.
pub(crate) const FALLBACK_SECS: i64 = crate::timer::QUARTER_SECS as i64;

/// Two stretches of one task this close (or overlapping) are one stretch (`TOUCH_GAP_MS` in timelineRules.ts).
pub(crate) const TOUCH_GAP_MS: i64 = 1000;

/// A session of a task that starts this soon after the task's last stretch ended, with nothing
/// else tracked in between, continues that stretch (`Store::credit_tracked`). A session's start is
/// counted back from its end by the seconds the timer ticked, and the timer misses the odd second
/// (the part of a second before its first tick, a restart of the app), so a session that went
/// straight on, or one after a day stopped and started again at once, would otherwise leave a
/// gap of a few seconds and a second block.
pub(crate) const SESSION_GAP_MS: i64 = 5000;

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

    /// The time to give a placed stretch: `left_secs`, at least `FALLBACK_SECS` (a quarter hour), so a
    /// task with only a few minutes left never spawns a block too small to resize.
    pub(crate) fn remaining_secs(&self) -> i64 {
        self.left_secs().max(FALLBACK_SECS)
    }

    /// The seconds in all the stretches.
    pub(crate) fn stretch_secs(&self) -> i64 {
        self.stretches.iter().map(Stretch::secs).sum()
    }

    /// Puts the stretches in order of their start.
    pub(crate) fn sort_stretches(&mut self) {
        self.stretches.sort_by_key(|s| parse_time(&s.start));
    }

    /// A task at rest: its duration is its tracked time rounded to the minute, as crediting sets it
    /// (a timed task keeps its plan, so callers skip this for it).
    pub(crate) fn rederive_duration(&mut self) {
        self.set_duration_from_secs(self.tracked_secs);
    }

    /// Sets the duration to `secs` rounded to the minute (what crediting does with the exact time).
    pub(crate) fn set_duration_from_secs(&mut self, secs: u64) {
        self.duration = round_minute_secs(secs) as f64 / 3600.0;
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
    /// to the tracked time, exactly (not rounded to the minute).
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
    /// or the stretch it continues (`continued_by`: it starts inside it or within a second after its end)
    /// extended to `at`.
    /// Tracking adds its stretches here; the timeline edits instead save theirs with `add_span`, push them
    /// (`add_planned`) or change the existing ones in place (move, resize).
    pub fn add_stretch(&mut self, delta: u64, at: DateTime<Local>) {
        if delta == 0 {
            return;
        }
        let (start, at) = (
            (at - Duration::seconds(delta as i64)).fixed_offset(),
            at.fixed_offset(),
        );
        match self.continued_by(start) {
            Some((i, _, end)) => {
                if at > end {
                    self.stretches[i].end = fmt_time(at);
                }
            }
            // Among the others, oldest first (a planned stretch may lie ahead).
            None => self.add_span(start, at),
        }
    }

    /// The stretch a session starting at `start` continues, with its start and end: the last one
    /// `start` lies in or at most `TOUCH_GAP_MS` after the end of, even when later (planned) stretches
    /// follow it. `blocks.rs` merges the open block with it, `add_stretch` extends it; `taskSpans` in
    /// `src/lib/timelineRules.ts` has the same rule.
    pub(crate) fn continued_by(&self, start: Time) -> Option<(usize, Time, Time)> {
        self.stretches.iter().enumerate().rev().find_map(|(i, s)| {
            let (a, b) = (parse_time(&s.start)?, parse_time(&s.end)?);
            (a <= start && start <= b + Duration::milliseconds(TOUCH_GAP_MS)).then_some((i, a, b))
        })
    }

    /// Sets the exact tracked time to `secs`: the seconds added since the previous total are
    /// recorded as a stretch ending at `at`, the duration follows, and the task counts as tracked.
    pub(crate) fn record_tracked(&mut self, secs: u64, at: DateTime<Local>) {
        self.set_duration_from_secs(secs);
        self.tracked = true;
        self.add_stretch(secs.saturating_sub(self.tracked_secs), at);
        self.tracked_secs = secs;
        self.trim_stretches(secs);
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
            .map(|(a, b, p)| Stretch::spanning(a, b, p))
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
    /// Title keys (`crossday::title_key`) of the cross-day tasks hidden from autocomplete. Missing
    /// in older files and not written while empty.
    #[serde(default, rename = "hiddenTitles", skip_serializing_if = "Vec::is_empty")]
    pub hidden_titles: Vec<String>,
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
    /// The index of task `id`, or the "task not found" error.
    pub fn task_pos(&self, id: &str) -> Result<usize, String> {
        self.tasks
            .iter()
            .position(|t| t.id == id)
            .ok_or_else(|| format!("task not found: {id}"))
    }

    /// Task `id`, if it exists.
    pub fn task(&self, id: &str) -> Option<&Task> {
        self.tasks.iter().find(|t| t.id == id)
    }

    /// Task `id` for changing it, if it exists.
    pub fn task_mut(&mut self, id: &str) -> Option<&mut Task> {
        self.tasks.iter_mut().find(|t| t.id == id)
    }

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

    /// `from_json` that also returns what the load-time stretch merge joined.
    pub(crate) fn from_json_noting(text: &str) -> Result<(Store, Vec<MergeNote>), String> {
        let store: Store = serde_json::from_str(text).map_err(|e| e.to_string())?;
        Ok(store.migrated_noting())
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
        self.hidden_titles = other.hidden_titles;
        self.migrate();
    }
}

mod merge;
mod migrate;
mod task;
pub(crate) use merge::MergeNote;
use migrate::{lenient, migrated_tasks};
#[cfg(test)]
mod tests;
