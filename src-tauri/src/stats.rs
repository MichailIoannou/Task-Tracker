//! Productivity stats of a week or month (`get_stats`): pure `compute` on the Store, unit-tested.
//! Tasks count on their own `date` (tracked time is not split at midnight). Break tasks are left
//! out altogether; a task carrying a tag with `track` off is left out of the time figures but
//! still counts as completed.

use crate::commands::{err, lock, AppState};
use crate::day::DATE_FMT;
use crate::store::{Store, Task, TaskStatus};
use chrono::{Datelike, Duration, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use tauri::State;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum PeriodKind {
    Week,
    Month,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DayStats {
    pub date: String,
    pub tracked_secs: u64,
    pub completed: u32,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TagStats {
    /// `None`: tasks without a tag.
    pub tag_id: Option<String>,
    pub tracked_secs: u64,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    /// First day and last day (inclusive) of the period.
    pub start: String,
    pub end: String,
    /// Exact seconds tracked on the period's tasks.
    pub tracked_secs: u64,
    /// Seconds planned (`duration`) on the period's tasks not timed yet; the plan of a timed task
    /// is what it tracked, so it is not counted again.
    pub planned_secs: u64,
    pub completed: u32,
    /// Tracked time per tag (a task with several tags counts in each), largest first.
    pub by_tag: Vec<TagStats>,
    /// Every day of the period, in order.
    pub by_day: Vec<DayStats>,
}

/// The period starting on `start` (a `YYYY-MM-DD` date): 7 days for a week; for a month `start` is
/// the 1st (the page snaps it) and the period ends the day before the next 1st.
pub fn period_end(start: NaiveDate, kind: PeriodKind) -> NaiveDate {
    match kind {
        PeriodKind::Week => start + Duration::days(6),
        PeriodKind::Month => {
            let (y, m) = if start.month() == 12 {
                (start.year() + 1, 1)
            } else {
                (start.year(), start.month() + 1)
            };
            NaiveDate::from_ymd_opt(y, m, 1).expect("valid date") - Duration::days(1)
        }
    }
}

pub fn compute(store: &Store, start: NaiveDate, kind: PeriodKind) -> Stats {
    let end = period_end(start, kind);
    let fmt = |d: NaiveDate| d.format(DATE_FMT).to_string();
    let by_day = (0..=(end - start).num_days())
        .map(|i| DayStats {
            date: fmt(start + Duration::days(i)),
            tracked_secs: 0,
            completed: 0,
        })
        .collect();
    let mut stats = Stats {
        start: fmt(start),
        end: fmt(end),
        tracked_secs: 0,
        planned_secs: 0,
        completed: 0,
        by_tag: vec![],
        by_day,
    };
    let untracked: HashSet<&str> = store
        .tags
        .iter()
        .filter(|g| !g.track)
        .map(|g| g.id.as_str())
        .collect();
    let mut tags: BTreeMap<Option<String>, u64> = BTreeMap::new();
    for task in &store.tasks {
        let Some(date) = task
            .date
            .as_deref()
            .and_then(|d| NaiveDate::parse_from_str(d, DATE_FMT).ok())
        else {
            continue;
        };
        let Some(day) = usize::try_from((date - start).num_days())
            .ok()
            .and_then(|i| stats.by_day.get_mut(i))
        else {
            continue;
        };
        if store.is_break(task) {
            continue;
        }
        let done = task.status == TaskStatus::Done;
        if done {
            stats.completed += 1;
            day.completed += 1;
        }
        if task.tag_ids.iter().any(|id| untracked.contains(id.as_str())) {
            continue;
        }
        day.tracked_secs += task.tracked_secs;
        stats.tracked_secs += task.tracked_secs;
        if !task.tracked {
            stats.planned_secs += (task.duration.max(0.0) * 3600.0).round() as u64;
        }
        tally(&mut tags, task);
    }
    // The map iterates untagged first, then by tag id; the sort is stable, so equal totals keep
    // that order.
    stats.by_tag = tags
        .into_iter()
        .map(|(tag_id, tracked_secs)| TagStats { tag_id, tracked_secs })
        .collect();
    stats.by_tag.sort_by(|a, b| b.tracked_secs.cmp(&a.tracked_secs));
    stats
}

/// Adds the task's tracked time to each of its tags (to `None` when it has none).
fn tally(tags: &mut BTreeMap<Option<String>, u64>, task: &Task) {
    if task.tracked_secs == 0 {
        return;
    }
    if task.tag_ids.is_empty() {
        *tags.entry(None).or_default() += task.tracked_secs;
    }
    for id in &task.tag_ids {
        *tags.entry(Some(id.clone())).or_default() += task.tracked_secs;
    }
}

#[tauri::command]
pub fn get_stats(state: State<AppState>, start: String, kind: PeriodKind) -> Result<Stats, String> {
    let start = NaiveDate::parse_from_str(&start, DATE_FMT).map_err(err)?;
    let store = lock(&state)?;
    Ok(compute(&store, start, kind))
}

#[cfg(test)]
mod tests;
