use super::*;
use crate::blocks::{all_blocks, midnight};
use crate::changes::{normalise, Changes};
use crate::store::{NewTask, Stretch, TaskStatus};
use crate::timer::round_quarter_secs;
use chrono::TimeZone;

/// What the timeline draws for `day`: every block touching it, cut to the day, by start.
/// `src/lib/timeline.ts` (`buildBlocks`) does this for the screen and must give the same result
/// (the shared cases check it); only the part on the day a block starts can be edited, because an
/// edit names its stretch by the stretch's real start. A part cut at the start is `continued`.
pub(super) fn on_day(store: &Store, timer: &Option<Timer>, now: Time, day: NaiveDate) -> Vec<(Block, bool)> {
    let from = midnight(day).unwrap();
    let to = midnight(day.succ_opt().unwrap()).unwrap();
    let mut out: Vec<(Block, bool)> = all_blocks(store, timer, now)
        .into_iter()
        .filter_map(|b| {
            let (start, end) = (b.start.max(from), b.end.min(to));
            (end > start).then(|| {
                let solid_end = b.solid_end.min(to);
                (
                    Block {
                        start,
                        end,
                        solid_end,
                        plan_end: b.plan_end.min(to),
                        ..b.clone()
                    },
                    b.start < from,
                )
            })
        })
        .collect();
    out.sort_by_key(|(b, _)| (b.start, b.end));
    out
}

fn at(h: u32, m: u32) -> DateTime<Local> {
    Local.with_ymd_and_hms(2026, 3, 10, h, m, 0).unwrap()
}

fn iso(h: u32, m: u32) -> String {
    at(h, m).to_rfc3339()
}

/// A task with stretches `(from_h, from_m, to_h, to_m)`; its exact time is their sum.
pub(super) fn task(s: &mut Store, title: &str, spans: &[(u32, u32, u32, u32)]) -> String {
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
        .map(|&(a, b, c, d)| Stretch::tracked(iso(a, b), iso(c, d)))
        .collect();
    task.tracked_secs = task.stretch_secs() as u64;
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
    let r = normalised_edit(s, timer, |s, t| {
        resize(
            s,
            t,
            at(now.0, now.1),
            &sref(id, &iso(from.0, from.1)),
            edge,
            &iso(to.0, to.1),
            true,
        )
    });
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
    let r = normalised_edit(&mut s, &mut None, |s, t| {
        resize(
            s,
            t,
            at(12, 0),
            &sref(&a, &iso(9, 0)),
            Edge::Start,
            &at(8, 40).with_timezone(&Local).to_rfc3339(),
            true,
        )
    });
    r.unwrap();
    is(&s, &a, 0, (8, 40), (9, 15));
    assert_eq!(get(&s, &a).tracked_secs, 2100);
}

#[test]
fn a_task_cut_by_its_own_stretch_is_announced_once() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30), (10, 0, 10, 15)]);
    s.tasks[0].stretches[1].plan_end = Some(iso(10, 45));
    let out = run(&mut s, &a, (9, 0), Edge::End, (10, 5)).unwrap();
    // The two stretches now touch and are joined, the plan kept.
    is(&s, &a, 0, (9, 0), (10, 15));
    assert_eq!(get(&s, &a).stretches.len(), 1);
    assert_eq!(get(&s, &a).stretches[0].plan_end, Some(iso(10, 45)));
    assert_eq!(out.updated.len(), 1);
    assert_eq!(out.updated[0].stretches, get(&s, &a).stretches);
}

#[test]
fn the_edge_snaps_to_the_nearest_stop() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30)]);
    let to = (at(9, 40) + Duration::seconds(20)).to_rfc3339();
    normalised_edit(&mut s, &mut None, |s, t| {
        resize(s, t, at(12, 0), &sref(&a, &iso(9, 0)), Edge::End, &to, true)
    })
    .unwrap();
    is(&s, &a, 0, (9, 0), (9, 40));
    let to = (at(9, 50) - Duration::seconds(20)).to_rfc3339();
    normalised_edit(&mut s, &mut None, |s, t| {
        resize(s, t, at(12, 0), &sref(&a, &iso(9, 0)), Edge::End, &to, true)
    })
    .unwrap();
    is(&s, &a, 0, (9, 0), (9, 50));
    // A whole minute is a stop: nothing coarser.
    run(&mut s, &a, (9, 0), Edge::End, (9, 44)).unwrap();
    is(&s, &a, 0, (9, 0), (9, 44));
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
    // The plan stays (B lost tracked time: the rest is planned time off the timeline).
    assert_eq!(get(&s, &b).duration, 0.5);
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
    normalised_edit(&mut s, &mut None, |s, t| {
        resize(s, t, at(12, 0), &sref(&a, &iso(9, 0)), Edge::End, &to, true)
    })
    .unwrap();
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
    assert_eq!(get(&s, &b).duration, 0.25);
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
    s.tasks[1].stretches = vec![Stretch::tracked(
        iso(9, 30),
        (at(9, 30) + Duration::seconds(20)).to_rfc3339(),
    )];
    s.tasks[1].tracked_secs = 20;
    let c = task(&mut s, "C", &[(9, 40, 10, 0)]);
    let to = (at(9, 30) + Duration::seconds(22)).to_rfc3339();
    normalised_edit(&mut s, &mut None, |s, t| {
        resize(s, t, at(12, 0), &sref(&a, &iso(9, 0)), Edge::End, &to, true)
    })
    .unwrap();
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
    assert_eq!(get(&s, &a).duration, 4200.0 / 3600.0);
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
    let out = normalised_edit(&mut s, &mut None, |s, t| {
        swap(s, t, at(12, 0), &r(&a, 9, 0), &r(&b, 9, 30))
    })
    .unwrap();
    s.assert_stretches_disjoint();
    is(&s, &b, 0, (9, 0), (9, 45));
    is(&s, &a, 0, (9, 45), (10, 15));
    assert_eq!(get(&s, &a).tracked_secs, 1800);
    assert_eq!(get(&s, &b).tracked_secs, 2700);
    assert_eq!(out.updated.len(), 2);
    // The other way round gives the same.
    normalised_edit(&mut s, &mut None, |s, t| {
        swap(s, t, at(12, 0), &r(&a, 9, 45), &r(&b, 9, 0))
    })
    .unwrap();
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
    normalised_edit(&mut s, &mut None, |s, t| {
        swap(s, t, at(12, 0), &r(&a, 9, 0), &r(&b, 10, 0))
    })
    .unwrap();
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
    let res = normalised_edit(&mut s, &mut timer, |s, t| {
        swap(s, t, at(10, 0), &refs(&a, 9, 0), &refs(&r, 9, 30))
    });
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
    let out = normalised_edit(&mut s, &mut None, |s, t| {
        swap(s, t, at(12, 0), &r(&a, 9, 0), &r(&b, 9, 30))
    })
    .unwrap();
    assert_eq!(out.log, vec!["swapped \"A\" and \"B\" on the timeline"]);
    // Swapping a block with itself changes nothing and logs nothing.
    let out = normalised_edit(&mut s, &mut None, |s, t| {
        swap(s, t, at(12, 0), &r(&a, 9, 45), &r(&a, 9, 45))
    })
    .unwrap();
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
    let out = normalised_edit(&mut s, &mut None, |s, t| swap(s, t, at(12, 0), &r(&a), &r(&b))).unwrap();
    assert!(out.log.is_empty());
    assert!(out.updated.is_empty());
}

#[test]
fn placing_a_task_follows_the_stretch_sum_and_may_start_its_timer() {
    let mut s = Store::default();
    let p = task(&mut s, "P", &[(8, 0, 8, 12)]);
    s.tasks[0].duration = 0.5;
    // 12 of 30 minutes tracked: 18 left, and now is 10:10, so the stretch stops there and runs.
    let mut timer = None;
    let out = normalised_edit(&mut s, &mut timer, |s, t| {
        place_task(s, t, at(10, 10), &p, &iso(10, 0))
    })
    .unwrap();
    is(&s, &p, 1, (10, 0), (10, 10));
    assert_eq!(get(&s, &p).tracked_secs, 22 * 60);
    assert!(out.timer && out.started);
    let t = timer.unwrap();
    assert_eq!(
        (t.task_id, t.elapsed_secs, t.planned_secs),
        (p.clone(), 22 * 60, 1800 + 900)
    );
    // Not running when it stops before now.
    let mut s = Store::default();
    let p = task(&mut s, "P", &[(8, 0, 8, 12)]);
    s.tasks[0].duration = 0.5;
    let mut timer = None;
    let out = normalised_edit(&mut s, &mut timer, |s, t| {
        place_task(s, t, at(12, 0), &p, &iso(10, 0))
    })
    .unwrap();
    is(&s, &p, 1, (10, 0), (10, 18));
    assert_eq!(get(&s, &p).tracked_secs, 30 * 60);
    assert!(timer.is_none() && !out.started);
}

#[test]
fn placing_that_only_moves_the_timed_tasks_stretches_starts_no_timer() {
    // The running task P is dropped onto the break just before its open block: the break joins it
    // (`out.timer`), no timer begins.
    let mut s = Store::default();
    let b = task(&mut s, "B", &[(9, 30, 10, 0)]);
    let tag = s.ensure_break_tag();
    s.tasks[0].tag_ids.push(tag);
    s.tasks[0].tracked_secs = 1800;
    let p = task(&mut s, "P", &[]);
    s.tasks[1].duration = 2.0;
    let mut timer = Some(Timer::new(p.clone(), 7200, 3600)); // open from 10:00 at 11:00
    let out = normalised_edit(&mut s, &mut timer, |s, t| {
        place_task(s, t, at(11, 0), &p, &iso(9, 40))
    })
    .unwrap();
    assert!(get(&s, &b).stretches.is_empty());
    assert!(out.timer && !out.started);
    assert_eq!(timer.unwrap().task_id, p);
}

fn mv(
    s: &mut Store,
    timer: &mut Option<Timer>,
    id: &str,
    from: (u32, u32),
    to: (u32, u32),
) -> Result<Outcome, String> {
    let r = normalised_edit(s, timer, |s, t| {
        move_block(s, t, at(12, 0), &sref(id, &iso(from.0, from.1)), &iso(to.0, to.1))
    });
    s.assert_stretches_disjoint();
    r
}

#[test]
fn moving_keeps_the_length_and_the_tracked_time() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 15, 10, 0)]);
    let out = mv(&mut s, &mut None, &a, (9, 15), (9, 30)).unwrap();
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
    let res = normalised_edit(&mut s, &mut timer, |s, t| {
        move_block(s, t, at(10, 0), &sref(&r, &iso(9, 30)), &iso(9, 0))
    });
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
    assert_eq!(get(&s, &a).stretch_secs(), 5400);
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
    normalised_edit(&mut s, &mut None, |s, t| {
        move_block(s, t, at(12, 0), &sref(&a, &iso(10, 0)), &to)
    })
    .unwrap();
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

/// Runs the merge alone; true when the timer moved.
fn merge_check(s: &mut Store, timer: &mut Option<Timer>) -> bool {
    normalised_edit(s, timer, |_, _| Ok(Outcome::default()))
        .unwrap()
        .timer
}

pub(super) fn sref(task_id: &str, stretch_start: &str) -> StretchRef {
    StretchRef {
        task_id: task_id.to_string(),
        stretch_start: stretch_start.to_string(),
    }
}

/// Runs an edit and then the merge the way `apply` does (`changes::normalise`: the pure edits
/// leave merging to it), so the tests and the shared cases see the merged result.
pub(super) fn normalised_edit(
    s: &mut Store,
    timer: &mut Option<Timer>,
    f: impl FnOnce(&mut Store, &mut Option<Timer>) -> Result<Outcome, String>,
) -> Result<Outcome, String> {
    let mut out = f(s, timer)?;
    let mut changes = Changes {
        updated: std::mem::take(&mut out.updated),
        timer: out.timer,
        ..Changes::default()
    };
    normalise(s, timer, &mut changes);
    out.updated = changes.updated;
    out.timer = changes.timer;
    Ok(out)
}

#[test]
fn a_task_with_no_time_left_steals_from_another_and_the_totals_follow() {
    let mut s = Store::default();
    let p = task(&mut s, "P", &[(8, 0, 8, 30)]);
    let a = task(&mut s, "A", &[(9, 0, 10, 0)]);
    s.tasks[0].duration = 0.5;
    let mut timer = None;
    normalised_edit(&mut s, &mut timer, |s, t| {
        place_task(s, t, at(12, 0), &p, &iso(9, 20))
    })
    .unwrap();
    assert_eq!(get(&s, &a).stretches.len(), 2);
    assert_eq!(get(&s, &a).tracked_secs, 45 * 60);
    assert_eq!(get(&s, &p).tracked_secs, 45 * 60);
}

#[test]
fn deleting_a_block_keeps_the_task_and_its_other_blocks() {
    let mut s = Store::default();
    let a = task(&mut s, "A", &[(9, 0, 9, 30), (10, 0, 10, 30)]);
    let out = delete_block(&mut s, &mut None, at(12, 0), &sref(&a, &iso(9, 0))).unwrap();
    assert_eq!(get(&s, &a).stretches.len(), 1);
    is(&s, &a, 0, (10, 0), (10, 30));
    assert_eq!(get(&s, &a).tracked_secs, 1800);
    assert_eq!(out.updated.len(), 1);
    // The only block: the task stays, with nothing tracked.
    delete_block(&mut s, &mut None, at(12, 0), &sref(&a, &iso(10, 0))).unwrap();
    assert!(get(&s, &a).stretches.is_empty());
    assert_eq!(get(&s, &a).tracked_secs, 0);
}

#[test]
fn an_older_file_without_plan_end_loads_and_saves_unchanged() {
    let old = r#"{"start":"2026-03-10T09:00:00+00:00","end":"2026-03-10T09:30:00+00:00"}"#;
    let st: Stretch = serde_json::from_str(old).unwrap();
    assert_eq!(st.plan_end, None);
    assert_eq!(serde_json::to_string(&st).unwrap(), old);
}
