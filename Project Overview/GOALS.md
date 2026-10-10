# Task Tracker - Goals

What Mike wants done, one entry per thing: a bug he reported, an observation, or an answer that asks for work. Goals are written by the **Bookkeeper** from `LIVE-NOTES.md` (and from replies in `PENDING-VERIFICATION.md`) and broken down into `TASKS.md` by the **Orchestrator** (see `LOOP.md`). A goal says *what* and *why* in Mike's words; *how* belongs in the tasks.

**How to use this file (keep this section unchanged as goals are added/removed):**
- **Adding a goal (Bookkeeper):** append to the bottom of the Goals list:
  ```
  ### [YYYY-MM-DD HH:MM] G-MMDD-HHMM Short title
  Kind: bug | observation | answer
  Status: open
  > the note, quoted exactly as Mike wrote it (every line)
  ```
  The id is the creation time (`G-1010-0105`); if two goals fall in the same minute add `a`, `b`. For an answer, quote the question in a few words and the answer in full. Add one plain line under the quote only when something needed to understand it would otherwise be lost (e.g. "written while X was still being built").
- **A further note on the same thing (Bookkeeper):** add it to the existing goal as another quoted line with its time, and set `Status: open` again if the goal was already in tasks.
- **Breaking down (Orchestrator):** write the tasks in `TASKS.md`, each with a `Goal: G-…` line, then change the goal's line to `Status: in tasks (N)`. A small goal may become a single task.
- **Reached (Orchestrator):** when the last task of a goal is completed and checked, move the goal's whole entry to `COMPLETED-TASKS.md` under a `Goal reached` line — do not leave it here.
- Anything still listed here is not finished.

---

## Goals

### [2026-10-10 11:23] G-1010-1123c Tracked time must include carried-over minimum-segment time
Kind: bug
Status: in tasks (1)
> When you spend less than the minimum segment on a task and jump to a different task that time is carried over to that task (the setting we added) I also want the tracked time to also reflect this, as it is now the tracked time is not the sum of all the segments
