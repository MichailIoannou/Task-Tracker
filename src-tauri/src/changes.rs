//! What one operation changed (`Changes`), and the one place that tells the windows about it
//! (`announce`). Commands change the timer and the store through `apply`, which holds both locks,
//! saves `data.json` once and announces the result.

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
    /// Everything was replaced (an import): `tags-changed` makes the frontend reload tasks and
    /// tags from the backend.
    pub reload_all: bool,
    /// The day tracker changed (`day-changed`, with today's tracker as it is when announced).
    pub day: bool,
    /// The timer changed, or was set to None (`timer-tick`).
    pub timer: bool,
    /// Log messages, written after the events.
    pub logs: Vec<String>,
}

impl Changes {
    /// Nothing to save or emit (log messages aside).
    pub fn is_empty(&self) -> bool {
        self.updated.is_empty()
            && self.created.is_empty()
            && self.deleted.is_empty()
            && self.order.is_none()
            && !(self.tags || self.reload_all || self.day || self.timer)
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
/// lets `f` change them and record into `Changes`, saves `data.json` once (the timer is saved with
/// it when it changed), releases the locks and announces. `f`'s error is returned after what it
/// had already changed was saved and announced.
pub(crate) fn apply<R: Runtime, T>(
    app: &AppHandle<R>,
    f: impl FnOnce(&mut Ctx) -> Result<T, String>,
) -> Result<T, String> {
    let timer_state = app.state::<TimerState>();
    let app_state = app.state::<AppState>();
    let mut timer = timer_state.0.lock().map_err(err)?;
    let mut store = lock(&app_state)?;
    let mut ctx = Ctx {
        timer: &mut timer,
        store: &mut store,
        changes: Changes::default(),
    };
    let out = f(&mut ctx);
    let mut changes = ctx.changes;
    // Whatever `f` did, touching stretches of one task are one (the rule lives in the store).
    if merge_touching(&mut store, &mut timer, &mut changes) {
        changes.timer = true;
    }
    // ... and the day starts where its first tracked stretch starts.
    if store.trim_day_start(&timer, crate::clock::now()) {
        changes.day = true;
    }
    if changes.timer {
        store.timer = timer
            .as_ref()
            .map(|t| SavedTimer::capture(t, crate::clock::now()));
    }
    let saved = if changes.is_empty() {
        Ok(())
    } else {
        store.save(&app_state.path)
    };
    drop(store);
    drop(timer);
    saved?;
    announce(app, changes)?;
    out
}

/// Joins the touching stretches of every task (`Store::merge_adjacent_stretches`) and records the
/// tasks that changed; true when the running timer's elapsed time moved with its task.
fn merge_touching(store: &mut Store, timer: &mut Option<Timer>, changes: &mut Changes) -> bool {
    let mut moved = false;
    let merged = store.merge_adjacent_stretches(|id, d| match timer.as_mut().filter(|r| r.task_id == id) {
        Some(r) => {
            r.elapsed_secs = (r.elapsed_secs as i64 + d).max(0) as u64;
            moved = true;
            true
        }
        None => false,
    });
    for t in merged {
        // A task created by this very operation is announced as created, with its merged form.
        if let Some(c) = changes.created.iter_mut().find(|c| c.id == t.id) {
            *c = t;
        } else if let Some(u) = changes.updated.iter_mut().find(|u| u.id == t.id) {
            *u = t;
        } else {
            changes.updated.push(t);
        }
    }
    moved
}

/// Tells every window what changed, always in this order: `task-updated`, `task-deleted`,
/// `task-created`, `tasks-reordered`, `tags-changed`, then the log messages, then `day-changed` and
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
        .and_then(|t| store.tasks.iter().find(|k| k.id == t.task_id))
        .map(|k| k.title.as_str());
    let running = store.day_running(&today_key());
    notify::tracking_changed(app, timer.as_ref(), title, running);
}
