//! Several edits as one operation: the multi-select bulk actions (status, day, order, tags, delete,
//! hide, merge of several tasks at once) run their steps inside one `changes::apply`, so they are one
//! save and one undo step. A step that fails rolls the whole batch back: nothing is saved, nothing
//! is recorded, and the error is returned.

use crate::changes::{apply, Changes, Ctx};
use crate::commands;
use crate::crossday;
use crate::store::Task;
use serde::Deserialize;
use tauri::AppHandle;

/// One step of a batch (`BatchOp` in api.ts): the same rules as the single command it names.
#[derive(Deserialize, Debug, Clone)]
#[serde(tag = "op", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum BatchOp {
    /// `update_task`.
    Update { task: Task },
    /// `delete_task`.
    Delete { id: String },
    /// `move_task`: before `before_id`, or to the end.
    Move { id: String, before_id: Option<String> },
    /// `set_task_hidden`.
    Hide { title: String, hidden: bool },
    /// `set_tag_everywhere`.
    Tag { title: String, tag_id: String, on: bool },
    /// `merge_tasks_everywhere`.
    Merge {
        keep_title: String,
        absorbed_title: String,
    },
}

fn run_op(c: &mut Ctx, op: BatchOp) -> Result<(), String> {
    match op {
        BatchOp::Update { task } => commands::update(c, task).map(drop),
        BatchOp::Delete { id } => commands::delete(c, &id),
        BatchOp::Move { id, before_id } => commands::move_to(c, &id, before_id.as_deref()),
        BatchOp::Hide { title, hidden } => crossday::hide(c, &title, hidden),
        BatchOp::Tag { title, tag_id, on } => crossday::tag_everywhere(c, &title, &tag_id, on).map(drop),
        BatchOp::Merge {
            keep_title,
            absorbed_title,
        } => crossday::merge_everywhere(c, &keep_title, &absorbed_title).map(drop),
    }
}

/// Runs `ops` in order on one context; on the first error the store, the timer and the recorded
/// changes go back to how they were before the batch. Returns the number of steps run.
pub(crate) fn run_batch(c: &mut Ctx, ops: Vec<BatchOp>) -> Result<usize, String> {
    let (store, timer) = (c.store.clone(), c.timer.clone());
    let n = ops.len();
    for op in ops {
        if let Err(e) = run_op(c, op) {
            *c.store = store;
            *c.timer = timer;
            c.changes = Changes::default();
            return Err(e);
        }
    }
    Ok(n)
}

/// Applies `ops` as one operation (one save, one undo step); all or nothing.
#[tauri::command]
pub fn apply_batch(app: AppHandle, ops: Vec<BatchOp>) -> Result<usize, String> {
    apply(&app, |c| run_batch(c, ops))
}

#[cfg(test)]
mod tests;
