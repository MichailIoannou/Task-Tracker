//! Undo / redo of every data-altering operation: a snapshot-based history kept in memory only
//! (never saved to `data.json`). `changes::apply` records the state before each operation that
//! changed something (`record`), which also empties the redo stack; `undo` and `redo` swap the
//! current state with the newest snapshot of the other stack and announce it as a full reload
//! (`tags-changed`, `day-changed`, `timer-tick`).

use crate::changes::apply_unrecorded;
use crate::commands::err;
use crate::store::Store;
use crate::timer::Timer;
use std::collections::VecDeque;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, Runtime};

/// The most undo steps kept; the oldest is dropped beyond it. Cost: every recorded-capable
/// operation clones the whole `Store` before it runs (a no-op one drops the clone unrecorded), and
/// up to `CAP` clones stay in memory.
pub const CAP: usize = 100;

/// The data an operation can change: the store (tasks, tags, day, saved timer) and the timer.
pub struct Snapshot {
    store: Store,
    timer: Option<Timer>,
    /// The elapsed seconds of the timer that replaced this state, at the moment it did (set by
    /// `replaced_by`): what the timer has run since is the current elapsed minus it.
    then: Option<u64>,
}

impl Snapshot {
    pub fn capture(store: &Store, timer: &Option<Timer>) -> Self {
        Snapshot {
            store: store.clone(),
            timer: timer.clone(),
            then: None,
        }
    }

    /// Notes the timer that replaced this state (the one right after the operation).
    pub fn replaced_by(mut self, timer: &Option<Timer>) -> Self {
        self.then = timer.as_ref().map(|t| t.elapsed_secs);
        self
    }

    /// Puts this state back and returns the state it replaced. The seconds a timer has run since
    /// the snapshot are not rewound: when the same task is still timed, it gets its snapshot's elapsed
    /// time plus the seconds run since (an edit that changed the elapsed time, such as moving the open
    /// block's start, is undone with it, so the open block never overlaps the restored stretches).
    fn swap(self, store: &mut Store, timer: &mut Option<Timer>) -> Snapshot {
        let current = Snapshot::capture(store, timer);
        let mut restored = self.timer;
        if let (Some(r), Some(cur)) = (restored.as_mut(), timer.as_ref()) {
            if r.task_id == cur.task_id && r.is_break == cur.is_break {
                r.elapsed_secs = match self.then {
                    Some(then) => r.elapsed_secs + cur.elapsed_secs.saturating_sub(then),
                    None => cur.elapsed_secs,
                };
            }
        }
        *store = self.store;
        *timer = restored;
        current.replaced_by(timer)
    }
}

#[derive(Default)]
pub struct History {
    undo: VecDeque<Snapshot>,
    redo: Vec<Snapshot>,
}

impl History {
    /// A new operation happened: `before` is the state it started from.
    pub fn record(&mut self, before: Snapshot) {
        self.redo.clear();
        self.undo.push_back(before);
        if self.undo.len() > CAP {
            self.undo.pop_front();
        }
    }

    /// The number of undo and redo steps kept (tests only).
    #[cfg(test)]
    pub(crate) fn sizes(&self) -> (usize, usize) {
        (self.undo.len(), self.redo.len())
    }
}

#[derive(Default)]
pub struct HistoryState(pub Mutex<History>);

/// Called by `changes::apply` with the store and timer locked. A no-op when no history is managed.
pub(crate) fn record<R: Runtime>(app: &AppHandle<R>, before: Snapshot) {
    if let Some(state) = app.try_state::<HistoryState>() {
        if let Ok(mut h) = state.0.lock() {
            h.record(before);
        }
    }
}

pub(crate) fn step<R: Runtime>(app: &AppHandle<R>, undo: bool) -> Result<bool, String> {
    apply_unrecorded(app, |c| {
        let Some(state) = app.try_state::<HistoryState>() else {
            return Ok(false);
        };
        let mut h = state.0.lock().map_err(err)?;
        let target = if undo { h.undo.pop_back() } else { h.redo.pop() };
        let Some(target) = target else {
            return Ok(false);
        };
        let current = target.swap(c.store, c.timer);
        if undo {
            h.redo.push(current);
        } else {
            h.undo.push_back(current);
        }
        c.changes.reload_everything();
        c.log(if undo { "undo" } else { "redo" });
        Ok(true)
    })
}

/// Undoes the latest operation; false when there is nothing to undo.
#[tauri::command]
pub fn undo(app: AppHandle) -> Result<bool, String> {
    step(&app, true)
}

/// Redoes the latest undone operation; false when there is nothing to redo.
#[tauri::command]
pub fn redo(app: AppHandle) -> Result<bool, String> {
    step(&app, false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::changes::apply;
    use crate::commands::AppState;
    use crate::store::NewTask;
    use crate::tracking::TimerState;
    use tauri::test::{mock_builder, mock_context, noop_assets, MockRuntime};
    use tauri::App;

    fn app() -> App<MockRuntime> {
        let app = mock_builder().build(mock_context(noop_assets())).unwrap();
        let path = std::env::temp_dir().join(format!("task-tracker-history-{}.json", uuid::Uuid::new_v4()));
        app.manage(AppState {
            store: Mutex::new(Store::default().migrated()),
            path,
        });
        app.manage(TimerState(Mutex::new(None)));
        app.manage(HistoryState::default());
        app
    }

    fn new_task(title: &str) -> NewTask {
        serde_json::from_value(serde_json::json!({
            "title": title, "date": "2026-10-09", "duration": 1.0, "status": "todo", "tagIds": []
        }))
        .unwrap()
    }

    fn create(app: &App<MockRuntime>, title: &str) {
        apply(app.handle(), |c| {
            let (t, _) = c.store.create_or_merge_task(new_task(title), c.timer);
            c.changes.created.push(t);
            Ok(())
        })
        .unwrap();
    }

    fn titles(app: &App<MockRuntime>) -> Vec<String> {
        let s = app.state::<AppState>();
        let s = s.store.lock().unwrap();
        s.tasks.iter().map(|t| t.title.clone()).collect()
    }

    fn sizes(app: &App<MockRuntime>) -> (usize, usize) {
        let h = app.state::<HistoryState>();
        let h = h.0.lock().unwrap();
        h.sizes()
    }

    #[test]
    fn undo_and_redo_restore_the_state() {
        let app = app();
        create(&app, "a");
        create(&app, "b");
        assert_eq!(titles(&app), ["a", "b"]);
        assert!(step(app.handle(), true).unwrap());
        assert_eq!(titles(&app), ["a"]);
        assert!(step(app.handle(), true).unwrap());
        assert!(titles(&app).is_empty());
        assert!(!step(app.handle(), true).unwrap());
        assert!(step(app.handle(), false).unwrap());
        assert!(step(app.handle(), false).unwrap());
        assert_eq!(titles(&app), ["a", "b"]);
        assert!(!step(app.handle(), false).unwrap());
    }

    #[test]
    fn a_new_operation_clears_redo() {
        let app = app();
        create(&app, "a");
        step(app.handle(), true).unwrap();
        assert_eq!(sizes(&app), (0, 1));
        create(&app, "b");
        assert_eq!(sizes(&app), (1, 0));
        assert_eq!(titles(&app), ["b"]);
    }

    #[test]
    fn an_operation_that_changes_nothing_is_not_recorded() {
        let app = app();
        apply(app.handle(), |_| Ok(())).unwrap();
        assert_eq!(sizes(&app), (0, 0));
    }

    #[test]
    fn history_is_capped() {
        let app = app();
        for i in 0..CAP + 5 {
            create(&app, &format!("t{i}"));
        }
        assert_eq!(sizes(&app).0, CAP);
    }

    /// A 15-minute timer on `task_id` that has run `elapsed` seconds.
    fn timer(task_id: &str, elapsed: u64) -> Timer {
        Timer {
            task_id: task_id.to_string(),
            planned_secs: 900,
            elapsed_secs: elapsed,
            is_break: false,
            resume_task_id: None,
            prior_duration: None,
            continues: false,
        }
    }

    #[test]
    fn undo_restores_the_timer_but_keeps_running_seconds() {
        let app = app();
        create(&app, "a");
        let task_id = app.state::<AppState>().store.lock().unwrap().tasks[0].id.clone();
        apply(app.handle(), |c| {
            c.set_timer(Some(timer(&task_id, 0)));
            Ok(())
        })
        .unwrap();
        *app.state::<TimerState>().0.lock().unwrap() = Some(timer(&task_id, 30));
        step(app.handle(), true).unwrap();
        assert!(app.state::<TimerState>().0.lock().unwrap().is_none());
        step(app.handle(), false).unwrap();
        let t = app.state::<TimerState>().0.lock().unwrap().clone().unwrap();
        assert_eq!(t.elapsed_secs, 30);
    }

    #[test]
    fn undoing_an_edit_of_the_elapsed_time_restores_it_plus_the_seconds_run_since() {
        let app = app();
        create(&app, "a");
        let task_id = app.state::<AppState>().store.lock().unwrap().tasks[0].id.clone();
        *app.state::<TimerState>().0.lock().unwrap() = Some(timer(&task_id, 100));
        // An edit moves the open block's start 20 minutes earlier (as `set_start` in timeline.rs).
        apply(app.handle(), |c| {
            c.set_timer(Some(timer(&task_id, 1300)));
            Ok(())
        })
        .unwrap();
        *app.state::<TimerState>().0.lock().unwrap() = Some(timer(&task_id, 1330));
        step(app.handle(), true).unwrap();
        let t = app.state::<TimerState>().0.lock().unwrap().clone().unwrap();
        assert_eq!(t.elapsed_secs, 130);
        *app.state::<TimerState>().0.lock().unwrap() = Some(timer(&task_id, 140));
        step(app.handle(), false).unwrap();
        let t = app.state::<TimerState>().0.lock().unwrap().clone().unwrap();
        assert_eq!(t.elapsed_secs, 1340);
    }
}
