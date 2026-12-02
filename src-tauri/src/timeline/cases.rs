//! The shared cases (`cases.json`), run against the Rust rules.

use super::place::{add_break, add_planned};
use super::tests::{normalised_edit, on_day, sref, task};
use super::*;
use chrono::{FixedOffset, TimeZone, Timelike};

/// "HH:MM", "HH:MM:SS" or "HH:MM:SS.fffffffff" (to the nanosecond, as saved stamps can be) on
/// `day`; "+N " before it means N days later, and hour 24 is the midnight after `day`; "-N " is
/// N days earlier.
fn case_time(day: NaiveDate, s: &str) -> DateTime<Local> {
    let (days, clock) = s
        .split_once(' ')
        .map_or((0, s), |(n, c)| (n.parse::<i64>().unwrap(), c));
    let mut p = clock.splitn(3, ':');
    let (h, m) = (p.next().unwrap(), p.next().unwrap());
    let sec = p.next().unwrap_or("0");
    let (secs, frac) = sec.split_once('.').unwrap_or((sec, ""));
    let nanos: i64 = format!("{frac:0<9}").parse().unwrap();
    let naive = day.and_hms_opt(0, 0, 0).unwrap()
        + Duration::days(days)
        + Duration::hours(h.parse().unwrap())
        + Duration::minutes(m.parse().unwrap())
        + Duration::seconds(secs.parse().unwrap())
        + Duration::nanoseconds(nanos);
    Local.from_local_datetime(&naive).unwrap()
}

/// The store (and timer, and task ids by title) a case starts from.
fn case_store(
    case: &serde_json::Value,
    now: DateTime<Local>,
    time: &dyn Fn(&str) -> DateTime<Local>,
) -> (Store, Option<Timer>, std::collections::HashMap<String, String>) {
    let mut s = Store::default();
    let mut timer = None;
    let mut ids = std::collections::HashMap::new();
    // The running block, made after the saved stretches: its elapsed time includes theirs.
    let mut running = None;
    for b in case["blocks"].as_array().unwrap() {
        let (title, start) = (b["task"].as_str().unwrap(), b["start"].as_str().unwrap());
        // Blocks with one title are stretches of one task.
        let id = ids
            .entry(title.to_string())
            .or_insert_with(|| task(&mut s, title, &[]))
            .clone();
        if b.get("break").is_some() {
            let tag = s.ensure_break_tag();
            s.tasks.iter_mut().find(|t| t.id == id).unwrap().tag_ids.push(tag);
        }
        if b.get("running").is_some() {
            running = Some((id.clone(), time(start)));
            // A planned part: a saved stretch with nothing tracked yet, the open block merges with it.
            if let Some(p) = b["planEnd"].as_str() {
                let t = s.tasks.iter_mut().find(|t| t.id == id).unwrap();
                t.stretches.push(Stretch {
                    start: time(start).to_rfc3339(),
                    end: time(start).to_rfc3339(),
                    plan_end: Some(time(p).to_rfc3339()),
                });
            }
        } else {
            let (from, to) = (time(start), time(b["end"].as_str().unwrap()));
            let t = s.tasks.iter_mut().find(|t| t.id == id).unwrap();
            t.stretches.push(Stretch {
                start: from.to_rfc3339(),
                end: to.to_rfc3339(),
                plan_end: b["planEnd"].as_str().map(|p| time(p).to_rfc3339()),
            });
            t.tracked_secs = t.stretch_secs() as u64;
        }
    }
    if let Some((id, start)) = running {
        let tracked = s.tasks.iter().find(|t| t.id == id).unwrap().tracked_secs;
        let elapsed = (now - start).num_seconds() as u64 + tracked;
        let mut t = Timer::new(id, 3600, elapsed);
        t.continues = crate::blocks::continues(&s, &t, now.fixed_offset());
        timer = Some(t);
    }
    // Each named task's plan before the edit (minutes; 0 when not given).
    if let Some(plans) = case["plans"].as_object() {
        for (title, m) in plans {
            let t = s.tasks.iter_mut().find(|t| &t.title == title).unwrap();
            t.duration = m.as_f64().unwrap() / 60.0;
        }
    }
    (s, timer, ids)
}

/// `cases.json` is shared with `src/lib/timeline.cases.test.ts`: the same days, edits and
/// expected results are run through the TypeScript rules (drag preview, e2e fake), except the
/// `rustOnly` ones (the sub-millisecond `range` cases); the `tsOnly` ones are skipped here.
#[test]
fn the_shared_cases() {
    let file: serde_json::Value = serde_json::from_str(include_str!("cases.json")).unwrap();
    // The numbers the TS twin (`timelineRules.ts`) must share (the `_note` is prose).
    let constants = file["constants"].as_object().unwrap();
    let numbers: serde_json::Map<_, _> = constants
        .iter()
        .filter(|(_, v)| v.is_number())
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect();
    assert_eq!(
        serde_json::Value::Object(numbers),
        serde_json::json!({
            "stepMs": STEP_MS,
            "minBlockMs": MIN_MS,
            "touchGapMs": crate::store::TOUCH_GAP_MS,
            "fallbackMs": FALLBACK_SECS * 1000,
            "addedBreakMs": super::place::ADDED_BREAK_MS,
            "runningSlackMs": RUNNING_SLACK_MS,
        })
    );
    let cases = file["cases"].as_array().unwrap().clone();
    assert!(cases.len() >= 40);
    // The day the cases are about.
    let day = NaiveDate::from_ymd_opt(2026, 3, 10).unwrap();
    let time = |s: &str| case_time(day, s);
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
        // Cases for a block continued from the day before exist only in the TS rules.
        if case.get("tsOnly").is_some() {
            continue;
        }
        let now = time(case["now"].as_str().unwrap());
        let (mut s, mut timer, mut ids) = case_store(case, now, &time);
        let op = &case["op"];
        if op["kind"] == "build" {
            // What the timeline draws for a day (`day` days after the table's day).
            let shown = day + Duration::days(op["day"].as_i64().unwrap_or(0));
            let shown_blocks: Vec<_> = on_day(&s, &timer, now.fixed_offset(), shown)
                .into_iter()
                .map(|(b, _)| b)
                .collect();
            let got = drawn(&s, &shown_blocks, &hm_of);
            assert_eq!(got, expected(case, now, &hm_of), "{name}");
            continue;
        }
        let sorted = blocks(&s, &timer, now.fixed_offset(), day);
        let named = |k: &str| {
            let k = op[k].as_u64().unwrap() as usize;
            sref(&s.tasks[sorted[k].task].id, &fmt(sorted[k].start))
        };
        let str_of = |k: &str| time(op[k].as_str().unwrap()).to_rfc3339();
        type Edit<'a> = Box<dyn FnOnce(&mut Store, &mut Option<Timer>) -> Result<Outcome, String> + 'a>;
        let edit: Edit = match op["kind"].as_str().unwrap() {
            "place" | "addPlanned" => {
                let title = op["task"].as_str().unwrap();
                let id = ids
                    .entry(title.to_string())
                    .or_insert_with(|| task(&mut s, title, &[]))
                    .clone();
                if op["kind"] == "place" {
                    s.tasks.iter_mut().find(|t| t.id == id).unwrap().duration =
                        op["plan"].as_f64().unwrap() / 60.0;
                    let at = str_of("to");
                    Box::new(move |s, t| place_task(s, t, now, &id, &at))
                } else {
                    let (a, b) = (str_of("start"), str_of("end"));
                    Box::new(move |s, t| add_planned(s, t, now, &id, &a, &b))
                }
            }
            "addBreak" => {
                let at = str_of("at");
                Box::new(move |s, t| add_break(s, t, now, &at))
            }
            "move" => {
                let (r, to) = (named("target"), str_of("to"));
                let steal = op.get("steal").is_none_or(|v| v.as_bool().unwrap());
                Box::new(move |s, t| move_block(s, t, now, &r, &to, steal))
            }
            "planEnd" => {
                let (r, to) = (named("target"), str_of("to"));
                Box::new(move |s, t| resize_planned(s, t, now, &r, &to))
            }
            "range" => {
                let r = named("target");
                let (a, b) = (str_of("start"), str_of("end"));
                Box::new(move |s, t| set_tracked_range(s, t, now, &r, &a, &b))
            }
            "resize" => {
                let r = named("target");
                let edge = if op["edge"] == "start" {
                    Edge::Start
                } else {
                    Edge::End
                };
                let to = str_of("to");
                let steal = op.get("steal").is_none_or(|v| v.as_bool().unwrap());
                Box::new(move |s, t| resize(s, t, now, &r, edge, &to, steal))
            }
            kind => panic!("{name}: unknown op {kind}"),
        };
        let _clock = crate::clock::pin(now);
        let result = normalised_edit(&mut s, &mut timer, edit);
        let expect = &case["expect"];
        if expect.get("refused").is_some() {
            assert!(result.is_err(), "{name}: should be refused");
            continue;
        }
        result.unwrap_or_else(|e| panic!("{name}: refused: {e}"));
        let got = drawn(&s, &blocks(&s, &timer, now.fixed_offset(), day), &hm_of);
        assert_eq!(got, expected(case, now, &hm_of), "{name}");
        // Tracked time stays the stretch sum.
        for t in s.tasks.iter().filter(|t| !t.stretches.is_empty()) {
            assert_eq!(t.tracked_secs as i64, t.stretch_secs(), "{name}");
        }
        // The duration (the plan) stays, raised to the tracked time when that grew past it.
        if let Some(minutes) = expect["minutes"].as_object() {
            for (title, m) in minutes {
                let t = s.tasks.iter().find(|t| &t.title == title).unwrap();
                let want = m.as_f64().unwrap();
                assert!(
                    (t.duration * 60.0 - want).abs() < 1e-6,
                    "{name}: minutes of {title}: {} vs {want}",
                    t.duration * 60.0
                );
            }
        }
    }
}

/// Blocks as (title, start, end, planned end), the shape a case's `expect.blocks` has.
fn drawn(
    s: &Store,
    blocks: &[Block],
    hm_of: &dyn Fn(DateTime<FixedOffset>) -> String,
) -> Vec<(String, String, String, Option<String>)> {
    blocks
        .iter()
        .map(|b| {
            let plan = (b.plan_end > b.end).then(|| hm_of(b.plan_end));
            (s.tasks[b.task].title.clone(), hm_of(b.start), hm_of(b.end), plan)
        })
        .collect()
}

/// The blocks a case expects, as (title, start, end, planned end); a running block ends at `now`.
fn expected(
    case: &serde_json::Value,
    now: DateTime<Local>,
    hm_of: &dyn Fn(DateTime<FixedOffset>) -> String,
) -> Vec<(String, String, String, Option<String>)> {
    // A time with a fraction of a second, as the runner prints it (the fraction dropped, then ":00").
    let norm = |s: &str| match s.split_once('.') {
        Some((whole, _)) => whole.strip_suffix(":00").unwrap_or(whole).to_string(),
        None => s.to_string(),
    };
    case["expect"]["blocks"]
        .as_array()
        .unwrap()
        .iter()
        .map(|b| {
            let end = b["end"]
                .as_str()
                .map(norm)
                .unwrap_or_else(|| hm_of(now.fixed_offset()));
            (
                b["task"].as_str().unwrap().to_string(),
                norm(b["start"].as_str().unwrap()),
                end,
                b["planEnd"].as_str().map(norm),
            )
        })
        .collect()
}
