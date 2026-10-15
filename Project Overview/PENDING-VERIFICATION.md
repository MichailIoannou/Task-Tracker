# Task Tracker - Fixed, pending verification

Fixes and features that Claude could **not check** and is not sure really work — usually because they need the running app, a real drag, or the phone. Not a list of everything that was done: that is `COMPLETED-TASKS.md`.

**How to use this file (keep this section unchanged):**
- **You (Mike):** try what a note describes. If it works, **delete the note** (or say so in `LIVE-NOTES.md`; the Bookkeeper then deletes it). If it does not, write what you saw on a line under its details (rough wording is fine) and leave it — during a loop the Bookkeeper turns it into a bug goal in `GOALS.md` and removes the note.
- **Adding a note (Orchestrator):** `python scripts/loop.py verify "<title>" "<what changed>" "<what to try>"`, only for doubted fixes, one note per thing to check (two fixes → two calls; a title over 8 words or with a comma is refused). The title is what Mike should check, in a few words he can take in at a glance ("Check the circle overlapping other elements again"); the details go on the two indented lines under it (name the APK file when one is needed):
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

- **Date row layout and new e2e checks** (2026-10-13 12:45)
  Changed: Date group fixed at 28rem on Today page; two new checks in daily-days.spec.ts never executed
  Try: Run daily-days.spec.ts via Edge; step through long/short dates and check nothing clips and the timer stays put

- **Custom title bar look and drag** (2026-10-13 12:50)
  Changed: Header moved into TitleBar when native decorations off
  Try: Turn off native decorations: check tabs in bar, gap before minimize, empty space drags, narrow width

- **Past task suggestions layout** (2026-10-13 12:50)
  Changed: Suggestions in popup (pills) and TaskQuickAdd dropdown
  Try: Type part of an old name in popup and day/status column; check fit and tags copied

- **Dot look in 3 places** (2026-10-13 13:02)
  Changed: Unified pausable tracking dot
  Try: Hover/focus look in header, list, popup; break dot red without hover; dark and islands themes

- **Timeline right-click menu** (2026-10-13 13:02)
  Changed: Add task / Add break on empty strip spot
  Try: Add break past/before block/future; Add task panel near edges; Escape then same-spot right-click

- **Rust cases test runs on Linux** (2026-10-13 13:09)
  Changed: addedBreakMs assert and QUARTER_SECS refactor; cargo test exe cannot launch on Windows
  Try: Run cargo test on Linux; the_shared_cases and day tests should pass

- **Break box in the real app** (2026-10-13 15:13)
  Changed: BreakBox added bottom-left above the timeline
  Try: Start break with day not started, with a timed task, and scroll the columns; phone layout not checked

- **Add task status rule on timeline** (2026-10-13 15:30)
  Changed: Timeline-created task is In Progress if clicked in the past, else To Do
  Try: Add tasks in past and future on the timeline; confirm the statuses; run cargo test a_break_with_under_a_minute_free on Linux

- **Delete debug spec zz-debug** (2026-10-13 15:30)
  Changed: Found e2e/desktop/zz-debug.spec.ts dated 15:01, before this run; left in place
  Try: Delete it if it is not yours to keep

- **Android build after notify.rs split** (2026-10-13 16:33)
  Changed: notify.rs was split into notify.rs (hook, mobile worker) and notify/plan.rs (pure plan); the cfg(mobile) and android-only code was checked by reading only, the Windows machine has no Android target
  Try: Build the Android app once (or cargo check --target aarch64-linux-android) and look at the ongoing and Time is up notifications on the phone

- **Timeline edits in the real app** (2026-10-13 17:35)
  Changed: The stretch rules in timeline.rs were reordered and partly reshaped (edge_stops, carve_before, time_of, block_at); the Rust side could only be checked by tests and reading, the UI tests run the TS copy
  Try: On Today: drag a block's end across two neighbours, a start edge leftwards, the running block's start earlier, swap two blocks, drop a card in the past and after now, add a break from the empty-space menu

- **One-tag blend by eye** (2026-10-13 17:49)
  Changed: One-tag timeline blocks now run from slightly darker (left) to slightly lighter (right); amounts are --one-tag-dark / --one-tag-light per palette in app.css and themes/*.css. Only blue, green and purple tags were seen in screenshots
  Try: On Today in your scheme: a one-tag block beside a two-tag one; two tags with close colours side by side (Nord: the two light blues); several blocks of the same tag in a row (a small step shows where they meet); change the two variables if it is too much or too little

- **Popup dot gap on break and idle** (2026-10-13 20:04)
  Changed: dot margin only when pausable
  Try: look at popup during a break and with no task

- **Show Statistics on Weekly and Calendar** (2026-10-13 20:04)
  Changed: read Daily/Monthly as Weekly/Calendar; stats mount on click
  Try: open both tabs, click Show Statistics; tell me if another tab was meant

- **Stuck circles when dropping running task** (2026-10-13 20:08)
  Changed: dragBall skips infinite animations
  Try: with a task running drag its card to another column and back into its own; no circle should stay

- **Break box look on Today tab** (2026-10-13 20:18)
  Changed: whole box is the button
  Try: check size/icon position, hover, dimmed during break

- **Timeline stable when zooming (Linux)** (2026-10-13 20:18)
  Changed: scroller fixed height
  Try: zoom in/fit on Today and a task page; check labels not clipped by thick scrollbar on WebKitGTK

- **Resume task from break box** (2026-10-13 20:28)
  Changed: Play icon and click resumes
  Try: track a task, press break, press box again; task continues

- **Break block dragging** (2026-10-13 20:28)
  Changed: tests only; already draggable
  Try: drag a break block with mouse and touch; say if you meant dragging from the break box onto the timeline instead

- **Break dot look in light themes** (2026-10-13 21:09)
  Changed: Break dots verified only in dark theme
  Try: Check the grey dot is visible on light/catppuccin bars; drag a real dot; zoom step by step

- **Dragging a block over other blocks** (2026-10-14 02:12)
  Changed: Dragged block follows pointer, splits/trims/consumes what it lands on
  Try: Drag a task into another's middle (splits), past its far end, toward the running block

- **UI Kit showcase run by hand** (2026-10-14 02:31)
  Changed: New sibling project UI-Kit
  Try: bun run dev there; change a colour, Save; try bun run tauri dev

- **UI Kit import and export in browser** (2026-10-14 03:34)
  Changed: Kit export, import to kits/slug, fallbacks, safety switch built and unit tested
  Try: In bun run dev import fixtures/incomplete.kit.json and broken.kit.json; check rows, Copy default, Safe controls, Delete

- **Nord themes look unchanged** (2026-10-14 03:39)
  Changed: app.css colour variables restructured
  Try: Flip Nord light/dark and contrast slider 0/50/100; surfaces and text should look as before

- **Placing a task up to now** (2026-10-14 04:12)
  Changed: place_task_with starts the day, logs started time tracking
  Try: Drop a task on the past of an unstarted day so it reaches now: day starts, task runs

- **run-loop.py menus after pick() refactor** (2026-10-14 04:12)
  Changed: choose/choose_bookkeeper merged into pick()
  Try: Start run-loop.py with no args: preset, Custom, q, Bookkeeper by number and name

- **Theme colours unchanged after token refactor** (2026-10-14 04:12)
  Changed: Catppuccin and Islands inherit color-mix from app.css
  Try: Switch Nord, Catppuccin, Islands in light and dark: card text, popover text, input borders as before

- **Move running task's planned block past now** (2026-10-14 21:48)
  Changed: Planned blocks can now be dragged around the running block
  Try: Plan the running task in the future, drag that block around now; check the running block shows once without overlap

- **Task card held at strip edge extends day** (2026-10-14 21:48)
  Changed: Task drop from list now extends the day at either edge
  Try: Drag a task card to the right edge, hold, drop; check the strip does not jump back; repeat at the left edge

- **Move future planned block earlier and later** (2026-10-14 21:53)
  Changed: Cases show it works; no code change
  Try: Drag a planned block after now both earlier and later, with a task running and with none; if it still lands at now, export its stretch (start/end) from data.json

- **Planned part cut while dragging start edge** (2026-10-14 22:03)
  Changed: Drag preview now cuts the earlier block's plan
  Try: p 09:00-09:30 planned to 10:00, b 10:00-10:30: drag b's start to 09:45; p's planned part should stop at 09:45 during and after the drag

- **Popup shortcuts need a click first** (2026-10-15 15:21)
  Changed: Keys added in the popup; popup is shown without focus
  Try: Open the popup, click it, try space, = , - and a letter, Enter, Esc

- **Popup tag search layout** (2026-10-15 15:26)
  Changed: Search field added beside 3 tag pills
  Try: Start a task in the popup, type 'wo', Enter, another tag, Enter; check long tag names fit on one line
