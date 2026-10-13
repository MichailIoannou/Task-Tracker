//! Editing the Today timeline: resizing a block's edge (taking time from the blocks it grows into,
//! removing the ones it passes completely), swapping two blocks' places, moving a block, and placing
//! a task on the timeline (`place_task`). Seven commands: `resize_stretch`, `swap_stretches`,
//! `move_stretch`, `delete_stretch`, `place_task_at`, `resize_planned_end`, `set_stretch_range`.
//! Each runs its change through `edit` (`changes::apply`), so every changed
//! task and the timer are announced.
//! The pure functions on the store and the running timer (unit-tested) do not merge touching
//! stretches; `changes::normalise`, run by `apply` after them, does.
//!
//! Blocks (and the open block's derivation) live in `blocks.rs`. The open block's end cannot be
//! moved; its start can, which changes the timer's elapsed time.

use crate::blocks::{blocks, local_date, midnight, Block};
use crate::store::{
    fmt_time as fmt, now as stamp, parse_time as parse, Store, Stretch, Task, Time, FALLBACK_SECS,
};
use crate::timer::Timer;
use chrono::{DateTime, Duration, Local, NaiveDate};
use serde::Deserialize;

/// Every block keeps at least this long.
const MIN_MS: i64 = 60_000;
/// The clock grid an edge snaps to: the whole minute.
const STEP_MS: i64 = 60_000;

#[derive(Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Edge {
    Start,
    End,
}

/// A block, named by its task and the start of its stretch (RFC 3339).
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StretchRef {
    pub task_id: String,
    pub stretch_start: String,
}

/// What an edit changed: the tasks (as they are now) and whether the timer changed.
#[derive(Default, Debug)]
pub struct Outcome {
    pub updated: Vec<Task>,
    pub timer: bool,
    /// A timer was begun (a placed task reaching now), not just the timed task's stretches moved.
    pub started: bool,
    /// Log lines for the edit, one per user action (written by `record`).
    pub log: Vec<String>,
}

fn ms(t: Time) -> i64 {
    t.timestamp_millis()
}

/// The time `at` milliseconds since the epoch, in the offset of `like`.
fn from_ms(at: i64, like: Time) -> Time {
    like + Duration::milliseconds(at - ms(like))
}

/// Where something being dragged to `to` lands, among the allowed range `lo..=hi`: the nearest of
/// the whole minutes of the clock and the `special` stops (`(time, rank)`; a lower rank wins a
/// tie, the whole-minute stops have rank 1); on a tie of both, the later one. `lo` and `hi` should be
/// among the special stops. No stop lies strictly inside one of the `zones` (open intervals).
fn pick(to: i64, lo: i64, hi: i64, special: &[(i64, u8)], zones: &[(i64, i64)]) -> i64 {
    let hi = hi.max(lo);
    let c = to.clamp(lo, hi);
    let floor = c.div_euclid(STEP_MS) * STEP_MS;
    let mut all = vec![(floor, 1), (floor + STEP_MS, 1)];
    all.extend_from_slice(special);
    all.into_iter()
        .filter(|&(a, _)| a >= lo && a <= hi && !zones.iter().any(|&(z, y)| a > z && a < y))
        .min_by_key(|&(a, rank)| ((a - to).abs(), rank, -a))
        .map_or(c, |(a, _)| a)
}

/// Local midnight at the start of `day` (a day before `like` if it cannot be told).
fn day_start(day: NaiveDate, like: Time) -> Time {
    midnight(day).unwrap_or(like - Duration::days(1))
}

/// The end of `day`: the next local midnight (a day after `like` if it cannot be told).
fn day_end(day: NaiveDate, like: Time) -> Time {
    day.succ_opt()
        .map_or(like + Duration::days(1), |d| day_start(d, like))
}

/// The latest an edit may reach on `day`: now, or the day's end when that comes first (the blocks
/// of the next day are not in the day's blocks).
fn until(day: NaiveDate, now: Time) -> i64 {
    ms(now).min(ms(day_end(day, now)))
}

/// The block named by `task_id` and `start`. The open block's start is derived from the timer, so a start within
/// 3 seconds of it names it; saved stretches match to the millisecond (the frontend's precision).
fn find(blocks: &[Block], store: &Store, task_id: &str, start: Time) -> Result<usize, String> {
    blocks
        .iter()
        .position(|b| {
            store.tasks[b.task].id == task_id
                && (ms(b.start) == ms(start)
                    || (b.open && (b.start - start).num_milliseconds().abs() <= 3000))
        })
        .ok_or_else(|| "That block no longer exists".to_string())
}

/// The common opening of an edit of one block: the blocks of the day of the block of `task_id`
/// starting at `stretch_start`, its index among them, and that day.
fn locate(
    store: &Store,
    timer: &Option<Timer>,
    now: Time,
    block: &StretchRef,
) -> Result<(Vec<Block>, usize, NaiveDate), String> {
    let start = parse(&block.stretch_start).ok_or("Not a time: the stretch start")?;
    let day = local_date(start);
    let all = blocks(store, timer, now, day);
    let i = find(&all, store, &block.task_id, start)?;
    Ok((all, i, day))
}

fn set_start(store: &mut Store, timer: &mut Option<Timer>, b: &Block, to: Time, out: &mut Outcome) {
    match b.saved {
        Some(i) => {
            let st = &mut store.tasks[b.task].stretches[i];
            st.start = fmt(to);
            // Moved past its tracked end (a planned part is all that is left): no tracked time.
            if parse(&st.end).is_some_and(|e| e < to) {
                st.end = fmt(to);
            }
        }
        None => {
            // The open block with no saved stretch: its length is the timer's elapsed time.
            if let Some(t) = timer.as_mut() {
                let grown = (b.start - to).num_seconds();
                t.elapsed_secs = (t.elapsed_secs as i64 + grown).max(0) as u64;
                out.timer = true;
            }
        }
    }
}

fn set_end(store: &mut Store, b: &Block, to: Time) {
    if let Some(i) = b.saved {
        store.tasks[b.task].stretches[i].end = fmt(to);
    }
}

/// Cuts the saved stretch of `b` back to end at `to`: the tracked end and the planned end stop there.
fn clip_end(store: &mut Store, b: &Block, to: Time) {
    if let Some(i) = b.saved {
        let st = &mut store.tasks[b.task].stretches[i];
        if let Some(start) = parse(&st.start) {
            st.set_span(start, b.end.min(to), Some(b.plan_end.min(to)));
        }
    }
}

/// What clearing a span does to one block.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Cut {
    /// The block lies inside the span: it is consumed.
    Whole,
    /// The block straddles the span's end: it keeps the part from there on.
    Start,
    /// The block straddles the span's start: it keeps the part up to there.
    End,
}

impl Cut {
    /// The block `n` after the cut: a block cut at its start now starts at `start_at`, one cut at
    /// its end now ends at `end_at`; None when consumed.
    fn result(self, n: &Block, start_at: Time, end_at: Time) -> Option<(Time, Time)> {
        match self {
            Cut::Whole => None,
            Cut::Start => Some((start_at, n.end)),
            Cut::End => Some((n.start, end_at)),
        }
    }
}

/// How clearing the span `lo..hi` (ms) cuts the `blocks` after it (an end edge moving later;
/// oldest first, none overlapping): blocks inside it are consumed (never the open one), a block
/// straddling an edge is trimmed to it (cut at its start when it straddles both).
/// Stops after the open block. Returns the cut blocks, oldest first.
fn carve_after(blocks: &[Block], lo: i64, hi: i64) -> Vec<(&Block, Cut)> {
    let mut cuts = vec![];
    for n in blocks {
        let at_start = ms(n.start) < hi && hi < ms(n.plan_end);
        let at_end = ms(n.start) < lo && lo < ms(n.plan_end);
        if !n.open && ms(n.start) >= lo && ms(n.plan_end) <= hi {
            cuts.push((n, Cut::Whole));
        } else if at_end && !at_start {
            cuts.push((n, Cut::End));
        } else if at_start {
            cuts.push((n, Cut::Start));
        }
        if n.open {
            break;
        }
    }
    cuts
}

/// How clearing the time from `lo` (ms) up to a start edge moving earlier cuts the `blocks` before
/// that edge (oldest first, none overlapping): one reaching past `lo`, even by a few milliseconds,
/// keeps its start and ends at `lo` (`Cut::End`), one starting at or after `lo` is consumed. Never
/// `Cut::Start`: these blocks all lie before the edge. The open block is the last tracked one (a
/// fully planned block after it is refused before carving), so the loop stops there. Returns the
/// cut blocks, oldest first.
fn carve_before(blocks: &[Block], lo: i64) -> Vec<(&Block, Cut)> {
    let mut cuts = vec![];
    for n in blocks {
        if !n.open && ms(n.start) >= lo {
            cuts.push((n, Cut::Whole));
        } else if ms(n.start) < lo && lo < ms(n.plan_end) {
            cuts.push((n, Cut::End));
        }
        if n.open {
            break;
        }
    }
    cuts
}

/// Applies the `cuts` of `carve_after` / `carve_before` (see `Cut::result` for `start_at` and
/// `end_at`). Returns the saved stretches `(task, index)` of the consumed ones (drop them afterwards with
/// `remove_consumed`).
fn apply_cuts(
    store: &mut Store,
    timer: &mut Option<Timer>,
    cuts: Vec<(&Block, Cut)>,
    start_at: Time,
    end_at: Time,
    out: &mut Outcome,
) -> Vec<(usize, usize)> {
    let mut consumed = vec![];
    for (n, cut) in cuts {
        match (cut, cut.result(n, start_at, end_at)) {
            (_, None) => consumed.extend(n.saved.map(|si| (n.task, si))),
            (Cut::Start, Some((start, _))) => set_start(store, timer, n, start, out),
            (_, Some((_, end))) => clip_end(store, n, end),
        }
        if n.plan_end > n.end && cut != Cut::Whole {
            // A planned part changes without any tracked time moving: announce the task.
            touch(&mut store.tasks[n.task], out);
        }
    }
    consumed
}

/// Removes the saved stretches `(task, index)` collected by `apply_cuts`, last first.
fn remove_consumed(store: &mut Store, mut consumed: Vec<(usize, usize)>) {
    consumed.sort_unstable_by(|x, y| y.cmp(x));
    for (ti, si) in consumed {
        store.tasks[ti].stretches.remove(si);
    }
}

/// The log line of a neighbour cut by a resize that stole time up to `to`, if it has one.
fn note_cut(store: &Store, n: &Block, cut: Cut, to: Time) -> Option<String> {
    let title = &store.tasks[n.task].title;
    match cut.result(n, to, to) {
        None => Some(format!("\"{title}\" removed {}", span(n.start, n.end))),
        Some((start, end)) if cut == Cut::Start || n.saved.is_some() => {
            Some(format!("\"{title}\" now {}", span(start, end)))
        }
        Some(_) => None,
    }
}

/// Gives each task whose stretches changed the same change in `tracked_secs` (and, while it is
/// timed, in the timer's elapsed time, which keeps the open block where it is). Every task keeps
/// its plan (planned segments never change it); a task at rest whose tracked time grows past it
/// gets the tracked time as its plan (`Task::fit_duration`). A task whose planned parts alone
/// changed is announced, its duration unchanged. This is the change
/// of the edit itself: `changes::normalise` may then join touching stretches, which can move
/// `tracked_secs` by up to a second more (a closed gap of under `TOUCH_GAP_MS`).
fn settle(store: &mut Store, timer: &mut Option<Timer>, before: &[(i64, i64)], out: &mut Outcome) {
    for (i, t) in store.tasks.iter_mut().enumerate() {
        let d = t.stretch_secs() - before[i].0;
        if d == 0 {
            // Only planned time changed (a plan cut or taken): the plan stays, the task is announced.
            if t.plan_ahead_secs() != before[i].1 {
                touch(t, out);
            }
            continue;
        }
        let elapsed = timer
            .as_mut()
            .filter(|r| r.task_id == t.id)
            .map(|r| &mut r.elapsed_secs);
        if t.retime(d, elapsed) {
            out.timer = true;
        }
        t.tracked = true;
        touch(t, out);
    }
}

/// Runs `edit` on the store, timer and outcome, then `settle`s the change in every task's
/// stretches. A change with no tracked seconds still announces the task `announce`, if no task was.
fn settled(
    store: &mut Store,
    timer: &mut Option<Timer>,
    out: &mut Outcome,
    announce: Option<usize>,
    edit: impl FnOnce(&mut Store, &mut Option<Timer>, &mut Outcome) -> Result<(), String>,
) -> Result<(), String> {
    let before = sums(store);
    edit(store, timer, out)?;
    settle(store, timer, &before, out);
    if let Some(ti) = announce.filter(|_| out.updated.is_empty()) {
        touch(&mut store.tasks[ti], out);
    }
    Ok(())
}

/// Marks `t` as changed by the edit: its change time and a copy in the outcome (over an earlier
/// copy, so each task is announced once).
fn touch(t: &mut Task, out: &mut Outcome) {
    t.updated_at = stamp();
    match out.updated.iter_mut().find(|u| u.id == t.id) {
        Some(u) => *u = t.clone(),
        None => out.updated.push(t.clone()),
    }
}

/// Each task's tracked stretch sum and planned seconds, before an edit (for `settle`).
fn sums(store: &Store) -> Vec<(i64, i64)> {
    store
        .tasks
        .iter()
        .map(|t| (t.stretch_secs(), t.plan_ahead_secs()))
        .collect()
}

/// A time as local HH:MM.
fn hm(t: Time) -> String {
    t.with_timezone(&Local).format("%H:%M").to_string()
}

/// `a`–`b` as clock times, for the log.
fn span(a: Time, b: Time) -> String {
    format!("{}–{}", hm(a), hm(b))
}

/// The index of the task `task_id` in the store.
fn task_index(store: &Store, task_id: &str) -> Result<usize, String> {
    store
        .tasks
        .iter()
        .position(|t| t.id == task_id)
        .ok_or_else(|| "That task no longer exists".to_string())
}

/// The saved stretch of `b`, unless it is the open block (the running timer's).
fn saved_not_open(b: &Block) -> Option<usize> {
    b.saved.filter(|_| !b.open)
}

/// The log line for moving `edge` of `b` to `to`, given what happened to the neighbours (`"B"
/// removed 08:52–08:53`, `"C" now 09:10–09:30`). None when nothing changed.
fn describe(store: &Store, b: &Block, edge: Edge, to: Time, others: &[String]) -> Option<String> {
    let old = (b.start, b.end);
    let new = match edge {
        Edge::Start => (to, b.end),
        Edge::End => (b.start, to),
    };
    if old == new && others.is_empty() {
        return None;
    }
    let title = &store.tasks[b.task].title;
    let mut line = if b.open && edge == Edge::Start {
        format!(
            "moved the start of \"{title}\" from {} to {}",
            hm(b.start),
            hm(to)
        )
    } else {
        format!(
            "resized \"{title}\": {} → {}",
            span(old.0, old.1),
            span(new.0, new.1)
        )
    };
    if !others.is_empty() {
        line.push_str(&format!(" ({})", others.join("; ")));
    }
    Some(line)
}

/// What an edge may do: its range `lo..=hi`, the stops in it (with tie ranks) and the zones (open
/// intervals) no stop may lie in.
struct EdgeStops {
    lo: i64,
    hi: i64,
    stops: Vec<(i64, u8)>,
    zones: Vec<(i64, i64)>,
}

impl EdgeStops {
    fn new(lo: i64, hi: i64, stops: Vec<(i64, u8)>, zones: Vec<(i64, i64)>) -> EdgeStops {
        let mut hi = hi;
        // A limit inside a zone (a block crossing the day's end) moves to the zone's edge.
        if let Some(&(z, _)) = zones.iter().find(|&&(z, y)| hi > z && hi < y) {
            hi = z;
        }
        let hi = hi.max(lo);
        let mut all = vec![(lo, 2), (hi, 2)];
        all.extend(stops);
        EdgeStops {
            lo,
            hi,
            stops: all,
            zones,
        }
    }

    /// Where an edge dragged to `want` (ms) lands (`pick`).
    fn pick(&self, want: i64) -> i64 {
        pick(want, self.lo, self.hi, &self.stops, &self.zones)
    }
}

/// The stops and zone for a block an edge may pass, from its `near` edge (the one the edge meets
/// first) to its `far` one: both edges, and the minute before the far edge when that lies inside
/// the block (a partly eaten block keeps one), but no stop in that last minute.
fn eaten(near: i64, far: i64, stops: &mut Vec<(i64, u8)>, zones: &mut Vec<(i64, i64)>) {
    let (lo, hi) = (near.min(far), near.max(far));
    stops.push((near, 0));
    stops.push((far, 0));
    let keep = if far > near { far - MIN_MS } else { far + MIN_MS };
    if keep > lo && keep < hi {
        stops.push((keep, 2));
    }
    let k = keep.clamp(lo, hi);
    zones.push((far.min(k), far.max(k)));
}

/// The stops for `edge` of `all[i]` (None for the end of the running block). With `steal` the
/// blocks beyond the edge can be passed: every block's near and far edge is a stop, and so is the
/// minute before its far edge (a partly eaten block keeps one), but no stop lies in that last
/// minute. The running block is never passed: it keeps a minute of its open session. Without
/// `steal` the adjacent block's facing edge is the last stop.
fn edge_stops(
    all: &[Block],
    i: usize,
    edge: Edge,
    now: Time,
    day: NaiveDate,
    steal: bool,
) -> Option<EdgeStops> {
    let b = &all[i];
    let mut stops = vec![];
    let mut zones = vec![];
    match edge {
        Edge::End => {
            if b.open {
                return None;
            }
            let lo = ms(b.start) + MIN_MS;
            let mut hi = until(day, now);
            let beyond = &all[i + 1..];
            if steal {
                for n in beyond {
                    stops.push((ms(n.start), 0));
                    if n.open {
                        hi = hi.min(ms(n.start).max(ms(n.solid_end) - MIN_MS));
                        break;
                    }
                    eaten(ms(n.start), ms(n.plan_end), &mut stops, &mut zones);
                }
            } else if let Some(n) = beyond.first() {
                hi = hi.min(ms(n.start));
                stops.push((ms(n.start), 0));
            }
            Some(EdgeStops::new(lo, hi, stops, zones))
        }
        Edge::Start => {
            let mut lo = ms(day_start(day, b.start));
            let hi = ms(b.start).max(ms(b.solid_end) - MIN_MS);
            let before = &all[..i];
            if steal {
                for p in before.iter().rev() {
                    eaten(ms(p.plan_end), ms(p.start), &mut stops, &mut zones);
                }
            } else if let Some(p) = before.last() {
                lo = lo.max(ms(p.plan_end));
                stops.push((ms(p.plan_end), 0));
            }
            Some(EdgeStops::new(lo, hi, stops, zones))
        }
    }
}

/// Moves one edge of a block to `to` (see the module docs and PROJECT.md for the rules); a growing
/// edge consumes the blocks it passes. With `steal` false the adjacent block's facing edge (the
/// running block's too) is the last stop and nothing is taken from it.
pub fn resize(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    block: &StretchRef,
    edge: Edge,
    to: &str,
    steal: bool,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let (all, i, day) = locate(store, timer, now, block)?;
    let to = parse(to).ok_or("Not a time: the new edge")?;
    if to > now {
        return Err("An edge cannot be moved into the future".into());
    }
    let want = ms(to);
    let b = all[i].clone();
    if !b.open && b.end <= b.start {
        return Err("A planned block has no tracked edges: set its tracked range instead".into());
    }
    let mut out = Outcome::default();
    let p = edge_stops(&all, i, edge, now, day, steal)
        .ok_or("The end of the running block is now and cannot be moved")?;
    if edge == Edge::End && p.lo > ms(now) {
        return Err("An edge cannot be moved into the future".into());
    }
    let to = from_ms(p.pick(want), now);
    let at = ms(to);
    let cuts = match edge {
        Edge::End if steal && at > ms(b.end) => carve_after(&all[i + 1..], ms(b.end), at),
        Edge::Start if steal && at < ms(b.start) => {
            let mut cuts = carve_before(&all[..i], at);
            // Nearest the edge first, the order of the log line (`carve_before` goes oldest first).
            cuts.reverse();
            cuts
        }
        _ => vec![],
    };
    let others: Vec<String> = cuts
        .iter()
        .filter_map(|&(n, cut)| note_cut(store, n, cut, to))
        .collect();
    settled(store, timer, &mut out, None, |store, timer, out| {
        // The saved stretches of consumed blocks, removed once the edits are done.
        let consumed = apply_cuts(store, timer, cuts, to, to, out);
        match edge {
            Edge::End => set_end(store, &b, to),
            Edge::Start => set_start(store, timer, &b, to, out),
        }
        out.log.extend(describe(store, &b, edge, to, &others));
        remove_consumed(store, consumed);
        Ok(())
    })?;
    Ok(out)
}

/// Switches the places of two blocks: the blocks from the earlier to the later one are laid out
/// again from the earlier one's start with the two exchanged, each keeping its length and the
/// gaps keeping their order. Not allowed for the open (running) block.
pub fn swap(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    a: &StretchRef,
    b: &StretchRef,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let sa = parse(&a.stretch_start).ok_or("Not a time: the stretch start")?;
    let sb = parse(&b.stretch_start).ok_or("Not a time: the stretch start")?;
    let all = blocks(store, timer, now, local_date(sa));
    let (ia, ib) = (
        find(&all, store, &a.task_id, sa)?,
        find(&all, store, &b.task_id, sb)?,
    );
    let (i, j) = (ia.min(ib), ia.max(ib));
    if i == j {
        return Ok(Outcome::default());
    }
    let seg = &all[i..=j];
    if seg.iter().any(|b| b.open) {
        return Err("The running block cannot be moved".into());
    }
    let n = seg.len();
    let gaps: Vec<Duration> = seg
        .windows(2)
        .map(|w| (w[1].start - w[0].plan_end).max(Duration::zero()))
        .collect();
    let mut order: Vec<usize> = (0..n).collect();
    order.swap(0, n - 1);
    // Where each block goes: (block, start, end).
    let mut cursor = seg[0].start;
    let mut placed = vec![];
    for (p, &k) in order.iter().enumerate() {
        let end = cursor + (seg[k].plan_end - seg[k].start);
        placed.push((k, cursor, end));
        cursor = end + gaps.get(p).copied().unwrap_or_else(Duration::zero);
    }
    // Every block lands where it was: nothing to write, log or mark.
    if placed
        .iter()
        .all(|&(k, start, end)| start == seg[k].start && end == seg[k].plan_end)
    {
        return Ok(Outcome::default());
    }
    // Tracked time cannot move into the future.
    if placed
        .iter()
        .any(|&(k, start, _)| start + (seg[k].end - seg[k].start) > now)
    {
        return Err("Tracked time cannot be moved into the future".into());
    }
    let mut touched = vec![];
    for (k, start, end) in placed {
        let blk = &seg[k];
        if let Some(si) = blk.saved {
            let s = &mut store.tasks[blk.task].stretches[si];
            s.set_span(start, start + (blk.end - blk.start), Some(end));
        }
        if !touched.contains(&blk.task) {
            touched.push(blk.task);
        }
    }
    let mut out = Outcome::default();
    for ti in touched {
        let t = &mut store.tasks[ti];
        t.sort_stretches();
        touch(t, &mut out);
    }
    out.log.push(format!(
        "swapped \"{}\" and \"{}\" on the timeline",
        store.tasks[all[ia].task].title, store.tasks[all[ib].task].title
    ));
    Ok(out)
}

/// Moves a block in time, keeping its length, inside the free space between its neighbours (and
/// not past now, the day's midnight or before midnight). The new start is the nearest of: the whole
/// minutes of the clock, touching the previous block's end, and the end touching the next block's
/// start (or now, or the day's midnight); touching wins a tie. Never steals, overlaps or jumps over
/// a block; `tracked_secs` stays.
/// Not allowed for the open (running) block.
pub fn move_block(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    block: &StretchRef,
    to_start: &str,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let (all, i, day) = locate(store, timer, now, block)?;
    let want = ms(parse(to_start).ok_or("Not a time: the new start")?);
    let b = &all[i];
    // Only the open block has no saved stretch (`blocks`).
    let Some(si) = saved_not_open(b) else {
        return Err("The running block cannot be moved".into());
    };
    // The whole planned range moves; its tracked part may not reach into the future.
    let len = ms(b.plan_end) - ms(b.start);
    let tracked = ms(b.end) - ms(b.start);
    let prev = i.checked_sub(1).map(|k| &all[k]);
    let lo = prev.map_or_else(|| ms(day_start(day, b.start)), |p| ms(p.plan_end));
    let limit = all
        .get(i + 1)
        .map_or_else(|| ms(day_end(day, now)), |n| ms(n.start));
    let latest = (limit - len).min(ms(now) - tracked).max(lo);
    let at = pick(
        want,
        lo,
        latest,
        &[(lo, u8::from(prev.is_none())), (latest, 0)],
        &[],
    );
    let mut out = Outcome::default();
    if at == ms(b.start) {
        return Ok(out);
    }
    let (from, to) = (from_ms(at, b.start), from_ms(at + tracked, b.start));
    let t = &mut store.tasks[b.task];
    t.stretches[si].set_span(from, to, Some(from_ms(at + len, b.start)));
    t.sort_stretches();
    touch(t, &mut out);
    out.log.push(format!(
        "moved \"{}\" on the timeline: {} → {}",
        t.title,
        span(b.start, b.end),
        span(from, to)
    ));
    Ok(out)
}

/// Deletes one block: its saved stretch goes, and the task stays (with the rest of its stretches);
/// its tracked time shrinks by the stretch. Not allowed for the open (running) block.
pub fn delete_block(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    block: &StretchRef,
) -> Result<Outcome, String> {
    let (all, i, _) = locate(store, timer, now.fixed_offset(), block)?;
    let b = &all[i];
    let Some(si) = saved_not_open(b) else {
        return Err("The running block cannot be deleted".into());
    };
    let mut out = Outcome::default();
    out.log.push(format!(
        "deleted \"{}\" {} from the timeline",
        store.tasks[b.task].title,
        span(b.start, b.end)
    ));
    settled(store, timer, &mut out, None, |store, _, _| {
        store.tasks[b.task].stretches.remove(si);
        Ok(())
    })?;
    Ok(out)
}

/// Moves the planned end of a block (the right edge of a segment: only the planned segment changes,
/// never tracked time nor the task's plan). The end snaps like any edge (the whole minute, the next block's start) but may lie in the
/// future; it stays inside the block's day, never reaches into the next block (nothing is stolen)
/// and never lies before the tracked end (the plan then goes: `plan_end` is None). A fully planned
/// block keeps at least a minute. The running block needs a saved stretch to hold a plan: before its
/// first stop it has none and is refused.
pub fn resize_planned(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    block: &StretchRef,
    to: &str,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let (all, i, day) = locate(store, timer, now, block)?;
    let want = ms(parse(to).ok_or("Not a time: the new planned end")?);
    let b = &all[i];
    let Some(si) = b.saved else {
        return Err("The running block has nothing saved to plan after yet".into());
    };
    let lo = if b.end > b.start {
        ms(b.end)
    } else {
        ms(b.start) + MIN_MS
    };
    let (hi, stops) = match all.get(i + 1) {
        Some(n) => (ms(n.start), vec![(ms(n.start), 0)]),
        None => (ms(day_end(day, b.start)), vec![]),
    };
    if lo > hi {
        return Err("There is no room there".into());
    }
    let at = EdgeStops::new(lo, hi, stops, vec![]).pick(want);
    let plan = (at > ms(b.end)).then(|| from_ms(at, b.start));
    let mut out = Outcome::default();
    let t = &mut store.tasks[b.task];
    if t.stretches[si].planned_end().map(ms) == Some(plan.map_or(ms(b.end), ms)) {
        return Ok(out);
    }
    out.log.push(format!(
        "planned \"{}\" until {} (was {})",
        t.title,
        hm(from_ms(at, b.start)),
        hm(b.plan_end)
    ));
    // A planned segment is not the plan: the duration stays (`settle` announces the task).
    settled(store, timer, &mut out, Some(b.task), |store, _, _| {
        store.tasks[b.task].stretches[si].set_plan(plan);
        Ok(())
    })?;
    Ok(out)
}

/// Sets the tracked range of a block (the UI gives a fully planned one tracked time): `start..end` replaces the
/// tracked part, the planned end stays (a tracked end past it is the planned end too). No snapping,
/// no stealing: the range must fit between the neighbours' occupied ranges, begin on the block's
/// day, end by now, and be at least a minute long (or empty, for a block that is planned beyond it).
/// Tracked time follows the stretch sum. Not allowed for the running block.
pub fn set_tracked_range(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    block: &StretchRef,
    new_start: &str,
    new_end: &str,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let (all, i, day) = locate(store, timer, now, block)?;
    let ns = parse(new_start).ok_or("Not a time: the new start")?;
    let ne = parse(new_end).ok_or("Not a time: the new end")?;
    let b = &all[i];
    let Some(si) = saved_not_open(b) else {
        return Err("The running block cannot be edited".into());
    };
    if local_date(ns) != day || ne < ns {
        return Err("The tracked range must start on the block's day and end after its start".into());
    }
    if ne > now {
        return Err("Tracked time cannot be in the future".into());
    }
    let planned = b.plan_end > b.end && b.plan_end > ne;
    let len = (ne - ns).num_milliseconds();
    if len == 0 && !planned || len > 0 && len < MIN_MS {
        return Err("A tracked range is at least a minute".into());
    }
    let occupied = if planned { b.plan_end } else { ne };
    // Only a new overlap is refused: a neighbour already reaching into the block (a plan kept past
    // a switch, the running block's derived start a few milliseconds before this block's end) is
    // left as it is, so editing the other edge still works. Compared to the millisecond, the
    // frontend's precision (saved stamps may carry nanoseconds).
    let lo = (i > 0).then(|| ms(all[i - 1].plan_end.min(b.start)));
    let hi = all.get(i + 1).map(|n| ms(n.start.max(b.plan_end)));
    if lo.is_some_and(|lo| ms(ns) < lo) || hi.is_some_and(|hi| ms(occupied) > hi) {
        return Err("That range overlaps another block".into());
    }
    let mut out = Outcome::default();
    // A change with no tracked seconds (an empty range moved) is still a change: announced.
    settled(store, timer, &mut out, Some(b.task), |store, _, out| {
        let t = &mut store.tasks[b.task];
        t.stretches[si].set_span(ns, ne, planned.then_some(b.plan_end));
        t.sort_stretches();
        out.log.push(format!(
            "set the tracked time of \"{}\": {} → {}",
            t.title,
            span(b.start, b.end),
            span(ns, ne)
        ));
        Ok(())
    })?;
    Ok(out)
}

mod commands;
pub use commands::*;
mod place;
pub use place::place_task;

#[cfg(test)]
mod cases;
#[cfg(test)]
mod tests;
