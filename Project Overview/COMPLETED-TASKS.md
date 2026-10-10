# Task Tracker - Completed Tasks

Tasks moved here from `TASKS.md` once they are done and checked, newest at the bottom: the order is the order of **completion**, while the time in each heading is when the task was written, so headings do not rise evenly (the completion time is on the `Completed` / `Goal reached` line). Older entries are moved to `Archive/Completed/<day>.md` by `scripts/archive-completed.py`. Each keeps its original creation time and gets a completion date and a one-line outcome. A goal from `GOALS.md` is moved here too, under a `Goal reached` line, when its last task is done. Never read by agents, only appended to.

---

### [2026-10-09 23:58:00] Timeline: scale that fits the day, zoom in, and a message when an edit is refused (medium)
Completed 2026-10-10.
From LIVE-NOTES: "Timeline needs the ability to zoom in to change the scaling, it also doesn't seem to start small as requested (what I mean with small is that the scaling should be high at start and become smaller to fit the entire timeline) fitting the entire timeline is the maximum zoom out / lowest scaling unless we are at the start of the day where say the scaling should show at least 2-3 hours". Plus, from the long-term evaluation: a refused resize / swap says why instead of silently snapping back.
- Default: the day always fills the strip's width, but the strip never shows less than 2.5 hours. Zoom in with Ctrl + wheel or − / + / fit buttons; zoomed in, the strip scrolls sideways inside itself.
- **Outcome:** the strip's scale is `width / max(span, 2.5 hours)`: early in the day the blocks are large and the right part is still-empty time, from 2.5 hours on the whole day exactly fills the width (the fixed 4 px per minute is gone). Zoom in up to 20 px per minute with Ctrl + wheel (around the pointer) or the − / + / fit buttons at the right end; zoomed in, the strip scrolls sideways inside itself, stays on "now" while you are at its right end, and shows 5- or 15-minute ticks. Resizing, swapping and the keyboard work at any zoom and scroll position. A refused edit shows the backend's reason for 4 seconds above the strip. 184 frontend and 31 desktop Playwright tests pass; the refusal message itself was never seen on screen (the test stand-in cannot refuse) — to try: drag a block's edge past "now".

### [2026-10-10 00:00:00] Logs: hide the dev-restart IPC warnings, log timeline edits and task moves; Android limit 3 hours (small)
Completed 2026-10-10.
From LIVE-NOTES 2026-10-10. (1) The "IPC custom protocol failed, Tauri will now use the postMessage interface instead / Load failed" warnings that appear whenever `tauri dev` restarts are not recorded in a debug build. (2) INFO log lines for resizing / swapping on the timeline and for moving a task to another status or day. (3) Your answer "3 hours": the Android interrupted-tracking limit goes from 4 to 3 hours.
- **Outcome:** (1) `logs.rs` drops a record whose message starts with "IPC custom protocol failed, Tauri will now use the postMessage interface instead" in debug builds only (`is_dev_ipc_noise`); a release build still records it. Not confirmed in the running app — if they still appear, they come in by another path (see LIVE-NOTES). (2) New INFO lines: `resized "A": 09:00–09:30 → 09:00–09:45 ("B" now 09:45–10:00)`, `moved the start of "R" from 09:30 to 09:20`, `swapped "A" and "B" on the timeline`, `moved "T" to Done` / `to 2026-10-12` / both; a reorder inside a group and the automatic status changes of the timer are not logged. (3) The Android interrupted-tracking limit is 3 hours. 205 backend tests pass. One test that failed only in the ten minutes after midnight was corrected on the way.

### [2026-10-09 23:58:00] Phone: hold a task and drag it to another status (medium)
Completed 2026-10-10.
From LIVE-NOTES: "Add the ability to hold a task and drag it to a status for android (move say from in Progress to Done)". On the phone's Today screen (status tabs), a long press on a task card picks it up (haptic tick if available, the card lifts), dragging it over a status tab highlights the tab, dropping moves the task to that status; releasing elsewhere cancels. Scrolling the list and a normal tap must keep working; the existing "Move to…" sheet stays. Phone Weekly / Calendar lists: same gesture onto their status groups if it falls out of the same code, otherwise Today only.
- **Outcome:** `holdDrag.ts` (pointer events; the long-press rule and hit-testing are pure and unit-tested). Holding a card about 0.4 s without moving picks it up: a tick, the card dims, a copy follows the finger and the page stops scrolling. Drop targets are the status tabs on Today and a bar with the four statuses that appears above the bottom navigation while dragging — so it also works on the phone's Weekly and Calendar lists. Releasing on a status moves the task (same call as the "Move to…" sheet) and a toast confirms it; releasing elsewhere does nothing. A moving finger still scrolls, a tap still opens the task. 191 frontend, 28 phone and 31 desktop Playwright tests pass — with mouse input in Chromium only; APK `Publish/Task-Tracker-2026-10-10-00-05.apk`.

### [2026-10-10 00:05:00] Backend command tests run on the real clock (medium)
Completed 2026-10-10.
Long-term evaluation 2026-10-10. The tests in `tracking/tests.rs` (mock runtime) use `chrono::Local::now()`, so some depend on the time of day: one failed between 00:00 and 00:10 ("ten minutes ago" was yesterday), others had to work around the late-start rule adding real minutes. Give the harness a settable clock (the `*_with` functions take `now` or read it from a clock in the managed state that tests replace), pin it to a mid-morning time, and remove the work-arounds.
- **Outcome:** new `clock.rs`: `clock::now()` is `Local::now()` in a normal build and a per-thread value tests can pin; about 22 production calls go through it (`tracking.rs`, `lib.rs`, `notify.rs`, `timeline.rs`, `changes.rs`, `store.rs`; log timestamps were left on the real clock). The test harness pins 2026-10-09 10:07 with `advance` / `set_time`; seven tests that asserted "about now" or worked around the late-start rule are exact now, the after-midnight patch is gone. No behaviour change; 205 tests pass four runs in a row, the Android target compiles.

### [2026-10-10 00:10:00] Timeline: now-line lags the running block, wheel zoom, square right edge (small)
Completed 2026-10-10.
From LIVE-NOTES 2026-10-10. Bug: "The timeline progress line doesn't always properly track the end of the current tracked task (sometimes is tracking behind the task and the task grows)". Observations: "zoom should happen with scroll wheel when hovering the timeline"; "the currently tracked task shouldn't have rounded corners on the right side, so that the pill shape looks like it hugs the progress line".
- **Outcome:** (1) Two causes found for the line and the running block parting: the running block's start was recomputed from the current time on every redraw, so it shifted by up to a second between timer ticks, and a very short running block was widened to 3 px to the right, past the line. Its start is now fixed at the moment the timer reading arrived and only its end follows the clock; a tiny block grows to the left. Tests assert the block's right edge equals the line. (2) The plain wheel over the strip zooms around the pointer (Ctrl + wheel too); a sideways wheel / trackpad swipe or Shift + wheel scrolls the zoomed strip; the page never scrolls under it. (3) The running block's right corners are square. 195 frontend and 33 desktop Playwright tests pass.

### [2026-10-09 23:55:00] One description of the timeline rules for the fake backend and the drag preview (medium)
Completed 2026-10-10.
Long-term evaluation 2026-10-09. The resize / steal / swap rules now exist three times: `src-tauri/src/timeline.rs` (the real one, 15 tests), `resizePreview` in `src/lib/timeline.ts` (what the drag shows) and `e2e/fake-backend.ts` (667 lines by now, also carrying its own copy of the break rules). Move the fake's timeline and break rules into small pure TS modules under `e2e/fake/` and make the fake's resize use `resizePreview` from `src/lib/timeline.ts`, so there is one TS copy next to the Rust one; add a table of cases (input → expected stretches) as a JSON fixture that both the Rust tests and a vitest test read, so the two cannot drift.
- **Outcome:** the resize and swap rules exist once in Rust (`timeline.rs`) and once in TypeScript (`src/lib/timelineRules.ts`, a file without imports), and both run the same 16 cases from `src-tauri/src/timeline/cases.json` (free growth, gap, stealing, the neighbour's last minute, the own minute, snapping, future refused, the running block's end / start, swaps). The drag preview and the Playwright stand-in call the TypeScript rule — the stand-in's own copy is deleted (663 → 624 lines). Five differences between the old copies were found and settled in favour of the Rust behaviour (refusing the future, refusing a swap with the running block, the neighbour's saved end, clamping at midnight, matching the running block's start). No change to the app's backend. 206 backend, 212 frontend, 33 desktop and 28 phone Playwright tests pass. The stand-in's break rules stayed where they are (they share its state; not a mechanical move).

### [2026-10-10 00:16:00] Theme colours exactly as specified (small)
Completed 2026-10-10.
From your answer in LIVE-NOTES ("keep exactly as the themes are specified, we will tackle readability per case later"). The one off-palette colour goes: text on the Catppuccin Latte blue tag becomes the official Latte near-white `#eff1f5` instead of pure white (contrast 4.34). Check the Islands inks the same way (only values from the JetBrains theme files). `contrast.test.ts` keeps its 4.5 rule and lists the pairs that are below it by decision instead of failing.
- **Outcome:** text on the Catppuccin Latte blue tag is the official Latte Base `#eff1f5` instead of pure white (contrast 4.34, listed as the one known-low pair in `contrast.test.ts`, which now also fails if a listed pair stops being low). Every other value in the Catppuccin and Islands files was checked against the palettes; Nord and Islands are unchanged. The dark badge text of the light Catppuccin theme stays Catppuccin's Crust `#11111b` (a Mocha colour): replacing it with Latte's own text colour was tried and undone, because it dropped six tags to contrast 2.1-3.0 — see the question in LIVE-NOTES.

### [2026-10-10 00:16:00] Timeline: snap to 5 minutes and to neighbours' edges, move a block (medium)
Completed 2026-10-10.
From your answer ("snap at 5 minutes") and LIVE-NOTES:
> - in addition to the 5 minute snapping, the tasks should also snap to the edge of the next/previous task
>   example: 8:13 task A, 8:52 task B
>   task A say it ended at 8:24, resizing it should snap it to 8:25 8:30 8:35... 8:50 8:52 (snap to the start/end of the next/previous task) 8:55 (stealing time)
>   This operation should also work for moving, very tricky to implement (moving right snaps the ending time at the start time of the next task, moving left snaps starting time to the ending time of the previous task)
- Resizing: the edge stops at every 5 minutes and at the neighbouring block's edge (and at "now"); past the neighbour's edge it steals as before.
- Moving (new): dragging a block's body shifts it in time, keeping its length, inside the free space between its neighbours; moving right its end snaps to the next block's start, moving left its start to the previous block's end, otherwise to 5 minutes. Releasing over another block still swaps the two.
- The same rules in the backend (`timeline.rs`), the shared case table and the drag preview.
- **Outcome:** **Resize:** the dragged edge goes to the nearest stop — every 5 minutes of the clock, the neighbouring block's facing edge (it wins a tie), further 5-minute stops beyond it (taking the neighbour's time) up to its last minute, and "now" for an end. Your example gives 8:25 near 8:26, 8:52 near 8:51, 8:55 near 8:54 with B starting at 8:55. An edge already off the grid just starts from where it is. Keyboard: ← / → go to the previous / next stop, Shift jumps 15 minutes. **Move (new):** dragging a block's body shifts it, length kept, inside the free space between its neighbours; its start snaps to 5 minutes, or the block touches the previous block's end / the next block's start (or "now"); it never overlaps, steals or jumps over a block; not for the running block. Releasing with the pointer over another block still swaps. New command `move_stretch`, log line `moved "T" on the timeline: 09:15–10:00 → 09:30–10:15`. The shared case table has 35 cases; 209 backend, 232 frontend and 35 desktop Playwright tests pass. Not tried in the real app.

### [2026-10-10 00:16:00] A timeline on each task's page (medium)
Completed 2026-10-10.
From LIVE-NOTES:
> - add a progress bar in each individual task. This view has some special modifications to the normal progress bar
>   a. all tasks other than the currently viewed task are combined and use a more muted (grey?) color, they also don't display any title
>   b. the currently viewed task is the only task resizable and movable
>   c. the other tasks cannot be resized or moved or inversely and equally the viewed task cannot be resized and moved in areas that other tasks are occupying the timeline
- Assumed: one strip per day on which the task has tracked time (newest first), same zoom / scroll as the Today strip; the task's own blocks in its colour with handles, everything else of that day merged into grey blocks without titles or links.
- On this strip nothing is taken from other tasks and nothing swaps: the viewed task's edges and moves stop at the neighbouring blocks.
- **Outcome:** the Today strip has a focus mode (`Timeline.svelte` with a `day` and a `focusTaskId`), shown on the task page — desktop and phone, through `TrackedTimes.svelte` — as one strip per day the task has tracked time on, newest first, at most 7 with a "Show older" toggle, above the text list. The viewed task's blocks keep their colour, title, handles and body-drag (a click does not navigate); everything else of that day is merged into grey blocks without title or link that cannot be touched. Its edges and moves stop at the neighbouring blocks: `resize_stretch` has a `steal` flag (default on, off here), in both rule sets, with 6 more shared cases (41 in all); no swapping there. Each strip has its own zoom; over these strips the plain wheel scrolls the page and Ctrl / Shift + wheel zoom / scroll the strip (so they do not trap page scrolling — on Today the plain wheel zooms, as you asked). 209 backend, 243 frontend, 39 desktop and 28 phone Playwright tests pass; the screenshot `task-timeline` was looked at. Not exercised: the 7-day cap and "Show older", and the phone rendering. A gap found on the way (an end could be dragged past midnight on a past day) is being fixed as its own small task.

### [2026-10-10 00:27:00] Minimum segment: a very short stretch goes to the task switched to (medium)
Completed 2026-10-10.
From LIVE-NOTES, in your words: "when switching from a task to a new one, the time the task A was running for on that segment should transfer to the task B if the task A segment was less than 1 minute, this has implications for real time tracking, example if I have 5 tasks and I click quickly between them 100 times in 1 minute then only the last task should accumulate the time, this avoids micro segments (less than a second, less than a minute). Have this minimum segment time in the settings so I can modify it up and down (have it be in seconds). (Be careful this only affects the segment if I track A for 1 hour then B for 1 hour then jump to A and back to B then the micro segment of A shouldn't be tracked but the 1 hour big segment stays)"
- A setting "Minimum segment (seconds)", default 60, 0 = off, in Settings.
- When the timer leaves task A for another task and A's current stretch is shorter than the minimum, A gets nothing for that stretch and the task switched to starts where A's short stretch began. Clicking through five tasks in a minute leaves the whole minute on the last one. A's earlier, longer stretches are untouched.
- Assumed: the same when A is paused (the short stretch goes to the break, which the existing short-break rule may hand on when a task is started); stopping the day keeps the time on A, because nothing follows it.
- **Outcome:** **Setting:** Settings → Tracking → "Minimum segment (seconds)", default 60, 0 turns it off, at most 3600; kept in `settings.json` (new shared `settings.rs`, read once at start-up, also on Android). **Rule** (`start_timer_with` / `pause_timer_with`): when the timer leaves a task whose current stretch is shorter than the minimum, that task gets nothing for it and the task switched to (or the break, on Pause) starts where the short stretch began — so the time is counted once and five quick switches leave everything on the last task; earlier long stretches are untouched (tested: A 1 h, B 1 h, A 10 s, B). A stretch exactly at the minimum is kept. Stop day, midnight, start-up and deleting the timed task do not apply it; breaks keep their own 7.5-minute rule; switching to a Break-tagged card credits normally. The short task's duration goes back to what it was before it was started (after an app restart in between, an untimed task's old planned duration cannot be restored). Log line: `"A" was tracked for 12 s, under the minimum: the time goes to "B"`. 220 backend tests, 40 desktop Playwright tests pass. To try: click through a few tasks quickly and look at the timeline and the log.

### [2026-10-10 00:35:00] Timeline rules: an end edge or a move cannot cross the end of its day (small)
Completed 2026-10-10.
Found while building the task-page strips. On the strip of a past day the only upper limit was "now", so a block's end could be dragged, or a block moved, past midnight into the next day, where that day's blocks are not looked at. Limit: the earlier of "now" and 24:00 of the day the stretch starts on, in both rule sets, with shared cases.
- **Outcome:** the upper limit of an end edge and of a move is the earlier of "now" and 24:00 of the day the stretch starts on, in `timeline.rs` and `timelineRules.ts`; 24:00 is itself a stop. Six more shared cases (47 in all), whose time format can now say "+1 00:30" for the next day.

### [2026-10-10 00:27:00] Phone: read-only timeline on the Today screen (medium)
Completed 2026-10-10.
From your answer in LIVE-NOTES ("a readonly timeline might be appropriate"). The Today strip on the phone's Today screen: the same blocks, colours and now-line, no handles, no dragging, no zoom buttons (pinch or none); tapping a block opens its task. It must not interfere with the hold-and-drag of task cards or with scrolling.
- **Outcome:** `Timeline.svelte` has a `readonly` prop (no handles, no dragging, no zoom, no wheel handling; blocks still open their task). On the phone it sits directly under the timer card on Today — away from the bottom navigation and the drag bar, and outside the cards so a long press there starts nothing — and the per-day strips on the phone's task page are read-only too. With nothing tracked today no strip is drawn. 30 phone and 40 desktop Playwright tests pass (two phone tests had to be told that timeline blocks are links too); the phone screenshot was looked at. No pinch-zoom. Not in an APK yet — one is built at the end of this loop.

### [2026-10-10 00:36:00] Vibrancy slider (colour saturation) in Settings → Appearance (medium)
Completed 2026-10-10.
From LIVE-NOTES: "add a vibrancy slider for controlling saturation of colors; add a line (just a visual to denote the default, true to the theme position of the slider)".
- A slider next to the contrast slider: lower = more muted (towards grey), higher = more vivid; the middle / default position shows the theme's own colours unchanged and is marked by a small line on the slider's track. Works in all three schemes, both windows, saved like the contrast setting.
- It changes the coloured things (tag and status colours, accent, the timer's green / red, timeline blocks), not the neutral backgrounds and text.
- **Outcome:** Settings → Appearance → "Vibrancy", under Contrast: 0-100, 50 = the theme's own colours (a small line on the track marks it; within ±2 it snaps there; double-click or Reset returns to it). Below 50 colours lose saturation (down to a quarter), above they gain it (up to 1.6×); lightness and hue are kept. It acts on the nine tag / status colours (so also timeline blocks and the timer's green and red) and on the accent, focus-ring and destructive colours — not on backgrounds, borders, text or badge text. Each scheme keeps its raw colours (`--raw-…`) and one block in `app.css` derives the used ones (`oklch(from …)`; the installed WebKitGTK 2.52 supports it, an engine that does not simply shows the theme colours). Saved like contrast, applied before first paint, follows into the popup. 255 frontend, 41 desktop and 30 phone Playwright tests pass — in Chromium; in the app's own WebView it was not seen, and "exactly the theme colour at 50" was asserted for Nord only.

### [2026-10-10 00:45:00] Native controls that ignore the theme: number field buttons, date picker (medium)
Completed 2026-10-10.
From LIVE-NOTES: "tracking minimum segments buttons are not themed properly"; "date picker is not themed properly (using linux default)".
- No control in the app shows the system's own widgets: the minimum-segment number field gets the app's − / + buttons (native spin buttons hidden), and every date field opens the app's own calendar in a popover instead of the system date picker. Same for any other native number / date / time / select control found.
- **Outcome:** two shared components. `NumberField.svelte`: a numeric field with the app's − / + buttons in the look of the duration stepper (↑ / ↓ step, clamped), used for the minimum-segment setting and the number custom property. `DateField.svelte`: a button showing the date that opens the app's own month grid in a popover (arrows, PageUp / PageDown, Enter, Escape; "Today" and, where a date may be empty, "Clear"), used on the task page, in quick add and for the date custom property. The Calendar tab and the picker share one month-grid helper. On the phone the date fields stay the system picker (better for a finger). No number, date, time or select control of the system is left on the desktop. Escape inside the date popover no longer also triggers "back from task details". 270 frontend, 46 desktop and 30 phone Playwright tests pass; the `date-picker` screenshot was looked at in Nord dark only. One behaviour change: in quick add, Enter on the date button opens the picker instead of saving the task (Enter in the title still saves).

### [2026-10-10 00:55:00] Sliders and the task-page timeline: three small fixes (small)
Completed 2026-10-10.
From LIVE-NOTES (Bugs): "single task view timeline cannot be zoomed in with the scrollwheel"; "contrast lacks the default true to theme line"; "the line in vibrancy is not centered to the bar".
Answer 00:56: the contrast mark and the contrast default both become 0 (the theme as specified); a value already saved stays.
Note 00:57: "The mark is the theme's own." is removed from both sliders' hints.
- **Outcome:** (1) The vibrancy mark was below the track because the slider element was inline (its wrapper was taller than the track); it now sits on the track at the thumb's centre — a Playwright test compares the positions to within a pixel. (2) Both sliders use one shared mark. Contrast's default is now 0, the theme as specified, and its mark sits there (snaps within ±2, double-click or Reset returns to it); a contrast value you already saved is kept. The hint sentence "The mark is the theme's own." is gone from both. (3) The plain wheel zooms the task page's timeline strips too, each strip on its own. 270 frontend and 49 desktop Playwright tests pass.

### [2026-10-10 01:00:00] Timeline: a growing block goes over its neighbours and consumes them (medium)
Completed 2026-10-10.
From LIVE-NOTES (Bugs): "Overlapping/Consumming tasks doesn't seem to be allowed, the tasks can only resize up until the next available task and not allowed to go over it to consume it".
- Cause: by the first rule a neighbour always kept its last minute and nothing could pass a block — so a block could never be swallowed, and blocks of a few seconds (there are some in your data) were walls.
- New: on the Today strip a growing edge passes through neighbours; a block passed completely is removed from its task (the task stays), the one it stops inside is shortened and keeps at least a minute. The running block is never consumed. The task page's strips keep their walls.
- **Outcome:** on the Today strip a growing edge passes through neighbours: a block it covers completely is removed from its task (the task stays, its tracked time drops by that stretch), the block it stops inside is shortened and keeps at least a minute — a request that would leave less lands on the nearer of "a minute left" and "consumed". Stops: every 5 minutes and each passed block's two edges. The running block is never consumed (it keeps a minute); the running block's own start consumes leftwards by the same rule. While dragging, a consumed block disappears and comes back if you drag back before releasing. The task page's strips keep their walls; move and swap are unchanged. Log: `resized "A": … ("B" removed 09:30–09:40; "C" now 09:50–10:30)`. Two old shared cases changed on purpose (the ones that said a neighbour keeps its last minute), 17 added. 224 backend, 288 frontend, 50 desktop Playwright tests pass. Not tried in the real app, and a consumed stretch cannot be brought back after release (no undo).

### [2026-10-10 11:27:20] Tasks show time spent / scheduled time, rounded to the minute (small)
Completed 2026-10-10.
Goal: G-1010-1123d
Where a task shows its total scheduled time, show "time spent / scheduled time" instead, both rounded to the nearest minute.
- Acceptance: every task card / row that showed the scheduled total now shows spent / scheduled; rounding is to the nearest minute; desktop and phone layouts both fit.
- **Outcome:** Task cards (TaskCard, CompactTask, PhoneTaskCard) show "spent / scheduled", both rounded to the nearest minute (`formatSpent` / `formatSecsHM` in utils.ts, `spentSecs` in totals.ts: the running task uses the live timer, which already includes earlier tracked time). Evaluated: accepted; vitest 293, svelte-check clean, Playwright desktop 50 / phone 30. Not changed on purpose: duration steppers, copy-as-text, column sums. Try: start a task that already has tracked time — its card climbs from the tracked time, e.g. 0:40 / 1:00.

### [2026-10-10 11:23] G-1010-1123d Tasks list: show time spent / scheduled time
Goal reached 2026-10-10.
Kind: observation
Status: in tasks (1)
> In the tasks instead of showing total scheduled time, show time spend / scheduled time. I would like both of these times to be displayed rounded to the nearest minute

### [2026-10-10 11:27:30] Room for the timeline's horizontal scroll bar (small)
Completed 2026-10-10.
Goal: G-1010-1123b
The horizontal scroll bar overlaps the timeline's time indications. Make the scrolling container taller and pad the timeline so it stays where it is now, so the scroll bar is drawn below the timeline and its labels.
- Acceptance: with the timeline zoomed so that it scrolls, the scroll bar covers no label or block; the timeline has not moved when it does not scroll.
- **Outcome:** The timeline's scroller got 12 px of bottom padding cancelled by a negative margin (Timeline.svelte, `pb-3 -mb-3`), so the bar is drawn below the strip and its labels and nothing moves. Evaluated: accepted; measured in Chromium (labels end at y 772, bar room 776-788); WebKitGTK not measured. Try: zoom the Today timeline in — the bar sits under the time labels and can be dragged; if it is taller than 12 px in the app, raise both classes together.

### [2026-10-10 11:23] G-1010-1123b Horizontal timeline scroll bar overlaps the timeline
Goal reached 2026-10-10.
Kind: observation
Status: in tasks (1)
> The horizontal scroll bar isn't working that great for the timeline it overlaps parts of the timeline (the time helping indications), my guess is the container needs to have some padding so that the scroll bar has room to be placed. Try to increase the container's size, while padding the timeline to keep it in the same place it is now, the result would be that the horizontal scroll bar would then be drawn lower down and out of the way of the timeline

### [2026-10-10 11:29:00] The day starts at its first tracked stretch (medium)
Completed 2026-10-10.
Goal: G-1010-1128
When the task (or break) the day was started with is deleted, the day keeps its old starting time with nothing tracked there (deleting the task leaves a break; deleting that break too leaves an empty lead-in). The day's start must always be the start of the first tracked stretch, a break included: after a deletion or an edit that removes the first stretch, the start moves to the next one.
- Acceptance: after deleting the first task and then the break left in its place, the day (timeline, day progress, day total) starts at what is now the first stretch; Rust tests; an existing `data.json` still loads.
- **Outcome:** New `Store::trim_day_start` (day.rs) moves the day's start to the earliest stretch of the day (a break and the running block count); `changes::apply` calls it after every operation, so no delete or edit path can leave an empty lead-in. It only moves the start later; a late first start (under 15 min, owed to the first task) is kept; when the last stretch is removed the start stays until the next stretch. Deleting the first task still leaves a break in its place (kept on purpose, it holds the time) — deleting that break moves the start. No saved field changed. Evaluated as a big change: accepted; cargo test 230. Try (after the backend restarts): track A then B, delete A, then the break left behind — "Started at" and the timeline move to B's start; resize the first block's left edge later — the start follows.

### [2026-10-10 11:27:10] Timeline "now" line lags behind the running block (medium)
Completed 2026-10-10.
Goal: G-1010-1123e
Mike still sees the timeline's line about one minute behind the end of the running block, when a new task is started from a fresh timeline or from a break. Two causes were fixed on 2026-10-10 without him ever having seen it gone. Find the remaining cause (minute rounding of the block end vs the line, the first tick after a start, the reading clock) and fix it.
- Acceptance: right after starting a task on an empty day and after a break, the line and the end of the running block coincide and stay together; a unit or Playwright test reproduces the start-from-empty and start-from-break cases.
- **Outcome:** Cause found by reading, not reproduced beforehand: the block's link in Timeline.svelte had side padding and a border, so a block narrower than 14 px was still drawn 14 px wide and spilled to the right of its box, whose right edge sits on the line — right after a start from an empty day or a break the running block is only a few px wide, so its drawn end stood a minute or two ahead of the line until it grew past 14 px. The padding now applies only when the block is wide enough to show its title. Evaluated: accepted; measured in Chromium (fresh day and after a break, 0-20 s after the start: block end and line within 0.02 px); vitest 294, Playwright 80. Not seen in the real app — noted in PENDING-VERIFICATION.md.

### [2026-10-10 11:23] G-1010-1123e Timeline line lags behind the running block
Goal reached 2026-10-10. Fix not confirmed in the real app; see PENDING-VERIFICATION.md.
Kind: bug
Status: in tasks (1)
> Note (2026-10-10 00:15) "Timeline line lagging behind the running block." Fixed for the two causes found in the code, but never seen by Mike, so it may have had another cause.
> Mike's reply: "I still see it, it looks like 1 minute in length and it occurred when I started a new task from a fresh timeline or from a break"

### [2026-10-10 11:36:00] Follow-ups of spent / scheduled and the scroll-bar room (small)
Completed 2026-10-10.
Goal: evaluation
(1) Every task card reads `$timer` in a `$derived`, so all cards re-derive on each one-second tick although only the running task's text can change (`TaskCard.svelte:21`, `CompactTask.svelte:17`, `PhoneTaskCard.svelte:35`): only the running card should depend on the ticking value (`runningTaskId` in `stores/timer.ts`). (2) On the task page the strips are stacked with `gap-2` and the scroll bar now hangs 12 px, touching the next date label when a strip is zoomed (`TrackedTimes.svelte:53-60`): `gap-3` / `gap-4`.
- Acceptance: same texts as now; vitest, svelte-check, Playwright pass.
- **Outcome:** New shared SpentTime.svelte renders the spent / scheduled text and follows the ticking timer only for the running task (TaskCard, CompactTask, PhoneTaskCard use it); strips on the task page are 16 px apart (TrackedTimes.svelte) so the scroll bar clears the next date label. Evaluated: accepted; texts unchanged; vitest 294, svelte-check clean, Playwright 80.

### [2026-10-10 11:29:10] The first block can be resized / moved to before the day's start (medium)
Completed 2026-10-10.
Goal: G-1010-1128
The first block of the day can be resized or moved to the left past the day's current starting time, which moves the day's start with it (day started at 9:00, first task stretched to 8:00 → the day started at 8:00). The same rule on both sides (`timelineRules.ts`, `timeline.rs`, shared `timeline/cases.json`). Do after "The day starts at its first tracked stretch".
- Acceptance: resize and move of the first block to an earlier time are accepted (not before midnight of that day) and the day's start, progress and totals follow; shared cases cover it; the timeline scrolls / fits to show the new start.
- **Outcome:** The rules already allowed the first block back to midnight; what was missing was room on the strip and the day's start following. The desktop strip now shows 30 minutes of empty time before the first block (`leadIn` in `layoutTimeline`, `LEAD_IN` in Timeline.svelte; clamped at midnight; not on the read-only phone strip), and `trim_day_start` (day.rs) keeps the day's start equal to the earliest block in both directions (a back-dated start now also pulls it earlier). Six shared cases added to timeline/cases.json; the fake backend follows. Evaluated: accepted; cargo 231, vitest 301, svelte-check clean, Playwright 81. Try: drag the first block's left edge (or the block) to the left, drag again for more than 30 minutes, or use the arrow keys (Shift for 15 min) down to 00:00 — "Started at" follows; zoomed in and scrolled away, check the view does not jump (not verified).

### [2026-10-10 11:28] G-1010-1128 Day start time follows the first tracked task
Goal reached 2026-10-10.
Kind: observation
Status: in tasks (2)
> Trim the starting time of the day, as we have it now, if I start tracking the day with a task and I later delete it, it leaves a break in its place. If I also delete the break then the day starts with nothing tracked. The day should at all times start with the first task tracked (even a break).
> Allow a task to be able to be moved/resized in a way that changes the day's starting time, so that we let's say start a loop at 9am, but we can resize the first task in order for the day to have started at 8am

### [2026-10-10 11:27:40] Setting: native window decorations on / off, with themed own title bar (big)
Completed 2026-10-10.
Goal: G-1010-1123a
Settings → Appearance gets "Native window decorations" (default on). Off: the main window's native decorations are hidden and the app draws its own title bar (drag region, minimise / maximise / close) in the current theme. A new saved setting, so it must default to on for an existing `data.json`.
- Acceptance: toggling applies without restart (or says a restart is needed); own title bar follows every colour scheme; popup window unaffected; Android unaffected; old `data.json` loads with the setting on.
- **Outcome:** Settings → Appearance → "Native window decorations" (default on; `nativeDecorations` in settings.json, absent = on). Off: the main window's frame is removed at start-up and at once on toggle (`settings::apply_decorations`, `set_native_decorations`), and the layout shows TitleBar.svelte: a slim bar in the theme's colours with the title as drag region, minimise / maximise-restore / close, and eight invisible edge / corner handles for resizing (an undecorated GTK window has no borders). Popup and Android untouched. Evaluated as a big change: accepted; cargo 232, vitest 301, svelte-check clean, Playwright desktop 52 / phone 31. Never run in the real window — see PENDING-VERIFICATION.md. Known: a brief bar-less moment at start-up with the setting off; the outer 4 px of the right scroll bar and the top 4 px of the bar start a resize.

### [2026-10-10 11:23] G-1010-1123a Native window decoration setting
Goal reached 2026-10-10. Not yet tried in the real window; see PENDING-VERIFICATION.md.
Kind: observation
Status: in tasks (1)
> Add a setting in appearance setting that enables/disables native window decoration, default to enabled, disabled would make the window decorations be hidden and the app should draw its own decorations that would apply the current theme

### [2026-10-10 11:50:00] Follow-ups of the day-start / lead-in / scroll-bar work: names, comments, a 60-minute lead-in (small)
Completed 2026-10-10.
Goal: evaluation
Long-term evaluation at the end of run 1 (2026-10-10 11:50). (1) [superseded by G-1010-1154: Mike wants no lead-in at all — only the scroll-jump check remains] Lead-in before the first block 30 → 60 minutes, so Mike's own example (day started 9:00, stretch the first task to 8:00) fits one drag (`LEAD_IN`, `Timeline.svelte:67`), with a one-line reason and a comment on `readonly ? 0 : LEAD_IN` (line 102); check that the view does not jump when the first block is resized earlier while zoomed in and not pinned (the origin moves, `scrollLeft` does not). (2) The 12 px scroll-bar room (`-mb-3 pb-3`, `Timeline.svelte:435`) and the strips' `gap-4` (`TrackedTimes.svelte:53`) belong together: a comment at both, or one shared class / variable. (3) `day.rs:245` / `:249`: the 1 s tolerance as one named constant (`START_SLACK_SECS`). (4) Doc comments of `spentSecs` / `taskSecs` (`totals.ts:5-13`) pointing at each other ("never falls back to the plan"); `SpentTime.svelte:10-15` as one call if it keeps non-running cards off `$timer`. (5) `tracking/tests.rs` (end): the random test calls `assert_tracked_is_stretch_sum` instead of repeating it, 100 seeds.
- Acceptance: no behaviour change except the lead-in; cargo test, vitest, svelte-check, Playwright pass.
- Judged not worth doing now: deriving `DayTracker.started_at` from the blocks instead of storing and re-syncing it (big, saved data) — only if another sync bug appears.
- **Outcome:** Done by the Quick agent: lead-in 60 min (since superseded by G-1010-1154); a new effect in Timeline.svelte keeps the time under the left edge when the strip's origin moves while zoomed in and not pinned (a real jump was found); comments pairing the scroll-bar room with the strips' gap; doc comments of taskSecs / spentSecs; SpentTime as one call. Evaluated: accepted. The two Rust items (START_SLACK_SECS in day.rs, trimming the random test) moved to a new task.

### [2026-10-10 11:40:10] Timeline tidy-up: drag previews out of timeline.ts, duplicated pixel / day maths, small leftovers (small)
Completed 2026-10-10.
Goal: evaluation
Long-term evaluation of 2026-10-10. Move `ResizePreview`, `resizePreview`, `movePreview`, `keyStop` and the `timelineRules` re-exports from `timeline.ts` into `timelinePreview.ts`; use `boxOf`'s `px` for the drag-label position (`Timeline.svelte:263`, `:270`); merge `MIN` with `MINUTE`; `dayStart` / `dayEnd` in `buildBlocks` from the rules' `dayStartOf` / `dayEndOf`; remove the unreachable `let Some(si) = b.saved else` branch (`timeline.rs:591`); a swap that changes nothing should log and mark nothing (`timeline.rs:520`); key the block `{#each}` by something stable instead of the index (`Timeline.svelte:452`); `endResize` should use the derived `now`, not `Date.now()` (`Timeline.svelte:304`).
- Acceptance: no behaviour change; vitest, svelte-check, cargo test and the desktop timeline spec pass.
- Judged not needed now: splitting `Timeline.svelte` further (`TimelineBlock.svelte`, a zoom / scroll helper) — only if it grows again; `readingClock()` is a per-instance closure, not module state.
- **Outcome:** Frontend part done by the Quick agent: drag previews moved to the new src/lib/timelinePreview.ts; `pxOf` in timeline.ts used by boxOf and the drag labels; MIN merged into MINUTE; the block list keyed by task id + start; endResize commits at the previewed `now`. Evaluated: accepted; vitest 301, Playwright 83. Rust items and three leftovers moved to a new task.

### [2026-10-10 11:55:00] No empty lead-in before the first block; dragging left moves the timeline's start (medium)
Completed 2026-10-10 12:06.
Goal: G-1010-1154
Mike does not want the padding added before the first block (it was 30, then 60 minutes): the first block hugs the start of the timeline again, and resizing / moving it to the left moves the starting point of the day and of the timeline with it — the strip's origin follows the drag (and keyboard steps) instead of room being kept in advance.
- Acceptance: no lead-in at rest (desktop, task page, phone); while the first block's left edge or the block itself is dragged to the left the strip extends to the previewed start (down to 00:00) so the drag can continue in one gesture; keyboard steps as now; after release the first block is at the left edge; unit / Playwright tests updated (the "at fit the day fills the strip" expectation goes back to the block at x = 0).
- **Outcome:** The lead-in is gone: at rest the first block hugs the strip's left edge again (Today, task page, phone). While the first block's start is resized or the block is moved to the left, the strip's start follows the previewed time in quarter-hour steps down to 00:00 (`startAt` of `layoutTimeline`, `dragStart` in Timeline.svelte), so one drag can go as far as wanted; the pointer-to-time mapping keeps the scale captured at drag start, so nothing feeds back. Evaluated: accepted; Playwright desktop 53 / phone 31, the new drag test 5/5 on repeat, vitest 301, cargo 233. Not felt in the real app: at fit the edge trails the pointer by a few px while the strip extends; after releasing a *move* of the first block the strip may jump for one frame (follow-up task written).

### [2026-10-10 11:54] G-1010-1154 No padding before the first block of the day
Goal reached 2026-10-10 12:06.
Kind: observation
Status: in tasks (1)
> In order to be able to resize the task past the day's starting time I see that you added a padding space, I would prefer there to be no padding, the first task hugs the start of the timeline, resizing on that direction can then move the starting point of the day/timeline

### [2026-10-10 12:01:00] Leftovers of the timeline tidy-up and follow-ups (small)
Completed 2026-10-10 12:06.
Goal: evaluation
Rust: the 1 s tolerance in `trim_day_start` as one named constant (`day.rs:245`, `:249`); the unreachable `let Some(si) = b.saved else` branch (`timeline.rs:591`); a swap that changes nothing logs and marks nothing (`timeline.rs:520`); the random test at the end of `tracking/tests.rs` calls `assert_tracked_is_stretch_sum` and runs 100 seeds. Frontend: `endMove` commits at the derived `now` like its preview (`Timeline.svelte:402`); the block key gets the end as well (`taskId:start:end`) so overlapping stretches in bad data cannot throw a duplicate-key error; `dayStart` / `dayEnd` in `buildBlocks` from exported `dayStartOf` / `dayEndOf` of `timelineRules.ts`. Title bar (optional): narrower resize handles or padding so the right scroll bar's outer 4 px and the top of the Close button do not start a resize; no bar-less moment at start-up when decorations are off (`+layout.svelte:23`, `stores/settings.ts:96`).
- Acceptance: no behaviour change; cargo test, vitest, svelte-check, Playwright pass.
- **Outcome:** Rust part done by the Quick agent: START_SLACK_SECS in day.rs; a comment on the unreachable branch in move_block; a swap that moves nothing returns early without log or marks (new test); the random tracked-time test uses the helper and 100 seeds. Evaluated: accepted; cargo 233. The frontend items moved to the next follow-up task.

### [2026-10-10 11:37:00] Right-click menu on a block of the desktop timeline: open / rename / delete (medium)
Completed 2026-10-10 12:23.
Goal: G-1010-1132
Right-clicking a task's block in the desktop Today timeline opens a context menu with Open (the task page), Rename and Delete (the task, with the app's usual delete confirmation). Not on the read-only phone timeline; decide and say what a break's block offers.
- Acceptance: the menu opens at the pointer and by keyboard (context-menu key / Shift+F10) on a focused block, closes on Escape / outside click, does not start a drag; a Playwright spec covers the three actions.
- **Outcome:** Right-clicking a block on the desktop Today strip opens Open / Rename / Delete (new TimelineBlockMenu.svelte on bits-ui's ContextMenu). Rename is a small dialog (title pre-filled, Enter saves, empty refused, same update call as the task page); Delete uses the existing delete dialog, so a tracked task's time is kept as a break as elsewhere. Breaks get all three; the phone strip, the grey merged blocks and the task page's strips get no menu. A right press starts no drag; Escape returns focus to the block. Evaluated: accepted; Playwright desktop 58 / phone 31, the menu spec stable over 3 repeats; vitest 301. Only run in the test browser — in the app check that WebKit's own Reload / Inspect menu does not appear, and Shift+F10 on a focused block.

### [2026-10-10 11:32] G-1010-1132 Right-click task menu in the desktop timeline
Goal reached 2026-10-10 12:23.
Kind: observation
Status: in tasks (1)
> Allow right clicking tasks in the desktop timeline and give options to open/rename/delete from the context window

### [2026-10-10 12:06:00] Clicking Settings sometimes does nothing until the app restarts (small)
Completed 2026-10-10 12:23.
Goal: G-1010-1204
Mike: "sometimes clicking settings doesn't work, the app restarts later and the settings loads". Seen under `tauri dev` while the loop was editing: a first suspect is the settings route waiting on (or failing with) a backend command the running binary does not have yet — the frontend hot-reloads at once, the Rust side only after its rebuild and restart (`get_native_decorations` was added at about 11:57). Check `logs/errors.log` for the time, find what the navigation to `/settings` waits on, and make the page open even when one of its backend calls fails or is slow (show the rest, log the failure).
- Acceptance: the cause is named from the log or the code; a rejected or unknown settings command cannot keep the Settings page from opening; a Playwright case with one settings command failing.
- **Outcome:** Not a defect in the app as far as the code and logs show: the Settings link is a plain link, the route has no load function and each of its backend calls catches its own failure. logs/errors.log shows failed hot reloads at 11:54 (files being split by the loop), then 61 Svelte teardown errors (get_next_sibling, from two different copies of the Svelte runtime — Vite had re-optimised mid-session) from 12:02, and at 12:10 "Importing a module script failed" / "Preloading data for /settings failed": the dev server could not deliver the route until the app reloaded. Changed anyway: three silent catches on the settings loaders now log (stores/settings.ts, settings/+page.svelte) and a new spec (settings-load.spec.ts) proves the page opens when a settings command fails. Evaluated: accepted as a dev-session artefact, about 75 % sure — noted in PENDING-VERIFICATION.md.

### [2026-10-10 12:04] G-1010-1204 Settings click sometimes does nothing until app restart
Goal reached 2026-10-10 12:23. Closed as an artefact of the dev server during heavy editing; see PENDING-VERIFICATION.md.
Kind: bug
Status: in tasks (1)
> sometimes clicking settings doesn't work, the app restarts later and the settings loads

### [2026-10-10 12:11:00] Decorations off does not remove the native frame (KDE / Wayland) (medium)
Completed 2026-10-10 12:30.
Goal: G-1010-1209
Mike, after trying it: "Window decorations turned off doesn't hide the native window decorations". The setting calls `set_decorations(false)` on the already created main window (`settings::apply_decorations` at start-up, `set_native_decorations` on toggle); on Wayland with KWin's server-side decorations a GTK window apparently keeps its frame when that is changed after creation. Find what works on his setup (KDE Wayland, the app runs natively on Wayland; see `kwin.rs` and the As-built notes): create the main window with `decorations` taken from the setting before it is built (window built in code instead of from `tauri.conf.json`, or the config patched at start-up), and for the live toggle either a way that works (hide / show, re-create the window) or an honest "applies after restart" next to the switch. Check whether the own title bar was shown at the same time (two bars).
Added 12:12 (Mike, with the screenshot `Project Overview/img.png`): "the app window decorations are too big" — the picture shows KDE's own minimise / maximise / close (small, about 12 px glyphs in a slim bar) still there, and under them the app's bar with clearly larger and wider-spaced buttons. Make `TitleBar.svelte` as slim as the native bar: lower bar, smaller icons, narrower buttons, close to the native proportions.
- Acceptance: with the setting off the window has no native frame after a restart at the least, and the switch says so if it cannot apply live; never two title bars; on → native frame back; goes to PENDING-VERIFICATION.md with what to try.
- **Outcome:** Cause, read in tao's GTK code: on Wayland the frame is decided when the window is created (with decorations off tao gives the window a client-side title bar so KWin draws none); a later set_decorations only flips a GTK flag, so KWin kept its frame. Now the main window has "create": false in tauri.conf.json and is built in setup from the setting (`settings::create_main_window`); on Wayland the switch only saves and shows "Applies after restarting the app.", elsewhere it still applies live; the own title bar follows the real frame (`get_window_decorated`), so never two bars and never none. Title bar slimmer: h-7, 32 px buttons, 14 px icons, 2 px edge handles. Evaluated as a big change by reading Tauri 2.12.1 / tao 0.37.1: accepted; cargo 233, vitest 301, svelte-check clean. NOT seen in a real window, and the dev app was found not running at 12:29 (last log line 12:22:27, the restart with this change) — see PENDING-VERIFICATION.md.

### [2026-10-10 12:09] G-1010-1209 Native window decorations off does not hide the native frame
Goal reached 2026-10-10 12:30. Unverified in a real window; see PENDING-VERIFICATION.md.
Kind: bug
Status: in tasks (1)
> Native window decorations off + own title bar (PENDING-VERIFICATION.md, 2026-10-10 12:01): "Window decorations turned off doesn't hide the native window decorations"
> [2026-10-10 12:12] In addition to the native decorations not turning off, the app window decorations are too big:
>
> ![img.png](img.png)

### [2026-10-10 11:27:00] Tracked time includes carried-over minimum-segment time (medium)
Completed 2026-10-10 12:31.
Goal: G-1010-1123c
When less than the minimum segment is spent on a task and Mike jumps to another task, that stretch is carried over to the new task on the timeline (the minimum-segment setting). The task's tracked time must follow the same rule, so that a task's tracked time equals the sum of its segments on the timeline.
- **State 2026-10-10 11:33:** not reproduced in the backend — `tracked_secs` equals the stretch sum on every path (`tracking.rs` `micro_session` / `discard_session`, `day.rs` `credit_tracked`); four tests added in `tracking/tests.rs` (228 pass). The Agent Question asking where he sees it (11:33) was deleted by Mike at about 12:10 without an answer, so it is not to be asked again as it was; since 11:40 the cards show "spent / scheduled", which may be what he wanted. Next: check in the frontend every place that shows a task's or the day's tracked time against the segment sum while a task runs and after a carry-over (cards, column / day totals, the task page's tracked-times list, the Today timer), fix what differs, and close the goal with what was found. Candidate: `taskSecs` in `src/lib/totals.ts:7` counts the planned duration of a running task in column totals.
- Acceptance: after a too-short stretch is carried over, the tracked time of the task that lost it and of the task that received it both equal the sum of their timeline segments; Rust tests cover it; an existing `data.json` still loads (no saved field renamed or removed).
- **Outcome:** Not a backend fault and no display of a task's own tracked time is wrong: stored tracked time equals the stretch sum on every path (randomised Rust test, the real data.json), and cards, the Today timer, the popup, the task page's tracked-times list and the timeline all agree after a carry-over (A shows 0 and no block; B's elapsed and its block include A's seconds). The one place that does not equal the segments is the column / day / week totals: `taskSecs` counts the running task and never-timed tasks at their PLAN, so while B runs the header shows plan time and jumps to the exact tracked time on pause. That is documented behaviour, so it was not changed; a question asking whether the totals should count tracked time for the running task is in LIVE-NOTES.md. Added: 4 Rust tests and 4 vitest cases for the carry-over state (cargo 233, vitest 305).

### [2026-10-10 12:10:00] Timeline drag follow-ups: no jump after a move, pinned effect during a drag, small leftovers (small)
Completed 2026-10-10 12:38.
Goal: evaluation
From the evaluations of 12:00 and 12:09. (1) `endMove` clears `drag` before `moveStretch` / `swapStretches` return (`Timeline.svelte`), so for one round-trip the strip's origin and the block go back and then jump: keep the last preview until the call settles, as resize does with `d.done`. (2) The pinned-to-the-right-end `$effect` (`Timeline.svelte` ~144-148) sets `scrollLeft = scrollWidth` when the content grows, also during a drag of the first block's start at a slight zoom: `if (!drag && pinned && scroller)`. (3) `endMove` commits at the derived `now` like its preview. (4) Block key `taskId:start:end`, so overlapping stretches in bad data cannot throw a duplicate-key error. (5) `dayStart` / `dayEnd` in `buildBlocks` from exported `dayStartOf` / `dayEndOf` of `timelineRules.ts`. (6) Title bar, optional: narrower resize handles so the right scroll bar's outer 4 px and the top of the Close button do not start a resize; no bar-less moment at start-up with decorations off (`+layout.svelte:23`, `stores/settings.ts:96`).
- Acceptance: no other behaviour change; vitest, svelte-check, Playwright pass.
- **Outcome:** A moved block keeps its preview until the backend call settles (move drags got the `done` flag resize had; failures go back and are reported), so the strip no longer jumps after a move; the pinned-to-the-end scroll effect is off during a drag; endMove commits at the previewed `now` (keyResize keeps the real clock on purpose); buildBlocks uses the rules' dayStartOf / dayEndOf. Not done on purpose: adding the end to the block key (the running block's end changes every second and the element would be re-created). Title-bar handles were done with the decorations fix. Evaluated: accepted; Playwright 58 + 31, vitest 305.

### [2026-10-10 12:20:10] One context menu at Timeline level instead of one per block (small)
Completed 2026-10-10 12:38.
Goal: evaluation
Long-term evaluation (12:19): each block mounts a `ContextMenu.Root`, a rename dialog, a `DeleteTaskDialog` and runs `tasks.find` on every layout change (`Timeline.svelte:512-548`, `TimelineBlockMenu.svelte` (since replaced by `TimelineMenu.svelte`)); focus is returned through `trigger?.querySelector('a')`. Keep one menu + one rename dialog + one delete dialog in a `TimelineMenu.svelte`, opened for the block that was right-clicked (`menuTask` set on `contextmenu`, the trigger on the list or a virtual anchor if bits-ui has one).
- Acceptance: `e2e/desktop/timeline-menu.spec.ts` passes unchanged.
- **Outcome:** TimelineMenu.svelte replaces the per-block TimelineBlockMenu: one menu, one rename dialog, one delete dialog; the block list itself is the trigger, the right-clicked block is found by its data-task-id, and a right-click on empty strip space / grey blocks opens nothing (verified in Chromium). Evaluated: accepted; the menu spec passes unchanged.

### [2026-10-10 12:20:20] Timeline libs: trim re-exports, reuse QUARTER / STEP, drop unused exports (small)
Completed 2026-10-10 12:38.
Goal: evaluation
Long-term evaluation (12:19): `timelinePreview.ts:7-15` re-exports `STEP`, `resizeStretches`, `moveStretch`, `swapStretches` and four types that nobody imports through it (and `moveStretch` / `swapStretches` shadow the names in `$lib/api`) — re-export only what is used (`MINUTE`, `Edge`) or import from `timelineRules` directly; `15 * MINUTE` at `timelinePreview.ts:100` → `QUARTER`; `5 * MINUTE` twice at `timeline.ts:297-298` → `STEP`; `openStart`, `Span`, `durationLabel`, `TimelineTick`, `TimelineLayout` are exported but used only in `timeline.ts`.
- Acceptance: no behaviour change; vitest, svelte-check pass.
- **Outcome:** timelinePreview.ts no longer re-exports the rules (importers take MINUTE / Edge / nextStop from timelineRules); QUARTER shared; TICK_GRID named; five unused exports dropped. Evaluated: accepted.

### [2026-10-10 11:40:20] Fake backend: apply the minimum segment, name its break constants, adjust the timer on stretch edits (small)
Completed 2026-10-10 12:38.
Goal: evaluation
Long-term evaluation of 2026-10-10. `e2e/fake-backend.ts` already reuses `timelineRules.ts` for resize / move / swap, but: `minSegmentSecs` is stored and never applied (the setting is untested in e2e); 450 / 900 are bare numbers (Rust: `short_break_secs`, `round_quarter_secs`); `applyChanges` does not adjust the timer's `elapsedSecs` when the timed task's stretches change (Rust `settle` does); `start_timer` writes no stretch; `blocksOf` treats the timed task's last stretch as running instead of deriving the open block from the timer.
Added by the evaluation of 11:50: the fake's day start (`fake-backend.ts:372-378`) only moves earlier — mirror Rust's later direction (first stretch deleted) or say in a comment that it is covered by Rust tests only; give its `1000` a named constant.
- Acceptance: the fake follows the backend in these points or says in a comment where it is a stub; Playwright passes.
- **Outcome:** e2e/fake-backend.ts: the minimum segment is applied on start and pause as in Rust's micro path; SHORT_BREAK_SECS / QUARTER_SECS / DAY_START_SLACK_MS named; a stretch edit moves the running timer's elapsed time; the day start follows the earliest block in both directions; a comment on blocksOf says how it differs from Rust. Evaluated: accepted with known gaps (no crediting on a normal switch, no late_secs). Playwright 58 + 31.

### [2026-10-10 11:52:00] Android: the ongoing notification's progress line is animated again (medium)
Completed 2026-10-10 12:38.
Goal: G-1010-1150
Mike: "On android the notification progress line stopped being animated". The line is drawn by the app's Kotlin plugin as a bitmap (`OngoingNotifier.kt`, custom layout `notification_ongoing.xml`), static between refreshes and re-posted by an alarm every 15-60 s. Find what changed it from animated to still (the move from the stock progress bar to the bitmap, the refresh alarm no longer firing, or a refresh that re-posts the same bitmap) and bring back movement as far as Android allows without waking the app; say plainly what cannot be had. Ask Mike (ANSWERS.md first) what "animated" looked like if the code does not tell.
- Acceptance: the cause is named; the line moves again between state changes, or the limit is explained; needs a new APK (`bun run publish:android`) and goes to PENDING-VERIFICATION.md, since it cannot be checked without the phone.
- **Outcome:** By reading only (no device, no build): nothing is wrong with the line advancing — the refresh alarm re-arms itself, its intent is explicit, progress is recomputed from the clock, and the Rust and Kotlin fields match. What never moved is the wave: barBitmap drew the same sine every time. Its phase now follows the clock (OngoingNotifier.kt), so the squiggle shifts at each refresh (every 15-60 s; a smooth animation is not possible in a notification without waking the app). Evaluated: the Kotlin reads as compilable. Needs a new APK and the phone — PENDING-VERIFICATION.md.

### [2026-10-10 11:50] G-1010-1150 Android notification progress line not animated
Goal reached 2026-10-10 12:38. Unverified on the phone; see PENDING-VERIFICATION.md.
Kind: bug
Status: in tasks (1)
> On android the notification progress line stopped being animated

### [2026-10-10 12:20:00] Extract the timeline's drag state machine into timelineDrag.svelte.ts (medium)
Completed 2026-10-10 12:49.
Goal: evaluation
Long-term evaluation at the end of run 2 (12:19): `Timeline.svelte` is 660 lines (script ~435) and the part that grew is the drag state machine. Move into a `createTimelineDrag` module (`src/lib/components/main/timelineDrag.svelte.ts` or `src/lib/`): the `Drag` type and `drag` state, `swallowClick`, `indexOf` / `realIndex`, `movePreviewOf`, `dragStart`, `shown`, `dragLabel`, `startResize` / `moveResize` / `endResize` / `commit` / `keyResize`, `startMove` / `moveMove` / `endMove`, `onWindowKey`, `isTarget` / `isMoving` / `followsPointer`, `MOVE_THRESHOLD_PX`. It takes getters (`getBlocks`, `getLayout`, `getNow`, `focus`, `strip`, a read-only `scrollLeft`, `onError`) and returns `active`, `dragStart`, `shown`, `dragLabel`, `state(block)`, the handlers, `swallowClick`, `cancel`. Zoom, pinning, the three scroll writers, `layout`, `now`, `blocks` and the markup stay; the scroll effects then depend on the drag only through `active`. Do "Timeline drag follow-ups" first (its fixes then move with the code). Add unit tests for the state machine, which has none today.
- Acceptance: no behaviour change; vitest, svelte-check, all timeline Playwright specs pass.
- Judged fine as is: two modes (`readonly`, `focus`) in one component; `timelinePreview.ts`; `TrackedTimes.svelte`. A presentational `TimelineBlock.svelte` only after this.
- **Outcome:** The drag state machine (resize, move, swap, keyboard steps, Escape, previews, the strip's start following a drag) now lives in src/lib/components/main/timelineDrag.svelte.ts as `createTimelineDrag(deps)`; Timeline.svelte went from 682 to 413 lines and its scroll effects depend on the drag only through `drag.active`. Six unit tests for the state machine (the first it has). Evaluated: accepted, no behaviour change found; Playwright desktop 58 / phone 31 and the three timeline specs 100/100 over four repeats (the one unexplained first-run failure was not reproduced); vitest 311. Try in the app: resize, move, swap, Escape mid-drag, arrow keys, zoomed and at fit; two strips on a task page stay independent.

### [2026-10-10 12:57:00] Back-to-back stretches of one task merge into one (medium)
Completed 2026-10-10 13:02.
Goal: G-1010-1246b
Mike: "By deleting some tasks or resizing I was able to create 2 back-to-back segments of the same task, these should be combining into 1". After any change to stretches (timeline resize / move / swap / consume, deleting a task or a break whose time is kept, crediting a session), two stretches of the same task that touch (the second starts within a second of the first's end) become one stretch. One place in the backend that every such change passes through, the same in the TypeScript rules' result if the preview needs it, and in the fake backend. Existing data: also merge on load, or the first time the day is touched — say which. Includes the older finding that TS `taskSpans` and Rust `blocks()` merge the open block under different conditions (task "Timeline blocks: one rule …").
- Acceptance: the cases Mike describes (delete the task between two stretches of A; resize A's second stretch back onto its first) leave one stretch and one block; tracked time unchanged; shared cases / Rust tests cover it; an existing `data.json` loads.
- **Outcome:** Stretches of one task that touch (the later starts at, before, or up to 1 s after the earlier one's end, same day) are now one stretch: after every operation (`changes::apply` → `Store::merge_adjacent_stretches`, store.rs), in the timeline edit functions, when data.json is loaded, and in the TypeScript rules' result (`joinTouching`), so the preview shows one block too. Tracked time stays the stretch sum; the running timer follows; nothing joins across midnight. Evaluated as a data change: accepted; cargo 246, vitest 325, Playwright 59 + 31; the live data.json was checked read-only — 7 tasks, no totals changed, tracked time equals the stretch sum everywhere it has stretches. NOT joined on purpose: two blocks with a real gap — after deleting the task between two A blocks and then the break left behind, or a stop and restart a few seconds apart (Loop 1 has a 3.25 s gap at 11:43) — see PENDING-VERIFICATION.md.

### [2026-10-10 12:46] G-1010-1246b Back-to-back segments of the same task should merge
Goal reached 2026-10-10 13:02. Two blocks with a gap between them are not joined; see PENDING-VERIFICATION.md.
Kind: observation
Status: in tasks (1)
> By deleting some tasks or resizing I was able to create 2 back-to-back segments of the same task, these should be combining into 1

### [2026-10-10 12:42:00] Timeline menu: three loose ends (small)
Completed 2026-10-10 13:02.
Goal: evaluation
From the evaluation of 12:41 (`TimelineMenu.svelte`). (1) If the task behind the open rename / delete dialog is deleted elsewhere, `renameOpen` / `deleteOpen` stay true and the next right-click mounts a dialog already open: close both when the task disappears. (2) A touch long-press on the desktop strip opens the menu through bits-ui's own timer without a task: render the menu content only when there is a task. (3) A spec case: right-click on empty strip space opens no menu. Also: `try` around the backend call in `endMove` in case a wrapper throws synchronously. From the evaluation of 12:58: delete the dead `refOf` (`Timeline.svelte:193-196`) and the then unused `TimelineBlock` type import; un-export what nothing outside `timelineDrag.svelte.ts` uses (`MOVE_THRESHOLD_PX`, `Drag`, `TimelineLayout`, `TimelineDragDeps`, `ShownBlock`, `TimelineDrag` — keep what the test imports); add tests for `endResize` (the `drag === d` guard) and the swap path.
- Acceptance: vitest, svelte-check, the timeline specs pass.
- **Outcome:** TimelineMenu closes its dialogs and the menu when its task disappears and renders the items only with a task; an e2e case for a right-click on empty strip space; dead refOf removed; timelineDrag's internals un-exported, a synchronous throw of a backend call now also ends the drag; three more unit tests (resize settle / reject, swap). Evaluated: accepted; the menu spec 15/15 over three repeats.

### [2026-10-10 12:57:10] Dev server: "There is a new version of the pre-bundle for …/deps_ssr/svelte_store.js" (small)
Completed 2026-10-10 13:09.
Goal: G-1010-1246a
Vite found a dependency (`svelte/store`, server side) only while the dev session was running, re-bundled its dependencies and threw for requests still asking for the old bundle — the same family as the hot-reload failures behind "Settings does nothing" (12:24). Make the dev server stable: list the late-discovered dependencies up front in `vite.config.js` (`optimizeDeps.include` and the `ssr` equivalent, or `ssr.noExternal`, whatever this Vite version uses for `deps_ssr`) so nothing is re-optimised mid-session; check `logs/errors.log` for which modules triggered re-optimisation today. A dev-only change; saving `vite.config.js` restarts the dev server once.
- Acceptance: the config names the dependencies; `bunx vitest run` and Playwright still pass; what was changed and why is in PROJECT.md's As-built notes.
- **Outcome:** vite.config.js now lists the app's dependencies for pre-bundling up front (bits-ui, svelte-sonner, tailwind-variants, cn, devalue, @lucide/svelte and the 40 icon paths in use, the @tauri-apps/api sub-paths, plugin-dialog, the tiptap packages) and excludes svelte from server-side optimisation — that is where svelte/store was found late (the Svelte plugin keeps svelte un-externalised for SSR, and SvelteKit's dev server loads routes through SSR even with ssr = false). Evaluated by reading Vite 8.3.4 and the Svelte plugin: accepted; after the change the client bundle list was rewritten once and matches the include list. Dev-only; a new icon or dependency must be added to the list when Vite reports "new dependencies optimized". Whether a long session now stays stable is for PENDING-VERIFICATION.md.

### [2026-10-10 12:46] G-1010-1246a Vite "new version of the pre-bundle" error in the dev log
Goal reached 2026-10-10 13:09. Unverified over a long dev session; see PENDING-VERIFICATION.md.
Kind: bug
Status: in tasks (1)
> Error: There is a new version of the pre-bundle for "/home/mike/Programming/Web/Task-Tracker/node_modules/.vite/deps_ssr/svelte_store.js?v=69eea9dd", a page reload is going to ask for it.
> at throwOutdatedRequest (file:///home/mike/Programming/Web/Task-Tracker/node_modules/vite/dist/node/chunks/node.js:25925:30)
> at LoadPluginContext.load (file:///home/mike/Programming/Web/Task-Tracker/node_modules/vite/dist/node/chunks/node.js:25912:82)
> at async EnvironmentPluginContainer.load (file:///home/mike/Programming/Web/Task-Tracker/node_modules/vite/dist/node/chunks/node.js:8503:19)
> at async loadAndTransform (file:///home/mike/Programming/Web/Task-Tracker/node_modules/vite/dist/node/chunks/node.js:20137:21)
> at async fetchModule (file:///home/mike/Programming/Web/Task-Tracker/node_modules/vite/dist/node/chunks/node.js:36165:15)
> at async handleInvoke (file:///home/mike/Programming/Web/Task-Tracker/node_modules/vite/dist/node/chunks/node.js:25347:21)
> at async EventEmitter.listenerForInvokeHandler (file:///home/mike/Programming/Web/Task-Tracker/node_modules/vite/dist/node/chunks/node.js:25402:13)

### [2026-10-10 12:55:00] Window decorations: shared Wayland check, an error for a missing main window, comments (small)
Completed 2026-10-10 13:09.
Goal: evaluation
Long-term evaluation at the end of run 3 (12:53). (1) `is_wayland` (`settings.rs:155-160`) repeats `is_kde_wayland` (`kwin.rs:14-21`): one shared `is_wayland()` behind the same cfg, `is_kde_wayland` = `kde && is_wayland()`. (2) `create_main_window` (`settings.rs:131-148`) returns `Ok(())` when the config has no "main" entry, i.e. an app without a window: make it an error with a message; optionally move it (with `get_window_decorated`) next to the popup's window code. (3) One line at the hint on the settings page (`settings/+page.svelte:236`) saying why the stored setting and the real frame can differ (Wayland: fixed at window creation). (4) `e2e/desktop/scheme.spec.ts:147-166` passes because the fake follows the setting at once: say so in the spec, or add a fake option that keeps `get_window_decorated` fixed and test the "Applies after restarting the app." hint. (5) `e2e/fake-backend.ts` header (lines 1-13) still says "no rounding rules": update it and list the known differences from Rust in one place (no clamp of the minimum segment, no late-start lead-in, the running block not derived from the timer, the window frame following the setting at once).
- Acceptance: cargo test, svelte-check, Playwright pass; no behaviour change besides the error.
- Judged fine: nothing left over from the first decorations attempt; `TitleBar.svelte`; `TimelineMenu.svelte`; a `backendSetting` helper only when a further setting arrives.
- **Outcome:** One is_wayland() in kwin.rs used by is_kde_wayland and settings.rs; a tauri.conf.json without a "main" window is now a start-up error instead of an app without a window; comments at the restart hint and in the decorations spec. Evaluated: accepted; cargo 248, Playwright 59 + 31. Not done: the fake backend's header list of differences from Rust (item 5) — small, left for the next loop.

### [2026-10-10 13:12:00] data.json: log a load-time merge and keep a copy before the first changed save; a backup at all (medium)
Completed 2026-10-10 13:09.
Goal: evaluation
Long-term evaluation at the end of run 4 (13:10) — the one finding that concerns Mike's data. `Store::migrate` (`store.rs:323-334`) now merges touching / overlapping stretches on every load; an overlap lowers `tracked_secs`, silently, and the file is rewritten at the next change. There is no backup of `data.json` at any time (`save`, `store.rs:415`, is tmp-write + rename; `oops.rs:36-80` only sets aside a file that fails to parse). Do: have the merge report (task, change in seconds); when a load-time merge changed anything, write a log line, and when a total changed (`d != 0`) copy the file once to `data.pre-merge-<timestamp>.json` before it is saved. Consider a simple rolling backup (one copy per day on first save) — ask Mike only if it is not obviously wanted.
- Acceptance: Rust tests for the report and the copy; an old `data.json` loads.
- **Outcome:** A stretch merge at load now writes a log line per affected task ("joined 2 stretches of … on load (tracked time unchanged / −42 s: they overlapped)"), and when a tracked total would change, data.json is first copied to data.pre-merge-<timestamp>.json next to it (store.rs MergeNote, oops.rs load_for_startup). Nothing writes to data.json itself; import is unchanged. Evaluated: accepted; cargo 248. Never run in the live app (it was not running when this was saved). No general rolling backup was added — still none exists.

### [2026-10-10 13:12:20] One definition of "touching" per language (small)
Completed 2026-10-10 18:18.
Goal: evaluation
Long-term evaluation (13:10). `add_stretch` joins a continuing session when `num_seconds() <= 1` (truncating: up to 1.999 s, `store.rs:122`), `merge_stretches` when `<= 1000` ms (`store.rs:156`); so the same history is one stretch if it arrived by tracking and two if it arrived by an edit or import. Rust: `TOUCH_GAP_MS` + `touches(prev_end, next_start)` used by both (and by `blocks()`' open-block attach); TS: one exported `TOUCH_GAP_MS` in `timelineRules.ts` used by `joinTouching` and `timeline.ts:128,216`. Whether the gap should be larger than 1 s depends on Mike's reply to the 13:08 note in PENDING-VERIFICATION.md.
- Acceptance: one constant per language; tests for 1.0 s and 1.5 s on both paths.
- Later, not now: a `dayStart` family in the shared `cases.json` (the fake has no `late_secs`), and crediting / breaks / minimum segment, which the shared table does not cover.
- **Outcome:** Rust: TOUCH_GAP_MS = 1000 and touches() in store.rs, used by add_stretch, merge_stretches and the open-block attach in timeline.rs; TypeScript: one exported TOUCH_GAP_MS in timelineRules.ts used by joinTouching and timeline.ts. One behaviour change: a tracked session that starts 1.001-1.999 s after the task's last stretch ended now starts a new stretch (it used to join, because whole seconds were compared), so tracking and edits give the same answer. Evaluated: accepted; cargo 249, vitest 325, svelte-check clean, Playwright 59 + 31. Consequence to know: switching away from a task and back within 1-2 s now leaves two blocks. A larger gap, if wanted, is now one constant per language (see the 13:08 note in PENDING-VERIFICATION.md).
