//! Cross-day tasks: every day-task (one `Task`) whose title has the same `title_key` is one task
//! across the days it was used; breaks never belong to one. The operations retitle, tag and hide
//! such a task through `changes::apply`, so each is one save and one undo step; the day-twin merges
//! a retitle causes happen in `changes::normalise`, inside the same step. The design is in
//! "Project Overview/CROSS-DAY-TASKS.md".

use crate::changes::{apply, Ctx};
use crate::commands::{lock, AppState};
use crate::store::{now, Store, Task, TaskStatus};
use serde::Serialize;
use tauri::{AppHandle, State};

/// The name two day-tasks must share to be one cross-day task: trimmed, inner whitespace collapsed
/// to one space, lower-cased (`normalizeTitle` in taskSuggest.ts).
pub fn title_key(title: &str) -> String {
    title
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// One day of a cross-day task, as `get_task_days` lists it (`TaskDay` in types.ts).
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TaskDay {
    pub id: String,
    pub date: Option<String>,
    pub status: TaskStatus,
    pub tracked_secs: u64,
    pub duration: f64,
    pub description: String,
    pub tag_ids: Vec<String>,
}

impl Store {
    /// The indexes of the day-tasks of the cross-day task with `key` (breaks left out), in list order.
    pub(crate) fn members(&self, key: &str) -> Vec<usize> {
        if key.is_empty() {
            return vec![];
        }
        (0..self.tasks.len())
            .filter(|&i| title_key(&self.tasks[i].title) == key && !self.is_break(&self.tasks[i]))
            .collect()
    }

    /// The members of `key`, undated first, then the newest day first (ties in list order).
    fn members_newest_first(&self, key: &str) -> Vec<&Task> {
        let mut out: Vec<&Task> = self.members(key).into_iter().map(|i| &self.tasks[i]).collect();
        // None sorts before Some, so reversing puts the undated first and the newest day next.
        out.sort_by(|a, b| b.date.is_none().cmp(&a.date.is_none()).then(b.date.cmp(&a.date)));
        out
    }

    /// Every day the task named `title` was used: see `TaskDay`, ordered as `members_newest_first`.
    pub fn task_days(&self, title: &str) -> Vec<TaskDay> {
        self.members_newest_first(&title_key(title))
            .into_iter()
            .map(|t| TaskDay {
                id: t.id.clone(),
                date: t.date.clone(),
                status: t.status,
                tracked_secs: t.tracked_secs,
                duration: t.duration,
                description: t.description.clone(),
                tag_ids: t.tag_ids.clone(),
            })
            .collect()
    }

    /// The title the cross-day task `key` goes by: that of its newest day-task (an undated one first).
    pub(crate) fn display_title(&self, key: &str) -> Option<String> {
        self.members_newest_first(key).first().map(|t| t.title.clone())
    }

    /// Brings `hidden_titles` to keys, without duplicates or empty ones (run on every load and import).
    pub(crate) fn normalise_hidden_titles(&mut self) {
        let mut keys: Vec<String> = vec![];
        for key in self.hidden_titles.iter().map(|t| title_key(t)) {
            if !key.is_empty() && !keys.contains(&key) {
                keys.push(key);
            }
        }
        self.hidden_titles = keys;
    }

    fn is_hidden(&self, key: &str) -> bool {
        self.hidden_titles.iter().any(|k| k == key)
    }

    /// Hides or shows `key`; whether that changed anything.
    fn set_hidden(&mut self, key: &str, hidden: bool) -> bool {
        if hidden == self.is_hidden(key) {
            return false;
        }
        if hidden {
            self.hidden_titles.push(key.to_string());
        } else {
            self.hidden_titles.retain(|k| k != key);
        }
        true
    }

    /// Gives the tasks at `idx` the title `title`; returns those whose title changed.
    fn retitle(&mut self, idx: &[usize], title: &str) -> Vec<Task> {
        let mut changed = vec![];
        for &i in idx {
            let t = &mut self.tasks[i];
            if t.title != title {
                t.title = title.to_string();
                t.updated_at = now();
                changed.push(t.clone());
            }
        }
        changed
    }
}

/// A new title, trimmed; an empty one is refused.
fn clean(title: &str) -> Result<String, String> {
    let t = title.trim();
    if t.is_empty() {
        return Err("a task needs a name".into());
    }
    Ok(t.to_string())
}

fn no_task(title: &str) -> String {
    format!("no task named \"{}\"", title.trim())
}

/// "1 day" / "3 days".
fn days(n: usize) -> String {
    if n == 1 {
        "1 day".into()
    } else {
        format!("{n} days")
    }
}

/// Records retitled tasks; the timer is announced again when its task (or the task a break resumes)
/// got a new title, so the popup and the phone notification show it.
fn record(c: &mut Ctx, changed: Vec<Task>) {
    for t in changed {
        if c.timer
            .as_ref()
            .is_some_and(|r| r.task_id == t.id || r.resume_task_id.as_deref() == Some(t.id.as_str()))
        {
            c.changes.timer = true;
        }
        c.changes.record_updated(t);
    }
}

/// The retitle behind rename and merge: every member of `from` gets `new`, and so does every member
/// of the task already named `new` (one spelling). Days that now hold both are merged by
/// `normalise`. A hidden `from` hands its hidden state to `new` unless `new` already existed. Returns
/// the number of `from`'s day-tasks. The callers set `changes.hidden` by comparing the list.
fn retitle_everywhere(c: &mut Ctx, from: &str, new: &str) -> Result<usize, String> {
    let to = title_key(new);
    let members = c.store.members(from);
    if members.is_empty() {
        return Err(no_task(from));
    }
    let mut idx = members.clone();
    if to != from {
        let target = c.store.members(&to);
        if c.store.set_hidden(from, false) && target.is_empty() {
            c.store.set_hidden(&to, true);
        }
        idx.extend(target);
    }
    let changed = c.store.retitle(&idx, new);
    record(c, changed);
    Ok(members.len())
}

/// Renames the task named `title` on every day to `new_title` (see `retitle_everywhere`).
pub(crate) fn rename_everywhere(c: &mut Ctx, title: &str, new_title: &str) -> Result<usize, String> {
    let new = clean(new_title)?;
    let from = title_key(title);
    let old = c.store.display_title(&from).ok_or_else(|| no_task(title))?;
    let hidden_before = c.store.hidden_titles.clone();
    let n = retitle_everywhere(c, &from, &new)?;
    c.changes.hidden |= c.store.hidden_titles != hidden_before;
    if old != new {
        c.log(format!("renamed \"{old}\" to \"{new}\" ({})", days(n)));
    }
    Ok(n)
}

/// Merges the task named `absorbed_title` into the one named `keep_title`: every day of the
/// absorbed task takes the kept task's title; a day that had both ends with one task.
pub(crate) fn merge_everywhere(c: &mut Ctx, keep_title: &str, absorbed_title: &str) -> Result<usize, String> {
    let (keep, gone) = (title_key(keep_title), title_key(absorbed_title));
    if keep == gone {
        return Err("cannot merge a task into itself".into());
    }
    let kept = c.store.display_title(&keep).ok_or_else(|| no_task(keep_title))?;
    let old = c
        .store
        .display_title(&gone)
        .ok_or_else(|| no_task(absorbed_title))?;
    let hidden_before = c.store.hidden_titles.clone();
    let n = retitle_everywhere(c, &gone, &kept)?;
    c.changes.hidden |= c.store.hidden_titles != hidden_before;
    c.log(format!("merged \"{old}\" into \"{kept}\" ({})", days(n)));
    Ok(n)
}

/// Splits the day-tasks `ids` off under `new_title`, so they are no longer the task they were. A
/// `new_title` that names another task moves those days into it (a day that had both ends with one).
pub(crate) fn split_days(c: &mut Ctx, ids: &[String], new_title: &str) -> Result<usize, String> {
    let new = clean(new_title)?;
    let to = title_key(&new);
    if ids.is_empty() {
        return Err("no days chosen".into());
    }
    let mut idx = vec![];
    for id in ids {
        let i = c.store.task_pos(id)?;
        let t = &c.store.tasks[i];
        if c.store.is_break(t) {
            return Err("breaks cannot be split off".into());
        }
        if title_key(&t.title) == to {
            return Err(format!("\"{new}\" is already its name: pick another name"));
        }
        if !idx.contains(&i) {
            idx.push(i);
        }
    }
    let old = c.store.tasks[idx[0]].title.clone();
    let changed = c.store.retitle(&idx, &new);
    record(c, changed);
    c.log(format!("split {} of \"{old}\" off as \"{new}\"", days(idx.len())));
    Ok(idx.len())
}

/// Adds (`on`) or removes the tag `tag_id` on every day of the task named `title`. The Break tag is
/// refused: it would turn the days into breaks. Returns the number of day-tasks changed.
pub(crate) fn tag_everywhere(c: &mut Ctx, title: &str, tag_id: &str, on: bool) -> Result<usize, String> {
    let tag = c
        .store
        .tags
        .iter()
        .find(|g| g.id == tag_id)
        .map(|g| g.name.clone())
        .ok_or("tag not found")?;
    if c.store.break_tag_id().as_deref() == Some(tag_id) {
        return Err("the Break tag cannot be set on a task's days".into());
    }
    let key = title_key(title);
    let members = c.store.members(&key);
    if members.is_empty() {
        return Err(no_task(title));
    }
    let mut changed = vec![];
    for i in members {
        let t = &mut c.store.tasks[i];
        if t.tag_ids.iter().any(|g| g == tag_id) == on {
            continue;
        }
        if on {
            t.tag_ids.push(tag_id.to_string());
        } else {
            t.tag_ids.retain(|g| g != tag_id);
        }
        t.updated_at = now();
        changed.push(t.clone());
    }
    let n = changed.len();
    if n > 0 {
        let name = c.store.display_title(&key).unwrap_or_default();
        let what = if on { "added to" } else { "removed from" };
        c.log(format!("tag \"{tag}\" {what} \"{name}\" ({})", days(n)));
    }
    record(c, changed);
    Ok(n)
}

/// Hides the task named `title` from autocomplete, or shows it again.
pub(crate) fn hide(c: &mut Ctx, title: &str, hidden: bool) -> Result<(), String> {
    let key = title_key(title);
    if key.is_empty() {
        return Err("a task needs a name".into());
    }
    if c.store.set_hidden(&key, hidden) {
        c.changes.hidden = true;
        let what = if hidden { "hidden from" } else { "shown in" };
        c.log(format!("\"{}\" {what} suggestions", title.trim()));
    }
    Ok(())
}

#[tauri::command]
pub fn get_hidden_titles(state: State<AppState>) -> Result<Vec<String>, String> {
    Ok(lock(&state)?.hidden_titles.clone())
}

/// Every day-task of the task named `title`, undated first, then newest day first.
#[tauri::command]
pub fn get_task_days(state: State<AppState>, title: String) -> Result<Vec<TaskDay>, String> {
    Ok(lock(&state)?.task_days(&title))
}

#[tauri::command]
pub fn rename_task_everywhere(app: AppHandle, title: String, new_title: String) -> Result<usize, String> {
    apply(&app, |c| rename_everywhere(c, &title, &new_title))
}

#[tauri::command]
pub fn merge_tasks_everywhere(
    app: AppHandle,
    keep_title: String,
    absorbed_title: String,
) -> Result<usize, String> {
    apply(&app, |c| merge_everywhere(c, &keep_title, &absorbed_title))
}

#[tauri::command]
pub fn split_task_days(app: AppHandle, ids: Vec<String>, new_title: String) -> Result<usize, String> {
    apply(&app, |c| split_days(c, &ids, &new_title))
}

#[tauri::command]
pub fn set_tag_everywhere(app: AppHandle, title: String, tag_id: String, on: bool) -> Result<usize, String> {
    apply(&app, |c| tag_everywhere(c, &title, &tag_id, on))
}

#[tauri::command]
pub fn set_task_hidden(app: AppHandle, title: String, hidden: bool) -> Result<(), String> {
    apply(&app, |c| hide(c, &title, hidden))
}

#[cfg(test)]
mod tests;
