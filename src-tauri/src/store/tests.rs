use super::*;
use crate::test_util::{at, new_task, span as span_of};
use chrono::{DateTime, Duration};

#[test]
fn update_task_cannot_clear_tracked() {
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&t.id, 900, Local::now());
    assert!(s.update_task(t, false).unwrap().tracked);
}

#[test]
fn task_without_tracked_field_loads_untracked() {
    let json = r#"{"id":"a","title":"T","date":null,"duration":1.0,"status":"todo",
            "tagIds":[],"completedAt":null,"createdAt":"x","updatedAt":"x"}"#;
    assert!(!serde_json::from_str::<Task>(json).unwrap().tracked);
}

#[test]
fn older_data_without_tracked_secs_loads_with_its_durations() {
    let json = r#"{"tasks":[
            {"id":"a","title":"T","date":null,"duration":1.25,"status":"done","tagIds":[],
             "completedAt":null,"createdAt":"x","updatedAt":"x","tracked":true},
            {"id":"b","title":"P","date":null,"duration":0.5,"status":"todo","tagIds":[],
             "completedAt":null,"createdAt":"x","updatedAt":"x"}],"tags":[]}"#;
    let s: Store = serde_json::from_str(json).unwrap();
    // A tracked task's exact time comes from its duration; a planned one has none.
    assert_eq!((s.tasks[0].duration, s.tasks[0].tracked_secs), (1.25, 4500));
    assert_eq!((s.tasks[1].duration, s.tasks[1].tracked_secs), (0.5, 0));
    // A file that has the field keeps it.
    let json = serde_json::to_string(&s).unwrap().replace("4500", "4510");
    assert_eq!(
        serde_json::from_str::<Store>(&json).unwrap().tasks[0].tracked_secs,
        4510
    );
}

#[test]
fn editing_a_resting_tasks_duration_sets_its_exact_time_but_a_plan_does_not() {
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&t.id, 14 * 60 + 5, Local::now());
    let mut edited = s.tasks[0].clone();
    edited.title = "same duration".into();
    edited.tracked_secs = 1; // a client cannot set it
    assert_eq!(
        s.update_task(edited.clone(), false).unwrap().tracked_secs,
        14 * 60 + 5
    );
    edited.duration = 0.5;
    let mut at_rest = Store {
        tasks: s.tasks.clone(),
        ..Store::default()
    };
    assert_eq!(
        s.update_task(edited.clone(), true).unwrap().tracked_secs,
        14 * 60 + 5
    );
    // Tracked time is the stretch sum: a longer duration is only the plan.
    assert_eq!(
        at_rest.update_task(edited, false).unwrap().tracked_secs,
        14 * 60 + 5
    );
}

#[test]
fn loading_repairs_tracked_time_that_is_not_the_stretch_sum() {
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&t.id, 3600, at(10, 9, 0, 0));
    s.tasks[0].tracked_secs = 7200;
    let (s, notes) = Store::from_json_noting(&s.to_json().unwrap()).unwrap();
    assert_eq!(s.tasks[0].tracked_secs, 3600);
    assert_eq!(notes[0].d, -3600);
    assert!(needs_pre_merge_copy(&notes));
}

#[test]
fn custom_properties_round_trip() {
    let mut s = Store::default();
    let mut t = s.create_task(new_task(TaskStatus::Todo));
    let props = [
        ("text", PropertyType::Text, serde_json::json!("hi")),
        ("number", PropertyType::Number, serde_json::json!(2.5)),
        ("date", PropertyType::Date, serde_json::json!("2026-03-10")),
        ("checkbox", PropertyType::Checkbox, serde_json::json!(true)),
    ];
    t.custom_properties = props
        .into_iter()
        .map(|(name, kind, value)| CustomProperty {
            id: name.into(),
            name: name.into(),
            kind,
            value,
        })
        .collect();
    let json = serde_json::to_string(&t).unwrap();
    assert!(json.contains(r#""type":"checkbox""#) && json.contains("customProperties"));
    assert_eq!(serde_json::from_str::<Task>(&json).unwrap(), t);
}

#[test]
fn task_without_custom_properties_still_loads() {
    let json = r#"{"id":"a","title":"T","date":"2026-01-02","duration":1.0,"status":"todo",
            "tagIds":[],"completedAt":null,"createdAt":"x","updatedAt":"x"}"#;
    let t = serde_json::from_str::<Task>(json).unwrap();
    assert!(t.custom_properties.is_empty());
    assert_eq!(t.date.as_deref(), Some("2026-01-02"));
}

#[test]
fn move_task_reorders() {
    let mut s = Store::default();
    let ids: Vec<String> = (0..3)
        .map(|_| s.create_task(new_task(TaskStatus::Todo)).id)
        .collect();
    let order = |s: &Store| s.tasks.iter().map(|t| t.id.clone()).collect::<Vec<_>>();
    let (a, b, c) = (&ids[0], &ids[1], &ids[2]);

    s.move_task(c, Some(a)).unwrap(); // up
    assert_eq!(order(&s), [c, a, b].map(String::clone));
    s.move_task(c, Some(b)).unwrap(); // down
    assert_eq!(order(&s), [a, c, b].map(String::clone));
    s.move_task(a, None).unwrap(); // to the end
    assert_eq!(order(&s), [c, b, a].map(String::clone));

    let before = order(&s);
    s.move_task(b, Some(b)).unwrap(); // before itself
    assert_eq!(order(&s), before);
    assert!(s.move_task("nope", Some(a)).is_err());
    assert!(s.move_task(a, Some("nope")).is_err());
    assert_eq!(order(&s), before);
}

#[test]
fn create_update_delete_task() {
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo));
    assert_eq!(t.created_at, t.updated_at);
    assert!(t.completed_at.is_none());
    assert_eq!(s.tasks.len(), 1);

    let mut edited = t.clone();
    edited.title = "Changed".into();
    edited.created_at = "bogus".into();
    let u = s.update_task(edited, false).unwrap();
    assert_eq!(u.title, "Changed");
    assert_eq!(u.created_at, t.created_at);
    assert_eq!(s.tasks[0].title, "Changed");

    let mut missing = t.clone();
    missing.id = "nope".into();
    assert!(s.update_task(missing, false).is_err());

    s.delete_task(&t.id).unwrap();
    assert!(s.tasks.is_empty());
    assert!(s.delete_task(&t.id).is_err());
}

#[test]
fn undated_task_is_stamped_when_started_or_done() {
    let today = Local::now().format("%Y-%m-%d").to_string();
    let mut s = Store::default();
    let mut new = new_task(TaskStatus::Todo);
    new.date = None;
    let t = s.create_task(new);
    assert!(t.date.is_none());

    let mut edited = t.clone();
    edited.title = "Renamed".into();
    assert!(s.update_task(edited, false).unwrap().date.is_none());

    let mut started = t.clone();
    started.status = TaskStatus::InProgress;
    assert_eq!(s.update_task(started, false).unwrap().date, Some(today.clone()));

    let mut other = s.create_task(NewTask {
        date: None,
        ..new_task(TaskStatus::Todo)
    });
    other.status = TaskStatus::Done;
    assert_eq!(s.update_task(other, false).unwrap().date, Some(today));
}

#[test]
fn dated_task_keeps_its_date() {
    let mut s = Store::default();
    let mut t = s.create_task(new_task(TaskStatus::Todo));
    t.status = TaskStatus::Done;
    assert_eq!(
        s.update_task(t, false).unwrap().date.as_deref(),
        Some("2026-01-02")
    );
}

#[test]
fn completed_at_transitions() {
    let mut s = Store::default();
    assert!(s.create_task(new_task(TaskStatus::Done)).completed_at.is_some());

    let t = s.create_task(new_task(TaskStatus::Todo));
    let mut done = t.clone();
    done.status = TaskStatus::Done;
    let done = s.update_task(done, false).unwrap();
    let stamp = done.completed_at.clone();
    assert!(stamp.is_some());

    let mut again = done.clone();
    again.title = "Still done".into();
    again.completed_at = None;
    assert_eq!(s.update_task(again, false).unwrap().completed_at, stamp);

    let mut reopened = done.clone();
    reopened.status = TaskStatus::InProgress;
    assert!(s.update_task(reopened, false).unwrap().completed_at.is_none());
}

#[test]
fn tag_dedupe_and_colors() {
    let mut s = Store::default();
    let a = s.create_tag("  Work ");
    assert_eq!(a.name, "Work");
    assert_eq!(a.color, "nord11");
    assert_eq!(s.create_tag("WORK").id, a.id);
    assert_eq!(s.tags.len(), 1);
    assert_eq!(s.create_tag("Home").color, "nord13");
    for i in 0..8 {
        s.create_tag(&format!("t{i}"));
    }
    // 10 tags exist, so the next color wraps around to the first
    assert_eq!(s.create_tag("last").color, "nord13");
}

#[test]
fn delete_tag_strips_task_ids() {
    let mut s = Store::default();
    let a = s.create_tag("a");
    let b = s.create_tag("b");
    let mut n = new_task(TaskStatus::Todo);
    n.tag_ids = vec![a.id.clone(), b.id.clone()];
    s.create_task(n);
    s.delete_tag(&a.id).unwrap();
    assert_eq!(s.tasks[0].tag_ids, vec![b.id.clone()]);
    assert!(s.delete_tag(&a.id).is_err());
}

#[test]
fn to_json_then_from_json_gives_back_the_tasks_and_tags() {
    let mut s = Store::default().migrated();
    s.create_tag("Team");
    s.create_task(new_task(TaskStatus::Done));
    let back = Store::from_json(&s.to_json().unwrap()).unwrap();
    assert_eq!(back.tasks, s.tasks);
    assert_eq!(back.tags, s.tags);
}

#[test]
fn saving_twice_leaves_no_temp_file_and_loads_back() {
    let dir = std::env::temp_dir().join(format!("task-tracker-test-{}", uuid::Uuid::new_v4()));
    let path = dir.join("data.json");
    let mut s = Store::default();
    s.save(&path).unwrap();
    s.create_task(new_task(TaskStatus::Todo));
    s.save(&path).unwrap();

    assert!(!dir.join("data.json.tmp").exists());
    assert_eq!(Store::load(&path).unwrap().tasks, s.tasks);
    std::fs::remove_dir_all(&dir).unwrap();
}

/// A file as the code before the Break tag wrote it: break time is an "Untracked" task tagged
/// Other, and tags have no `track`.
const OLD_FILE: &str = r#"{"tasks":[
        {"id":"w","title":"Work","date":"2026-03-10","duration":1.0,"status":"done","tagIds":["o","t"],
         "completedAt":null,"createdAt":"x","updatedAt":"x","tracked":true,"trackedSecs":3600},
        {"id":"u","title":"Untracked","date":"2026-03-10","duration":0.25,"status":"done","tagIds":["o"],
         "completedAt":null,"createdAt":"x","updatedAt":"x","tracked":true,"trackedSecs":1210}],
        "tags":[{"id":"o","name":"Other","color":"nord11"},{"id":"t","name":"Team","color":"nord8"}]}"#;

#[test]
fn old_untracked_tasks_load_as_breaks() {
    let s = Store::from_json(OLD_FILE).unwrap();
    let brk = s.tags.iter().find(|t| t.name == "Break").unwrap();
    assert!(!brk.track);
    // the old tags stay, tracked as before the flag existed; Other is now an ordinary tag
    let other = s.tags.iter().find(|t| t.name == "Other").unwrap();
    assert!(other.track && s.tags.iter().find(|t| t.name == "Team").unwrap().track);
    // the Untracked task is a break with its exact time; Work is untouched
    let u = s.tasks.iter().find(|t| t.id == "u").unwrap();
    assert_eq!((u.title.as_str(), u.tracked_secs), ("Break", 1210));
    assert_eq!(u.tag_ids, std::slice::from_ref(&brk.id));
    assert!(s.is_break(u));
    let w = s.tasks.iter().find(|t| t.id == "w").unwrap();
    assert_eq!(
        (w.title.as_str(), w.tag_ids.clone()),
        ("Work", vec!["o".into(), "t".into()])
    );
    assert!(!s.is_break(w));
    // loading what was saved changes nothing more
    let again = Store::from_json(&serde_json::to_string(&s).unwrap()).unwrap();
    assert_eq!((again.tasks, again.tags), (s.tasks, s.tags));
}

#[test]
fn data_without_any_tags_gets_the_break_tag() {
    let s = Store::from_json(r#"{"tasks":[],"tags":[]}"#).unwrap();
    assert_eq!(s.tags.len(), 1);
    assert_eq!((s.tags[0].name.as_str(), s.tags[0].track), ("Break", false));
    // an imported file is brought forward the same way
    let mut s = Store::default().migrated();
    s.replace_data(serde_json::from_str(OLD_FILE).unwrap());
    assert!(s.tasks.iter().any(|t| t.title == "Break"));
    assert_eq!(s.tags.iter().filter(|t| t.name == "Break").count(), 1);
}

#[test]
fn the_break_tag_cannot_be_deleted_or_renamed_but_changes_colour() {
    let mut s = Store::default().migrated();
    let brk = s.tags.iter().find(|t| t.name == BREAK_NAME).unwrap().clone();
    assert!(s.delete_tag(&brk.id).is_err());
    let changed = s
        .update_tag(Tag {
            name: "Rest".into(),
            color: "nord14".into(),
            track: true,
            ..brk.clone()
        })
        .unwrap();
    assert_eq!(
        (changed.name.as_str(), changed.color.as_str(), changed.track),
        ("Break", "nord14", false)
    );
    // no other tag may take the name
    let other = s.create_tag("Other");
    assert!(s
        .update_tag(Tag {
            name: "break".into(),
            ..other
        })
        .is_err());
    assert_eq!(s.break_tag_id(), Some(brk.id));
}

#[test]
fn a_new_tag_tracks_and_a_tag_without_the_flag_loads_tracked() {
    let mut s = Store::default();
    assert!(s.create_tag("Work").track);
    let t: Tag = serde_json::from_str(r#"{"id":"a","name":"A","color":"nord8"}"#).unwrap();
    assert!(t.track);
}

#[test]
fn save_load_round_trip() {
    let path = std::env::temp_dir()
        .join(format!("task-tracker-test-{}", uuid::Uuid::new_v4()))
        .join("data.json");
    assert!(Store::load(&path).unwrap().tasks.is_empty());

    let mut s = Store::default().migrated();
    let tag = s.create_tag("x");
    let mut n = new_task(TaskStatus::InProgress);
    n.tag_ids = vec![tag.id];
    s.create_task(n);
    s.save(&path).unwrap();

    let loaded = Store::load(&path).unwrap();
    assert_eq!(loaded.tasks, s.tasks);
    assert_eq!(loaded.tags, s.tags);
    std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
}

#[test]
fn replace_data_keeps_day() {
    let mut s = Store::default();
    s.create_tag("old");
    s.create_task(new_task(TaskStatus::Todo));
    s.start_day(at(1, 9, 20, 0));
    let day = s.day.clone();

    let mut other = Store::default().migrated();
    other.create_tag("new");
    other.create_task(new_task(TaskStatus::Done));
    let (tasks, tags) = (other.tasks.clone(), other.tags.clone());
    s.replace_data(other);

    assert_eq!(s.tasks, tasks);
    assert_eq!(s.tags, tags);
    assert_eq!(s.day, day);
}

#[test]
fn timer_and_break_round_trip_and_survive_import_and_old_files_load() {
    let path = std::env::temp_dir().join(format!("task-tracker-timer-{}.json", uuid::Uuid::new_v4()));
    let mut s = Store::default();
    let t = crate::timer::Timer::new_break("x".into(), Some("y".into()));
    s.timer = Some(SavedTimer::capture(&t, at(1, 9, 0, 0)));
    s.save(&path).unwrap();
    let mut loaded = Store::load(&path).unwrap();
    assert_eq!(loaded.timer, s.timer);
    loaded.replace_data(Store::default());
    assert_eq!(loaded.timer, s.timer);
    std::fs::write(&path, r#"{"tasks":[],"tags":[]}"#).unwrap();
    assert_eq!(Store::load(&path).unwrap().timer, None);
    std::fs::remove_file(&path).unwrap();
}

#[test]
fn malformed_json_fails_to_load() {
    let path = std::env::temp_dir().join(format!("task-tracker-bad-{}.json", uuid::Uuid::new_v4()));
    std::fs::write(&path, "{ not json").unwrap();
    assert!(Store::load(&path).is_err());
    std::fs::remove_file(&path).unwrap();
}

#[test]
fn a_session_continues_its_stretch_when_a_later_planned_one_follows() {
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo));
    s.credit_tracked(&t.id, 1800, at(10, 11, 30, 0));
    let noon = at(10, 12, 0, 0).fixed_offset();
    let planned = Stretch::spanning(noon, noon, Some(at(10, 12, 30, 0).fixed_offset()));
    s.tasks[0].stretches.push(planned.clone());
    // The timer stopped at 11:45, started where 11:00-11:30 ended: that stretch grows.
    s.credit_tracked(&t.id, 2700, at(10, 11, 45, 0));
    assert_eq!(
        s.tasks[0].stretches,
        [span_of(at(10, 11, 0, 0), at(10, 11, 45, 0)), planned.clone()]
    );
    // A session after a gap of a few seconds continues it too, the gap counted.
    s.credit_tracked(&t.id, 2760, at(10, 11, 46, 3));
    assert_eq!(s.tasks[0].tracked_secs, 2763);
    assert_eq!(
        s.tasks[0].stretches,
        [span_of(at(10, 11, 0, 0), at(10, 11, 46, 3)), planned.clone()]
    );
    // One apart from it is a stretch of its own, before the planned one.
    s.credit_tracked(&t.id, 2763 + 300, at(10, 11, 55, 0));
    assert_eq!(
        s.tasks[0].stretches,
        [
            span_of(at(10, 11, 0, 0), at(10, 11, 46, 3)),
            span_of(at(10, 11, 50, 0), at(10, 11, 55, 0)),
            planned
        ]
    );
}

/// A tracked task at rest with two stretches of 10 and 20 minutes (30 min in all).
fn task_with_stretches(s: &mut Store) -> Task {
    let t = s.create_task(new_task(TaskStatus::Done));
    s.credit_tracked(&t.id, 600, at(10, 9, 10, 0));
    s.credit_tracked(&t.id, 1800, at(10, 10, 0, 0));
    assert_eq!(s.tasks[0].stretches.len(), 2);
    s.tasks[0].clone()
}

#[test]
fn editing_a_duration_down_shortens_the_stretches_from_the_end() {
    let mut s = Store::default();
    let mut t = task_with_stretches(&mut s);
    // 30 min -> 0:15: the second stretch (9:40-10:00) keeps 5 minutes
    t.duration = 0.25;
    let t = s.update_task(t, false).unwrap();
    assert_eq!(t.tracked_secs, 900);
    assert_eq!(
        t.stretches,
        [
            span_of(at(10, 9, 0, 0), at(10, 9, 10, 0)),
            span_of(at(10, 9, 40, 0), at(10, 9, 45, 0))
        ]
    );
    // down to nothing: every stretch goes
    let mut t = t;
    t.duration = 0.0;
    let t = s.update_task(t, false).unwrap();
    assert_eq!((t.tracked_secs, t.stretches.len()), (0, 0));
}

#[test]
fn editing_a_duration_to_drop_a_whole_stretch_and_part_of_the_next() {
    let mut s = Store::default();
    let t = task_with_stretches(&mut s);
    // trim directly to 5 minutes: the 20 minute stretch goes, the 10 minute one is cut to 5
    let mut t = t;
    t.trim_stretches(300);
    assert_eq!(t.stretches, [span_of(at(10, 9, 0, 0), at(10, 9, 5, 0))]);
}

#[test]
fn editing_a_duration_up_leaves_the_stretches_alone() {
    let mut s = Store::default();
    let mut t = task_with_stretches(&mut s);
    let before = t.stretches.clone();
    t.duration = 1.0;
    let t = s.update_task(t, false).unwrap();
    // the longer duration is only the plan: tracked time stays the stretch sum
    assert_eq!((t.tracked_secs, t.stretches, t.duration), (1800, before, 1.0));
}

#[test]
fn a_duration_edit_never_adds_tracked_time_without_a_stretch() {
    let mut s = Store::default();
    let mut t = task_with_stretches(&mut s);
    // down to nothing: the task stays tracked with no time and no stretch
    t.duration = 0.0;
    let mut t = s.update_task(t, false).unwrap();
    assert_eq!((t.tracked, t.tracked_secs, t.stretches.len()), (true, 0, 0));
    // back up to an hour: only the plan grows, nothing is tracked without a stretch
    t.duration = 1.0;
    let t = s.update_task(t, false).unwrap();
    assert_eq!((t.tracked_secs, t.stretches.len(), t.duration), (0, 0, 1.0));
    // and loading the saved file does not give the hour back as tracked time
    let (loaded, _) = Store::from_json_noting(&s.to_json().unwrap()).unwrap();
    assert_eq!(loaded.tasks[0].tracked_secs, 0);
    // a stretchless task tracked before stretches existed keeps its time when its plan grows
    s.create_task(new_task(TaskStatus::Done));
    let old = s.tasks.last_mut().unwrap();
    (old.tracked, old.tracked_secs) = (true, 1800);
    let mut old = old.clone();
    old.duration = 2.0;
    assert_eq!(s.update_task(old, false).unwrap().tracked_secs, 1800);
}

#[test]
fn a_stale_copy_of_a_task_cannot_overwrite_its_stretches_and_an_untouched_one_stays_as_is() {
    let mut s = Store::default();
    let mut t = task_with_stretches(&mut s);
    let before = t.stretches.clone();
    t.stretches = vec![];
    t.title = "Renamed".into();
    let t = s.update_task(t, false).unwrap();
    assert_eq!(t.stretches, before);
    // a tracked task with no stretches (tracked before they existed) stays without
    s.create_task(new_task(TaskStatus::Done));
    s.tasks.last_mut().unwrap().tracked = true;
    s.tasks.last_mut().unwrap().tracked_secs = 3600;
    let mut old = s.tasks.last().unwrap().clone();
    old.duration = 0.5;
    let old = s.update_task(old, false).unwrap();
    assert_eq!((old.tracked_secs, old.stretches.len()), (1800, 0));
}

#[test]
fn a_task_without_stretches_loads_and_stretches_round_trip() {
    let json = r#"{"id":"a","title":"T","date":null,"duration":1.0,"status":"done","tagIds":[],
            "completedAt":null,"createdAt":"x","updatedAt":"x","tracked":true,"trackedSecs":3600}"#;
    let mut t: Task = serde_json::from_str(json).unwrap();
    assert!(t.stretches.is_empty());
    t.stretches.push(span_of(at(10, 9, 0, 0), at(10, 10, 0, 0)));
    let text = serde_json::to_string(&t).unwrap();
    assert!(text.contains(r#""stretches":[{"start":"#));
    assert_eq!(serde_json::from_str::<Task>(&text).unwrap(), t);
}

fn with_stretches(spans: &[(DateTime<Local>, DateTime<Local>)]) -> Task {
    let mut s = Store::default();
    let t = s.create_task(new_task(TaskStatus::Todo));
    let task = s.tasks.iter_mut().find(|k| k.id == t.id).unwrap();
    task.stretches = spans.iter().map(|&(a, b)| span_of(a, b)).collect();
    task.tracked_secs = task.stretch_secs() as u64;
    task.clone()
}

#[test]
fn touching_stretches_become_one_and_the_time_is_unchanged() {
    let mut t = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 9, 30, 0), at(10, 10, 0, 0)),
    ]);
    assert_eq!(t.merge_stretches(), Some(0));
    assert_eq!(t.stretches, vec![span_of(at(10, 9, 0, 0), at(10, 10, 0, 0))]);
}

#[test]
fn a_session_one_second_after_a_stretch_extends_it_and_one_and_a_half_starts_a_new_one() {
    let end = at(10, 9, 30, 0);
    let mut t = with_stretches(&[(at(10, 9, 0, 0), end)]);
    t.add_stretch(60, end + Duration::milliseconds(1000) + Duration::seconds(60));
    assert_eq!(t.stretches.len(), 1);
    let mut t = with_stretches(&[(at(10, 9, 0, 0), end)]);
    t.add_stretch(60, end + Duration::milliseconds(1500) + Duration::seconds(60));
    assert_eq!(t.stretches.len(), 2);
    // The same pair arriving by an edit or import stays two as well.
    assert_eq!(t.merge_stretches(), None);
}

#[test]
fn a_gap_of_a_second_closes_and_a_bigger_one_stays() {
    let mut t = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 9, 30, 1), at(10, 10, 0, 0)),
    ]);
    // The second between them now counts, as `add_stretch` does when a session continues one.
    assert_eq!(t.merge_stretches(), Some(1));
    assert_eq!(t.stretches, vec![span_of(at(10, 9, 0, 0), at(10, 10, 0, 0))]);
    let mut t = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 9, 30, 2), at(10, 10, 0, 0)),
    ]);
    assert_eq!(t.merge_stretches(), None);
    assert_eq!(t.stretches.len(), 2);
}

#[test]
fn overlapping_stretches_become_one_and_the_overlap_is_counted_once() {
    let mut t = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 40, 0)),
        (at(10, 9, 30, 0), at(10, 10, 0, 0)),
    ]);
    assert_eq!(t.merge_stretches(), Some(-600));
    assert_eq!(t.stretches, vec![span_of(at(10, 9, 0, 0), at(10, 10, 0, 0))]);
    // One inside the other, and out of order.
    let mut t = with_stretches(&[
        (at(10, 9, 10, 0), at(10, 9, 20, 0)),
        (at(10, 9, 0, 0), at(10, 9, 40, 0)),
    ]);
    assert_eq!(t.merge_stretches(), Some(-600));
    assert_eq!(t.stretches, vec![span_of(at(10, 9, 0, 0), at(10, 9, 40, 0))]);
}

#[test]
fn a_stretch_ending_at_midnight_and_one_starting_then_stay_two() {
    let mut t = with_stretches(&[
        (at(10, 23, 30, 0), at(11, 0, 0, 0)),
        (at(11, 0, 0, 0), at(11, 0, 30, 0)),
    ]);
    assert_eq!(t.merge_stretches(), None);
    assert_eq!(t.stretches.len(), 2);
}

#[test]
fn merging_a_store_touches_only_tasks_with_something_to_join() {
    let mut s = Store::default();
    let a = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 9, 30, 0), at(10, 10, 0, 0)),
    ]);
    let b = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 10, 0, 0), at(10, 10, 30, 0)),
    ]);
    let (a_id, b_id) = (a.id.clone(), b.id.clone());
    s.tasks = vec![a, b];
    let changed = s.merge_adjacent_stretches(&mut None).0;
    assert_eq!(changed.len(), 1);
    assert_eq!(changed[0].id, a_id);
    assert_eq!(s.tasks[0].stretches.len(), 1);
    assert_eq!(s.tasks[0].tracked_secs, 3600);
    assert_eq!(s.tasks[1].id, b_id);
    assert_eq!(s.tasks[1].stretches.len(), 2);
    // Two different tasks with touching stretches stay two tasks with a stretch each.
    s.tasks[1].stretches = vec![span_of(at(10, 10, 0, 0), at(10, 10, 30, 0))];
    assert!(s.merge_adjacent_stretches(&mut None).0.is_empty());
}

#[test]
fn merging_keeps_tracked_time_the_stretch_sum_and_moves_the_timed_tasks_timer_with_it() {
    let mut s = Store::default();
    let t = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 40, 0)),
        (at(10, 9, 30, 0), at(10, 10, 0, 0)),
    ]);
    let id = t.id.clone();
    s.tasks = vec![t];
    let mut timer = Some(crate::timer::Timer::new(id, 7200, 4000));
    let (timed, moved) = s.merge_adjacent_stretches(&mut timer);
    assert_eq!(timed.len(), 1);
    assert!(moved);
    assert_eq!(s.tasks[0].tracked_secs, 3600);
    assert_eq!(timer.unwrap().elapsed_secs, 3400);
}

#[test]
fn touching_stretches_in_a_loaded_file_are_joined_and_the_timer_follows() {
    let mut s = Store::default();
    let t = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 9, 30, 1), at(10, 10, 0, 0)),
    ]);
    let id = t.id.clone();
    s.tasks = vec![t];
    s.timer = Some(SavedTimer::capture(
        &crate::timer::Timer::new(id, 7200, 3600),
        at(10, 10, 0, 0),
    ));
    let json = serde_json::to_string(&s).unwrap();
    let loaded = Store::from_json(&json).unwrap();
    assert_eq!(loaded.tasks[0].stretches.len(), 1);
    assert_eq!(loaded.tasks[0].tracked_secs, 3600);
    assert_eq!(loaded.timer.unwrap().elapsed_secs, 3601);
}

#[test]
fn the_load_merge_reports_what_it_joined() {
    let note = |spans: &[(DateTime<Local>, DateTime<Local>)]| {
        let mut s = Store {
            tasks: vec![with_stretches(spans)],
            ..Default::default()
        };
        s.tasks[0].title = "Loop 1".into();
        s.merge_stretches_noting(None).notes
    };
    let touching = note(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 9, 30, 0), at(10, 10, 0, 0)),
    ]);
    assert_eq!(
        touching,
        vec![MergeNote {
            title: "Loop 1".into(),
            joined: 2,
            d: 0
        }]
    );
    assert_eq!(
        touching[0].log_line(),
        "joined 2 stretches of \"Loop 1\" on load (tracked time unchanged)"
    );
    assert!(!needs_pre_merge_copy(&touching));
    let overlap = note(&[
        (at(10, 9, 0, 0), at(10, 9, 40, 0)),
        (at(10, 9, 30, 0), at(10, 10, 0, 0)),
    ]);
    assert_eq!(overlap[0].d, -600);
    assert!(overlap[0].log_line().contains("\u{2212}600 s: they overlapped"));
    assert!(needs_pre_merge_copy(&overlap));
    assert!(note(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 9, 40, 0), at(10, 10, 0, 0))
    ])
    .is_empty());
}

#[test]
fn add_span_keeps_stretches_oldest_first_and_ignores_empty_spans() {
    let mut t = with_stretches(&[
        (at(10, 9, 0, 0), at(10, 9, 30, 0)),
        (at(10, 11, 0, 0), at(10, 11, 30, 0)),
    ]);
    t.add_span(at(10, 10, 0, 0).fixed_offset(), at(10, 10, 30, 0).fixed_offset());
    t.add_span(at(10, 12, 0, 0).fixed_offset(), at(10, 12, 0, 0).fixed_offset());
    let starts: Vec<_> = t.stretches.iter().map(|s| s.start.clone()).collect();
    assert_eq!(t.stretches.len(), 3);
    assert_eq!(starts[1], at(10, 10, 0, 0).to_rfc3339());
}

#[test]
fn a_twin_is_another_task_of_the_same_day_with_the_same_name() {
    let mut s = Store::default();
    let a = s.create_task(new_task(TaskStatus::Todo));
    let b = s.create_task(NewTask {
        title: "Read".into(),
        ..new_task(TaskStatus::Todo)
    });
    let other_day = s.create_task(NewTask {
        title: "Read".into(),
        date: Some("2026-01-03".into()),
        ..new_task(TaskStatus::Todo)
    });
    assert_eq!(s.find_day_twin(&a.id, " read ").map(|t| &t.id), Some(&b.id));
    assert_eq!(s.find_day_twin(&a.id, "Write"), None);
    assert_eq!(s.find_day_twin(&other_day.id, "Read"), None);
}

#[test]
fn merging_pools_stretches_time_tags_and_descriptions_and_repoints_the_timer() {
    let mut s = Store::default();
    let mut a = s.create_task(new_task(TaskStatus::Todo));
    let mut b = s.create_task(new_task(TaskStatus::Todo));
    a.description = "one".into();
    a.tag_ids = vec!["x".into(), "y".into()];
    b.description = "two".into();
    b.tag_ids = vec!["y".into(), "z".into()];
    s.update_task(a.clone(), false).unwrap();
    s.update_task(b.clone(), false).unwrap();
    s.credit_tracked(&a.id, 600, at(2, 10, 0, 0));
    s.credit_tracked(&b.id, 300, at(2, 10, 5, 0));
    let mut timer = Some(Timer::new(b.id.clone(), 900, 300));
    let kept = s.merge_tasks(&a.id, &b.id, &mut timer).unwrap();
    assert_eq!(s.tasks.len(), 1);
    assert_eq!(kept.description, "one\n\ntwo");
    assert_eq!(kept.tag_ids, ["x", "y", "z"]);
    assert_eq!((kept.tracked_secs, kept.stretches.len()), (900, 2));
    let t = timer.unwrap();
    assert_eq!((t.task_id.as_str(), t.elapsed_secs), (a.id.as_str(), 900));
    // The usual pass after every operation joins the touching stretches.
    let mut timer = None;
    s.merge_adjacent_stretches(&mut timer);
    assert_eq!(s.tasks[0].stretches.len(), 1);
    assert_eq!(s.tasks[0].tracked_secs, 900);
}

#[test]
fn a_task_cannot_be_merged_into_itself_or_a_missing_task() {
    let mut s = Store::default();
    let a = s.create_task(new_task(TaskStatus::Todo));
    assert!(s.merge_tasks(&a.id, &a.id, &mut None).is_err());
    assert!(s.merge_tasks(&a.id, "nope", &mut None).is_err());
}

#[test]
fn create_or_merge_task_reuses_day_twin() {
    let mut s = Store::default();
    let first = s.create_task(new_task(TaskStatus::Todo));
    let mut timer = None;
    let mut dup = new_task(TaskStatus::Todo);
    dup.title = " write ".into();
    let (kept, absorbed) = s.create_or_merge_task(dup, &mut timer);
    assert_eq!(kept.id, first.id);
    assert!(absorbed.is_some());
    assert_eq!(s.tasks.len(), 1);
    assert_eq!(s.tasks[0].duration, 1.5);

    let mut other_day = new_task(TaskStatus::Todo);
    other_day.date = Some("2026-01-03".into());
    let (other, absorbed) = s.create_or_merge_task(other_day, &mut timer);
    assert!(absorbed.is_none());
    assert_ne!(other.id, first.id);
    assert_eq!(s.tasks.len(), 2);
}

#[test]
fn normalise_merges_twins_made_by_a_move_to_another_day() {
    let mut s = Store::default();
    let first = s.create_task(new_task(TaskStatus::Todo));
    let mut other_day = new_task(TaskStatus::Todo);
    other_day.date = Some("2026-01-03".into());
    let mut moved = s.create_task(other_day);
    assert_eq!(s.tasks.len(), 2);
    moved.date = first.date.clone();
    s.update_task(moved.clone(), false).unwrap();
    assert_eq!(s.tasks.len(), 2);
    let mut changes = crate::changes::Changes::default();
    crate::changes::normalise(&mut s, &mut None, &mut changes);
    assert_eq!(s.tasks.len(), 1);
    assert_eq!(s.tasks[0].id, first.id);
    assert_eq!(changes.deleted, vec![moved.id]);
    assert!(changes.updated.iter().any(|t| t.id == first.id));
}
