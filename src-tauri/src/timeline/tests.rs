use super::*;
use crate::store::{NewTask, Stretch, TaskStatus};
use chrono::Timelike;

fn at(h: u32, m: u32) -> DateTime<Local> {
    Local.with_ymd_and_hms(2026, 3, 10, h, m, 0).unwrap()
}

fn iso(h: u32, m: u32) -> String {
    at(h, m).to_rfc3339()
}

/// A task with stretches `(from_h, from_m, to_h, to_m)`; its exact time is their sum.
fn task(s: &mut Store, title: &str, spans: &[(u32, u32, u32, u32)]) -> String {
    let t = s.create_task(NewTask {
        title: title.into(),
        date: Some("2026-03-10".into()),
        duration: 0.0,
        status: TaskStatus::InProgress,
        tag_ids: vec![],
    });
    let i = s.tasks.iter().position(|k| k.id == t.id).unwrap();
    let task = &mut s.tasks[i];
    task.stretches = spans
        .iter()
        .map(|&(a, b, c, d)| Stretch {
            start: iso(a, b),
            end: iso(c, d),
        })
        .collect();
    task.tracked_secs = stretch_sum(task) as u64;
    task.tracked = !spans.is_empty();
    task.duration = round_quarter_secs(task.tracked_secs) as f64 / 3600.0;
    t.id
}

fn get<'a>(s: &'a Store, id: &str) -> &'a Task {
    s.tasks.iter().find(|t| t.id == id).unwrap()
}

fn span(s: &Store, id: &str, n: usize) -> (String, String) {
    let st = &get(s, id).stretches[n];
    (st.start.clone(), st.end.clone())
}

fn is(s: &Store, id: &str, n: usize, from: (u32, u32), to: (u32, u32)) {
    assert_eq!(
        span(s, id, n),
        (iso(from.0, from.1), iso(to.0, to.1)),
        "stretch {n} of {}",
        get(s, id).title
    );
}

fn resize_at(
    s: &mut Store,
    timer: &mut Option<Timer>,
    now: (u32, u32),
    id: &str,
    from: (u32, u32),
    edge: Edge,
    to: (u32, u32),
) -> Result<Outcome, String> {
    let r = resize(
        s,
        timer,
        at(now.0, now.1),
        id,
        &iso(from.0, from.1),
        edge,
        &iso(to.0, to.1),
    );
    s.assert_stretches_disjoint();
    r
}

fn run(s: &mut Store, id: &str, from: (u32, u32), edge: Edge, to: (u32, u32)) -> Result<Outcome, String> {
    resize_at(s, &mut None, (12, 0), id, from, edge, to)
}

#[test]
fn growing_into_free_time_and_shrinking() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let out = run(&mut s, &a, (9, 0), Edge::End, (9, 45)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 45));
    assert_eq!(get(&s, &a).tracked_secs, 2700);
    assert_eq!(get(&s, &a).duration, 0.75);
    assert_eq!(out.updated.len(), 1);
    // Shrinking leaves a gap.
    run(&mut s, &a, (9, 0), Edge::End, (9, 15)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 15));
    assert_eq!(get(&s, &a).tracked_secs, 900);
    // The start too, snapped to the minute.
    let r = resize(
        &mut s,
        &mut None,
        at(12, 0),
        &a,
        &iso(9, 0),
        Edge::Start,
        &at(8, 40).with_timezone(&Local).to_rfc3339(),
    );
    r.unwrap();
    is(&s, &a, 0, (8, 40), (9, 15));
    assert_eq!(get(&s, &a).tracked_secs, 2100);
}

#[test]
fn the_edge_snaps_to_the_nearest_stop() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let to = (at(9, 40) + Duration::seconds(20)).to_rfc3339();
    resize(&mut s, &mut None, at(12, 0), &a, &iso(9, 0), Edge::End, &to).unwrap();
    is(&s, &a, 0, (9, 0), (9, 40));
    let to = (at(9, 50) - Duration::seconds(20)).to_rfc3339();
    resize(&mut s, &mut None, at(12, 0), &a, &iso(9, 0), Edge::End, &to).unwrap();
    is(&s, &a, 0, (9, 0), (9, 50));
    // 9:44 is nearer 9:45 than 9:40.
    run(&mut s, &a, (9, 0), Edge::End, (9, 44)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 45));
}

#[test]
fn growing_into_a_neighbour_takes_its_time() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[(9, 30, 10, 0)]);
    let out = run(&mut s, &a, (9, 0), Edge::End, (9, 40)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 40));
    is(&s, &b, 0, (9, 40), (10, 0));
    assert_eq!(get(&s, &a).tracked_secs, 2400);
    assert_eq!(get(&s, &b).tracked_secs, 1200);
    assert_eq!(get(&s, &b).duration, 0.25 + 0.0);
    assert_eq!(out.updated.len(), 2);
    // From the other side: B's start grows back over A.
    run(&mut s, &b, (9, 40), Edge::Start, (9, 20)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 20));
    is(&s, &b, 0, (9, 20), (10, 0));
    assert_eq!(get(&s, &a).tracked_secs, 1200);
    assert_eq!(get(&s, &b).tracked_secs, 2400);
}

#[test]
fn only_the_overlap_is_taken_across_a_gap() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[(9, 40, 10, 0)]);
    run(&mut s, &a, (9, 0), Edge::End, (9, 35)).unwrap();
    is(&s, &b, 0, (9, 40), (10, 0));
    run(&mut s, &a, (9, 0), Edge::End, (9, 50)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 50));
    is(&s, &b, 0, (9, 50), (10, 0));
    assert_eq!(get(&s, &b).tracked_secs, 600);
}

#[test]
fn a_partly_eaten_neighbour_keeps_a_minute() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[(9, 30, 10, 0)]);
    let to = (at(9, 59) + Duration::seconds(20)).to_rfc3339();
    resize(&mut s, &mut None, at(12, 0), &a, &iso(9, 0), Edge::End, &to).unwrap();
    s.assert_stretches_disjoint();
    is(&s, &a, 0, (9, 0), (9, 59));
    is(&s, &b, 0, (9, 59), (10, 0));
    assert_eq!(get(&s, &b).tracked_secs, 60);
}

#[test]
fn passing_a_block_consumes_it() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[(9, 30, 9, 40)]);
    let c = task(&mut s, "C", &[(9, 40, 10, 30)]);
    let out = run(&mut s, &a, (9, 0), Edge::End, (9, 50)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 50));
    assert!(get(&s, &b).stretches.is_empty());
    is(&s, &c, 0, (9, 50), (10, 30));
    // B keeps existing, with no time; the stretch's length is what it lost.
    assert_eq!(s.tasks.len(), 3);
    assert_eq!(get(&s, &b).tracked_secs, 0);
    assert_eq!(get(&s, &b).duration, 0.0);
    assert_eq!(get(&s, &c).tracked_secs, 2400);
    assert_eq!(get(&s, &a).tracked_secs, 3000);
    assert_eq!(out.updated.len(), 3);
    assert_eq!(
        out.log,
        vec!["resized \"A\": 09:00–09:30 → 09:00–09:50 (\"B\" removed 09:30–09:40; \"C\" now 09:50–10:30)"]
    );
    // Dragging back leaves what was consumed gone.
    run(&mut s, &a, (9, 0), Edge::End, (9, 20)).unwrap();
    assert!(get(&s, &b).stretches.is_empty());
}

#[test]
fn consuming_keeps_time_without_stretches() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[(9, 30, 9, 40)]);
    s.tasks[1].tracked_secs = 1800; // 20 minutes of it have no stretch
    run(&mut s, &a, (9, 0), Edge::End, (9, 45)).unwrap();
    assert!(get(&s, &b).stretches.is_empty());
    assert_eq!(get(&s, &b).tracked_secs, 1200);
}

#[test]
fn a_block_of_seconds_is_consumed_and_a_start_consumes_leftwards() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[]);
    s.tasks[1].stretches = vec![Stretch {
        start: iso(9, 30),
        end: (at(9, 30) + Duration::seconds(20)).to_rfc3339(),
    }];
    s.tasks[1].tracked_secs = 20;
    let c = task(&mut s, "C", &[(9, 40, 10, 0)]);
    let to = (at(9, 30) + Duration::seconds(22)).to_rfc3339();
    resize(&mut s, &mut None, at(12, 0), &a, &iso(9, 0), Edge::End, &to).unwrap();
    s.assert_stretches_disjoint();
    assert!(get(&s, &b).stretches.is_empty());
    assert_eq!(get(&s, &b).tracked_secs, 0);
    assert_eq!(
        span(&s, &a, 0).1,
        (at(9, 30) + Duration::seconds(20)).to_rfc3339()
    );
    // C's start eats back over A (and nothing else in between).
    run(&mut s, &c, (9, 40), Edge::Start, (9, 0)).unwrap();
    assert!(get(&s, &a).stretches.is_empty());
    is(&s, &c, 0, (9, 0), (10, 0));
    assert_eq!(get(&s, &a).tracked_secs, 0);
}

#[test]
fn the_running_block_is_never_consumed() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 20)]);
    let b = task(&mut s, "B", &[(9, 20, 9, 30)]);
    let r = task(&mut s, "R", &[]);
    let mut timer = Some(Timer::new(r.clone(), 3600, 1800)); // open from 9:30 at 10:00
    resize_at(&mut s, &mut timer, (10, 0), &a, (9, 0), Edge::End, (10, 0)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 59));
    assert!(get(&s, &b).stretches.is_empty());
    assert_eq!(timer.as_ref().unwrap().elapsed_secs, 60);
}

#[test]
fn a_stretch_keeps_a_minute() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    run(&mut s, &a, (9, 0), Edge::End, (8, 0)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 1));
    assert_eq!(get(&s, &a).tracked_secs, 60);
    run(&mut s, &a, (9, 0), Edge::Start, (10, 0)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 1));
}

#[test]
fn no_future() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let r = resize_at(&mut s, &mut None, (9, 50), &a, (9, 0), Edge::End, (10, 0));
    assert!(r.is_err());
    is(&s, &a, 0, (9, 0), (9, 30));
    // Up to now is fine.
    resize_at(&mut s, &mut None, (9, 50), &a, (9, 0), Edge::End, (9, 50)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 50));
}

#[test]
fn old_time_without_stretches_is_kept() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    s.tasks[0].tracked_secs = 3600; // 30 minutes of it have no stretch
    run(&mut s, &a, (9, 0), Edge::End, (9, 40)).unwrap();
    assert_eq!(get(&s, &a).tracked_secs, 4200);
    assert_eq!(get(&s, &a).duration, 1.25);
    run(&mut s, &a, (9, 0), Edge::End, (9, 10)).unwrap();
    assert_eq!(get(&s, &a).tracked_secs, 2400);
}

#[test]
fn the_running_blocks_end_is_fixed() {
    let mut s = Store::default();
    let r = task(&mut s, "R", &[]);
    let mut timer = Some(Timer::new(r.clone(), 3600, 1800));
    // Open from 9:30 to 10:00.
    let err = resize_at(&mut s, &mut timer, (10, 0), &r, (9, 30), Edge::End, (9, 45));
    assert!(err.is_err());
    assert_eq!(timer.unwrap().elapsed_secs, 1800);
}

#[test]
fn the_running_blocks_start_moves_both_ways() {
    let mut s = Store::default();
    let p = task(&mut s, "P", &[(9, 0, 9, 30)]);
    let r = task(&mut s, "R", &[]);
    let mut timer = Some(Timer::new(r.clone(), 3600, 1800)); // open from 9:30 at 10:00
                                                             // Earlier: takes time from P.
    let out = resize_at(&mut s, &mut timer, (10, 0), &r, (9, 30), Edge::Start, (9, 20)).unwrap();
    assert!(out.timer);
    assert_eq!(timer.as_ref().unwrap().elapsed_secs, 2400);
    is(&s, &p, 0, (9, 0), (9, 20));
    assert_eq!(get(&s, &p).tracked_secs, 1200);
    assert_eq!(get(&s, &r).tracked_secs, 0);
    // Later: shortens the session and leaves a gap.
    resize_at(&mut s, &mut timer, (10, 0), &r, (9, 20), Edge::Start, (9, 40)).unwrap();
    assert_eq!(timer.as_ref().unwrap().elapsed_secs, 1200);
    is(&s, &p, 0, (9, 0), (9, 20));
    // At least a minute remains.
    resize_at(&mut s, &mut timer, (10, 0), &r, (9, 40), Edge::Start, (10, 0)).unwrap();
    assert_eq!(timer.as_ref().unwrap().elapsed_secs, 60);
}

#[test]
fn the_running_blocks_start_with_a_merged_saved_stretch() {
    let mut s = Store::default();
    let p = task(&mut s, "P", &[(9, 0, 9, 30)]);
    let r = task(&mut s, "R", &[(9, 30, 9, 45)]);
    // R tracked 15 minutes up to 9:45 and has run on since: open 9:45-10:00, one block 9:30-10:00.
    let mut timer = Some(Timer::new(r.clone(), 3600, 1800));
    let out = resize_at(&mut s, &mut timer, (10, 0), &r, (9, 30), Edge::Start, (9, 20)).unwrap();
    assert!(out.timer);
    is(&s, &p, 0, (9, 0), (9, 20));
    is(&s, &r, 0, (9, 20), (9, 45));
    assert_eq!(get(&s, &r).tracked_secs, 1500);
    assert_eq!(timer.as_ref().unwrap().elapsed_secs, 2400);
    // Still open from 9:45: moving later shortens the saved part and the session together.
    resize_at(&mut s, &mut timer, (10, 0), &r, (9, 20), Edge::Start, (9, 35)).unwrap();
    is(&s, &r, 0, (9, 35), (9, 45));
    assert_eq!(get(&s, &r).tracked_secs, 600);
    assert_eq!(timer.as_ref().unwrap().elapsed_secs, 1500);
    // Its start cannot pass the saved part into the live part.
    resize_at(&mut s, &mut timer, (10, 0), &r, (9, 35), Edge::Start, (9, 55)).unwrap();
    is(&s, &r, 0, (9, 44), (9, 45));
}

#[test]
fn growing_the_block_before_the_running_one_takes_its_start() {
    let mut s = Store::default();
    let p = task(&mut s, "P", &[(9, 0, 9, 30)]);
    let r = task(&mut s, "R", &[]);
    let mut timer = Some(Timer::new(r.clone(), 3600, 1800));
    resize_at(&mut s, &mut timer, (10, 0), &p, (9, 0), Edge::End, (9, 40)).unwrap();
    assert_eq!(timer.as_ref().unwrap().elapsed_secs, 1200);
    assert_eq!(get(&s, &p).tracked_secs, 2400);
}

#[test]
fn swapping_adjacent_blocks() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[(9, 30, 10, 15)]);
    let r = |x: &str, h, m| StretchRef {
        task_id: x.into(),
        stretch_start: iso(h, m),
    };
    let out = swap(&mut s, &mut None, at(12, 0), &r(&a, 9, 0), &r(&b, 9, 30)).unwrap();
    s.assert_stretches_disjoint();
    is(&s, &b, 0, (9, 0), (9, 45));
    is(&s, &a, 0, (9, 45), (10, 15));
    assert_eq!(get(&s, &a).tracked_secs, 1800);
    assert_eq!(get(&s, &b).tracked_secs, 2700);
    assert_eq!(out.updated.len(), 2);
    // The other way round gives the same.
    swap(&mut s, &mut None, at(12, 0), &r(&a, 9, 45), &r(&b, 9, 0)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 30));
    is(&s, &b, 0, (9, 30), (10, 15));
}

#[test]
fn swapping_with_a_block_in_between() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let m = task(&mut s, "M", &[(9, 40, 10, 0)]);
    let b = task(&mut s, "B", &[(10, 0, 10, 20)]);
    let r = |x: &str, h, m| StretchRef {
        task_id: x.into(),
        stretch_start: iso(h, m),
    };
    swap(&mut s, &mut None, at(12, 0), &r(&a, 9, 0), &r(&b, 10, 0)).unwrap();
    s.assert_stretches_disjoint();
    // Sequence B, M, A with the gaps (10 min, 0) in order.
    is(&s, &b, 0, (9, 0), (9, 20));
    is(&s, &m, 0, (9, 30), (9, 50));
    is(&s, &a, 0, (9, 50), (10, 20));
    assert_eq!(get(&s, &m).tracked_secs, 1200);
}

#[test]
fn swapping_the_running_block_is_refused() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let r = task(&mut s, "R", &[]);
    let mut timer = Some(Timer::new(r.clone(), 3600, 1800));
    let refs = |x: &str, h, m| StretchRef {
        task_id: x.into(),
        stretch_start: iso(h, m),
    };
    let res = swap(&mut s, &mut timer, at(10, 0), &refs(&a, 9, 0), &refs(&r, 9, 30));
    assert!(res.is_err());
    is(&s, &a, 0, (9, 0), (9, 30));
}

#[test]
fn each_edit_says_what_it_changed() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[(9, 30, 10, 0)]);
    // Growing into a neighbour also says what the neighbour now spans.
    let out = run(&mut s, &a, (9, 0), Edge::End, (9, 45)).unwrap();
    assert_eq!(
        out.log,
        vec!["resized \"A\": 09:00–09:30 → 09:00–09:45 (\"B\" now 09:45–10:00)"]
    );
    assert_eq!(get(&s, &b).tracked_secs, 900);
    // A move that changes nothing logs nothing.
    let out = run(&mut s, &a, (9, 0), Edge::End, (9, 45)).unwrap();
    assert!(out.log.is_empty());
}

#[test]
fn moving_the_running_blocks_start_is_logged() {
    let mut s = Store::default();
    let p = task(&mut s, "P", &[(9, 0, 9, 30)]);
    let r = task(&mut s, "R", &[]);
    let mut timer = Some(Timer::new(r.clone(), 3600, 1800));
    let out = resize_at(&mut s, &mut timer, (10, 0), &r, (9, 30), Edge::Start, (9, 20)).unwrap();
    assert_eq!(
        out.log,
        vec!["moved the start of \"R\" from 09:30 to 09:20 (\"P\" now 09:00–09:20)"]
    );
    is(&s, &p, 0, (9, 0), (9, 20));
}

#[test]
fn a_swap_is_logged_with_both_titles() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let b = task(&mut s, "B", &[(9, 30, 10, 15)]);
    let r = |x: &str, h, m| StretchRef {
        task_id: x.into(),
        stretch_start: iso(h, m),
    };
    let out = swap(&mut s, &mut None, at(12, 0), &r(&a, 9, 0), &r(&b, 9, 30)).unwrap();
    assert_eq!(out.log, vec!["swapped \"A\" and \"B\" on the timeline"]);
    // Swapping a block with itself changes nothing and logs nothing.
    let out = swap(&mut s, &mut None, at(12, 0), &r(&a, 9, 45), &r(&a, 9, 45)).unwrap();
    assert!(out.log.is_empty());
}

#[test]
fn a_swap_that_moves_no_block_changes_nothing() {
    let mut s = Store::default();
    // Two empty stretches at the same minute: exchanging them moves neither.
    let a = task(&mut s, "A", &[(9, 0, 9, 0)]);
    let b = task(&mut s, "B", &[(9, 0, 9, 0)]);
    let r = |x: &str| StretchRef {
        task_id: x.into(),
        stretch_start: iso(9, 0),
    };
    let out = swap(&mut s, &mut None, at(12, 0), &r(&a), &r(&b)).unwrap();
    assert!(out.log.is_empty());
    assert!(out.updated.is_empty());
}

/// `cases.json` is shared with `src/lib/timeline.cases.test.ts`: the same days, edits and
/// expected results are run through the TypeScript rules (drag preview, e2e fake).
#[test]
fn the_shared_cases() {
    let cases: Vec<serde_json::Value> = serde_json::from_str(include_str!("cases.json")).unwrap();
    assert!(cases.len() >= 30);
    // The day the cases are about.
    let day = NaiveDate::from_ymd_opt(2026, 3, 10).unwrap();
    // "HH:MM" or "HH:MM:SS" on `day`; "+N " before it means N days later, and hour 24 is the
    // midnight after `day`.
    let time = |s: &str| -> DateTime<Local> {
        let (days, clock) = match s.strip_prefix('+') {
            Some(rest) => {
                let (n, c) = rest.split_once(' ').unwrap();
                (n.parse::<i64>().unwrap(), c)
            }
            None => (0, s),
        };
        let p: Vec<i64> = clock.split(':').map(|x| x.parse().unwrap()).collect();
        let naive = day.and_hms_opt(0, 0, 0).unwrap()
            + Duration::days(days)
            + Duration::hours(p[0])
            + Duration::minutes(p[1])
            + Duration::seconds(p.get(2).copied().unwrap_or(0));
        Local.from_local_datetime(&naive).unwrap()
    };
    // Rendered like the cases: "HH:MM" on `day`, "24:00" for its midnight, else "+N HH:MM".
    let hm_of = |t: DateTime<FixedOffset>| {
        let d = (local_date(t) - day).num_days();
        let local = t.with_timezone(&Local);
        let clock = if local.second() == 0 {
            local.format("%H:%M").to_string()
        } else {
            local.format("%H:%M:%S").to_string()
        };
        match d {
            0 => clock,
            1 if clock == "00:00" => "24:00".to_string(),
            _ => format!("+{d} {clock}"),
        }
    };
    for case in &cases {
        let name = case["name"].as_str().unwrap();
        let now = time(case["now"].as_str().unwrap());
        let mut s = Store::default();
        let mut timer = None;
        let mut ids = std::collections::HashMap::new();
        for b in case["blocks"].as_array().unwrap() {
            let (title, start) = (b["task"].as_str().unwrap(), b["start"].as_str().unwrap());
            // Blocks with one title are stretches of one task.
            let id = ids
                .entry(title.to_string())
                .or_insert_with(|| task(&mut s, title, &[]))
                .clone();
            if b.get("running").is_some() {
                let elapsed = (now - time(start)).num_seconds() as u64;
                timer = Some(Timer::new(id.clone(), 3600, elapsed));
            } else {
                let (from, to) = (time(start), time(b["end"].as_str().unwrap()));
                let t = s.tasks.iter_mut().find(|t| t.id == id).unwrap();
                t.stretches.push(Stretch {
                    start: from.to_rfc3339(),
                    end: to.to_rfc3339(),
                });
                t.tracked_secs = stretch_sum(t) as u64;
            }
        }
        let sorted = blocks(&s, &timer, now.fixed_offset(), day);
        let named = |k: usize| StretchRef {
            task_id: s.tasks[sorted[k].task].id.clone(),
            stretch_start: fmt(sorted[k].start),
        };
        let op = &case["op"];
        let result = if op["kind"] == "swap" {
            let (a, b) = (
                named(op["a"].as_u64().unwrap() as usize),
                named(op["b"].as_u64().unwrap() as usize),
            );
            swap(&mut s, &mut timer, now, &a, &b)
        } else if op["kind"] == "move" {
            let t = named(op["target"].as_u64().unwrap() as usize);
            let to = time(op["to"].as_str().unwrap()).to_rfc3339();
            move_block(&mut s, &mut timer, now, &t.task_id, &t.stretch_start, &to)
        } else {
            let t = named(op["target"].as_u64().unwrap() as usize);
            let edge = if op["edge"] == "start" {
                Edge::Start
            } else {
                Edge::End
            };
            let to = time(op["to"].as_str().unwrap()).to_rfc3339();
            let steal = op.get("steal").is_none_or(|v| v.as_bool().unwrap());
            resize_with_steal(
                &mut s,
                &mut timer,
                now,
                &t.task_id,
                &t.stretch_start,
                edge,
                &to,
                steal,
            )
        };
        let expect = &case["expect"];
        if expect.get("refused").is_some() {
            assert!(result.is_err(), "{name}: should be refused");
            continue;
        }
        result.unwrap_or_else(|e| panic!("{name}: refused: {e}"));
        let got: Vec<(String, String, String)> = blocks(&s, &timer, now.fixed_offset(), day)
            .iter()
            .map(|b| (s.tasks[b.task].title.clone(), hm_of(b.start), hm_of(b.end)))
            .collect();
        let want: Vec<(String, String, String)> = expect["blocks"]
            .as_array()
            .unwrap()
            .iter()
            .map(|b| {
                let end = b["end"]
                    .as_str()
                    .map(str::to_string)
                    .unwrap_or_else(|| hm_of(now.fixed_offset()));
                (
                    b["task"].as_str().unwrap().to_string(),
                    b["start"].as_str().unwrap().to_string(),
                    end,
                )
            })
            .collect();
        assert_eq!(got, want, "{name}");
    }
}

fn mv(
    s: &mut Store,
    timer: &mut Option<Timer>,
    id: &str,
    from: (u32, u32),
    to: (u32, u32),
) -> Result<Outcome, String> {
    let r = move_block(s, timer, at(12, 0), id, &iso(from.0, from.1), &iso(to.0, to.1));
    s.assert_stretches_disjoint();
    r
}

#[test]
fn moving_keeps_the_length_and_the_tracked_time() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 15, 10, 0)]);
    let out = mv(&mut s, &mut None, &a, (9, 15), (9, 31)).unwrap();
    is(&s, &a, 0, (9, 30), (10, 15));
    assert_eq!(get(&s, &a).tracked_secs, 2700);
    assert_eq!(out.updated.len(), 1);
    assert_eq!(
        out.log,
        vec!["moved \"A\" on the timeline: 09:15–10:00 → 09:30–10:15"]
    );
    // Staying put changes and logs nothing.
    let out = mv(&mut s, &mut None, &a, (9, 30), (9, 30)).unwrap();
    assert!(out.updated.is_empty() && out.log.is_empty());
}

#[test]
fn moving_does_not_steal_or_jump() {
    let mut s = Store::default();
    let p = task(&mut s, "P", &[(9, 0, 9, 10)]);
    let a = task(&mut s, "A", &[(9, 20, 9, 40)]);
    let n = task(&mut s, "N", &[(9, 50, 10, 0)]);
    mv(&mut s, &mut None, &a, (9, 20), (12, 0)).unwrap();
    is(&s, &a, 0, (9, 30), (9, 50));
    mv(&mut s, &mut None, &a, (9, 30), (8, 0)).unwrap();
    is(&s, &a, 0, (9, 10), (9, 30));
    is(&s, &p, 0, (9, 0), (9, 10));
    is(&s, &n, 0, (9, 50), (10, 0));
}

#[test]
fn the_running_task_and_its_open_block_cannot_be_moved() {
    let mut s = Store::default();
    let r = task(&mut s, "R", &[(9, 30, 9, 45)]);
    // R tracked 15 minutes up to 9:45 and runs on: one open block 9:30-10:00 merged with the stretch.
    let mut timer = Some(Timer::new(r.clone(), 3600, 1800));
    let res = move_block(&mut s, &mut timer, at(10, 0), &r, &iso(9, 30), &iso(9, 0));
    assert!(res.is_err());
    is(&s, &r, 0, (9, 30), (9, 45));
}

#[test]
fn consuming_the_break_between_two_stretches_of_a_task_leaves_one_stretch() {
    // A, then a break (B deleted, its time kept), then A again.
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30), (10, 0, 10, 30)]);
    let brk = task(&mut s, "Break", &[(9, 30, 10, 0)]);
    let out = run(&mut s, &a, (9, 0), Edge::End, (10, 0)).unwrap();
    assert_eq!(get(&s, &a).stretches.len(), 1);
    is(&s, &a, 0, (9, 0), (10, 30));
    assert_eq!(get(&s, &a).tracked_secs, 5400);
    assert_eq!(stretch_sum(get(&s, &a)), 5400);
    assert!(get(&s, &brk).stretches.is_empty());
    // The announced task is the merged one.
    assert_eq!(out.updated.iter().find(|t| t.id == a).unwrap().stretches.len(), 1);
}

#[test]
fn resizing_a_stretch_onto_another_of_the_same_task_joins_them() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30), (10, 0, 10, 30)]);
    run(&mut s, &a, (10, 0), Edge::Start, (9, 30)).unwrap();
    assert_eq!(get(&s, &a).stretches.len(), 1);
    is(&s, &a, 0, (9, 0), (10, 30));
    assert_eq!(get(&s, &a).tracked_secs, 5400);
}

#[test]
fn moving_a_stretch_against_another_of_the_same_task_joins_them() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30), (10, 0, 10, 30)]);
    let to = iso(9, 30);
    move_block(&mut s, &mut None, at(12, 0), &a, &iso(10, 0), &to).unwrap();
    assert_eq!(get(&s, &a).stretches.len(), 1);
    is(&s, &a, 0, (9, 0), (10, 0));
}

#[test]
fn joining_stretches_of_the_timed_task_keeps_its_timer_and_open_block() {
    // A's saved stretches 9:00-9:30 and 9:30-10:00 touch; its open block starts at 10:00.
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30), (9, 30, 10, 0)]);
    let mut timer = Some(Timer::new(a.clone(), 7200, 3600 + 1800));
    let out = merge_check(&mut s, &mut timer);
    assert!(!out);
    assert_eq!(get(&s, &a).stretches.len(), 1);
    assert_eq!(get(&s, &a).tracked_secs, 3600);
    assert_eq!(timer.as_ref().unwrap().elapsed_secs, 5400);
    let b = blocks(&s, &timer, at(10, 30).fixed_offset(), at(10, 30).date_naive());
    assert_eq!(b.len(), 1);
    assert!(b[0].open && b[0].saved == Some(0));
    assert_eq!(
        (b[0].start, b[0].end),
        (at(9, 0).fixed_offset(), at(10, 30).fixed_offset())
    );
}

/// Runs the merge the way an edit does; true when the timer moved.
fn merge_check(s: &mut Store, timer: &mut Option<Timer>) -> bool {
    let mut out = Outcome::default();
    merge_touching(s, timer, &mut out);
    out.timer
}
