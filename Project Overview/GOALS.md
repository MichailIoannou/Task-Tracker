# Task Tracker - Goals

What Mike wants and is **not yet a task**, one entry per thing: a bug he reported, an observation, or an answer that asks for work. Goals are written by the **Bookkeeper** from `LIVE-NOTES.md` (and from replies in `PENDING-VERIFICATION.md`); the **Orchestrator** turns each into tasks in `TASKS.md` and deletes it here (see `LOOP.md`). A goal says *what* and *why* in Mike's words; *how* belongs in the tasks.

**How to use this file (keep this section unchanged as goals are added/removed):**
- **Adding a goal (Bookkeeper):** `python scripts/loop.py goal-add <bug|observation|answer> "<short title>"` with the note on stdin (it writes the heading, id and time; never append by editing the last line). The result at the bottom of the Goals list:
  ```
  ### [YYYY-MM-DD HH:MM] G-MMDD-HHMM Short title
  Kind: bug | observation | answer
  Status: open
  > the note, quoted exactly as Mike wrote it (every line)
  ```
  The id is the creation time (`G-1010-0105`); if two goals fall in the same minute add `a`, `b`. For an answer, quote the question in a few words and the answer in full. Add one plain line under the quote only when something needed to understand it would otherwise be lost (e.g. "written while X was still being built").
- **A further note on the same thing (Bookkeeper):** if its goal is still listed here, add it to that goal as another quoted line with its time; otherwise it is a new goal.
- **Breaking down (Orchestrator):** write the tasks in `TASKS.md`, each with a `Goal: G-…` line, the first with the quoted note; then `python scripts/loop.py goal-taken <G-id>` removes the goal from this file (it refuses while no task names the goal). A small goal may become a single task.
- **Blocked (Orchestrator):** a goal that cannot become tasks without Mike gets `Status: blocked - <what is needed>` instead of `open` and stays here; the loop does not count it as work. When Mike's answer or note arrives, the Bookkeeper sets it back to `Status: open` (and adds his words as a quoted line).
- Anything listed here has no task yet.

---

## Goals

### [2026-10-14 09:35] G-1014-0935 Planned block in the future cannot be moved later (low priority)
Kind: answer
Status: open
> Future Enhancements entry (Claude): Bug to decide: a planned block in the future cannot be moved later. move_block / moveStretch clamp the start to now - tracked (timeline.rs about line 737, timelineRules.ts about line 476), so a fully planned block lying after now lands at now on any move: 13:00-14:00 with now 12:00 goes to 12:00 whether dragged toward 12:30 or 15:00.
> a: fix

### [2026-10-14 09:35] G-1014-0935a Preview differs from backend: start edge dragged into the planned part of the block before it (low priority)
Kind: answer
Status: open
> Future Enhancements entry (Claude): Preview differs from the backend: a start edge dragged into the planned part of the block before it. Rust's clip_end cuts the earlier block's planned end at the new edge; the TS copy (drag preview, e2e fake) leaves the plan, so the preview shows an overlap the saved result does not have. Example: p 09:00-09:30 planned to 10:00, b 10:00-10:30, b's start dragged to 09:45: Rust leaves p's plan at 09:45, TS at 10:00.
> a: fix
