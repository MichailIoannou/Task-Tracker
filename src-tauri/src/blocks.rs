//! Blocks: the single owner of the open block and its saved part.
//!
//! A block is one saved stretch of a task. The task being timed also has an open block, from
//! `now - (elapsed - tracked_secs)` to now; a saved stretch of that task touching it (the open
//! start within `TOUCH_GAP_MS` after its end, or inside it) is part of it. `src/lib/timeline.ts`
//! (`taskSpans`) and the e2e fake backend follow the same rule.

use crate::store::{parse_time as parse, touches, Store, Time, TOUCH_GAP_MS};
use crate::timer::Timer;
use chrono::{DateTime, Duration, Local, NaiveDate, TimeZone};

/// The local date `t` falls on.
pub(crate) fn local_date(t: Time) -> NaiveDate {
    t.with_timezone(&Local).date_naive()
}

#[derive(Clone, Debug)]
pub(crate) struct Block {
    pub(crate) task: usize,
    /// Index into the task's stretches; None for an open block with no saved stretch.
    pub(crate) saved: Option<usize>,
    pub(crate) open: bool,
    pub(crate) start: Time,
    pub(crate) end: Time,
    /// The end of the planned range `start..plan_end`: `end` unless the stretch plans beyond it
    /// (a fully planned one has `start == end`; the open block is tracked up to now, planned after).
    pub(crate) plan_end: Time,
    /// Where the part that can be shortened from the start ends: the end of the saved stretch (of a
    /// merged open block), otherwise `end`.
    pub(crate) solid_end: Time,
}

/// The blocks starting on `day`, by start. A block belongs to the day it starts, whole: one
/// crossing midnight is not cut here, and the edits (`timeline.rs`) work on it as the one stretch
/// it is. (The timeline draws it on every day it touches, cut to each; see `on_day` in `timeline/tests.rs`.)
pub(crate) fn blocks(store: &Store, timer: &Option<Timer>, now: Time, day: NaiveDate) -> Vec<Block> {
    let mut out = all_blocks(store, timer, now);
    out.retain(|b| local_date(b.start) == day);
    out.sort_by_key(|b| (b.start, b.end));
    out
}

/// Local midnight at the start of `day`, as a time; None if the local clock has no such instant.
pub(crate) fn midnight(day: NaiveDate) -> Option<Time> {
    Local
        .from_local_datetime(&day.and_hms_opt(0, 0, 0)?)
        .earliest()
        .map(|t| t.fixed_offset())
}

/// Where a block of `start..end` starts: at the local midnight it crosses when `start` lies within
/// `TOUCH_GAP_MS` before it, otherwise at `start`. The timer counts whole seconds, so the task that
/// continues after the midnight roll-over (`Store::roll_over`) starts up to a second before midnight;
/// its block belongs to the new day, whole. `taskSpans` in `src/lib/timeline.ts` has the same rule.
pub(crate) fn day_snapped(start: Time, end: Time) -> Time {
    let next = local_date(start).succ_opt().and_then(midnight);
    next.filter(|&m| end >= m && touches(start, m)).unwrap_or(start)
}

pub(crate) fn all_blocks(store: &Store, timer: &Option<Timer>, now: Time) -> Vec<Block> {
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
            if let (Some(a), Some(b), Some(p)) = (parse(&s.start), parse(&s.end), s.planned_end()) {
                out.push(Block {
                    task: ti,
                    saved: Some(si),
                    open: false,
                    start: day_snapped(a, p),
                    end: b,
                    plan_end: p,
                    solid_end: b,
                });
            }
        }
        match (merged, open_start) {
            (Some((i, a, b)), _) => out.push(Block {
                task: ti,
                saved: Some(i),
                open: true,
                start: day_snapped(a, now),
                end: now,
                plan_end: t.stretches[i].planned_end().map_or(now, |p| p.max(now)),
                solid_end: b,
            }),
            (None, Some(os)) => out.push(Block {
                task: ti,
                saved: None,
                open: true,
                start: day_snapped(os, now),
                end: now,
                plan_end: now,
                solid_end: now,
            }),
            _ => {}
        }
    }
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
