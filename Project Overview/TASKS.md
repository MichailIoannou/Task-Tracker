# Task Tracker - Pending Tasks

The work queue: **pending** tasks only, written by the Orchestrator from the goals in `GOALS.md` (roles and rules in `LOOP.md`).

**How to use this file (keep this section unchanged as tasks are added/removed):**
- **Entry:** `### [now] Task title (small | medium | big)` (the Orchestrator writes the word `now`; `scripts/loop.py` replaces it with the real time, so a listed task reads `### [YYYY-MM-DD HH:MM:SS] …`), then a `Goal: G-…` line (`Goal: evaluation` for a finding of a long-term evaluation), a short description and acceptance criteria so it can be picked up cold. Every goal has at least one task; a big goal has several, in the order they must be done.
- **Done:** `python scripts/loop.py done "<title start>" "<outcome>"` moves the whole entry to `COMPLETED-TASKS.md`; nothing is checked off or left here.
- **Blocked:** a task that cannot go on without Mike (an answer, a decision, a device) gets a line `Status: blocked - <what is needed>`; the loop does not count it as work, and it is not started. When the blocker is gone, delete the line.
- **Order:** top to bottom, but entries may be moved when priorities shift.
---
## Tasks

### [2026-10-14 09:35:49] UI Kit C: fonts and colors tabs (medium)
Goal: G-1014-0839

Work in `../Task-Tracker-UI-Kit` (next to this repo); this repo is not changed. Check what exists there first; keep what works. Fonts tab: each font and size with sample text as a scale smallest to largest. Colors tab: swatches grouped by role (background, text, accent, task colors) with value and contrast against the text drawn on it, warning when hard to read. Fonts and colors stay plain values. Depends on UI Kit B. Check in a browser.

Note: see the first task "UI Kit A" for Mike's full note (the briefing of this task's agent and evaluator carries all of it).

### [2026-10-14 09:35:49] UI Kit D: states, animation replay, unsaved changes (medium)
Goal: G-1014-0839

Work in `../Task-Tracker-UI-Kit` (next to this repo); this repo is not changed. Check what exists there first; keep what works. Rows expand to show all states side by side (normal, hovered, active, selected, disabled, dragged); animated components get replay and a speed control that can slow them; changed values are marked in the row with reset and save per row and save all per tab, nothing written until save. Depends on UI Kit B. Check in a browser.

Note: see the first task "UI Kit A" for Mike's full note (the briefing of this task's agent and evaluator carries all of it).

### [2026-10-14 09:35:49] UI Kit E: saving, export/import and fallbacks (big)
Goal: G-1014-0839

Work in `../Task-Tracker-UI-Kit` (next to this repo); this repo is not changed. Check what exists there first; keep what works. Save writes changes back to the kit's files (no build step if possible). Export the whole kit as one unit; import a different kit in its place; several kits can be worked on. Fallbacks: per-element default from the default kit, fallen-back rows marked "not in this kit, using default" with a copy-into-kit button, import ends with a summary of what was missing, broken components show their error. Depends on UI Kit A and D.

Note: see the first task "UI Kit A" for Mike's full note (the briefing of this task's agent and evaluator carries all of it).

### [2026-10-14 09:35:49] UI Kit F: final check of the whole note in a browser (medium)
Goal: G-1014-0839

Work in `../Task-Tracker-UI-Kit` (next to this repo); this repo is not changed. Check what exists there first; keep what works. Go through every point of the note, see every tab in a browser (screenshots), fix or list what is still missing, make the kit's own docs/README state how to run and use it. Depends on all earlier UI Kit tasks.

Note: see the first task "UI Kit A" for Mike's full note (the briefing of this task's agent and evaluator carries all of it).
