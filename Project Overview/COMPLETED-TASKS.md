# Task Tracker - Completed Tasks

Tasks moved here from `TASKS.md` once they are done and checked, newest at the bottom: the order is the order of **completion**, while the time in each heading is when the task was written, so headings do not rise evenly (the completion time is on the `Completed` line). Everything here is moved to `Archive/Completed/<day>.md` when the next loop starts (`scripts/archive-completed.py --all`), so this file shows one loop's work. Each keeps its original creation time and gets a completion date and a one-line outcome. Never read by agents, only appended to.

---

### [2026-10-12 04:50:28] PROJECT.md: fix stale planned-rules, PeriodNav and fake-backend statements (low priority) (small)
Completed 2026-10-12 05:46.
Goal: evaluation
(1) Data Model ~378 says planned rules are Rust-only / no timelineRules.ts mirror: false now; say "Shared with timelineRules.ts except set_tracked_range / add_planned (range / addPlanned cases Rust-only)". (2) ~642 PeriodNav `children` prop no longer exists: say the centre column holds the back button while page is 1. (3) ~666 repeats fake-backend.ts's header: keep only the contract, leave details to the header. (4) ~159 drop the implementation sentence about Outcome::started (or move to the timeline.rs Code layout entry). (5) fake-backend.ts header line 22: say timeline edits do join through the shared rules.
- **Outcome:** Five stale statements fixed (planned rules, PeriodNav, fake-backend bullet, Outcome::started, fake header); evaluated: accept

### [2026-10-12 03:43:56] store.rs: Task::stretch_secs and one tracked_secs branch in update_task (low priority) (medium)
Completed 2026-10-12 05:46.
Goal: evaluation
Stretch sum written in 6 places (store.rs 272, 281, 286, 468, 701; timeline.rs:55 stretch_sum; store/tests.rs 83, 572): add `Task::stretch_secs()` and use it. update_task (~688-702) sets tracked_secs twice: one branch (with stretches: trim to round(duration).min(sum) when edited, then sum; without: min rule), merge the two comments. Test cleanups in store/tests.rs: `stretch` (444) and `span_of` (559) identical, keep one; rename test at 43 and 484; fold 71 into 462/494. Timeline.ts: duePlanEnd checks use `!== undefined` consistently (178 uses truthiness); keep the draw-only comment on the interface field only. timeline.test.ts: drop `blk` for `blockOf`; merge test at 99 with 684. e2e: `emitTick(page, {taskId, elapsedSecs, plannedSecs})` helper in e2e/helpers.ts for the 15 timer-tick emits.
- **Outcome:** Task::stretch_secs added and used, update_task sets tracked_secs once, tests deduped, emitTick helper in 4 places; evaluated: accept

### [2026-10-12 02:32:42] Small cleanups: TimerButton action, TimelineMenu guards, popup.rs (low priority) (medium)
Completed 2026-10-12 05:46.
Goal: evaluation
TimerButton.svelte:27-35 nested ternary → `currentTimerAction($timer)` in tracking.ts beside `timerAction` with a unit test; fold `recording`/`tint`. TimelineMenu.svelte: shorten the stale doc comment, merge the two guard effects (46-55), drop the redundant `tasks.some` (65). popup.rs:116-132 comment on the double `position_bottom_right` in `show_now`; collapse the four `#[cfg(mobile)]` stubs (155-173); fix OVERRIDE doc comment line break.
- **Outcome:** currentTimerAction + test, TimelineMenu guards merged, popup.rs stubs collapsed; evaluated: accept, fast + UI specs pass

### [2026-10-12 04:50:28] Fake backend: place_task_at starts no timer; one sortStretches helper; isBreak in blocksOf (low priority) (medium)
Completed 2026-10-12 05:50.
Goal: evaluation
e2e/fake-backend.ts: (1) place_task_at ignores `running: true` from placeTask (Rust begins timing + start_day): set state.timer and startDayIfNeeded, or list in header (check no e2e spec depends on it; place-task.spec.ts line 6). (2) remaining time from stretch sum vs Rust's task.tracked_secs: match or document. (3) one `sortStretches(task)` helper for the copies at ~419, 751, 758, 796, 543. (4) set isBreak in blocksOf. (5) let applyChanges handle `added` changes so place_task_at is just applyChanges(res).
- **Outcome:** Header documents timer/day difference, sortStretches helper, isBreak in blocksOf, applyChanges handles added; evaluated: accept, full UI suite passes

### [2026-10-12 04:50:28] Rust tests: test place_task_with starts the day; shared test helpers; rename shadowing wrappers (low priority) (medium)
Completed 2026-10-12 05:50.
Goal: evaluation
(1) tracking/tests.rs with Harness::without_day(): place a task reaching now via place_task_with, assert the day started and day-changed was sent. (2) `at`, `new_task`, `span`/`span_of`, task lookup duplicated in day/store/tracking tests: one #[cfg(test)] test_util module. (3) timeline/tests.rs ~938-947 wrappers place_task / move_block shadow the real fns: rename (place_n / move_n) or comment. (4) timelineRules.ts: move `solid`, `change`, `removal` (254-264) up beside `occ` / `fullyPlanned`.
- **Outcome:** Day-start test, shared test_util module, wrapper comment, timelineRules helpers moved; evaluated: accept

### [2026-10-12 05:50:16] Planned time thrown off by resizing (medium)
Completed 2026-10-12 05:59.
Goal: G-1012-0542
> Reply under "Raising duration adds no tracked time" (2026-10-12 03:36):
> a: yes, but I see that sometimes the planned time is thrown off by resizing. Look at test 5, it has 0:40/0:45 with no planned time visually placed in the timeline, I can also get it to be 0:35/0:30, 35 minutes tracked but somehow planned 30?

Timeline bug (planned/tracked time after resizing a block, `timeline.rs` / `timelineRules.ts`). Find how resizing leaves a stretch with tracked 0:40 of 0:45 planned but no planned part drawn, or tracked 35 / planned 30 (planned should never be less than tracked while the task is planned beyond it as stated, and shown counters must match what the strip draws). Fix in Rust and the TS mirror, add cases to `timeline/cases.json` and tests, keep behaviour otherwise unchanged. Fast tests must pass.
- **Outcome:** Resize now sets planned = tracked + drawn planned parts exactly (Task::fit_duration, TS fitDuration, 6 cases, e2e test); stop/switch rounding left, asked Mike

### [2026-10-12 03:31:13] e2e and test.py hygiene (low priority) (medium)
Completed 2026-10-12 06:04.
Goal: evaluation
Add `timelineStrip(page)` to e2e/helpers.ts (the locator `getByRole('list', { name: /timeline/i })` is written 26×; task-timeline.spec uses `/^Timeline of/`). fake-backend.ts: `findStretch(taskId, stretchStart)` for delete_stretch / set_stretch_range, and a `ref()` helper for `{taskId, start: Date.parse(...)}`. scripts/test.py: docstring says `format`, keys are prettier/rustfmt; reject unknown `--only` names (typos exit 0 today). Split src/lib/timeline.test.ts: resizePreview / planned-time editing tests move to timelinePreview.test.ts / timelineRules.test.ts; merge the two "now line" describes. Timeline.svelte ~503-519: render the drag label once (if not already done by the timelineDrag simplification task).
- **Outcome:** timelineStrip/findStretch/ref helpers, test.py rejects unknown --only, timeline tests split; fast + ui pass

### [2026-10-12 04:35:48] cases.json: one array and one Rust runner (low priority) (medium)
Completed 2026-10-12 06:04.
Goal: evaluation
`cases` and `plannedCases` no longer mean different things. Merge into one array (optional `rustOnly` flag for `range` / `addPlanned`), one runner in timeline/tests.rs (replace `the_shared_cases` 518-690 and `the_planned_cases` 968-1093), drop the MIRRORED / PLANNED filter in timeline.cases.test.ts ~52-54, compare only numeric keys of the `_note`. Replace the test wrappers (tests.rs 874-935) by one `normalised_edit(s, t, f)` so planned edits also run `changes::normalise`; make `move_block` / `delete_block` take `&StretchRef`. Update PROJECT.md.
- **Outcome:** One cases array (rustOnly flag), one Rust runner, normalised_edit; move_block/delete_block &StretchRef left (production Rust edit)

### [2026-10-12 06:12:50] Cases skip flags, test file split, e2e fake helpers, PROJECT.md corrections (low priority) (medium)
Completed 2026-10-12 06:12.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) cases.json: add a `tsOnly` flag instead of Rust sniffing `continued` (tests.rs ~612-620); fix the stale `Case` comment (timeline.cases.test.ts:34) and `_note`: the 3 sub-ms resize cases (127-129) are `rustOnly` because the TS time() has no fractional seconds. (2) TS tests: preview tests (keyStop, movePreview, resizePreview, planEndPreview) → timelinePreview.test.ts, `nextStop` → timelineRules.test.ts, `mergeOthers` → timeline.test.ts. (3) e2e: `fakeTask(page, idOrTitle)` in helpers.ts replacing the `(window as any).__fake.tasks.find` (6 places), `taskStrip` helper for `/^Timeline of/`, drop the alias in timeline-menu.spec.ts:6; fake-backend: one `settle(task, deltaSecs)` for the 4 repeated `adjustTracked; sortStretches; fitTask; settleTask` sequences and one `isBreakTask(t)`. (4) PROJECT.md: line ~346 duration comment (after a timeline edit a resting task has tracked + planned parts exactly); split the ~900-word Data Model paragraph ~378 into bullets and move timeline rules to the timeline section, list all rustOnly kinds; ~663 add resize_planned↔resizePlannedEnd, fit_duration↔fitDuration, add_planned↔planTask (planTask has no shared cases) and that Rust skips TS-only cases; ~648 `*_with` pattern also in timeline.rs, mention test_util.rs and scripts/test.py; ~562 helpers.ts entry lists all its exports. Behaviour unchanged.
- **Outcome:** tsOnly flag, test files split by subject, e2e fakeTask/taskStrip, fake-backend settle/isBreakTask, PROJECT.md corrected; fast + ui pass

### [2026-10-12 06:13:12] Placing a task: past = fully tracked, future = fully planned segment (big)
Completed 2026-10-12 06:23.
Goal: G-1012-0557a
> I have made many tasks about planned time missing from the timeline, let me correct my definition once again. I changed my mind, when a task has a segment in the past, that segment can only be fully tracked (this is true right now even though I treated it so far as if it was a bug). From now on that will be the rule, planned time also doesn't need to be in the timeline, say I planned to work on a task for 1 hour, I spend half an hour on it and then was moved to a different task, I still need 30 minutes to complete this task or to complete my planning, I can then drag the task in the future to plan the rest of the time left (meaning the plan time 30m will become a new segment fully planned-time not tracked time when placed in the future). So placing a task always places it's remaining planned time, if placed in the past, it is fully tracked unless other tasks limit it (if restricted in space the rest of the time becomes planned time not in the timeline), if placed in the future, it entirely becomes a planned time segment (which if not clear, doesn't affect the planned time at all, it's just a planned segment)

Implement the rule in timeline.rs and its TS twin (timelineRules.ts / timelinePreview.ts, shared cases in timeline/cases.json): a segment in the past is fully tracked (no planned tail in the past); planned time need not be on the timeline; placing a task places its remaining planned time (past: tracked, limited by neighbours, the rest stays planned time off the timeline; future: one fully planned segment, planned time total unchanged). Update tests, e2e fake backend, PROJECT.md. Do this before the next two tasks (lock removal, planned colour).
- **Outcome:** Past drop is fully tracked and keeps the plan; future drop is one fully planned segment; planned time is kept by every timeline edit and only raised when tracked time exceeds it. Rust + TS twin + shared cases, e2e, PROJECT.md. Accepted by deep-evaluator.

### [2026-10-12 06:13:12] Edit tracked time in past segments without locking (big)
Completed 2026-10-12 06:36.
Goal: G-1012-0601
> the last observation has made it clear, we in fact don't need to be able to lock anymore to edit tracked time within a segment, if it's in the past, it's fully tracked time

After the placing-rule task: a past segment's tracked time is editable directly (resize edges / range) without a lock step; remove the lock UI and state that become unused (keep saved fields backward-compatible, `#[serde(default)]`). Update tests, e2e, PROJECT.md.
- **Outcome:** Lock removed: every block with tracked time has direct start/end handles (snapping, stealing); fully planned past blocks get a tracked-end handle; right-click menu no longer has Lock (task-page strips have none). Accepted by deep-evaluator.

### [2026-10-12 06:37:22] Drag-ball gets stuck when dragging the active task (medium)
Completed 2026-10-12 06:41.
Goal: G-1012-0627
> Dragging the active task I got the drag-ball to get stuck<br>
> ![img-1012-062703.png](Images/img-1012-062703.png)

Timeline bug (timelineDrag.svelte.ts / Timeline.svelte; screenshot at `Project Overview/Images/img-1012-062703.png`). Find why the drag ball stays stuck (drag state not cleared, e.g. pointerup/cancel lost or the running block re-rendering mid-drag) when dragging the active (running) task, fix it, add a test (vitest and/or e2e). Do this before the other timeline tasks.
- **Outcome:** dnd.ts draggableTask ends drag and removes ball on pointerdown/up/move-without-button; e2e test added; fast + drag-drop UI spec pass

### [2026-10-12 06:12:50] Rust: settle owns the planned-time refit; drop stretch_sum; test helpers (low priority) (medium)
Completed 2026-10-12 06:47.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) timeline.rs: `settle` also `touch`es a timed task whose planned_secs changed, so `resize_planned` / `add_planned` (~849-853, 962-965) and `set_tracked_range` (~920) use `let before = sums(store); …; settle(…)` and the fit rule lives in one place. (2) Delete `stretch_sum` (timeline.rs:58) → `t.stretch_secs()` (also timeline/tests.rs 4 uses). (3) Rename `Task::planned_secs` (store.rs:184) to `plan_ahead_secs` (it collides with Timer / WeekStats `planned_secs`), and its TS twin; export `plannedSecs(stretches)` from timelineRules.ts, build `fitDuration` on it, use it in e2e/fake-backend.ts:403. (4) tracking/tests.rs: replace `secs_of` (891), `secs` (1168) and the sum in `assert_tracked_is_stretch_sum` (1433) with `Stretch::secs` / `Task::stretch_secs`. (5) the_shared_cases (timeline/tests.rs 548-762): one `normalised_edit` call (match yields the closure), helpers for the `time` parser and store-building, drop `let nowf = now`, `build` branch honours planEnd, compare `minutes` with a tolerance. Behaviour unchanged; timeline.rs edits are Rust saved-code edits (no struct change). Fast tests pass.
- **Outcome:** resize_planned/add_planned use sums+settle, stretch_sum dropped, Task::plan_ahead_secs rename, test helpers deduped; on_day cuts plan_end; plannedSecs TS twin dropped as dead code. Accepted by deep-evaluator.

### [2026-10-12 06:13:12] Planned-time segment: stronger fill, outline in the filler colour (medium)
Completed 2026-10-12 06:49.
Goal: G-1012-0557
> I don't like how the planned but not tracked time looks, I believe the color shouldn't be this faint and the outline might look better if it was the same color as the filler color (also fainted outline)

Timeline.svelte: raise the planned fill opacity (less faint) and draw the planned outline in the task's filler colour, itself at a faint opacity. Do after the two tasks above (same file). UI evaluation: e2e/desktop/timeline.spec.ts, timeline-menu.spec.ts, task-timeline.spec.ts; screenshot.
- **Outcome:** Planned fill opacity 20→40, outline in filler colour at 60%; accepted by deep-evaluator with UI specs

### [2026-10-12 06:12:50] timeline.rs: one `edit` helper for the `_with` command wrappers; one `clock` function (low priority) (medium)
Completed 2026-10-12 06:53.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) timeline.rs:986-1113: add `edit(app, f)` doing apply + now + record; six `_with` wrappers go, keep `place_task_with` and `resize_stretch_with` (used by tests). Check Tauri commands still compile. (2) One `clock(t: Date | number)` in src/lib/dates.ts replacing tracking.ts:73 `clock` and timeline.ts `hhmm` / `clock` (~10 callers). Behaviour unchanged.
- **Outcome:** edit() replaces six _with wrappers; single clock() in dates.ts; place_task uses timed(); accepted by deep-evaluator

### [2026-10-12 06:58:03] Rust: Stretch::set_span, remaining_secs, Plan::pick, Timer::started, StretchRef everywhere (low priority) (medium)
Completed 2026-10-12 07:03.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) `Stretch::set_span(start,end,plan)` used at timeline.rs ~159-162, 596-599, 661-664, 941-944, 992-993 (set_plan drops the plan unless end is set first). (2) `Task::remaining_secs()` (FALLBACK_SECS fallback) for timeline.rs ~736 and ~826; TS twin `remainingMs` used by timelineDrag ~271 and e2e/fake-backend.ts ~802-806. (3) a `settled(...)` helper for the six `let before = sums(store) … settle` edits (~502-1001) incl. the touch fallback. (4) `Timer::started(task_id,&TimerStart)` for tracking.rs ~116 and timeline.rs ~793. (5) all pure edits and `locate` take `&StretchRef`; rename `resize_with_steal` to `resize`. (6) `Plan::pick(&self,want)` (~504, ~871); store.rs:276-281 `joins` uses `Time` and `blocks::local_date`; timeline.rs:107 `ms()`. Absorbs the two older Rust timeline.rs tasks (set_span / StretchRef): do as one. Behaviour unchanged.
- **Outcome:** Done: set_span, remaining_secs, settled, Timer::started, &StretchRef, EdgeStops::pick, resize rename. Evaluated: accept.

### [2026-10-12 06:58:03] TS mirror for set_tracked_range / add_planned; drop rangeEnd and rustOnly cases (low priority) (medium)
Completed 2026-10-12 07:03.
Goal: evaluation
Long-term evaluation 2026-10-12. `set_tracked_range` and `add_planned` (timeline.rs ~900-1003) have no TS mirror: `rangeEnd` (timelineDrag.svelte.ts ~154-162) is an untested third copy and e2e/fake-backend.ts ~772-789 skips them (comment lines 30-33). Add `setTrackedRange` / `addPlanned` to timelineRules.ts, a `rangePreview` in timelinePreview.ts replacing `rangeEnd`, route the fake's `set_stretch_range` / `add_planned_segment` through `applyChanges`, drop `rustOnly` from the 11 range/addPlanned cases (keep the 3 sub-millisecond), add their kinds to the dispatch in timeline.cases.test.ts. Supersedes the `rangeEdge` part of the "rangeEdge to a pure tested function" task: do together with it. Behaviour unchanged.
- **Outcome:** Done: setTrackedRange/addPlanned mirrors, rangePreview, fake via applyChanges, rustOnly dropped. Evaluated: accept. No start-edge range drag exists.

### [2026-10-12 06:58:03] timelineDrag: resize `mode` instead of two booleans; one drag label; keyResize uses injected now (low priority) (medium)
Completed 2026-10-12 07:08.
Goal: evaluation
Long-term evaluation 2026-10-12. Replaces `plan`/`range` booleans (timelineDrag.svelte.ts ~45-48) by `mode: 'edge'|'plan'|'range'` and one `target(d, want)` per mode used by `shown`, `dragLabel`, `endResize`, `keyResize` (overlaps the "simplify resize modes" task: do as one). `keyResize` ~478 uses `Date.now()` where the rest uses injected `now()`. Timeline.svelte ~482-498: one `drag.label` getter, one span; `dayMs` (~104-108) uses `fromDateKey`. Remove unused `type TimelineDrag` (~657). Behaviour unchanged (keyResize now() fix aside).
- **Outcome:** Done: mode + target(), one drag.label, now(), isBlock/handleTime. Evaluated: accept; UI suite passed.

### [2026-10-12 06:58:03] e2e: shared drag helpers, column, fake settle; split timeline.rs / tests.rs (low priority) (medium)
Completed 2026-10-12 07:08.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) e2e/helpers.ts: `pxPerMin`, `dragHandleBy(page, handle, minutes, pxPerMin, {release})` replacing the copies in timeline.spec.ts (~46-53, 105-115, 155-165, 326-334, 347-361, 479), task-timeline.spec.ts ~40, place-task.spec.ts ~23; one `column` (breaks, drag-drop, quick-add specs, place-task ~26); `localDateKey` / `clockOf` import `toDateKey` / `clock` from src/lib/dates. (2) fake-backend.ts `applyChanges` (~448-454) calls `settle`. (3) Mechanical split: timeline.rs placing (`place_task`, `plan_task`, `add_planned`, `FALLBACK_SECS`) → `timeline/place.rs`; shared-case runner of timeline/tests.rs → `timeline/cases.rs` with one `drawn()` helper. Do after the Rust task above. Behaviour unchanged.
- **Outcome:** Done: e2e helpers and fake settle (Rust file split not done, stays open). Evaluated: accept; UI suite passed.

### [2026-10-12 05:05:22] Stepper and PROJECT.md cleanups (rangeEdge part done by the TS mirror task) (low priority) (medium)
Completed 2026-10-12 07:08.
Goal: evaluation
(2) DurationStepper / CurrentTimer use DURATION_STEP; TimerCard uses canAdjustDuration; popup -15m `disabled` at the minimum; simplify canAdjustDuration to `!view.onBreak && (view.tracking || view.overTime)`. (3) PROJECT.md: line ~378 planned rules (only range / addPlanned Rust-only), line ~258 popup stepper shown in overtime (also ~310, ~492), update ~161 / ~535 for the new rangeEdge home.
- **Outcome:** Done: DURATION_STEP, canAdjustDuration, popup -15m disabled, TrackingDot tone. Evaluated: accept; popup disabled-state test missing.

### [2026-10-12 03:31:13] Dedupe small frontend helpers (low priority) (medium)
Completed 2026-10-12 07:12.
Goal: evaluation
(1) One `clock` function: timeline.ts `hhmm` + `clock(ms)` duplicate tracking.ts `clock(d)`; keep one, update imports in Timeline.svelte / timelineDrag. (2) ±15 min: DurationStepper `step=0.25` and CurrentTimer `min={0.25}` use `DURATION_STEP`; TimerPopup's −15m gets `disabled` at the minimum like TimerCard. (3) timeline.ts `px` closure in layoutTimeline = `pxOf`; quarter-hour floor repeated vs `originAt`. (4) `Span` interface → `Pick<TimelineBlock,…>` exported. (5) Timeline.svelte: `blockGradient` computed once per block via `{@const}`, constants in one block, `isLocked` compares a precomputed ms, name the magic `6` handle width. TimerButton: drop dead `recording ? 'text-nord11'` branch, give TrackingDot a `tone` prop instead of `tracking={false}` for red. Behaviour unchanged.
- **Outcome:** Span Pick, floorQuarter, px→pxOf, gradient {@const}, constants block, canAdjustDuration simplified, popup −15m disabled test; rest already done. Deep-evaluator accepted.

### [2026-10-12 07:08:29] Split timeline.rs placing code and tests.rs case runner; popup -15m disabled test (low priority) (medium)
Completed 2026-10-12 07:12.
Goal: evaluation
Mechanical split: timeline.rs placing (`place_task`, `plan_task`, `add_planned`) -> `timeline/place.rs`; shared-case runner of timeline/tests.rs -> `timeline/cases.rs` with one `drawn()` helper; fix stale rustOnly comment at tests.rs ~626 (only the 3 sub-millisecond range cases are rust-only). Add an e2e/desktop/popup.spec.ts test: a 15-minute task has "Subtract 15 minutes" disabled. Optional: drop the redundant `!view.onBreak &&` in canAdjustDuration and the needless `tone` prop of TrackingDot. Behaviour unchanged.
- **Outcome:** place.rs and cases.rs split out, stale comments fixed, popup test added by the frontend task. Deep-evaluator: fix needed for 3 stale comments only; fixed, fast suites pass.

### [2026-10-12 04:03:05] Timeline.svelte planned-part snippet; e2e helpers; images.py (low priority) (medium)
Completed 2026-10-12 07:20.
Goal: evaluation
Timeline.svelte ~412-449: `{#snippet plannedPart}` with `{@const}` rounding, named PLAN_FRAME_PX instead of `planFill - 2`, share with the muted outline (~349-357), `drag.offsetOf(block)` once. Give the two planned fill layers data-testid (`timeline-planned-fill` / `timeline-planned-past`) and assert on those in e2e/desktop/timeline.spec.ts instead of `.opacity-20/25`. e2e: `notesStretch(start,end,planEnd)` fixture (4 copies), `fakeTask(page,id)` helper (4 copies), `dragBy(page, locator, dx, steps)` (~7 copies). scripts/images.py: if `move` stops part-way the copy stays and the next sweep copies again under `-2` (reuse the copy with identical bytes); guard `image.stat()` at ~146.
- **Outcome:** PLAN_FRAME_PX, offsetOf once, planned-fill/past test ids + asserts, dragBy helper, images.py resume/guard; plannedPart snippet and sharing with muted outline skipped on purpose (markups differ, single use); added planned-past test

### [2026-10-12 07:15:02] Shared DurationButtons; start-time display; currentTimerAction(null) (low priority) (medium)
Completed 2026-10-12 07:22.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) −15/+15 buttons written three times (TimerCard.svelte:122-134, TimerPopup.svelte:201-219, DurationStepper buttons): one shared component. (2) CurrentTimer.svelte:57 and TimerCard.svelte:91 use toLocaleTimeString: use `clock()` like the rest. (3) tracking.ts:40-43 `currentTimerAction(null)` returns 'pause': return null when !timer. Behaviour otherwise unchanged; popup and phone UI specs.
- **Outcome:** Shared DurationStep component (minus prop keeps popup hyphen), clock() in CurrentTimer/TimerCard, currentTimerAction(null) returns null, changeDuration removed

### [2026-10-12 07:15:02] CurrentTimer rename via renameTask; place_task uses `now`; planTask via addPlanned (low priority) (small)
Completed 2026-10-12 07:25.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) CurrentTimer.svelte:15-20 `saveTitle` calls updateTask directly, skipping the same-day-twin question (PROJECT.md "Renames always go through `renameTask`"): use `commitTitle` from `$lib/rename`. (2) place.rs:89 `begin_timing(..., &crate::tracking::today_key())` reads the wall clock although `place_task` takes `now`: use `crate::day::date_key(now)`; bind `now.fixed_offset()` once (lines 29, 32). (3) timelineRules.ts:545-548 `planTask` should `return addPlanned(...)` like Rust's plan_task. (4) Same refusal order in Rust `resize` (timeline.rs ~530-543: fully-planned refusal before edge_stops) and TS `resizeStretches` (~300-305).
- **Outcome:** CurrentTimer saveTitle uses commitTitle; place_task uses passed now for day key; planTask returns addPlanned; TS resizeStretches refusal order matches Rust. Gap: no e2e for renaming via header title (Suggestion)

### [2026-10-12 03:43:56] Label vs drawn plan for the running block; PROJECT.md header layout (low priority) (small)
Completed 2026-10-12 07:26.
Goal: evaluation
(1) timeline.ts blockLabel (~251) says "planned until 12:20" from raw duePlanEnd while layoutTimeline (~359-364) cuts the drawing at the next block (12:00); e2e/desktop/timeline.spec.ts ~433-443 asserts this. Decide (label from the cut end via `drawnPlanEnd` on PlacedBlock, or document that the label is the timer's due time). (2) PROJECT.md lines ~75, 111, 640, 642: header is one centred row, the back button follows the title (PeriodNav.svelte:28-37). Check visually whether arrows shift sideways when page 2 adds the back button; if unwanted reserve the space. (3) Split the ~900-word timeline bullet at PROJECT.md ~149, adding a "Running block's plan" sub-bullet.
- **Outcome:** Label kept as timer due time, documented in blockLabel comment and PROJECT.md; PeriodNav arrows do not shift (grid), PROJECT.md header text already right; timeline bullet split with Running block's plan sub-bullet

### [2026-10-12 06:58:03] Stale comments; api.ts takes epoch ms; placeDrop single path (low priority) (small)
Completed 2026-10-12 07:32.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) Stale docs: store.rs:217 (`add_stretch` not the only place), store.rs:85-86 (tracked time equals the stretch sum), store.rs:91 (a stretch may be fully planned), timelineRules.ts:5 (`resizePreview` is in timelinePreview.ts), api.ts:84 `placeTaskAt` doc. (2) api.ts timeline functions take epoch ms and convert inside; export one `StretchRef` type (callers in timelineDrag ~349-575, Timeline.svelte ~357, ~397). (3) Check whether `placeDrop` (timelineDrag ~337-352) calling `addPlannedSegment` for future drops was deliberate; if not always call `placeTaskAt` and drop `placePlan`. If it was deliberate, comment why. (4) PROJECT.md: rule layers (timeline.rs reference, timelineRules.ts mirror, cases.json contract, rustOnly/tsOnly), the three handles, placing a task (past tracked / future planned), the duration rule after a timeline edit.
- **Outcome:** Stale comments fixed; api.ts timeline functions take epoch ms + StretchRef; placeDrop always place_task_at, placePlan and unused add_planned_segment command removed; PROJECT.md rule-layers/handles/placing bullets; e2e place-task spec updated

### [2026-10-12 07:15:02] timelineDrag: one commit path, ResizeMode passed directly (low priority) (medium)
Completed 2026-10-12 07:35.
Goal: evaluation
Long-term evaluation 2026-10-12. timelineDrag.svelte.ts: `new Date(x).toISOString()` ~10 times (module-level `iso` or api.ts takes epoch ms); `commit`/`commitRange`/`commitPlan` (405-427) → one `send(mode,…)`; drop `const c = placePlan` (338); export `TimelineLayout` from timeline.ts instead of `ReturnType` (line 45). Finish the mode refactor: export `ResizeMode`, `handle` snippet in Timeline.svelte takes `mode` ('edge'/'range'/'plan' at ~437,442,446), delete `modeOf`; `handleTime` (timeline.ts:435) takes mode. Import `Edge` instead of re-spelling `'start'|'end'` (api.ts:58, timeline.ts:437); move `QUARTER` next to `STEP` in timelineRules.ts. Behaviour unchanged.
- **Outcome:** send(mode,...) replaces commit/commitRange/commitPlan, ResizeMode in timelineRules, handle snippet/handleTime/startResize take mode, modeOf removed, TimelineLayout exported, Edge imported, QUARTER next to STEP. Optional: isResizing could be drag.mode===mode

### [2026-10-12 07:37:14] Task card record button left of the title, pulsing green while recording (small)
Completed 2026-10-12 07:39.
Goal: G-1012-0730
> you forgot to move this record button to be left of the title<br>
![img-1012-072750.png](Images/img-1012-072750.png)<br>
it also needs to be pulsing green when recording to be in-line with the one used in the progress bar and the popup

The record dot (TimerButton in the task card, grey at the card's top right in the screenshot) goes to the left of the title; while the task records it is green and pulses like the status dot in the progress bar and the popup (same animation, shared if one exists). Update `PROJECT.md` where it says red dot.
- **Outcome:** Dot moved left of title, green pulsing TrackingDot while recording

### [2026-10-12 07:37:14] Timer bar fills the space beside the title (small)
Completed 2026-10-12 07:39.
Goal: G-1012-0730a
> The progress bar needs to resize according to the free space it has from the title<br>
![img-1012-072936.png](Images/img-1012-072936.png)

In the today timer card (and wherever the same row is used) the squiggly bar takes the free width between the title and the time instead of a fixed width, and shrinks when the title is long (title truncates only when the bar is at its minimum).
- **Outcome:** size=1 on title input in CurrentTimer so bar takes free width

### [2026-10-12 07:15:02] Rust: timeline commands module, fmt_time, Stretch::spanning; PROJECT.md fixes (low priority) (medium)
Completed 2026-10-12 07:43.
Goal: evaluation
Long-term evaluation 2026-10-12. (1) timeline.rs 846-989 (record/edit/*_with/commands) → timeline/commands.rs; `timed` (333) moves to place.rs; commands take `block: StretchRef` consistently (needs api.ts change; saved fields unchanged). (2) store.rs: one `fmt_time(Time)` for the 3 inlined copies in set_span/set_plan (138-149); `Stretch::spanning(start,end,plan)` for place.rs:172; `add_span` takes `Time` (place.rs:78,94; store.rs:261); fix stale doc store.rs:238. (3) cases.rs:233-245 `drawn` takes `&[Block]`; timeline.cases.test.ts:95 comment. (4) PROJECT.md lines ~536 (delete_stretch missing), 538 (move "shared rule" note to carve_after/before), 540 (edge_stops → EdgeStops::pick, settled/touch), 571 (e2e helpers list), 590 (timelineRules.ts list), 672 (place_task in place.rs), 673 ("addPlanned cases run only in Rust" is false). Behaviour unchanged.
- **Outcome:** commands.rs split, fmt_time, Stretch::spanning, block: StretchRef in api.ts, PROJECT.md fixes; deep-evaluator accepted
