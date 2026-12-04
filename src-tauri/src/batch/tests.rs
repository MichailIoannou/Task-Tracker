use super::*;
use crate::commands::AppState;
use crate::history::{step, HistoryState};
use crate::store::{NewTask, Store, TaskStatus};
use crate::tracking::TimerState;
use std::sync::Mutex;
use tauri::test::{mock_builder, mock_context, noop_assets, MockRuntime};
use tauri::{App, Manager};

fn app() -> App<MockRuntime> {
    let app = mock_builder().build(mock_context(noop_assets())).unwrap();
    let path = std::env::temp_dir().join(format!("task-tracker-batch-{}.json", uuid::Uuid::new_v4()));
    app.manage(AppState {
        store: Mutex::new(Store::default().migrated()),
        path,
    });
    app.manage(TimerState(Mutex::new(None)));
    app.manage(HistoryState::default());
    app
}

/// Adds a task straight into the store (no undo step) and returns it.
fn add(app: &App<MockRuntime>, title: &str, date: &str) -> Task {
    let s = app.state::<AppState>();
    let mut s = s.store.lock().unwrap();
    s.create_task(NewTask {
        title: title.into(),
        date: Some(date.into()),
        duration: 0.5,
        status: TaskStatus::Todo,
        tag_ids: vec![],
    })
}

fn store(app: &App<MockRuntime>) -> Store {
    app.state::<AppState>().store.lock().unwrap().clone()
}

fn undo_steps(app: &App<MockRuntime>) -> usize {
    app.state::<HistoryState>().0.lock().unwrap().sizes().0
}

fn batch(app: &App<MockRuntime>, ops: Vec<BatchOp>) -> Result<usize, String> {
    apply(app.handle(), |c| run_batch(c, ops))
}

fn statuses(app: &App<MockRuntime>) -> Vec<TaskStatus> {
    store(app).tasks.iter().map(|t| t.status).collect()
}

const D1: &str = "2026-10-01";
const D2: &str = "2026-10-02";

#[test]
fn updates_of_several_tasks_are_one_undo_step() {
    let app = app();
    let a = add(&app, "a", D1);
    let b = add(&app, "b", D1);
    let ops = [a, b]
        .into_iter()
        .map(|mut t| {
            t.status = TaskStatus::Done;
            t.date = Some(D2.into());
            BatchOp::Update { task: t }
        })
        .collect();
    assert_eq!(batch(&app, ops), Ok(2));
    assert_eq!(statuses(&app), [TaskStatus::Done, TaskStatus::Done]);
    assert!(store(&app).tasks.iter().all(|t| t.date.as_deref() == Some(D2)));
    assert_eq!(undo_steps(&app), 1);
    assert!(step(app.handle(), true).unwrap());
    assert_eq!(statuses(&app), [TaskStatus::Todo, TaskStatus::Todo]);
}

#[test]
fn deleting_several_tasks_is_one_undo_step() {
    let app = app();
    let a = add(&app, "a", D1);
    let b = add(&app, "b", D1);
    add(&app, "c", D1);
    let ops = vec![BatchOp::Delete { id: a.id }, BatchOp::Delete { id: b.id }];
    assert_eq!(batch(&app, ops), Ok(2));
    assert_eq!(store(&app).tasks.len(), 1);
    assert_eq!(undo_steps(&app), 1);
    step(app.handle(), true).unwrap();
    assert_eq!(store(&app).tasks.len(), 3);
}

#[test]
fn a_failing_step_rolls_the_whole_batch_back_and_records_nothing() {
    let app = app();
    let a = add(&app, "a", D1);
    let mut done = a.clone();
    done.status = TaskStatus::Done;
    let ops = vec![
        BatchOp::Update { task: done },
        BatchOp::Delete { id: "missing".into() },
    ];
    assert!(batch(&app, ops).is_err());
    assert_eq!(statuses(&app), [TaskStatus::Todo]);
    assert_eq!(undo_steps(&app), 0);
}

#[test]
fn merging_several_tasks_into_one_keeps_one_name_and_one_task_per_day() {
    let app = app();
    add(&app, "Standup", D1);
    add(&app, "Stadnup", D1);
    add(&app, "Daily standup", D2);
    let ops = vec![
        BatchOp::Merge {
            keep_title: "Standup".into(),
            absorbed_title: "Stadnup".into(),
        },
        BatchOp::Merge {
            keep_title: "Standup".into(),
            absorbed_title: "Daily standup".into(),
        },
    ];
    assert_eq!(batch(&app, ops), Ok(2));
    let s = store(&app);
    let titles: Vec<(&str, Option<&str>)> = s
        .tasks
        .iter()
        .map(|t| (t.title.as_str(), t.date.as_deref()))
        .collect();
    // D1 had both: the day twins became one task.
    assert_eq!(titles, [("Standup", Some(D1)), ("Standup", Some(D2))]);
    assert_eq!(undo_steps(&app), 1);
    step(app.handle(), true).unwrap();
    assert_eq!(store(&app).tasks.len(), 3);
}

#[test]
fn hiding_and_tagging_several_tasks_is_one_step() {
    let app = app();
    add(&app, "a", D1);
    add(&app, "b", D2);
    let tag = app
        .state::<AppState>()
        .store
        .lock()
        .unwrap()
        .create_tag("Work")
        .id;
    let ops = vec![
        BatchOp::Hide {
            title: "a".into(),
            hidden: true,
        },
        BatchOp::Hide {
            title: "B".into(),
            hidden: true,
        },
        BatchOp::Tag {
            title: "a".into(),
            tag_id: tag.clone(),
            on: true,
        },
        BatchOp::Tag {
            title: "b".into(),
            tag_id: tag.clone(),
            on: true,
        },
    ];
    assert_eq!(batch(&app, ops), Ok(4));
    let s = store(&app);
    assert_eq!(s.hidden_titles, ["a", "b"]);
    assert!(s.tasks.iter().all(|t| t.tag_ids == [tag.clone()]));
    assert_eq!(undo_steps(&app), 1);
}

#[test]
fn moves_of_several_tasks_keep_their_order_in_one_step() {
    let app = app();
    let a = add(&app, "a", D1);
    let b = add(&app, "b", D1);
    let c = add(&app, "c", D1);
    let ops = vec![
        BatchOp::Move {
            id: b.id.clone(),
            before_id: Some(a.id.clone()),
        },
        BatchOp::Move {
            id: c.id.clone(),
            before_id: Some(a.id.clone()),
        },
    ];
    assert_eq!(batch(&app, ops), Ok(2));
    let order: Vec<String> = store(&app).tasks.iter().map(|t| t.title.clone()).collect();
    assert_eq!(order, ["b", "c", "a"]);
    assert_eq!(undo_steps(&app), 1);
}

#[test]
fn ops_read_the_names_api_ts_sends() {
    let ops: Vec<BatchOp> = serde_json::from_value(serde_json::json!([
        { "op": "delete", "id": "x" },
        { "op": "move", "id": "x", "beforeId": null },
        { "op": "hide", "title": "a", "hidden": true },
        { "op": "tag", "title": "a", "tagId": "t", "on": false },
        { "op": "merge", "keepTitle": "a", "absorbedTitle": "b" }
    ]))
    .unwrap();
    assert!(matches!(&ops[0], BatchOp::Delete { id } if id == "x"));
    assert!(matches!(&ops[3], BatchOp::Tag { tag_id, on: false, .. } if tag_id == "t"));
    assert!(matches!(&ops[4], BatchOp::Merge { absorbed_title, .. } if absorbed_title == "b"));
}
