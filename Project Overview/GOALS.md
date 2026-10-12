# Task Tracker - Goals

What Mike wants and is **not yet a task**, one entry per thing: a bug he reported, an observation, or an answer that asks for work. Goals are written by the **Bookkeeper** from `LIVE-NOTES.md` (and from replies in `PENDING-VERIFICATION.md`); the **Orchestrator** turns each into tasks in `TASKS.md` and deletes it here (see `LOOP.md`). A goal says *what* and *why* in Mike's words; *how* belongs in the tasks.

**How to use this file (keep this section unchanged as goals are added/removed):**
- **Adding a goal (Bookkeeper):** `python3 scripts/loop.py goal-add <bug|observation|answer> "<short title>"` with the note on stdin (it writes the heading, id and time; never append by editing the last line). The result at the bottom of the Goals list:
  ```
  ### [YYYY-MM-DD HH:MM] G-MMDD-HHMM Short title
  Kind: bug | observation | answer
  Status: open
  > the note, quoted exactly as Mike wrote it (every line)
  ```
  The id is the creation time (`G-1010-0105`); if two goals fall in the same minute add `a`, `b`. For an answer, quote the question in a few words and the answer in full. Add one plain line under the quote only when something needed to understand it would otherwise be lost (e.g. "written while X was still being built").
- **A further note on the same thing (Bookkeeper):** if its goal is still listed here, add it to that goal as another quoted line with its time; otherwise it is a new goal.
- **Breaking down (Orchestrator):** write the tasks in `TASKS.md`, each with a `Goal: G-…` line, the first with the quoted note; then `python3 scripts/loop.py goal-taken <G-id>` removes the goal from this file (it refuses while no task names the goal). A small goal may become a single task.
- **Blocked (Orchestrator):** a goal that cannot become tasks without Mike gets `Status: blocked - <what is needed>` instead of `open` and stays here; the loop does not count it as work. When Mike's answer or note arrives, the Bookkeeper sets it back to `Status: open` (and adds his words as a quoted line).
- Anything listed here has no task yet.

---

## Goals
