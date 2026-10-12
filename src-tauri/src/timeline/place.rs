//! Placing a task on the day timeline: `place_task` (in the past a tracked stretch, from now on a
//! planned block via `plan_task`) and `add_planned`. Re-exported by `timeline`.

use super::*;

/// Whether the timer runs on the task `id` (a timed task keeps its plan).
fn timed(timer: &Option<Timer>, id: &str) -> bool {
    timer.as_ref().is_some_and(|r| r.task_id == id)
}

/// Places a task on the day timeline: always its remaining time (plan minus tracked; a quarter hour
/// when none is left). The TS mirror is `placeTask` in `timelineRules.ts`; `timeline/cases.json` is
/// the shared contract both are tested against.
///
/// At or after now it becomes one fully planned block (`plan_task`). In the past it is fully
/// tracked: the new stretch starts at `at` and lasts the task's remaining time (plan minus tracked; a quarter
/// hour when none is left), stopping early at the next block that is not a break, at now or at the
/// end of the day. A break is free time: a break dropped onto becomes the stretch (the whole break,
/// whatever the task), and a break in the way is trimmed or consumed. A task with no time left
/// dropped onto a stretch of another task starts at the drop and takes a quarter hour from it (at
/// most to its end), splitting it when it lies inside. A stretch reaching now makes the task the
/// running one (its timer starts; `place_task_with` then starts the day). Tracked time follows the
/// stretch sum. The placed task keeps its plan (`settle`; at least its tracked time): what the stretch
/// did not take stays planned time, off the timeline. Refused onto a block that cannot be taken, with no
/// room, or for the task already running (unless dropped onto a break).
pub fn place_task(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    task_id: &str,
    at: &str,
) -> Result<Outcome, String> {
    let at = parse(at).ok_or("Not a time: the drop time")?;
    let local = now;
    let now = now.fixed_offset();
    if at >= now {
        return plan_task(store, timer, local, task_id, at);
    }
    let ti = task_index(store, task_id)?;
    let own_running = timed(timer, task_id);
    let day = local_date(at);
    let all = blocks(store, timer, now, day);
    let is_break = |b: &Block| store.is_break(&store.tasks[b.task]);
    let hit = all.iter().find(|b| b.start <= at && at < b.plan_end);
    let task = &store.tasks[ti];
    let (left, len) = (task.left_secs(), task.remaining_secs());
    let wall = |start: Time| {
        all.iter()
            .find(|b| b.start > start && (b.open || !is_break(b)))
            .map_or(i64::MAX, |b| ms(b.start))
    };
    // The block the stretch is cut out of (a stretch of another task with no plan left to steal from).
    let mut stolen = None;
    let (start, limit) = match hit {
        Some(b) if b.open => return Err("That time is taken".into()),
        None if own_running => return Err("The task is already running".into()),
        None => (at, (ms(at) + len * 1000).min(wall(at))),
        // The planned part of a block (a break's too) is not free either.
        Some(b) if at >= b.end => return Err("That time is taken".into()),
        // A break goes whole to the task dropped on it (it joins the running one's block).
        Some(b) if is_break(b) => (b.start, ms(b.end)),
        Some(_) if own_running => return Err("The task is already running".into()),
        // Not guarded against a block continued from the day before (the TS rule refuses it): `all`
        // holds only the blocks starting on `day` (`blocks::blocks`), so `hit` is never one of those.
        Some(b) if left <= 0 && b.task != ti => {
            stolen = Some(b);
            (at, (ms(at) + FALLBACK_SECS * 1000).min(ms(b.end)))
        }
        Some(_) => return Err("That time is taken".into()),
    };
    let end = limit.min(until(day, now));
    // Reaching now (not stopped short by the length, a block or the day's end) starts the timer.
    let running = timer.is_none() && end == ms(now);
    if end <= ms(start) {
        return Err("There is no room there".into());
    }
    let to = from_ms(end, now);
    let mut out = Outcome::default();
    settled(store, timer, &mut out, None, |store, timer, out| {
        match stolen {
            // Cut out of the middle of a stretch: it keeps both ends.
            Some(b) if ms(b.start) < ms(start) && end < ms(b.end) => {
                set_end(store, b, start);
                store.tasks[b.task].add_span(to, b.end);
            }
            _ => {
                let cuts = carve_after(&all, ms(start), end);
                let consumed = apply_cuts(store, timer, cuts, to, start, out);
                remove_consumed(store, consumed);
            }
        }
        // Planned exactly as a start does (date, plan, quarter hour more for a tracked task), from the
        // state before the stretch; `settle` then moves the elapsed time with the stretch.
        let started = if running {
            Some(store.begin_timing(task_id, 0, 0, &crate::day::date_key(local))?)
        } else {
            None
        };
        let t = &mut store.tasks[ti];
        t.add_span(start, to);
        if let Some(b) = started {
            *timer = Some(Timer::started(t.id.clone(), &b));
            out.timer = true;
            out.started = true;
        }
        out.log.push(format!(
            "placed \"{}\" on the timeline: {}",
            t.title,
            span(start, to)
        ));
        Ok(())
    })?;
    Ok(out)
}

/// Places a task at or after now (`place_task`): one fully planned block `at..end` of its remaining
/// time (a quarter hour when none is left), stopping at the next block's start or the day's end.
/// Refused where a block (planned part included) occupies `at` or less than a minute is free. The
/// block is added by `add_planned`, so the task's plan does not change. The TS mirror is `planTask`.
fn plan_task(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    task_id: &str,
    at: Time,
) -> Result<Outcome, String> {
    let ti = task_index(store, task_id)?;
    let day = local_date(at);
    let all = blocks(store, timer, now.fixed_offset(), day);
    if all.iter().any(|b| b.start <= at && at < b.plan_end) {
        return Err("That time is taken".into());
    }
    let len = store.tasks[ti].remaining_secs();
    let wall = all
        .iter()
        .find(|b| b.start > at)
        .map_or(i64::MAX, |b| ms(b.start));
    let end = (ms(at) + len * 1000).min(wall).min(ms(day_end(day, at)));
    if end - ms(at) < MIN_MS {
        return Err("There is no room there".into());
    }
    add_planned(store, timer, now, task_id, &fmt(at), &fmt(from_ms(end, at)))
}

/// Adds a fully planned block (no tracked time) for a task: `start..end` in the future (`start` not
/// before now), on one day, at least a minute long, free of every other block's occupied range
/// (planned parts included). Nothing is tracked, and a planned block is not the plan: the task's
/// duration (its planned time) does not change.
pub fn add_planned(
    store: &mut Store,
    timer: &mut Option<Timer>,
    now: DateTime<Local>,
    task_id: &str,
    start: &str,
    end: &str,
) -> Result<Outcome, String> {
    let now = now.fixed_offset();
    let (ps, pe) = (
        parse(start).ok_or("Not a time: the start")?,
        parse(end).ok_or("Not a time: the end")?,
    );
    if ps < now {
        return Err("Planned time starts now or later".into());
    }
    if (pe - ps).num_milliseconds() < MIN_MS || ms(pe) > ms(day_end(local_date(ps), ps)) {
        return Err("A planned block lasts at least a minute and stays within one day".into());
    }
    let ti = task_index(store, task_id)?;
    if crate::blocks::all_blocks(store, timer, now)
        .iter()
        .any(|b| b.start < pe && ps < b.plan_end)
    {
        return Err("That time is taken".into());
    }
    let mut out = Outcome::default();
    settled(store, timer, &mut out, None, |store, _, out| {
        let t = &mut store.tasks[ti];
        t.stretches.push(Stretch::spanning(ps, ps, Some(pe)));
        t.sort_stretches();
        out.log.push(format!(
            "planned \"{}\" on the timeline: {}",
            t.title,
            span(ps, pe)
        ));
        Ok(())
    })?;
    Ok(out)
}
