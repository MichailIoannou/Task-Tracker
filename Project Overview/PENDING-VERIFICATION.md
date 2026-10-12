# Task Tracker - Fixed, pending verification

Fixes and features that Claude could **not check** and is not sure really work — usually because they need the running app, a real drag, or the phone. Not a list of everything that was done: that is `COMPLETED-TASKS.md`.

**How to use this file (keep this section unchanged):**
- **You (Mike):** try what a note describes. If it works, **delete the note** (or say so in `LIVE-NOTES.md`; the Bookkeeper then deletes it). If it does not, write what you saw on a line under its details (rough wording is fine) and leave it — during a loop the Bookkeeper turns it into a bug goal in `GOALS.md` and removes the note.
- **Adding a note (Orchestrator):** `python3 scripts/loop.py verify "<title>" "<what changed>" "<what to try>"`, only for doubted fixes, one note per thing to check (two fixes → two calls; a title over 8 words or with a comma is refused). The title is what Mike should check, in a few words he can take in at a glance ("Check the circle overlapping other elements again"); the details go on the two indented lines under it (name the APK file when one is needed):
  ```
  - **Title** (YYYY-MM-DD HH:MM)
    Changed: what was changed and why it could not be checked, one sentence
    Try: exactly what to try
  ```
- **Reading (Bookkeeper):** this file and `LIVE-NOTES.md` are the two it reads. A note with a reply under it → a goal of kind bug, quoting the note's title and Mike's reply; then the note is deleted. A reply that only says it works, or a note in `LIVE-NOTES.md` saying so, confirms the note: it is deleted without a goal. A note without a reply is left alone.

---

## Pending

- **Settings sliders/switches, untagged timeline block colour, timer button tint** (2026-10-11 22:26)
  Changed: settings store refactor, tag colour move (untagged blocks now bg-nord3 text-nord6)
  Try: Check contrast/vibrancy sliders and switch rows; untagged blocks in both themes; hover tint on task cards


- **Phone Today pause then resume** (2026-10-12 02:13)
  Changed: TimerButton merged with TimerPauseButton
  Try: Pause the timer on the phone Today card, then resume

- **Header and progress bar layout** (2026-10-12 02:38)
  Changed: toggles moved, title/bar widths
  Try: Check calendar/weekly header, long and short titles

- **Locked timeline block handles and unlocked planned start** (2026-10-12 03:25)
  Changed: Locked blocks keep edge handles that set tracked time exactly; unlocked fully planned segments resize only the planned end
  Try: Lock a block and drag its edges; say if a locked block should have no handles, and if a planned segment's start should be resizable

- **Existing test task shows phantom hour** (2026-10-12 03:36)
  Changed: Fix prevents new phantom tracked time only
  Try: Set task test duration to 0 then back to 1:00; expect 0:00/1:00


- **Running outline stops at next planned task** (2026-10-12 03:40)
  Changed: Timer due-time outline is draw-only now
  Try: Run a task due 12:20 with another planned 12:00-13:00; drag a card into the gap, preview must match result

- **Timeline overlap fix and faint fill** (2026-10-12 03:59)
  Changed: carve end_first, flat join, faint fill
  Try: Drag the running block's start earlier across the previous block; it should be cut or removed, not lie under. Look at faint fill in a dark theme. Repair today's Loop 11 Analysis/Loop 13 overlap by hand.

- **Tracked-time edit overlap error** (2026-10-12 04:59)
  Changed: Backend overlap check relaxed and made ms-precise; fake backend cannot show it
  Try: Lock a block right after another, drag its start/end edge, release: no overlap error

- **Popup +15m in overtime** (2026-10-12 05:02)
  Changed: Buttons now shown in overtime
  Try: Let a task run past its plan, open the popup, press +15m; planned time should grow and the bar go back to normal

- **Android build after popup.rs stub change** (2026-10-12 05:46)
  Changed: popup.rs mobile stubs collapsed into mod stubs
  Try: cargo check --target aarch64-linux-android or build the Android app

- **Planned time after resize and stop** (2026-10-12 05:59)
  Changed: Resize gives exact planned time
  Try: Resize a block to 40 and 35 min (0:40/0:40, 0:35/0:35); stop a timer at ~35 min and see if 0:35/0:30 is what test 5 showed

- **Planned time kept after timeline edits** (2026-10-12 06:23)
  Changed: Plan is only raised, never lowered, by timeline edits
  Try: Track 30m of a 1h task, drag card into the future, delete the segment: counter stays 1:00

- **Edit past blocks without lock** (2026-10-12 06:36)
  Changed: Lock removed; handles edit tracked time directly
  Try: Drag both edges of a past block; grab a planned block's handle right after a tracked block

- **Dragging running task leaves no ball** (2026-10-12 06:41)
  Changed: dnd.ts ends the drag on pointer events, unproven on WebKitGTK
  Try: Drag the running task several times; the ball must follow to the drop and vanish; if it vanishes mid-drag, the pointermove rule is too eager

- **Planned segment fill and outline strength** (2026-10-12 06:49)
  Changed: fill 40%, outline 60% of filler colour
  Try: Look at planned parts (dark and light theme, multi-tag); tune opacities at Timeline.svelte lines ~408/417

- **Timer bar width beside title** (2026-10-12 07:39)
  Changed: CurrentTimer title input size=1
  Try: Run a task, resize window, try a long title: bar should fill free space

- **Title bar close hover color** (2026-10-12 12:00)
  Changed: hover text now swatch-on-nord11 instead of white
  Try: Hover the close button in Nord, Catppuccin, Islands, light and dark
