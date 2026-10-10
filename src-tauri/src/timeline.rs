//! Editing the Today timeline: resizing a block's edge (taking time from the blocks it grows
//! into, removing the ones it passes completely), moving a block and switching two blocks' places. Pure functions on the store and the running timer
//! (unit-tested); the two commands are thin wrappers around `*_with` functions that apply the
//! change through `changes::apply`, so every changed task and the timer are announced.
//!
//! A block is one saved stretch of a task. The task being timed also has an open block, from
//! `now - (elapsed - tracked_secs)` to now; a saved stretch of that task touching it (within a
//! second) is part of it. The open block's end cannot be moved; its start can, which changes the
//! timer's elapsed time.

use crate::changes::{apply, Ctx};
use crate::store::{now as stamp, Store, Task, TOUCH_GAP_MS};
use crate::timer::{round_quarter_secs, Timer};
use chrono::{DateTime, Duration, FixedOffset, Local, NaiveDate, TimeZone};
use serde::Deserialize;
use tauri::{AppHandle, Runtime};

type Time = DateTime<FixedOffset>;

/// Every block keeps at least this long.
const MIN_SECS: i64 = 60;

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
    /// Log lines for the edit, one per user action (written by `record`).
    pub log: Vec<String>,
}

#[derive(Clone, Debug)]
struct Block {
    task: usize,
    /// Index into the task's stretches; None for an open block with no saved stretch.
    saved: Option<usize>,
    open: bool,
    start: Time,
    end: Time,
    /// Where the part that can be shortened from the start ends: the end of the saved stretch (of a
    /// merged open block), otherwise `end`.
    solid_end: Time,
}

fn parse(s: &str) -> Option<Time> {
    DateTime::parse_from_rfc3339(s).ok()
}

fn fmt(t: Time) -> String {
    t.with_timezone(&Local).to_rfc3339()
}

fn local_date(t: Time) -> NaiveDate {
    t.with_timezone(&Local).date_naive()
}

fn secs(d: Duration) -> i64 {
    d.num_seconds()
}

fn stretch_sum(t: &Task) -> i64 {
    t.stretches
        .iter()
        .filter_map(|s| Some(secs(parse(&s.end)? - parse(&s.start)?).max(0)))
        .sum()
}

const MIN_MS: i64 = MIN_SECS * 1000;
/// The clock grid an edge snaps to.
const STEP_MS: i64 = 5 * 60_000;

fn ms(t: Time) -> i64 {
    t.timestamp_millis()
}

/// The time `at` milliseconds since the epoch, in the offset of `like`.
fn from_ms(at: i64, like: Time) -> Time {
    like + Duration::milliseconds(at - ms(like))
}

/// Where something being dragged to `to` lands, among the allowed range `lo..=hi`: the nearest of
/// the whole 5 minutes of the clock and the `special` stops (`(time, rank)`; a lower rank wins a
/// tie, the 5-minute stops have rank 1); on a tie of both, the later one. `lo` and `hi` should be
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
    Local
        .from_local_datetime(&day.and_hms_opt(0, 0, 0).unwrap_or_default())
        .earliest()
        .map(|t| t.fixed_offset())
        .unwrap_or(like - Duration::days(1))
}

/// The end of `day`: the next local midnight (a day after `like` if it cannot be told).
fn day_end(day: NaiveDate, like: Time) -> Time {
    day.succ_opt()
        .map_or(like + Duration::days(1), |d| day_start(d, like))
}

/// The blocks starting on `day`, by start.
fn blocks(store: &Store, timer: &Option<Timer>, now: Time, day: NaiveDate) -> Vec<Block> {
    let mut out = vec![];
    for (ti, t) in store.tasks.iter().enumerate() {
        let open_start = timer
            .as_ref()
            .filter(|r| r.task_id == t.id)
            .map(|r| now - Duration::seconds(r.elapsed_secs.saturating_sub(t.tracked_secs) as i64));
        let mut merged = None;
        if let (Some(os), Some(last)) = (open_start, t.stretches.len().checked_sub(1)) {
            let s = &t.stretches[last];
            if let (Some(a), Some(b)) = (parse(&s.start), parse(&s.end)) {
                if os >= a && os <= b + Duration::milliseconds(TOUCH_GAP_MS) {
                    merged = Some((last, a, b));
                }
            }
        }
        for (si, s) in t.stretches.iter().enumerate() {
            if merged.is_some_and(|(i, ..)| i == si) {
                continue;
            }
            if let (Some(a), Some(b)) = (parse(&s.start), parse(&s.end)) {
                out.push(Block {
                    task: ti,
                    saved: Some(si),
                    open: false,
                    start: a,
                    end: b,
                    solid_end: b,
                });
            }
        }
        match (merged, open_start) {
            (Some((i, a, b)), _) => out.push(Block {
                task: ti,
                saved: Some(i),
                open: true,
                start: a,
                end: now,
                solid_end: b,
            }),
            (None, Some(os)) => out.push(Block {
                task: ti,
                saved: None,
                open: true,
                start: os,
                end: now,
                solid_end: now,
            }),
            _ => {}
        }
    }
    out.retain(|b| local_date(b.start) == day);
    out.sort_by_key(|b| (b.start, b.end));
    out
}

/// The start of the earliest block (a break counts) starting on `day`; None when nothing was
/// tracked on it.
pub(crate) fn first_start(
    store: &Store,
    timer: &Option<Timer>,
    now: DateTime<Local>,
    day: NaiveDate,
) -> Option<Time> {
    blocks(store, timer, now.fixed_offset(), day)
        .first()
        .map(|b| b.start)
}

/// The block named by `r`. The open block's start is derived from the timer, so a start within
/// 3 seconds of it names it; saved stretches match to the millisecond (the frontend's precision).
fn find(blocks: &[Block], store: &Store, r: &StretchRef, start: Time) -> Result<usize, String> {
    blocks
        .iter()
        .position(|b| {
            store.tasks[b.task].id == r.task_id
                && (b.start.timestamp_millis() == start.timestamp_millis()
                    || (b.open && (b.start - start).num_milliseconds().abs() <= 3000))
        })
        .ok_or_else(|| "That block no longer exists".to_string())
}

fn set_start(store: &mut Store, timer: &mut Option<Timer>, b: &Block, to: Time, out: &mut Outcome) {
    match b.saved {
        Some(i) => store.tasks[b.task].stretches[i].start = fmt(to),
        None => {
            // The open block with no saved stretch: its length is the timer's elapsed time.
            if let Some(t) = timer.as_mut() {
                let grown = secs(b.start - to);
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

/// Gives each task whose stretches changed the same change in `tracked_secs` (and, while it is
/// timed, in the timer's elapsed time, which keeps the open block where it is); a task at rest
/// gets its duration re-derived as crediting does, a timed task keeps its plan.
fn settle(store: &mut Store, timer: &mut Option<Timer>, before: &[i64], out: &mut Outcome) {
    for (i, t) in store.tasks.iter_mut().enumerate() {
        let d = stretch_sum(t) - before[i];
        if d == 0 {
            continue;
        }
        t.tracked_secs = (t.tracked_secs as i64 + d).max(0) as u64;
        match timer.as_mut().filter(|r| r.task_id == t.id) {
            Some(r) => {
                r.elapsed_secs = (r.elapsed_secs as i64 + d).max(0) as u64;
                out.timer = true;
            }
            None => t.duration = round_quarter_secs(t.tracked_secs) as f64 / 3600.0,
        }
        t.tracked = true;
        t.updated_at = stamp();
        out.updated.push(t.clone());
    }
    merge_touching(store, timer, out);
}

/// Stretches the edit left touching (or overlapping) are one: the same rule `changes::apply` runs
/// after every change, here so the pure functions give the merged result too.
fn merge_touching(store: &mut Store, timer: &mut Option<Timer>, out: &mut Outcome) {
    let merged = store.merge_adjacent_stretches(|id, d| match timer.as_mut().filter(|r| r.task_id == id) {
        Some(r) => {
            r.elapsed_secs = (r.elapsed_secs as i64 + d).max(0) as u64;
            out.timer = true;
            true
        }
        None => false,
    });
    for t in merged {
        match out.updated.iter_mut().find(|u| u.id == t.id) {
            Some(u) => *u = t,
            None => out.updated.push(t),
        }
    }
}

fn sums(store: &Store) -> Vec<i64> {
    store.tasks.iter().map(stretch_sum).collect()
}

/// A time as local HH:MM.
fn hm(t: Time) -> String {
    t.with_timezone(&Local).format("%H:%M").to_string()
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
            "resized \"{title}\": {}–{} → {}–{}",
            hm(old.0),
            hm(old.1),
            hm(new.0),
            hm(new.1)
        )
    };
    if !others.is_empty() {
        line.push_str(&format!(" ({})", others.join("; ")));
    }
    Some(line)
}

/// What an edge may do: its range `lo..=hi`, the stops in it (with tie ranks) and the zones (open
/// intervals) no stop may lie in.
struct Plan {
    lo: i64,
    hi: i64,
    stops: Vec<(i64, u8)>,
    zones: Vec<(i64, i64)>,
}

impl Plan {
    fn new(lo: i64, hi: i64, stops: Vec<(i64, u8)>, zones: Vec<(i64, i64)>) -> Plan {
        let mut hi = hi;
        // A limit inside a zone (a block crossing the day's end) moves to the zone's edge.
        if let Some(&(z, _)) = zones.iter().find(|&&(z, y)| hi > z && hi < y) {
            hi = z;
        }
        let hi = hi.max(lo);
        let mut all = vec![(lo, 2), (hi, 2)];
        all.extend(stops);
        Plan {
            lo,
            hi,
            stops: all,
            zones,
        }
    }
}

/// The plan for `edge` of `all[i]` (None for the end of the running block). With `steal` the
/// blocks beyond the edge can be passed: every block's near and far edge is a stop, and so is the
/// minute before its far edge (a partly eaten block keeps one), but no stop lies in that last
/// minute. The running block is never passed: it keeps a minute of its open session. Without
/// `steal` the adjacent block's facing edge is the last stop.
fn plan(all: &[Block], i: usize, edge: Edge, now: Time, day: NaiveDate, steal: bool) -> Option<Plan> {
    let b = &all[i];
    let mut stops = vec![];
    let mut zones = vec![];
    match edge {
        Edge::End => {
            if b.open {
                return None;
            }
            let lo = ms(b.start) + MIN_MS;
            let mut hi = ms(now).min(ms(day_end(day, now)));
            let beyond = &all[i + 1..];
            if steal {
                for n in beyond {
                    stops.push((ms(n.start), 0));
                    if n.open {
                        hi = hi.min(ms(n.start).max(ms(n.solid_end) - MIN_MS));
                        break;
                    }
                    stops.push((ms(n.end), 0));
                    let keep = ms(n.end) - MIN_MS;
                    if keep > ms(n.start) {
                        stops.push((keep, 2));
                    }
                    zones.push((ms(n.start).max(keep), ms(n.end)));
                }
            } else if let Some(n) = beyond.first() {
                hi = hi.min(ms(n.start));
                stops.push((ms(n.start), 0));
            }
            Some(Plan::new(lo, hi, stops, zones))
        }
        Edge::Start => {
            let mut lo = ms(day_start(day, b.start));
            let hi = ms(b.start).max(ms(b.solid_end) - MIN_MS);
            let before = &all[..i];
            if steal {
                for p in before.iter().rev() {
                    stops.push((ms(p.end), 0));
                    stops.push((ms(p.start), 0));
                    let keep = ms(p.start) + MIN_MS;
                    if keep < ms(p.end) {
                        stops.push((keep, 2));
                    }
                    zones.push((ms(p.start), ms(p.end).min(keep)));
                }
            } else if let Some(p) = before.last() {
                lo = lo.max(ms(p.end));
                stops.push((ms(p.end), 0));
            }
            Some(Plan::new(lo, hi, stops, zones))
        }
    }
}

/// Moves one edge of a block to `to`, taking time from the neighbour it grows into (the tests' form).
#[cfg(test)]
pub fn resize(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    task_id: &str,
    stretch_start: &str,
    edge: Edge,
    to: &str,
) -> Result<Outcome, String> {
    resize_with_steal(store, timer, now, task_id, stretch_start, edge, to, true)
}

/// Moves one edge of a block to `to` (see the module docs and PROJECT.md for the rules); a growing
/// edge consumes the blocks it passes. With
/// `steal` false the adjacent block's facing edge (the running block's too) is the last stop and
/// nothing is taken from it.
#[allow(clippy::too_many_arguments)]
pub fn resize_with_steal(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    task_id: &str,
    stretch_start: &str,
    edge: Edge,
    to: &str,
    steal: bool,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let start = parse(stretch_start).ok_or("Not a time: the stretch start")?;
    let to = parse(to).ok_or("Not a time: the new edge")?;
    if to > now {
        return Err("An edge cannot be moved into the future".into());
    }
    let want = ms(to);
    let day = local_date(start);
    let all = blocks(store, timer, now, day);
    let r = StretchRef {
        task_id: task_id.to_string(),
        stretch_start: stretch_start.to_string(),
    };
    let i = find(&all, store, &r, start)?;
    let b = all[i].clone();
    let before = sums(store);
    let mut out = Outcome::default();
    let p = plan(&all, i, edge, now, day, steal)
        .ok_or("The end of the running block is now and cannot be moved")?;
    if edge == Edge::End && p.lo > ms(now) {
        return Err("An edge cannot be moved into the future".into());
    }
    let to = from_ms(pick(want, p.lo, p.hi, &p.stops, &p.zones), now);
    let at = ms(to);
    let mut others = vec![];
    // The saved stretches of consumed blocks, removed once the edits are done.
    let mut consumed: Vec<(usize, usize)> = vec![];
    let mut eat =
        |n: &Block, whole: bool, store: &mut Store, timer: &mut Option<Timer>, out: &mut Outcome| {
            let title = &store.tasks[n.task].title;
            if whole {
                others.push(format!("\"{title}\" removed {}–{}", hm(n.start), hm(n.end)));
                consumed.extend(n.saved.map(|si| (n.task, si)));
                return;
            }
            match edge {
                Edge::End => {
                    others.push(format!("\"{title}\" now {}–{}", hm(to), hm(n.end)));
                    set_start(store, timer, n, to, out);
                }
                Edge::Start => {
                    if n.saved.is_some() {
                        others.push(format!("\"{title}\" now {}–{}", hm(n.start), hm(to)));
                    }
                    set_end(store, n, to);
                }
            }
        };
    match edge {
        Edge::End => {
            if steal && at > ms(b.end) {
                for n in &all[i + 1..] {
                    if !n.open && ms(n.start) >= ms(b.end) && ms(n.end) <= at {
                        eat(n, true, store, timer, &mut out);
                    } else if ms(n.start) < at && at < ms(n.end) {
                        eat(n, false, store, timer, &mut out);
                    }
                    if n.open {
                        break;
                    }
                }
            }
            set_end(store, &b, to);
        }
        Edge::Start => {
            if steal && at < ms(b.start) {
                for n in all[..i].iter().rev() {
                    if !n.open && ms(n.start) >= at && ms(n.end) <= ms(b.start) {
                        eat(n, true, store, timer, &mut out);
                    } else if ms(n.start) < at && at < ms(n.end) {
                        eat(n, false, store, timer, &mut out);
                    }
                }
            }
            set_start(store, timer, &b, to, &mut out);
        }
    }
    out.log.extend(describe(store, &b, edge, to, &others));
    consumed.sort_unstable_by(|x, y| y.cmp(x));
    for (ti, si) in consumed {
        store.tasks[ti].stretches.remove(si);
    }
    settle(store, timer, &before, &mut out);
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
    let (ia, ib) = (find(&all, store, a, sa)?, find(&all, store, b, sb)?);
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
        .map(|w| (w[1].start - w[0].end).max(Duration::zero()))
        .collect();
    let mut order: Vec<usize> = (0..n).collect();
    order.swap(0, n - 1);
    // Where each block goes: (block, start, end).
    let mut cursor = seg[0].start;
    let mut placed = vec![];
    for (p, &k) in order.iter().enumerate() {
        let end = cursor + (seg[k].end - seg[k].start);
        placed.push((k, cursor, end));
        cursor = end + gaps.get(p).copied().unwrap_or_else(Duration::zero);
    }
    // Every block lands where it was: nothing to write, log or mark.
    if placed
        .iter()
        .all(|&(k, start, end)| start == seg[k].start && end == seg[k].end)
    {
        return Ok(Outcome::default());
    }
    let mut touched = vec![];
    for (k, start, end) in placed {
        let blk = &seg[k];
        if let Some(si) = blk.saved {
            let s = &mut store.tasks[blk.task].stretches[si];
            s.start = fmt(start);
            s.end = fmt(end);
        }
        if !touched.contains(&blk.task) {
            touched.push(blk.task);
        }
    }
    let mut out = Outcome::default();
    for ti in touched {
        let t = &mut store.tasks[ti];
        t.stretches.sort_by_key(|s| parse(&s.start));
        t.updated_at = stamp();
        out.updated.push(t.clone());
    }
    merge_touching(store, timer, &mut out);
    out.log.push(format!(
        "swapped \"{}\" and \"{}\" on the timeline",
        store.tasks[all[ia].task].title, store.tasks[all[ib].task].title
    ));
    Ok(out)
}

/// Moves a block in time, keeping its length, inside the free space between its neighbours (and
/// not past now, the day's midnight or before midnight). The new start is the nearest of: the whole
/// 5 minutes of the clock, touching the previous block's end, and the end touching the next block's
/// start (or now, or the day's midnight); touching wins a tie. Never steals, overlaps or jumps over
/// a block; `tracked_secs` stays.
/// Not allowed for the open (running) block.
pub fn move_block(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    task_id: &str,
    stretch_start: &str,
    to_start: &str,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let start = parse(stretch_start).ok_or("Not a time: the stretch start")?;
    let want = ms(parse(to_start).ok_or("Not a time: the new start")?);
    let day = local_date(start);
    let all = blocks(store, timer, now, day);
    let r = StretchRef {
        task_id: task_id.to_string(),
        stretch_start: stretch_start.to_string(),
    };
    let i = find(&all, store, &r, start)?;
    let b = &all[i];
    if b.open {
        return Err("The running block cannot be moved".into());
    }
    let len = ms(b.end) - ms(b.start);
    let prev = i.checked_sub(1).map(|k| &all[k]);
    let lo = prev.map_or_else(|| ms(day_start(day, b.start)), |p| ms(p.end));
    // Not past now nor the end of the day: the blocks of the next day are not in `all`.
    let until = ms(now).min(ms(day_end(day, now)));
    let limit = all.get(i + 1).map_or(until, |n| ms(n.start).min(until));
    let latest = (limit - len).max(lo);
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
    let (from, to) = (from_ms(at, b.start), from_ms(at + len, b.start));
    // Cannot be None: only an open block lacks a saved stretch (`blocks`), and those are refused above.
    let Some(si) = b.saved else {
        return Err("The running block cannot be moved".into());
    };
    let t = &mut store.tasks[b.task];
    t.stretches[si].start = fmt(from);
    t.stretches[si].end = fmt(to);
    t.stretches.sort_by_key(|s| parse(&s.start));
    t.updated_at = stamp();
    out.log.push(format!(
        "moved \"{}\" on the timeline: {}–{} → {}–{}",
        t.title,
        hm(b.start),
        hm(b.end),
        hm(from),
        hm(to)
    ));
    out.updated.push(t.clone());
    merge_touching(store, timer, &mut out);
    Ok(out)
}

fn record(c: &mut Ctx, out: Outcome) {
    for line in out.log {
        c.log(line);
    }
    c.changes.updated.extend(out.updated);
    if out.timer {
        c.changes.timer = true;
    }
}

pub(crate) fn resize_stretch_with<R: Runtime>(
    app: &AppHandle<R>,
    task_id: String,
    stretch_start: String,
    edge: Edge,
    to: String,
    steal: bool,
) -> Result<(), String> {
    apply(app, |c| {
        let out = resize_with_steal(
            c.store,
            c.timer,
            crate::clock::now(),
            &task_id,
            &stretch_start,
            edge,
            &to,
            steal,
        )?;
        record(c, out);
        Ok(())
    })
}

pub(crate) fn move_stretch_with<R: Runtime>(
    app: &AppHandle<R>,
    task_id: String,
    stretch_start: String,
    to_start: String,
) -> Result<(), String> {
    apply(app, |c| {
        let out = move_block(
            c.store,
            c.timer,
            crate::clock::now(),
            &task_id,
            &stretch_start,
            &to_start,
        )?;
        record(c, out);
        Ok(())
    })
}

pub(crate) fn swap_stretches_with<R: Runtime>(
    app: &AppHandle<R>,
    a: StretchRef,
    b: StretchRef,
) -> Result<(), String> {
    apply(app, |c| {
        let out = swap(c.store, c.timer, crate::clock::now(), &a, &b)?;
        record(c, out);
        Ok(())
    })
}

/// Moves one edge of a block of a timeline strip; `stretch_start` names the block with its task.
/// `steal` (default true) false makes the adjacent block a wall instead of giving up time.
#[tauri::command]
pub fn resize_stretch(
    app: AppHandle,
    task_id: String,
    stretch_start: String,
    edge: Edge,
    to: String,
    steal: Option<bool>,
) -> Result<(), String> {
    resize_stretch_with(&app, task_id, stretch_start, edge, to, steal.unwrap_or(true))
}

/// Switches the places of two blocks of the Today timeline.
#[tauri::command]
pub fn swap_stretches(app: AppHandle, a: StretchRef, b: StretchRef) -> Result<(), String> {
    swap_stretches_with(&app, a, b)
}

/// Moves a block of the Today timeline in time, keeping its length.
#[tauri::command]
pub fn move_stretch(
    app: AppHandle,
    task_id: String,
    stretch_start: String,
    to_start: String,
) -> Result<(), String> {
    move_stretch_with(&app, task_id, stretch_start, to_start)
}

#[cfg(test)]
mod tests;
