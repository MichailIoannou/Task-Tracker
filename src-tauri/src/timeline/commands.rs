//! The timeline's Tauri commands: each runs one pure edit through `edit` (`changes::apply`), which
//! records its logs and the changed tasks and timer. Re-exported by `timeline`.

use super::*;
use crate::changes::{apply, Ctx};
use tauri::{AppHandle, Runtime};

fn record(c: &mut Ctx, out: Outcome) {
    // Created first: `record_updated` puts a later copy over the created one.
    c.changes.created.extend(out.created);
    for line in out.log {
        c.log(line);
    }
    for t in out.updated {
        c.changes.record_updated(t);
    }
    if out.timer {
        c.changes.timer = true;
    }
}

/// Runs one timeline edit: `f` changes the store and timer at the current time and returns what
/// happened, which is recorded into the logs and changes.
fn edit<R: Runtime>(
    app: &AppHandle<R>,
    f: impl FnOnce(&mut Ctx, DateTime<Local>) -> Result<Outcome, String>,
) -> Result<(), String> {
    apply(app, |c| {
        let out = f(c, crate::clock::now())?;
        record(c, out);
        Ok(())
    })
}

pub(crate) fn resize_stretch_with<R: Runtime>(
    app: &AppHandle<R>,
    block: StretchRef,
    edge: Edge,
    to: String,
    steal: bool,
) -> Result<(), String> {
    edit(app, |c, now| {
        resize(c.store, c.timer, now, &block, edge, &to, steal)
    })
}

pub(crate) fn place_task_with<R: Runtime>(
    app: &AppHandle<R>,
    task_id: String,
    at: String,
) -> Result<(), String> {
    edit(app, |c, now| {
        let out = place_task(c.store, c.timer, now, &task_id, &at)?;
        if out.started {
            crate::tracking::begin_day(c);
        }
        Ok(out)
    })
}

/// Moves one edge of a block of a timeline strip.
/// `steal` (default true) false makes the adjacent block a wall instead of giving up time.
#[tauri::command]
pub fn resize_stretch(
    app: AppHandle,
    block: StretchRef,
    edge: Edge,
    to: String,
    steal: Option<bool>,
) -> Result<(), String> {
    resize_stretch_with(&app, block, edge, to, steal.unwrap_or(true))
}

/// Moves a block of the Today timeline in time, keeping its length.
/// `steal` (default true) false keeps it in the free space between its neighbours instead of
/// letting it move over them, taking their time.
#[tauri::command]
pub fn move_stretch(
    app: AppHandle,
    block: StretchRef,
    to_start: String,
    steal: Option<bool>,
) -> Result<(), String> {
    edit(&app, |c, now| {
        move_block(c.store, c.timer, now, &block, &to_start, steal.unwrap_or(true))
    })
}

/// Deletes one block of the Today timeline; its task stays.
#[tauri::command]
pub fn delete_stretch(app: AppHandle, block: StretchRef) -> Result<(), String> {
    edit(&app, |c, now| delete_block(c.store, c.timer, now, &block))
}

/// Places a task on the Today timeline at the drop time `at`, for its remaining time.
#[tauri::command]
pub fn place_task_at(app: AppHandle, task_id: String, at: String) -> Result<(), String> {
    place_task_with(&app, task_id, at)
}

/// Moves the planned end (the right edge) of a block; tracked time never changes.
#[tauri::command]
pub fn resize_planned_end(app: AppHandle, block: StretchRef, to: String) -> Result<(), String> {
    edit(&app, |c, now| resize_planned(c.store, c.timer, now, &block, &to))
}

/// Sets the tracked range of a block (the UI: the tracked end of a fully planned one).
#[tauri::command]
pub fn set_stretch_range(
    app: AppHandle,
    block: StretchRef,
    start: String,
    end: String,
) -> Result<(), String> {
    edit(&app, |c, now| {
        set_tracked_range(c.store, c.timer, now, &block, &start, &end)
    })
}

/// Adds a break of 15 minutes at `at` on the Today timeline, cut short by the next block, now and the
/// day's end (a click on empty space).
#[tauri::command]
pub fn add_break_at(app: AppHandle, at: String) -> Result<(), String> {
    edit(&app, |c, now| add_break(c.store, c.timer, now, &at))
}
