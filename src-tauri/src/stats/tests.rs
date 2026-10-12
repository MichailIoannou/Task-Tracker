use super::*;
use crate::store::{NewTask, Tag};

fn d(s: &str) -> NaiveDate {
    NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
}

fn add(s: &mut Store, date: Option<&str>, status: TaskStatus, hours: f64, secs: u64, tags: &[&str]) {
    let t = s.create_task(NewTask {
        title: format!("t{}", s.tasks.len()),
        date: date.map(String::from),
        duration: hours,
        status,
        tag_ids: tags.iter().map(|x| x.to_string()).collect(),
    });
    let t = s.tasks.iter_mut().find(|x| x.id == t.id).unwrap();
    t.tracked_secs = secs;
    t.tracked = secs > 0;
}

fn tag(s: &mut Store, id: &str, track: bool) {
    s.tags.push(Tag {
        id: id.into(),
        name: id.into(),
        color: String::new(),
        track,
    });
}

#[test]
fn empty_periods() {
    let s = Store::default();
    let w = compute(&s, d("2026-10-05"), PeriodKind::Week);
    assert_eq!((w.start.as_str(), w.end.as_str()), ("2026-10-05", "2026-10-11"));
    assert_eq!(w.by_day.len(), 7);
    assert_eq!((w.tracked_secs, w.planned_secs, w.completed), (0, 0, 0));
    assert!(w.by_tag.is_empty() && w.by_day.iter().all(|x| x.tracked_secs == 0));
    let m = compute(&s, d("2026-02-01"), PeriodKind::Month);
    assert_eq!((m.end.as_str(), m.by_day.len()), ("2026-02-28", 28));
    assert_eq!(compute(&s, d("2026-12-01"), PeriodKind::Month).by_day.len(), 31);
}

#[test]
fn totals_and_breakdowns() {
    let mut s = Store::default();
    tag(&mut s, "a", true);
    tag(&mut s, "b", true);
    tag(&mut s, "off", false);
    add(&mut s, Some("2026-10-05"), TaskStatus::Done, 1.0, 3600, &["a"]);
    add(&mut s, Some("2026-10-05"), TaskStatus::Todo, 2.0, 0, &["a", "b"]);
    add(&mut s, Some("2026-10-07"), TaskStatus::Done, 0.5, 1800, &[]);
    add(&mut s, Some("2026-10-07"), TaskStatus::Done, 1.0, 900, &["off"]);
    add(&mut s, Some("2026-10-12"), TaskStatus::Done, 1.0, 3600, &["a"]); // outside
    add(&mut s, None, TaskStatus::Todo, 1.0, 3600, &["a"]); // undated
    let w = compute(&s, d("2026-10-05"), PeriodKind::Week);
    assert_eq!(w.tracked_secs, 5400);
    assert_eq!(w.planned_secs, 7200);
    assert_eq!(w.completed, 3);
    assert_eq!(w.by_day[0].tracked_secs, 3600);
    assert_eq!(w.by_day[2].completed, 2);
    assert_eq!(
        w.by_tag,
        vec![
            TagStats {
                tag_id: Some("a".into()),
                tracked_secs: 3600
            },
            TagStats {
                tag_id: None,
                tracked_secs: 1800
            },
        ]
    );
    let m = compute(&s, d("2026-10-01"), PeriodKind::Month);
    assert_eq!((m.tracked_secs, m.completed), (9000, 4));
}

#[test]
fn december_month_runs_into_january() {
    let mut s = Store::default();
    add(&mut s, Some("2026-12-31"), TaskStatus::Done, 1.0, 600, &[]);
    add(&mut s, Some("2027-01-01"), TaskStatus::Done, 1.0, 600, &[]);
    let m = compute(&s, d("2026-12-01"), PeriodKind::Month);
    assert_eq!(
        (m.end.as_str(), m.tracked_secs, m.completed),
        ("2026-12-31", 600, 1)
    );
    assert_eq!(compute(&s, d("2027-01-01"), PeriodKind::Month).tracked_secs, 600);
}

#[test]
fn break_tasks_are_left_out() {
    let mut s = Store::default();
    tag(&mut s, "brk", true);
    s.tags[0].name = "Break".into();
    add(&mut s, Some("2026-10-05"), TaskStatus::Done, 1.0, 3600, &["brk"]);
    let w = compute(&s, d("2026-10-05"), PeriodKind::Week);
    assert_eq!((w.tracked_secs, w.planned_secs, w.completed), (0, 0, 0));
    assert!(w.by_tag.is_empty());
}

#[test]
fn track_off_task_counts_as_completed_only() {
    let mut s = Store::default();
    tag(&mut s, "off", false);
    add(&mut s, Some("2026-10-05"), TaskStatus::Done, 1.0, 3600, &["off"]);
    let w = compute(&s, d("2026-10-05"), PeriodKind::Week);
    assert_eq!((w.tracked_secs, w.planned_secs, w.completed), (0, 0, 1));
    assert_eq!(w.by_day[0].completed, 1);
    assert!(w.by_tag.is_empty());
}

#[test]
fn equal_tags_sort_untagged_first_then_by_id() {
    let mut s = Store::default();
    add(&mut s, Some("2026-10-05"), TaskStatus::Done, 1.0, 60, &["b"]);
    add(&mut s, Some("2026-10-05"), TaskStatus::Done, 1.0, 60, &["a"]);
    add(&mut s, Some("2026-10-05"), TaskStatus::Done, 1.0, 60, &[]);
    let ids: Vec<_> = compute(&s, d("2026-10-05"), PeriodKind::Week)
        .by_tag
        .into_iter()
        .map(|t| t.tag_id)
        .collect();
    assert_eq!(ids, vec![None, Some("a".into()), Some("b".into())]);
}
