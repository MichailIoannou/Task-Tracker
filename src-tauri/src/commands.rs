use crate::changes::{apply, Ctx};
use crate::store::{NewTask, Store, Tag, Task, TaskStatus};
use crate::tracking;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use tauri::{AppHandle, Runtime, State};

pub struct AppState {
    pub store: Mutex<Store>,
    pub path: PathBuf,
}

/// For `.map_err(err)` on the Tauri/lock errors that commands report as strings.
pub(crate) fn err(e: impl ToString) -> String {
    e.to_string()
}

/// `"title"` for log messages, or `deleted task` if the task is gone.
pub(crate) fn quoted_title(store: &Store, id: &str) -> String {
    match store.task(id) {
        Some(task) => format!("\"{}\"", task.title),
        None => "deleted task".to_string(),
    }
}

pub(crate) fn lock<'a>(state: &'a State<AppState>) -> Result<MutexGuard<'a, Store>, String> {
    state.store.lock().map_err(err)
}

#[tauri::command]
pub fn get_tasks(state: State<AppState>) -> Result<Vec<Task>, String> {
    Ok(lock(&state)?.tasks.clone())
}

#[tauri::command]
pub fn create_task(app: AppHandle, task: NewTask) -> Result<Task, String> {
    apply(&app, |c| {
        let (created, merged_away) = c.store.create_or_merge_task(task, c.timer);
        if merged_away.is_some() {
            c.log(format!(
                "task \"{}\" already existed that day; merged",
                created.title
            ));
            c.changes.record_updated(created.clone());
        } else {
            c.log(format!("task \"{}\" created", created.title));
            c.changes.created.push(created.clone());
        }
        Ok(created)
    })
}

#[tauri::command]
pub fn update_task(app: AppHandle, task: Task) -> Result<Task, String> {
    apply(&app, |c| update(c, task))
}

/// Saves `task` over the stored one (`update_task`, and a step of `batch::apply_batch`).
pub(crate) fn update(c: &mut Ctx, task: Task) -> Result<Task, String> {
    let running = c
        .timer
        .as_ref()
        .is_some_and(|t| t.times_task(&task.id) && !t.is_break);
    let before = c.store.task(&task.id).cloned();
    let updated = c.store.update_task(task, running)?;
    if let Some(old) = before.as_ref().filter(|old| old.title != updated.title) {
        c.log(format!("task \"{}\" renamed to \"{}\"", old.title, updated.title));
    }
    if let Some(line) = before.and_then(|old| move_message(&old, &updated)) {
        c.log(line);
    }
    c.changes.record_updated(updated.clone());
    tracking::sync_planned_time(c, &updated);
    Ok(updated)
}

#[tauri::command]
pub fn delete_task(app: AppHandle, id: String) -> Result<(), String> {
    apply(&app, |c| delete(c, &id))
}

/// Deletes task `id` (`delete_task`, and a step of `batch::apply_batch`).
pub(crate) fn delete(c: &mut Ctx, id: &str) -> Result<(), String> {
    // A timer must not outlive its task (ended first, while the title can still be logged).
    let taken_over = tracking::end_timer_of_deleted(c, id);
    let title = c.store.task(id).map(|t| t.title.clone());
    // Tracked time stays as a break task, unless the live break just took it over.
    let kept = c.store.delete_task_keeping_time(id, !taken_over)?;
    if let Some(title) = title {
        c.log(format!("task \"{title}\" deleted"));
    }
    c.changes.deleted.push(id.to_string());
    c.changes.created.extend(kept);
    Ok(())
}

/// The task of the same day that already has `title` (what renaming task `id` to it would collide
/// with), if any: the UI asks before renaming and offers `merge_tasks`.
#[tauri::command]
pub fn find_day_twin(state: State<AppState>, id: String, title: String) -> Result<Option<Task>, String> {
    Ok(lock(&state)?.find_day_twin(&id, &title).cloned())
}

/// Merges task `absorbed_id` into `keep_id` (same day, same name): see `Store::merge_tasks`.
#[tauri::command]
pub fn merge_tasks(app: AppHandle, keep_id: String, absorbed_id: String) -> Result<Task, String> {
    apply(&app, |c| {
        let absorbed = quoted_title(c.store, &absorbed_id);
        let timer_before = c.timer.clone();
        let merged = c.store.merge_tasks(&keep_id, &absorbed_id, c.timer)?;
        if *c.timer != timer_before {
            c.changes.timer = true;
        }
        c.log(format!("task {absorbed} merged into \"{}\"", merged.title));
        c.changes.deleted.push(absorbed_id);
        c.changes.record_updated(merged.clone());
        Ok(merged)
    })
}

fn status_label(status: TaskStatus) -> &'static str {
    match status {
        TaskStatus::Todo => "To do",
        TaskStatus::InProgress => "In progress",
        TaskStatus::Done => "Done",
        TaskStatus::NoStatus => "No status",
    }
}

/// `moved "<title>" to Done on 2026-10-12` when a task's status or date changed; None otherwise.
fn move_message(old: &Task, new: &Task) -> Option<String> {
    let status = (old.status != new.status).then(|| status_label(new.status));
    let date = (old.date != new.date).then(|| new.date.as_deref().unwrap_or("no date"));
    let to = match (status, date) {
        (Some(s), Some(d)) => format!("{s} on {d}"),
        (Some(s), None) => s.to_string(),
        (None, Some(d)) => d.to_string(),
        (None, None) => return None,
    };
    Some(format!("moved \"{}\" to {to}", new.title))
}

/// Moves a task before `before_id` (or to the end) and tells every window the new order.
#[tauri::command]
pub fn move_task(app: AppHandle, id: String, before_id: Option<String>) -> Result<(), String> {
    apply(&app, |c| move_to(c, &id, before_id.as_deref()))
}

/// Moves task `id` before `before_id` (`move_task`, and a step of `batch::apply_batch`).
pub(crate) fn move_to(c: &mut Ctx, id: &str, before_id: Option<&str>) -> Result<(), String> {
    c.store.move_task(id, before_id)?;
    c.changes.order = Some(c.store.tasks.iter().map(|t| t.id.clone()).collect());
    Ok(())
}

#[tauri::command]
pub fn get_tags(state: State<AppState>) -> Result<Vec<Tag>, String> {
    Ok(lock(&state)?.tags.clone())
}

#[tauri::command]
pub fn create_tag(app: AppHandle, name: String) -> Result<Tag, String> {
    apply(&app, |c| {
        c.changes.tags = true;
        Ok(c.store.create_tag(&name))
    })
}

#[tauri::command]
pub fn update_tag(app: AppHandle, tag: Tag) -> Result<Tag, String> {
    apply(&app, |c| {
        let updated = c.store.update_tag(tag)?;
        c.changes.tags = true;
        Ok(updated)
    })
}

#[tauri::command]
pub fn delete_tag(app: AppHandle, id: String) -> Result<(), String> {
    apply(&app, |c| {
        c.store.delete_tag(&id)?;
        c.changes.tags = true;
        Ok(())
    })
}

#[tauri::command]
pub fn export_data(state: State<AppState>, path: String) -> Result<(), String> {
    lock(&state)?.save(Path::new(&path))
}

#[tauri::command]
pub fn import_data(app: AppHandle, path: String) -> Result<(), String> {
    let path = Path::new(&path);
    // A missing file would read as an empty store, which would wipe everything.
    if !path.is_file() {
        return Err(format!("file not found: {}", path.display()));
    }
    let text = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    import_text(&app, &text)
}

/// The one import path: replaces the tasks and tags with those in a data file's `text`.
pub(crate) fn import_text<R: Runtime>(app: &AppHandle<R>, text: &str) -> Result<(), String> {
    let imported = Store::from_json(text).map_err(|e| format!("not a valid Task Tracker file: {e}"))?;
    apply(app, |c| {
        c.store.replace_data(imported);
        // The frontend reloads all tasks and tags on `tags-changed`, which covers everything an
        // import replaced.
        c.changes.reload_everything();
        tracking::end_timer_without_task(c);
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::NewTask;

    fn task(status: TaskStatus) -> Task {
        Store::default().create_task(NewTask {
            title: "T".into(),
            date: None,
            duration: 0.0,
            status,
            tag_ids: vec![],
        })
    }

    #[test]
    fn a_status_or_date_change_is_logged_once_and_a_reorder_is_not() {
        let todo = task(TaskStatus::Todo);
        let mut done = todo.clone();
        done.status = TaskStatus::Done;
        assert_eq!(move_message(&todo, &done).as_deref(), Some("moved \"T\" to Done"));
        let mut dated = todo.clone();
        dated.date = Some("2026-10-12".into());
        assert_eq!(
            move_message(&todo, &dated).as_deref(),
            Some("moved \"T\" to 2026-10-12")
        );
        let mut both = done.clone();
        both.date = Some("2026-10-12".into());
        assert_eq!(
            move_message(&todo, &both).as_deref(),
            Some("moved \"T\" to Done on 2026-10-12")
        );
        assert_eq!(move_message(&done, &done), None);
    }
}
