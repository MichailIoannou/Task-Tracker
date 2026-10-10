# Task Tracker - Pending Tasks

The work queue: **pending** tasks only, written by the Orchestrator from the goals in `GOALS.md` (roles and rules in `LOOP.md`).

**How to use this file (keep this section unchanged as tasks are added/removed):**
- **Entry:** `### [YYYY-MM-DD HH:MM:SS] Task title (small | medium | big)`, then a `Goal: G-…` line (`Goal: evaluation` for a finding of a long-term evaluation), a short description and acceptance criteria so it can be picked up cold. Every goal has at least one task; a big goal has several, in the order they must be done.
- **Done:** `python3 scripts/loop.py done "<title start>" "<outcome>"` moves the whole entry to `COMPLETED-TASKS.md`; nothing is checked off or left here.
- **Order:** top to bottom, but entries may be moved when priorities shift.
---
## Tasks

### [2026-10-10 01:05:00] Left over when the loop of 2026-10-09 / 10 was stopped (token budget)
- **APK:** build one (`bun run publish:android`) — now also needed for the notification wave change of 2026-10-10 12:42 (PENDING-VERIFICATION.md). The newest, `Publish/Task-Tracker-2026-10-10-00-05.apk`, lacks the read-only phone timeline, the minimum-segment setting, the themed number / date controls, vibrancy and the contrast default.
- **Undo for timeline edits (idea, medium):** one level of undo after a resize / move / swap / consume, since they change tracked time.

### [2026-10-10 11:40:00] Timeline blocks: one rule in TypeScript and Rust for the open-block merge and day clipping (small)
Goal: evaluation
Long-term evaluation of 2026-10-10 (timeline code). The two places where the frontend and the backend build blocks differently: (1) the open block is merged into the last saved stretch in Rust only if `os >= a && os <= b + 1s` (`timeline.rs:139`), in TS whenever `start <= last.end + 1000`, pulling `last.start` back (`timeline.ts:125`); (2) TS `buildBlocks` clips a stretch crossing midnight to each day, Rust `blocks()` keeps it only on the day it starts (`timeline.rs:179`), so an edit of the second day's part is refused ("That block no longer exists", `Timeline.svelte:169`).
State 2026-10-10 13:08: part (1), the open-block merge condition, is done (`taskSpans` now uses the Rust condition, with the stretch-merge task). Part (2), day clipping of a stretch that crosses midnight, is still open.
- Acceptance: one merge condition and one clipping rule on both sides; `timeline/cases.json` gets cases for block building so the shared table covers it.

### [2026-10-10 12:36:00] Totals: count the running task at its tracked time instead of its plan? (small, waiting for Mike's answer)
Goal: G-1010-1123c
The only display that differs from the segment sum after a carried-over minimum segment: column / day / week totals (`taskSecs` in `src/lib/totals.ts`) count the running task at its planned duration. If Mike answers yes to the Agent Question of 12:36: use tracked time (live elapsed for the running task) in `taskSecs`, let `StatusColumn` / `DayColumn` / `WeekStats` follow the live timer for the running task only, update PROJECT.md (the "counts at its plan" sentences). If no: close the goal with the explanation.
- Acceptance: with a task running, the header equals the sum of the cards' "spent" (for tracked tasks); vitest for `taskSecs` / `sumSecs`.

### [2026-10-10 13:12:10] One `normalise` after every operation; the merge and the timer shift written once (medium)
Goal: evaluation
Long-term evaluation (13:10). The invariants (tracked = stretch sum; no touching stretches of one task per day; day start = earliest block; the timer's elapsed follows tracked changes; a resting task's duration re-derived) are enforced in scattered places: the merge has five call sites (`apply`, `settle`, `move_block`, `swap`, `migrate`), the timer shift `r.elapsed_secs = (r.elapsed_secs + d).max(0)` four copies (`changes.rs:114`, `timeline.rs:240`, `:257`, `store.rs:327`), the duration line two (`store.rs:369`, `timeline.rs:245`), and `merge_touching` exists in two modules with different signatures. Do: (1) `changes::normalise(store, timer, changes)` — merge, then day trim, then the saved-timer capture — with a doc comment listing the invariants, order and reasons, called from `apply`; (2) `merge_adjacent_stretches(&mut self, timer)` returning the changed tasks and whether the timer moved, instead of the `shift_timer` closure; (3) drop the merge calls from the pure timeline functions and let the tests / case runner normalise through a `#[cfg(test)]` wrapper (check first that nothing calls them outside `apply`); say in `joinTouching`'s comment that the TS copy exists because previews have no `apply`.
- Acceptance: no behaviour change; cargo test and the shared cases pass.

### [2026-10-10 13:12:30] Small leftovers of 2026-10-10 (small)
Goal: evaluation
(1) `e2e/fake-backend.ts` header (lines 1-13) still says "no rounding rules": update it and list the known differences from Rust in one place (no clamp of the minimum segment, no late-start lead-in, the running block not derived from the timer, the window frame following the setting at once, no crediting on a normal task switch). (2) "Loop 1" of 2026-10-09 (done) has 3600 s tracked and no stretches — time from before stretches existed; decide whether such tasks should get a stretch on load or be left (ask Mike only if it shows as a problem on the timeline). (3) A rolling backup of data.json (one copy per day) — there is still no general backup; ask Mike. (4) The TS rules skip the merge when one of the two blocks is running while Rust merges the saved part: the preview can show two blocks for a moment.
