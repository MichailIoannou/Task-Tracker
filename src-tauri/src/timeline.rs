//! Editing the Today timeline: resizing a block's edge (taking time from the blocks it grows into,
//! removing the ones it passes completely), moving a block, and placing
//! a task on the timeline (`place_task`). The commands are in `timeline/commands.rs`.
//! Each runs its change through `edit` (`changes::apply`), so every changed
//! task and the timer are announced.
//! The pure functions on the store and the running timer (unit-tested) do not merge touching
//! stretches; `changes::normalise`, run by `apply` after them, does.
//!
//! Blocks (and the open block's derivation) live in `blocks.rs`. The open block's end cannot be
//! moved; its start can, which changes the timer's elapsed time.
//!
//! This file is the reference of the rules; `src/lib/timelineRules.ts` is its twin for the drag
//! preview and the e2e fake backend, kept by hand: the same sections in the same order, the same
//! helpers under the same names in camelCase (`edge_stops` and `edgeStops`, `carve_after` and
//! `carveAfter`), and doc comments there that point here, where the rule text is. A rule changed
//! here is changed there in the same step, with a case in `timeline/cases.json`, which both run.
//! What differs between the two sides is listed once, in PROJECT.md ("Rules shared between Rust
//! and TypeScript", "The two files are laid out as twins"), including `resize_planned`.

use crate::blocks::{blocks, local_date, midnight, Block};
use crate::store::{
    fmt_time as fmt, now as stamp, parse_time as parse, Store, Stretch, Task, Time, FALLBACK_SECS,
};
use crate::timer::Timer;
use chrono::{DateTime, Duration, Local, NaiveDate};
use serde::Deserialize;

// ---- Constants and types ------------------------------------------------------------------------

/// Every block keeps at least this long.
const MIN_MS: i64 = 60_000;
/// The clock grid an edge snaps to: the whole minute.
const STEP_MS: i64 = 60_000;
/// The open block's start is derived from the timer: a start this close still names it.
const RUNNING_SLACK_MS: i64 = 3000;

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
    /// Tasks the edit made (`add_break`), announced as created.
    pub created: Vec<Task>,
    pub timer: bool,
    /// A timer was begun (a placed task reaching now), not just the timed task's stretches moved.
    pub started: bool,
    /// Log lines for the edit, one per user action (written by `record`).
    pub log: Vec<String>,
}

// ---- Times, days and the nearest stop -----------------------------------------------------------

fn ms(t: Time) -> i64 {
    t.timestamp_millis()
}

/// The time `at` milliseconds since the epoch, in the offset of `like`.
fn from_ms(at: i64, like: Time) -> Time {
    like + Duration::milliseconds(at - ms(like))
}

/// The time written in `s`; a refusal names it as `what` ("Not a time: the new edge").
fn time_of(s: &str, what: &str) -> Result<Time, String> {
    parse(s).ok_or_else(|| format!("Not a time: {what}"))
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

// ---- Finding the block --------------------------------------------------------------------------

/// The block named by `task_id` and `start`. The open block's start is derived from the timer, so a start within
/// 3 seconds of it names it; saved stretches match to the millisecond (the frontend's precision).
fn find(blocks: &[Block], store: &Store, task_id: &str, start: Time) -> Result<usize, String> {
    blocks
        .iter()
        .position(|b| {
            store.tasks[b.task].id == task_id
                && (ms(b.start) == ms(start)
                    || (b.open && (b.start - start).num_milliseconds().abs() <= RUNNING_SLACK_MS))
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
    let start = time_of(&block.stretch_start, "the stretch start")?;
    let day = local_date(start);
    let all = blocks(store, timer, now, day);
    let i = find(&all, store, &block.task_id, start)?;
    Ok((all, i, day))
}

/// The block of `task_id` that began on an earlier day and crosses the local midnight `stretch_start`
/// names: the timeline draws it on that later day too, starting at midnight. Returns every block and
/// its index among them.
fn locate_continued(
    store: &Store,
    timer: &Option<Timer>,
    now: Time,
    block: &StretchRef,
) -> Option<(Vec<Block>, usize)> {
    let at = parse(&block.stretch_start)?;
    if midnight(local_date(at)).map(ms) != Some(ms(at)) {
        return None;
    }
    let all = crate::blocks::all_blocks(store, timer, now);
    let i = all.iter().position(|b| {
        store.tasks[b.task].id == block.task_id && b.start < at && at < b.plan_end.max(b.end)
    })?;
    Some((all, i))
}

// ---- Carving: what a cleared span does to the blocks in it --------------------------------------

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
/// Stops after the open block. Returns the cut blocks, oldest first. A planned part is occupied
/// too: a block planned into the span is cut (or consumed) like a tracked one.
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
/// that edge (oldest first, none overlapping): one reaching past `lo` keeps its start and ends at `lo`
/// (`Cut::End`), one starting at or after `lo` is consumed. It is `carve_after` with no far edge, so
/// never `Cut::Start`. The loop stops at the open block, the last tracked one (a fully planned block
/// after it is refused before carving).
fn carve_before(blocks: &[Block], lo: i64) -> Vec<(&Block, Cut)> {
    carve_after(blocks, lo, i64::MAX)
}

// ---- Writing an edit ----------------------------------------------------------------------------
// Rust writes the store, the timer, the sums and the log here; the TS twin returns `StretchChange[]`
// and joins touching blocks (`joinTouching`, TS only). The TS section "Blocks and changes" and its
// last section "The plan after an edit" (`settle` runs `fit_duration` here) have no Rust section.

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
                crate::store::shift_secs(&mut t.elapsed_secs, grown);
                // Decided again here, once, from the new start (`blocks::continues`).
                t.continues = store.tasks[b.task].continued_by(to).is_some();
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

/// The log line of a neighbour cut by a resize (`start_at`, `end_at` as for `apply_cuts`), if it has one.
fn note_cut(store: &Store, n: &Block, cut: Cut, start_at: Time, end_at: Time) -> Option<String> {
    let title = &store.tasks[n.task].title;
    match cut.result(n, start_at, end_at) {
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
        .task_pos(task_id)
        .map_err(|_| "That task no longer exists".to_string())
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

// ---- The stops of an edge -----------------------------------------------------------------------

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
                    if n.open {
                        stops.push((ms(n.start), 0));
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

// ---- The edits: an edge, the planned end, the tracked range -------------------------------------

/// Moves one `edge` of a block toward `to`, to the nearest stop (`edge_stops`, `pick`): the whole
/// minutes of the clock, the near and far edge of every block it passes, the minute a partly
/// eaten block keeps, the block's own minute, and now (or the end of its day, the next midnight,
/// if that is earlier) for an end. A tie prefers a block's edge, then the whole minute. Nothing in
/// the future. A growing edge takes the time of the blocks it grows into (`carve_after` /
/// `carve_before`): a block it passes completely is consumed, the one it stops inside is
/// shortened and keeps at least a minute (the edge then lands on the nearer of "a minute before
/// its far edge" and "it is consumed", a tie consuming). The running block is never consumed and
/// keeps a minute of its open session; its end is fixed at now, its start moves (the timer's
/// elapsed time follows). A fully planned block has no tracked edges (`set_tracked_range`). With
/// `steal` false the adjacent block's facing edge (the running block's too) is the last stop and
/// nothing is taken from it. PROJECT.md (Tab 3: Daily, Editing) has the examples.
/// TS twin: `resizeStretches`.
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
    let to = time_of(to, "the new edge")?;
    if to > now {
        return Err("An edge cannot be moved into the future".into());
    }
    let want = ms(to);
    let b = all[i].clone();
    // Nothing tracked (a fully planned block, or an empty stretch): no tracked edges.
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
    // A later block already overlapping the old end is clipped there (`b.end`), not at the new
    // edge: the edge takes only the time it grows over. Before the start edge, the cut is at `to`.
    let end_at = if edge == Edge::End { b.end } else { to };
    let others: Vec<String> = cuts
        .iter()
        .filter_map(|&(n, cut)| note_cut(store, n, cut, to, end_at))
        .collect();
    settled(store, timer, &mut out, None, |store, timer, out| {
        // The saved stretches of consumed blocks, removed once the edits are done.
        let consumed = apply_cuts(store, timer, cuts, to, end_at, out);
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

/// Moves the planned end of a block (the right edge of a segment: only the planned segment changes,
/// never tracked time nor the task's plan). The end snaps like any edge (the whole minute, the next block's start) but may lie in the
/// future; it stays inside the block's day, never reaches into the next block (nothing is stolen)
/// and never lies before the tracked end (the plan then goes: `plan_end` is None). A fully planned
/// block keeps at least a minute. The running block needs a saved stretch to hold a plan: before its
/// first stop it has none and is refused.
/// TS twin: `resizePlannedEnd` (which refuses every running block).
pub fn resize_planned(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    block: &StretchRef,
    to: &str,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let (all, i, day) = locate(store, timer, now, block)?;
    let want = ms(time_of(to, "the new planned end")?);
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
/// TS twin: `setTrackedRange`.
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
    let ns = time_of(new_start, "the new start")?;
    let ne = time_of(new_end, "the new end")?;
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

// ---- The edits: a whole block (move, delete) ----------------------------------------------

fn moved_log(title: &str, b: &Block, from: Time, to: Time) -> String {
    format!(
        "moved \"{title}\" on the timeline: {} → {}",
        span(b.start, b.end),
        span(from, to)
    )
}

/// The latest start (ms) of a block with `tracked` ms of tracked time: its tracked part ends by
/// now; a block with none (all planned) may move anywhere in its day, the future too.
fn not_past_now(now: Time, tracked: i64) -> i64 {
    if tracked > 0 {
        ms(now) - tracked
    } else {
        i64::MAX
    }
}

/// Moves a block in time, keeping its length. With `steal` (the default) it moves over the other
/// blocks (`move_over`), taking the time it lands on. Not allowed for the open (running) block.
///
/// With `steal: false` (the task page's focus strips) it moves inside the free space between its
/// neighbours (its tracked part not past now, the whole inside its day). The new start is the
/// nearest of: the whole minutes of the clock, touching the previous block's end, and the end
/// touching the next block's start (or now, or the day's midnight); touching wins a tie. Never
/// steals, overlaps or jumps over a block; `tracked_secs` stays. Its planned part moves with it: the
/// whole planned range must fit before the next block (or the end of its day), the tracked part
/// must stay before now.
/// TS twin: `moveStretch`.
pub fn move_block(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    block: &StretchRef,
    to_start: &str,
    steal: bool,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let (all, i, day) = locate(store, timer, now, block)?;
    let want = ms(time_of(to_start, "the new start")?);
    let b = &all[i];
    // Only the open block has no saved stretch (`blocks`).
    let Some(si) = saved_not_open(b) else {
        return Err("The running block cannot be moved".into());
    };
    if steal {
        return move_over(store, timer, now, &all, i, si, day, want);
    }
    // The whole planned range moves; its tracked part may not reach into the future.
    let len = ms(b.plan_end) - ms(b.start);
    let tracked = ms(b.end) - ms(b.start);
    let prev = i.checked_sub(1).map(|k| &all[k]);
    let lo = prev.map_or_else(|| ms(day_start(day, b.start)), |p| ms(p.plan_end));
    let limit = all
        .get(i + 1)
        .map_or_else(|| ms(day_end(day, now)), |n| ms(n.start));
    let latest = (limit - len).min(not_past_now(now, tracked)).max(lo);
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
    out.log.push(moved_log(&t.title, b, from, to));
    Ok(out)
}

/// Moves the block `all[i]` (its saved stretch `si`) toward the start `want` over the other blocks
/// of its day, keeping its length (its planned part moves with it): it may pass them, and it takes
/// the time it lands on from them, as placing a task takes time from the block under it
/// (`place_task`): a block it covers whole is consumed, one it overlaps at an end is trimmed there,
/// one it lands inside is split, keeping both ends (the tail a stretch of its own, with the planned
/// part). It stays in its day with its tracked part before now, and never overlaps the open block's
/// tracked part (its start to now): it stops before it, or (a fully planned block, when there is
/// room and `want` is nearer that side) lands at or after now, over the open block's planned part
/// too, which is then cut back to the block's start. The new start is the nearest of the whole minutes, touching
/// another block's end or start, and the limits (touching wins a tie). Refused when there is no
/// room. The others' tracked time follows their stretches (`settle`).
/// TS twin: `moveOver`.
#[allow(clippy::too_many_arguments)]
fn move_over(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: Time,
    all: &[Block],
    i: usize,
    si: usize,
    day: NaiveDate,
    want: i64,
) -> Result<Outcome, String> {
    let b = &all[i];
    let len = ms(b.plan_end) - ms(b.start);
    let tracked = ms(b.end) - ms(b.start);
    let others: Vec<&Block> = all
        .iter()
        .enumerate()
        .filter(|&(k, _)| k != i)
        .map(|(_, n)| n)
        .collect();
    let mut lo = ms(day_start(day, b.start));
    let mut hi = (ms(day_end(day, now)) - len).min(not_past_now(now, tracked));
    let open = others.iter().find(|n| n.open).copied();
    if let Some(o) = open {
        // Its tracked part (its start to now) is a wall: the block goes before it or after now, the
        // side nearer `want` (after only when it fits there, which only a fully planned block does).
        let (before, wall) = (ms(o.start) - len, ms(o.end));
        let after = wall <= hi && (before < lo || wall - want <= want - before);
        if after {
            lo = lo.max(wall);
        } else {
            hi = hi.min(before);
        }
    }
    if hi < lo {
        return Err("There is no room there".into());
    }
    let mut stops = vec![(lo, 1), (hi, 0)];
    stops.extend(
        others
            .iter()
            .flat_map(|n| [(ms(n.plan_end), 0), (ms(n.start) - len, 0)]),
    );
    let at = pick(want, lo, hi, &stops, &[]);
    let mut out = Outcome::default();
    if at == ms(b.start) {
        return Ok(out);
    }
    let end = at + len;
    let (from, to, plan) = (
        from_ms(at, b.start),
        from_ms(at + tracked, b.start),
        from_ms(end, b.start),
    );
    // What the new span does to each other block it reaches into.
    let (mut cuts, mut splits) = (vec![], vec![]);
    // The open block's planned part (after now) that the new span reaches into is cut back to its
    // start, the rest of it dropped (a tail would be a later stretch of the timed task, which the open
    // block must stay the last of).
    let open_plan = open.filter(|o| ms(o.plan_end) > at && at >= ms(o.end));
    for &n in &others {
        let (s, e) = (ms(n.start), ms(n.plan_end));
        if n.open || e <= at || s >= end {
            continue;
        }
        if s < at && end < e {
            splits.push(n);
        } else if s >= at && e <= end {
            cuts.push((n, Cut::Whole));
        } else if s < at {
            cuts.push((n, Cut::End));
        } else {
            cuts.push((n, Cut::Start));
        }
    }
    let mut tasks: Vec<usize> = cuts.iter().map(|(n, _)| n.task).collect();
    tasks.extend(splits.iter().map(|n| n.task));
    tasks.push(b.task);
    settled(store, timer, &mut out, None, |store, timer, out| {
        store.tasks[b.task].stretches[si].set_span(from, to, Some(plan));
        let consumed = apply_cuts(store, timer, cuts, plan, from, out);
        for &n in &splits {
            clip_end(store, n, from);
        }
        if let Some((o, osi)) = open_plan.and_then(|o| o.saved.map(|si| (o, si))) {
            store.tasks[o.task].stretches[osi].set_plan(Some(from));
            touch(&mut store.tasks[o.task], out);
        }
        remove_consumed(store, consumed);
        for &n in &splits {
            let tail = Stretch::spanning(plan, n.end.max(plan), Some(n.plan_end));
            store.tasks[n.task].stretches.push(tail);
        }
        for &ti in &tasks {
            store.tasks[ti].sort_stretches();
        }
        touch(&mut store.tasks[b.task], out);
        Ok(())
    })?;
    out.log.push(moved_log(&store.tasks[b.task].title, b, from, to));
    Ok(out)
}

/// Deletes one block: its saved stretch goes, and the task stays (with the rest of its stretches);
/// its tracked time shrinks by the stretch. Not allowed for the open (running) block. A block
/// continued from the day before can be named by the midnight it is drawn from (`locate_continued`):
/// its whole stretch goes.
/// No TS twin: nothing of it is previewed.
pub fn delete_block(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    block: &StretchRef,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let (all, i) = match locate(store, timer, now, block) {
        Ok((all, i, _)) => (all, i),
        Err(e) => locate_continued(store, timer, now, block).ok_or(e)?,
    };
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

// ---- Placing a task, a planned block, a break: `timeline/place.rs` ------------------------------

mod commands;
pub use commands::*;
mod place;
pub use place::{add_break, place_task};

#[cfg(test)]
mod cases;
#[cfg(test)]
mod tests;
