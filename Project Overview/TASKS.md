# Task Tracker - Pending Tasks

The work queue: **pending** tasks only, written by the Orchestrator from the goals in `GOALS.md` (roles and rules in `LOOP.md`).

**How to use this file (keep this section unchanged as tasks are added/removed):**
- **Entry:** `### [now] Task title (small | medium | big)` (the Orchestrator writes the word `now`; `scripts/loop.py` replaces it with the real time, so a listed task reads `### [YYYY-MM-DD HH:MM:SS] …`), then a `Goal: G-…` line (`Goal: evaluation` for a finding of a long-term evaluation), a short description and acceptance criteria so it can be picked up cold. Every goal has at least one task; a big goal has several, in the order they must be done.
- **Done:** `python scripts/loop.py done "<title start>" "<outcome>"` moves the whole entry to `COMPLETED-TASKS.md`; nothing is checked off or left here.
- **Blocked:** a task that cannot go on without Mike (an answer, a decision, a device) gets a line `Status: blocked - <what is needed>`; the loop does not count it as work, and it is not started. When the blocker is gone, delete the line.
- **Order:** top to bottom, but entries may be moved when priorities shift.
---
## Tasks

### [2026-10-15 12:32:08] Break dragged into a short gap gives "That time is taken" instead of shrinking (medium)
Status: blocked - could not reproduce; need Mike's data around the drop (see Agent Questions)
Goal: G-1015-1231
> Dragging a break to be between a segment and current time (space between is less than 15 minutes) the break segment doesn't expand to just the limited time space it has, it instead gives me error "That time is taken"

A break dropped into a gap between a segment and the current time that is shorter than the break's minimum (15 min) should take just the room that gap has (shrink to fit) instead of being refused with "That time is taken". Fix the Rust rule (`timeline.rs` / `timeline/place.rs`) and its TS twin (`timelineRules.ts`, `timelinePlace.svelte.ts`, `timelineDrag.svelte.ts`) consistently, add cases to `timeline/cases.json` (shared by both sides) and a test for the drag path. Timeline behaviour: big-task-agent, deep-evaluator.
