//! Blocks: the single owner of the open block and its saved part.
//!
//! A block is one saved stretch of a task. The task being timed also has an open block, from
//! `now - (elapsed - tracked_secs)` to now. When the timer `continues` a saved stretch (decided once,
//! by `continues`, when the timer starts or its open start is moved; never from the start computed at
//! a later call, which wobbles by up to a second with the whole-second timer), the last saved stretch
//! starting at or before the open start is part of it, even when a later (planned) stretch follows. `src/lib/timelineRules.ts`
//! (`taskSpans`) and the e2e fake backend follow the same rule.

use crate::store::{parse_time as parse, touches, Store, Task, Time};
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
/// its block belongs to the new day, whole. `taskSpans` in `src/lib/timelineRules.ts` has the same rule.
pub(crate) fn day_snapped(start: Time, end: Time) -> Time {
    let next = local_date(start).succ_opt().and_then(midnight);
    next.filter(|&m| end >= m && touches(start, m)).unwrap_or(start)
}

/// Where the open block of `timer` on `t` starts at `now`: `elapsed - tracked_secs` before it.
fn open_start(t: &Task, timer: &Timer, now: Time) -> Time {
    now - Duration::seconds(timer.elapsed_secs.saturating_sub(t.tracked_secs) as i64)
}

/// Whether the open block of `timer` continues a saved stretch of its task: its start at `now` lies
/// inside one or within `TOUCH_GAP_MS` after its end (`Task::continued_by`). Called only when the
/// timer starts (or is restored from a file without the answer) and when its open start is moved; the
/// answer is kept in `Timer::continues`, so later calls, whose computed start wobbles, cannot flip it.
/// `continuesStretch` in `src/lib/timelineRules.ts` is the same rule.
pub(crate) fn continues(store: &Store, timer: &Timer, now: Time) -> bool {
    store
        .tasks
        .iter()
        .find(|t| t.id == timer.task_id)
        .is_some_and(|t| t.continued_by(open_start(t, timer, now)).is_some())
}

pub(crate) fn all_blocks(store: &Store, timer: &Option<Timer>, now: Time) -> Vec<Block> {
    let mut out = vec![];
    for (ti, t) in store.tasks.iter().enumerate() {
        let timed = timer.as_ref().filter(|r| r.task_id == t.id);
        let open_start = timed.map(|r| open_start(t, r, now));
        // The last saved stretch starting at or before the open start, when the timer continues one.
        let merged = timed.filter(|r| r.continues).and_then(|_| {
            let os = open_start?;
            t.stretches.iter().enumerate().rev().find_map(|(i, s)| {
                let (a, b) = (parse(&s.start)?, parse(&s.end)?);
                (a <= os).then_some((i, a, b))
            })
        });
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::{NewTask, Stretch, TaskStatus};

    fn t(s: &str) -> Time {
        DateTime::parse_from_rfc3339(&format!("2026-03-10T{s}+00:00")).unwrap()
    }

    /// A task with one 10-minute stretch ending 11:41:50.623, timed again from `restart`: the
    /// blocks read at many later moments, with the whole-second elapsed time behind by 0 to 2 s.
    fn reads(restart: &str) -> Vec<Vec<(Option<usize>, Time)>> {
        let mut s = Store::default();
        let task = s.create_task(NewTask {
            title: "Ydep APIs".into(),
            date: None,
            duration: 1.0,
            status: TaskStatus::Todo,
            tag_ids: vec![],
        });
        let k = &mut s.tasks[0];
        k.stretches.push(Stretch {
            start: t("11:31:50.623").to_rfc3339(),
            end: t("11:41:50.623").to_rfc3339(),
            plan_end: None,
        });
        k.tracked_secs = 600;
        let mut timer = Timer::new(task.id, 3600, 600);
        timer.continues = continues(&s, &timer, t(restart));
        let timer = Some(timer);
        let mut out = vec![];
        for n in [5i64, 60, 61, 300] {
            for (frac, behind) in [(0, 0), (300, 1), (999, 0), (500, 2)] {
                let now = t(restart) + Duration::seconds(n) + Duration::milliseconds(frac);
                let mut r = timer.clone();
                r.as_mut().unwrap().elapsed_secs = 600 + (n - behind) as u64;
                let bs = all_blocks(&s, &r, now);
                out.push(bs.iter().map(|b| (b.saved, b.start)).collect());
            }
        }
        out
    }

    #[test]
    fn a_restart_within_a_second_stays_one_block_at_every_read() {
        for got in reads("11:41:51.482") {
            assert_eq!(got, vec![(Some(0), t("11:31:50.623"))]);
        }
    }

    #[test]
    fn a_later_restart_stays_two_blocks_at_every_read() {
        for got in reads("11:41:52.300") {
            assert_eq!(got.len(), 2);
            assert_eq!(got[0], (Some(0), t("11:31:50.623")));
            assert_eq!(got[1].0, None);
        }
    }
}
