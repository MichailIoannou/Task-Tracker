use super::*;
use crate::history::{step, HistoryState};
use crate::store::NewTask;
use crate::timer::Timer;
use crate::tracking::TimerState;
use std::sync::Mutex;
use tauri::test::{mock_builder, mock_context, noop_assets, MockRuntime};
use tauri::{App, Manager};

fn app() -> App<MockRuntime> {
    let app = mock_builder().build(mock_context(noop_assets())).unwrap();
    let path = std::env::temp_dir().join(format!("task-tracker-crossday-{}.json", uuid::Uuid::new_v4()));
    app.manage(AppState {
        store: Mutex::new(Store::default().migrated()),
        path,
    });
    app.manage(TimerState(Mutex::new(None)));
    app.manage(HistoryState::default());
    app
}

/// Adds a task straight into the store (no undo step): `secs` tracked, `date` None for undated.
fn add(app: &App<MockRuntime>, title: &str, date: Option<&str>, secs: u64) -> String {
    let s = app.state::<AppState>();
    let mut s = s.store.lock().unwrap();
    let t = s.create_task(NewTask {
        title: title.into(),
        date: date.map(String::from),
        duration: secs as f64 / 3600.0,
        status: TaskStatus::Todo,
        tag_ids: vec![],
    });
    let t = s.task_mut(&t.id).unwrap();
    t.tracked_secs = secs;
    t.tracked = secs > 0;
    t.id.clone()
}

fn add_break(app: &App<MockRuntime>, date: &str) -> String {
    let id = add(app, "Break", Some(date), 60);
    let s = app.state::<AppState>();
    let mut s = s.store.lock().unwrap();
    let brk = s.break_tag_id().unwrap();
    s.task_mut(&id).unwrap().tag_ids.push(brk);
    id
}

fn store(app: &App<MockRuntime>) -> Store {
    app.state::<AppState>().store.lock().unwrap().clone()
}

fn task(app: &App<MockRuntime>, id: &str) -> Option<Task> {
    store(app).task(id).cloned()
}

fn undo_steps(app: &App<MockRuntime>) -> usize {
    app.state::<HistoryState>().0.lock().unwrap().sizes().0
}

fn run<T>(app: &App<MockRuntime>, f: impl FnOnce(&mut Ctx) -> Result<T, String>) -> Result<T, String> {
    apply(app.handle(), f)
}

/// (title, date) of every task, in list order.
fn titles(app: &App<MockRuntime>) -> Vec<(String, Option<String>)> {
    store(app)
        .tasks
        .iter()
        .map(|t| (t.title.clone(), t.date.clone()))
        .collect()
}

const D1: &str = "2026-10-01";
const D2: &str = "2026-10-02";
const D3: &str = "2026-10-03";

#[test]
fn the_title_key_ignores_case_and_spacing() {
    assert_eq!(title_key("  Write   the\tReport "), "write the report");
    assert_eq!(title_key("   "), "");
}

#[test]
fn task_days_lists_every_day_undated_first_then_newest_and_leaves_breaks_out() {
    let app = app();
    let a = add(&app, "Write", Some(D1), 600);
    let b = add(&app, "write ", Some(D3), 60);
    let u = add(&app, "WRITE", None, 0);
    add(&app, "Other", Some(D2), 60);
    add_break(&app, D2);
    let days = store(&app).task_days("Write");
    let ids: Vec<&str> = days.iter().map(|d| d.id.as_str()).collect();
    assert_eq!(ids, [u.as_str(), b.as_str(), a.as_str()]);
    assert_eq!(days[2].tracked_secs, 600);
    assert_eq!(store(&app).display_title("write").as_deref(), Some("WRITE"));
    // A break is never part of a task, even one titled like it.
    assert!(store(&app).task_days("Break").is_empty());
}

#[test]
fn a_rename_reaches_every_day_and_is_one_undo_step() {
    let app = app();
    let a = add(&app, "Write", Some(D1), 60);
    let b = add(&app, "write", Some(D2), 60);
    let other = add(&app, "Read", Some(D2), 60);
    let n = run(&app, |c| rename_everywhere(c, "WRITE", "  Draft ")).unwrap();
    assert_eq!(n, 2);
    assert_eq!(task(&app, &a).unwrap().title, "Draft");
    assert_eq!(task(&app, &b).unwrap().title, "Draft");
    assert_eq!(task(&app, &other).unwrap().title, "Read");
    assert_eq!(undo_steps(&app), 1);
    assert!(step(app.handle(), true).unwrap());
    assert_eq!(task(&app, &a).unwrap().title, "Write");
    assert_eq!(task(&app, &b).unwrap().title, "write");
}

#[test]
fn a_rename_refuses_an_empty_name_and_an_unknown_task_and_a_same_text_rename_changes_nothing() {
    let app = app();
    add(&app, "Write", Some(D1), 60);
    assert!(run(&app, |c| rename_everywhere(c, "Write", "  ")).is_err());
    assert!(run(&app, |c| rename_everywhere(c, "Nope", "X")).is_err());
    run(&app, |c| rename_everywhere(c, "Write", "Write")).unwrap();
    assert_eq!(undo_steps(&app), 0);
}

#[test]
fn renaming_into_an_existing_name_merges_the_days_that_have_both() {
    let app = app();
    let a1 = add(&app, "Write", Some(D1), 600);
    let a2 = add(&app, "Write", Some(D2), 300);
    let b2 = add(&app, "Draft", Some(D2), 120);
    let b3 = add(&app, "draft", Some(D3), 60);
    {
        let s = app.state::<AppState>();
        let mut s = s.store.lock().unwrap();
        s.task_mut(&a2).unwrap().description = "a".into();
        s.task_mut(&b2).unwrap().description = "b".into();
    }
    run(&app, |c| rename_everywhere(c, "Write", "Draft")).unwrap();
    let s = store(&app);
    // D2 had both: one task is left (the earlier in the list), with the time and notes of both.
    let on_d2: Vec<&Task> = s.tasks.iter().filter(|t| t.date.as_deref() == Some(D2)).collect();
    assert_eq!(on_d2.len(), 1);
    assert_eq!(on_d2[0].id, a2);
    assert_eq!(on_d2[0].tracked_secs, 420);
    assert_eq!(on_d2[0].description, "a\n\nb");
    assert!(s.task(&b2).is_none());
    // One spelling for the whole task.
    assert_eq!(s.task(&a1).unwrap().title, "Draft");
    assert_eq!(s.task(&b3).unwrap().title, "Draft");
    assert_eq!(s.task_days("draft").len(), 3);
    // Undo brings back both tasks of D2 in one step.
    assert_eq!(undo_steps(&app), 1);
    step(app.handle(), true).unwrap();
    assert_eq!(task(&app, &b2).unwrap().tracked_secs, 120);
    assert_eq!(task(&app, &a2).unwrap().tracked_secs, 300);
    assert_eq!(task(&app, &a2).unwrap().title, "Write");
}

#[test]
fn a_rename_moves_the_hidden_state_unless_the_new_name_exists() {
    let app = app();
    add(&app, "Old", Some(D1), 60);
    add(&app, "Kept", Some(D2), 60);
    run(&app, |c| hide(c, "Old", true)).unwrap();
    // Case only: same key, still hidden.
    run(&app, |c| rename_everywhere(c, "Old", "OLD")).unwrap();
    assert_eq!(store(&app).hidden_titles, ["old"]);
    // A new name takes the hidden state over.
    run(&app, |c| rename_everywhere(c, "old", "Older")).unwrap();
    assert_eq!(store(&app).hidden_titles, ["older"]);
    // Into an existing, shown name: the target stays shown, the old key goes.
    run(&app, |c| rename_everywhere(c, "Older", "Kept")).unwrap();
    assert!(store(&app).hidden_titles.is_empty());
}

#[test]
fn merging_takes_the_kept_title_on_every_day() {
    let app = app();
    let k1 = add(&app, "Report", Some(D1), 60);
    let g1 = add(&app, "Reprot", Some(D1), 60);
    let g2 = add(&app, "reprot", Some(D2), 60);
    let n = run(&app, |c| merge_everywhere(c, "report", "Reprot")).unwrap();
    assert_eq!(n, 2);
    let s = store(&app);
    assert!(s.task(&g1).is_none(), "D1 had both: merged into the earlier one");
    assert_eq!(s.task(&k1).unwrap().tracked_secs, 120);
    assert_eq!(s.task(&g2).unwrap().title, "Report");
    assert!(run(&app, |c| merge_everywhere(c, "Report", " report ")).is_err());
    assert!(run(&app, |c| merge_everywhere(c, "Report", "Missing")).is_err());
    step(app.handle(), true).unwrap();
    assert_eq!(task(&app, &g1).unwrap().title, "Reprot");
}

#[test]
fn merging_keeps_the_kept_hidden_state_and_drops_the_absorbed_one() {
    let app = app();
    add(&app, "A", Some(D1), 60);
    add(&app, "B", Some(D2), 60);
    run(&app, |c| hide(c, "B", true)).unwrap();
    run(&app, |c| merge_everywhere(c, "A", "B")).unwrap();
    assert!(store(&app).hidden_titles.is_empty());
}

#[test]
fn splitting_renames_only_the_chosen_days() {
    let app = app();
    let a1 = add(&app, "Support", Some(D1), 60);
    let a2 = add(&app, "Support", Some(D2), 60);
    let a3 = add(&app, "Support", None, 0);
    let n = run(&app, |c| {
        split_days(c, &[a2.clone(), a3.clone()], "Support (client X)")
    })
    .unwrap();
    assert_eq!(n, 2);
    assert_eq!(task(&app, &a1).unwrap().title, "Support");
    assert_eq!(task(&app, &a2).unwrap().title, "Support (client X)");
    assert_eq!(task(&app, &a3).unwrap().title, "Support (client X)");
    assert_eq!(store(&app).task_days("support").len(), 1);
    // The same name splits nothing.
    assert!(run(&app, |c| split_days(c, std::slice::from_ref(&a1), " support")).is_err());
    assert!(run(&app, |c| split_days(c, &[], "X")).is_err());
    assert!(run(&app, |c| split_days(c, &["nope".into()], "X")).is_err());
    step(app.handle(), true).unwrap();
    assert_eq!(task(&app, &a2).unwrap().title, "Support");
}

#[test]
fn splitting_into_an_existing_name_merges_a_day_that_has_it() {
    let app = app();
    let a1 = add(&app, "Mail", Some(D1), 60);
    let b1 = add(&app, "Inbox", Some(D1), 30);
    let brk = add_break(&app, D1);
    run(&app, |c| split_days(c, std::slice::from_ref(&a1), "Inbox")).unwrap();
    let s = store(&app);
    assert!(s.task(&b1).is_none());
    assert_eq!(s.task(&a1).unwrap().tracked_secs, 90);
    assert!(run(&app, |c| split_days(c, std::slice::from_ref(&brk), "X")).is_err());
}

#[test]
fn a_tag_is_added_and_removed_on_every_day_and_a_no_op_records_nothing() {
    let app = app();
    let a1 = add(&app, "Write", Some(D1), 60);
    let a2 = add(&app, "write", Some(D2), 60);
    let other = add(&app, "Read", Some(D2), 60);
    let tag = {
        let s = app.state::<AppState>();
        let mut s = s.store.lock().unwrap();
        let tag = s.create_tag("Docs");
        s.task_mut(&a1).unwrap().tag_ids.push(tag.id.clone());
        tag.id
    };
    assert_eq!(run(&app, |c| tag_everywhere(c, "Write", &tag, true)).unwrap(), 1);
    assert!(task(&app, &a2).unwrap().tag_ids.contains(&tag));
    assert!(task(&app, &other).unwrap().tag_ids.is_empty());
    assert_eq!(undo_steps(&app), 1);
    assert_eq!(run(&app, |c| tag_everywhere(c, "Write", &tag, true)).unwrap(), 0);
    assert_eq!(undo_steps(&app), 1, "nothing changed: no undo step");
    assert_eq!(run(&app, |c| tag_everywhere(c, "Write", &tag, false)).unwrap(), 2);
    assert!(task(&app, &a1).unwrap().tag_ids.is_empty());
    step(app.handle(), true).unwrap();
    assert!(task(&app, &a1).unwrap().tag_ids.contains(&tag));
    assert!(task(&app, &a2).unwrap().tag_ids.contains(&tag));
    let brk = store(&app).break_tag_id().unwrap();
    assert!(run(&app, |c| tag_everywhere(c, "Write", &brk, true)).is_err());
    assert!(run(&app, |c| tag_everywhere(c, "Write", "nope", true)).is_err());
}

#[test]
fn hiding_is_saved_undone_and_left_out_of_files_without_any() {
    let app = app();
    add(&app, "Old", Some(D1), 60);
    assert!(!store(&app).to_json().unwrap().contains("hiddenTitles"));
    run(&app, |c| hide(c, " OLD ", true)).unwrap();
    assert_eq!(store(&app).hidden_titles, ["old"]);
    run(&app, |c| hide(c, "old", true)).unwrap();
    assert_eq!(undo_steps(&app), 1, "already hidden: no undo step");
    let json = store(&app).to_json().unwrap();
    assert!(json.contains("\"hiddenTitles\""));
    assert_eq!(Store::from_json(&json).unwrap().hidden_titles, ["old"]);
    step(app.handle(), true).unwrap();
    assert!(store(&app).hidden_titles.is_empty());
}

#[test]
fn old_files_load_without_hidden_titles_and_loaded_keys_are_normalised() {
    assert!(Store::from_json(r#"{"tasks":[],"tags":[]}"#)
        .unwrap()
        .hidden_titles
        .is_empty());
    let s = Store::from_json(r#"{"tasks":[],"tags":[],"hiddenTitles":["  Old  One","old one","", "X"]}"#)
        .unwrap();
    assert_eq!(s.hidden_titles, ["old one", "x"]);
    // An import replaces the list.
    let mut mine = Store::default().migrated();
    mine.hidden_titles = vec!["mine".into()];
    mine.replace_data(s);
    assert_eq!(mine.hidden_titles, ["old one", "x"]);
}

#[test]
fn renaming_the_timed_task_keeps_the_timer_and_a_merge_moves_it_to_the_kept_task() {
    let app = app();
    let k = add(&app, "Report", Some(D1), 100);
    let g = add(&app, "Reprot", Some(D1), 50);
    *app.state::<TimerState>().0.lock().unwrap() = Some(Timer::new(g.clone(), 3600, 80));
    run(&app, |c| rename_everywhere(c, "Reprot", "Reprot v2")).unwrap();
    let timer = || app.state::<TimerState>().0.lock().unwrap().clone().unwrap();
    assert_eq!(timer().task_id, g);
    run(&app, |c| merge_everywhere(c, "Report", "Reprot v2")).unwrap();
    // D1 had both: the timed task was absorbed, the timer follows the kept one with both times.
    assert!(task(&app, &g).is_none());
    assert_eq!(timer().task_id, k);
    assert_eq!(timer().elapsed_secs, 180);
    step(app.handle(), true).unwrap();
    assert_eq!(timer().task_id, g);
    assert_eq!(titles(&app).len(), 2);
}
