//! What one operation changed (`Changes`), and the one place that tells the windows about it
//! (`announce`). Commands change the timer and the store through `apply`, which holds both locks,
//! runs `normalise` (the invariants that every operation must leave true), saves `data.json` once
//! and announces the result. Lock order everywhere: timer, store, history.

use crate::commands::{err, lock, AppState};
use crate::logs;
use crate::notify;
use crate::store::{Store, Task};
use crate::timer::{SavedTimer, Timer};
use crate::tracking::{today_key, TimerState};
use tauri::{AppHandle, Emitter, Manager, Runtime};

/// What an operation did, recorded as it goes and emitted by `announce`.
#[derive(Default)]
pub struct Changes {
    /// Tasks changed (`task-updated`, the task as it is now).
    pub updated: Vec<Task>,
    /// Tasks created (`task-created`).
    pub created: Vec<Task>,
    /// Ids of tasks removed (`task-deleted`).
    pub deleted: Vec<String>,
    /// Every task id in the new order, if tasks were reordered (`tasks-reordered`).
    pub order: Option<Vec<String>>,
    /// A tag was created, changed or deleted (`tags-changed`).
    pub tags: bool,
    /// The titles hidden from autocomplete changed (`hidden-titles-changed`, with the list).
    pub hidden: bool,
    /// Everything was replaced (an import, undo, redo; see `reload_everything`): `tags-changed`
    /// makes the frontend reload tasks and tags from the backend.
    pub reload_all: bool,
    /// The day tracker changed (`day-changed`, with today's tracker as it is when announced).
    pub day: bool,
    /// The timer changed, or was set to None (`timer-tick`). An operation that changes the timer
    /// must set this (`Ctx::set_timer` does): the saved copy of the timer is captured only when it
    /// is set, so an unset change would not reach `data.json`.
    pub timer: bool,
    /// Log messages, written after the events.
    pub logs: Vec<String>,
}

impl Changes {
    /// Everything changed: the frontend reloads tasks and tags, the day and the timer. Used by
    /// import, undo and redo.
    pub fn reload_everything(&mut self) {
        self.reload_all = true;
        self.day = true;
        self.timer = true;
    }

    /// Nothing to save or emit (log messages aside).
    pub fn is_empty(&self) -> bool {
        self.updated.is_empty()
            && self.created.is_empty()
            && self.deleted.is_empty()
            && self.order.is_none()
            && !(self.tags || self.hidden || self.reload_all || self.day || self.timer)
    }

    /// Puts `task` over its earlier copy in `created` or `updated`, else appends it to `updated`.
    pub fn record_updated(&mut self, task: Task) {
        if let Some(c) = self.created.iter_mut().find(|c| c.id == task.id) {
            *c = task;
        } else if let Some(u) = self.updated.iter_mut().find(|u| u.id == task.id) {
            *u = task;
        } else {
            self.updated.push(task);
        }
    }

    /// Day twin `gone` was merged into `kept`: `gone` is recorded as deleted (or dropped from
    /// `created` when this operation made it), `kept` as updated, and the timer is set.
    pub fn record_merge(&mut self, gone: String, kept: Task) {
        // The absorbed task may be one this operation created: the windows never knew it.
        let was_new = self.created.iter().any(|c| c.id == gone);
        self.created.retain(|c| c.id != gone);
        self.updated.retain(|u| u.id != gone && u.id != kept.id);
        if !was_new {
            self.deleted.push(gone);
        }
        self.record_updated(kept);
        self.timer = true;
    }
}

/// Both locks of an operation (timer, then store) and what it has changed so far.
pub struct Ctx<'a> {
    pub timer: &'a mut Option<Timer>,
    pub store: &'a mut Store,
    pub changes: Changes,
}

impl Ctx<'_> {
    pub fn set_timer(&mut self, timer: Option<Timer>) {
        *self.timer = timer;
        self.changes.timer = true;
    }

    pub fn log(&mut self, message: impl Into<String>) {
        self.changes.logs.push(message.into());
    }
}

/// Runs an operation on the timer and the store: locks timer -> store (the only order anywhere),
/// lets `f` change them and record into `Changes`, runs `normalise` on the result, saves
/// `data.json` once (the timer is saved with it when it changed), releases the locks and announces.
/// `f`'s error is returned after what it had already changed was saved and announced. A failed save
/// is announced too (memory has changed), logged at error level, emitted as `save-failed` (the main
/// window shows it as a toast) and returned as the error.
pub(crate) fn apply<R: Runtime, T>(
    app: &AppHandle<R>,
    f: impl FnOnce(&mut Ctx) -> Result<T, String>,
) -> Result<T, String> {
    run(app, true, f)
}

/// `apply` without an undo step, for what happens by itself (the midnight roll-over, resolving an
/// interrupted tracking): the user did not do it, so Undo must not offer it.
pub(crate) fn apply_unrecorded<R: Runtime, T>(
    app: &AppHandle<R>,
    f: impl FnOnce(&mut Ctx) -> Result<T, String>,
) -> Result<T, String> {
    run(app, false, f)
}

/// `apply`, recording the state before `f` into the undo history when `record` (undo and redo
/// manage the history themselves).
fn run<R: Runtime, T>(
    app: &AppHandle<R>,
    record: bool,
    f: impl FnOnce(&mut Ctx) -> Result<T, String>,
) -> Result<T, String> {
    let timer_state = app.state::<TimerState>();
    let app_state = app.state::<AppState>();
    let mut timer = timer_state.0.lock().map_err(err)?;
    let mut store = lock(&app_state)?;
    let before = record.then(|| crate::history::Snapshot::capture(&store, &timer));
    let mut ctx = Ctx {
        timer: &mut timer,
        store: &mut store,
        changes: Changes::default(),
    };
    let out = f(&mut ctx);
    let mut changes = ctx.changes;
    normalise(&mut store, &mut timer, &mut changes);
    if let (Some(before), false) = (before, changes.is_empty()) {
        crate::history::record(app, before.replaced_by(&timer));
    }
    let saved = if changes.is_empty() {
        Ok(())
    } else {
        store.save(&app_state.path)
    };
    drop(store);
    drop(timer);
    // Memory and the undo history changed whether or not the save worked, so the windows are told
    // either way; a failed save is then logged, reported to the main window and returned.
    let announced = announce(app, changes);
    if let Err(e) = saved {
        let message = format!("Could not save data.json ({e}). The change is shown but not saved.");
        logs::record(app, "error", "backend", message.as_str());
        let _ = app.emit("save-failed", &message);
        return Err(message);
    }
    announced?;
    out
}

/// Restores the invariants of the data after any operation, whatever it did; `apply` runs it once,
/// before saving, so no operation (and no pure function it uses) has to keep them itself. In this
/// order:
///
/// 1. Day twins (tasks of one day that are the same task) are merged (`Store::merge_day_twins`):
///    the absorbed task is recorded as deleted (or dropped from `created` when this operation made
///    it), the kept one as updated, and `changes.timer` is set. It comes first because the later
///    steps read the tasks it leaves.
/// 2. Touching stretches of one task are one (`Store::merge_adjacent_stretches`). A closed gap or a
///    removed overlap changes the stretch sum, so `tracked_secs` stays the stretch sum, the timed
///    task's `elapsed_secs` moves with it (its open block stays where it is) and a task at rest
///    gets its duration re-derived. Tasks it changes are recorded in `changes` (replacing the copy
///    the operation already recorded, so the windows get the merged form) and `changes.timer` is
///    set when the timer moved. It comes before the later steps because they read the stretches it
///    leaves.
/// 3. The day starts where its earliest tracked stretch starts (`Store::trim_day_start`), which
///    needs the merged stretches and the timer's moved elapsed time (it reads the open block).
///    Sets `changes.day` when the start moved.
/// 4. The saved copy of the timer is captured, when `changes.timer` is set (by the operation, which
///    must set it for any timer change, or by step 1 or 2), so `data.json` holds the elapsed time after
///    the merge. It is last because it must see the final timer.
///
/// The clock is read once, here, and both uses (the day start, the saved copy) take that instant.
pub(crate) fn normalise(store: &mut Store, timer: &mut Option<Timer>, changes: &mut Changes) {
    let now = crate::clock::now();
    for (kept, gone) in store.merge_day_twins(timer) {
        changes.record_merge(gone, kept);
    }
    let (merged, moved) = store.merge_adjacent_stretches(timer);
    for t in merged {
        // A task created by this very operation is announced as created, with its merged form.
        changes.record_updated(t);
    }
    if moved {
        changes.timer = true;
    }
    if store.trim_day_start(timer, now) {
        changes.day = true;
    }
    // An edit that made a saved stretch touch the open block's start joins them, decided once here
    // (`blocks::continues`); a joined block is never split by it.
    if let Some(t) = timer.as_mut().filter(|t| !t.continues) {
        if crate::blocks::continues(store, t, now.fixed_offset()) {
            t.continues = true;
            changes.timer = true;
        }
    }
    if changes.timer {
        store.timer = timer.as_ref().map(|t| SavedTimer::capture(t, now));
    }
}

/// Tells every window what changed, always in this order: `task-updated`, `task-deleted`,
/// `task-created`, `tasks-reordered`, `tags-changed`, `hidden-titles-changed`, then the log messages, then `day-changed` and
/// `timer-tick`, and last, if the day or the timer changed, `notify::tracking_changed`.
/// A task is created before the `timer-tick` that names it, and a removed task is deleted before
/// its replacement is created. Call it with no lock held.
pub(crate) fn announce<R: Runtime>(app: &AppHandle<R>, changes: Changes) -> Result<(), String> {
    for task in &changes.updated {
        app.emit("task-updated", task).map_err(err)?;
    }
    for id in &changes.deleted {
        app.emit("task-deleted", id).map_err(err)?;
    }
    for task in &changes.created {
        app.emit("task-created", task).map_err(err)?;
    }
    if let Some(order) = &changes.order {
        app.emit("tasks-reordered", order).map_err(err)?;
    }
    if changes.tags || changes.reload_all {
        app.emit("tags-changed", ()).map_err(err)?;
    }
    if changes.hidden {
        let hidden = lock(&app.state::<AppState>())?.hidden_titles.clone();
        app.emit("hidden-titles-changed", hidden).map_err(err)?;
    }
    for message in &changes.logs {
        logs::info(app, message.as_str());
    }
    if changes.day || changes.timer {
        // The timer lock is held while its tick is emitted, so ticks reach the windows in order.
        let timer_state = app.state::<TimerState>();
        let timer = timer_state.0.lock().map_err(err)?;
        if changes.day {
            let app_state = app.state::<AppState>();
            let day = lock(&app_state)?.day(&today_key()).cloned();
            app.emit("day-changed", day).map_err(err)?;
        }
        if changes.timer {
            app.emit("timer-tick", &*timer).map_err(err)?;
        }
        notify_current(app, &timer);
    }
    Ok(())
}

/// Calls `notify::tracking_changed` for the current state. The caller holds the timer lock
/// (`timer` is its content); the store is locked here.
pub(crate) fn notify_current<R: Runtime>(app: &AppHandle<R>, timer: &Option<Timer>) {
    let app_state = app.state::<AppState>();
    let Ok(store) = lock(&app_state) else {
        return;
    };
    let title = timer
        .as_ref()
        .and_then(|t| store.task(&t.task_id))
        .map(|k| k.title.as_str());
    let running = store.day_running(&today_key());
    notify::tracking_changed(app, timer.as_ref(), title, running);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::history::HistoryState;
    use crate::store::NewTask;
    use std::sync::{Arc, Mutex};
    use tauri::test::{mock_builder, mock_context, noop_assets};
    use tauri::Listener;

    #[test]
    fn a_failed_save_still_announces_and_returns_the_error() {
        let app = mock_builder().build(mock_context(noop_assets())).unwrap();
        // A data path under a regular file: creating its folder fails on every platform.
        let blocker = std::env::temp_dir().join(format!("tt-unwritable-{}", uuid::Uuid::new_v4()));
        std::fs::write(&blocker, b"").unwrap();
        app.manage(AppState {
            store: Mutex::new(Store::default().migrated()),
            path: blocker.join("data.json"),
        });
        app.manage(TimerState(Mutex::new(None)));
        app.manage(HistoryState::default());
        let events = Arc::new(Mutex::new(Vec::<(String, String)>::new()));
        for name in ["task-created", "log-added", "save-failed"] {
            let events = events.clone();
            app.listen_any(name, move |e| {
                events
                    .lock()
                    .unwrap()
                    .push((name.to_string(), e.payload().to_string()));
            });
        }
        let task: NewTask = serde_json::from_value(serde_json::json!({
            "title": "a", "date": "2026-10-09", "duration": 1.0, "status": "todo", "tagIds": []
        }))
        .unwrap();
        let out = apply(app.handle(), |c| {
            let (t, _) = c.store.create_or_merge_task(task, c.timer);
            c.changes.created.push(t);
            Ok(())
        });
        let err = out.unwrap_err();
        assert!(err.contains("Could not save data.json"), "{err}");
        assert_eq!(app.state::<AppState>().store.lock().unwrap().tasks.len(), 1);
        assert_eq!(app.state::<HistoryState>().0.lock().unwrap().sizes(), (1, 0));
        let events = events.lock().unwrap();
        let names: Vec<&str> = events.iter().map(|(n, _)| n.as_str()).collect();
        assert_eq!(names, ["task-created", "log-added", "save-failed"]);
        assert!(events[1].1.contains(r#""level":"error""#), "{}", events[1].1);
        let _ = std::fs::remove_file(&blocker);
    }
}
