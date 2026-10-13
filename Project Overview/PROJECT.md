# Task Tracker - Project Documentation

## Section index

For the development loop: read this index, not the whole file, and open only the sections a task touches: **never `Read` this file without `offset` / `limit`** (`grep -n '^#' PROJECT.md` gives the current line numbers of the headings). To find one file's entry in Code layout, `grep -n '<file name>' PROJECT.md`. Keep it in step when a section is added, renamed or removed.

| Section | What is in it | Read it for |
| --- | --- | --- |
| Project Overview | What the app is, primary use case | — |
| Architecture Overview → Window Structure | Main window and timer popup, how they communicate | Window, popup-placement or event work |
| Feature Specification → Tab 1: Calendar View | Calendar tab behaviour | Calendar tasks |
| Feature Specification → Tab 2: Weekly View | Weekly tab behaviour | Weekly tasks |
| Feature Specification → Tab 3: Daily | Daily tab, day tracker, day progress bar | Daily / day-tracker tasks |
| Feature Specification → Tab 4: Stats | Stats tab: week / month switch, summary cards, bars, counting rules | Stats tasks |
| Feature Specification → Task Detail Page | The `/task/[id]` page, duration control | Task page tasks |
| Feature Specification → Timer Popup Window | Popup content, hiding, turning red | Popup tasks |
| Feature Specification → Settings | Settings page, import / export, appearance | Settings tasks |
| Data Model | Saved structures (tasks, tags, tracker) | Anything that changes saved fields |
| Storage & Persistence | `data.json`, where it lives, how it is read and written | Load / save / import work |
| UI/UX Details | Nord, Catppuccin and Islands colour schemes, typography, icons, responsive design, accessibility | Styling and layout tasks |
| Technical Implementation Details → As-built notes | Decisions made during implementation (Tailwind v4, routes, folder layout, …) | Before changing how something is built |
| Technical Implementation Details → Code layout | File tree of `src-tauri/src/` and `src/` with one line per file | Finding the file a task touches — the usual first stop |
| Logging & Developer Mode | What is logged, where, the Logs tab, log review | Logging tasks, reading `logs/` |
| Running & Publishing | Run configurations, `Publish/` output names | Build / publish tasks |
| Dependencies, Notes | Library list, general principles | Rarely |

---

## Project Overview

A dual-window task management application built with **Tauri**, **Svelte**, **Tailwind CSS**, and **shadcn-svelte**. The application provides comprehensive task tracking with calendar-based organization, weekly planning, and real-time task timing via an always-on popup window.

**Primary Use Case:** Users can plan tasks by day/week, log what they're currently working on, and are told when the allocated time elapses — the timer popup turns red and comes back into view; that popup is the notification, there is no system notification — enabling time-aware task management and productivity tracking.

---

## Architecture Overview

### Window Structure

The application consists of two distinct windows that communicate via Tauri's event system:

#### 1. Main Window
- **Type:** Primary application window
- **Size:** Responsive (desktop window; default 1280x800, minimum 640x480 — see Responsive Design)
- **Content:** Tabbed interface with four main views (Stats, Calendar, Weekly, Daily)
- **Decorations:** native by default; with Settings → Appearance → Native window decorations off (desktop) the main window is created undecorated (`"create": false` in `tauri.conf.json`, built in `setup` by `settings::create_main_window` with `.decorations(setting)`) and the page draws its own slim themed `TitleBar` (h-7) above the header (drag region, minimize / maximize-restore / close, thin resize handles). The bar follows what the window really has (`get_window_decorated`), not the stored value: on Wayland the change applies after a restart (a line under the switch says so), elsewhere `set_decorations` applies it at once. The popup is always frameless
- **Persistence:** Stays open for the duration of the session

#### 2. Timer Popup Window
- **Type:** Floating window, always-on-top
- **Position:** Bottom-right corner of the primary monitor, or of the monitor chosen in Settings → Appearance
- **Size:** Fixed, compact (380x90px)
- **Behavior:** Frameless and not closable by the window manager (a close request is ignored); its "×" button hides it, and it auto-hides while tracking (see Timer Popup Window). It has no taskbar entry.
- **Communication:** Receives the same backend events as the main window (`timer-tick`, `task-updated`, …). It does not send events to the main window; it calls the backend commands, which broadcast the result to both windows

#### Android
One window only (`tauri.android.conf.json`: `main`); the popup window, its monitor setting and the KWin rule are desktop-only (`#[cfg(desktop)]`; on mobile `popup::show` / `hide` do nothing and `get_popup_monitors` / `set_popup_monitor` are stubs returning an empty list / Ok).

##### Ongoing notification

The popup's role is taken by two notifications driven from `notify::tracking_changed`: an ongoing one and a scheduled "Time is up" that fires at the planned time even while the app is frozen (that one stays on `tauri-plugin-notification`). The ongoing one is posted by the app's own Kotlin plugin (`OngoingNotificationPlugin.kt` + `OngoingNotifier.kt` + `OngoingReceiver.kt` + `OngoingNative.kt` in `gen/android/app/src/main/java/com/mike/task_tracker/`, registered by `src/ongoing_notification.rs`), because the notification plugin has no clock, progress bar or usable buttons. It shows the task's title or "Break", "Until HH:MM" / "Over time since HH:MM" / "Since HH:MM", a system-animated chronometer (counting down to the end of the planned time; counting up once over time and during a break), a squiggly progress bar and one button, "Pause" while a task is timed and "Resume" during a break that has a task to return to (none on a break without one: the day's first break; `plan`'s button is optional and `resume_timer_with` does nothing for such a break). The bar fills over the planned time for a task and over 15 minutes, starting again, for a break (as `timerView`). It is a custom layout (`DecoratedCustomViewStyle` with `res/layout/notification_ongoing.xml` / `_big.xml`: title, text line, `Chronometer`, `ViewFlipper`), because the stock bar cannot be styled; Kotlin draws the bar like `SquigglyProgress.svelte` (a sine wave in the notification colour for the done part, a straight semi-transparent grey track for the rest, a thumb dot) as 20 bitmaps, one per wave phase, each a `ViewFlipper` child (`notification_ongoing_frame.xml`, `autoStart`; the 50 ms `flipInterval`, 20 fps is read by both layouts from `res/values/integers.xml`): the system flips through them itself, so the wave moves at one wavelength a second with no app work, only while the notification is on screen (the flipper stops when its view is hidden or the screen is off); in battery saver or with system animations off one still frame is posted. Android has no other animation in a notification (no animated drawables or GIFs in `RemoteViews`; updates are rate-limited), and frames cannot be generated live, so the thumb only advances at refreshes; text uses the platform notification text appearances so it follows the system theme. Both notifications use a monochrome stopwatch status-bar icon (`ic_stat_timer`, a hand-added drawable in `gen/android/app/src/main/res/drawable/`) and the Nord accent: green `#A3BE8C` within time, red `#BF616A` for a break, over time and "Time is up". Expanded, a task adds "Planned 30 min". **Button:** a manifest-registered, non-exported `OngoingReceiver` (PendingIntent `FLAG_IMMUTABLE`) calls the JNI function `Java_com_mike_task_1tracker_OngoingNative_action` in the Rust library, which runs `pause_timer_with` / `resume_timer_with` (the commands' code); the usual hook then updates the notification. If the app process is alive (also frozen in the background) it works without opening the app. If the process is dead the receiver opens the app with the action as an extra and the plugin runs it once Rust is up (a press before start-up finishes is kept in `ongoing_notification.rs`); Android 10+ may refuse that background start, in which case the press does nothing until the app is opened. **Progress refresh:** the bar is set at every state change; in between, a non-waking inexact `AlarmManager.setAndAllowWhileIdle` alarm (15-60 s, delayed in Doze) re-posts the notification from its last state (kept in SharedPreferences), with no app work, and stops at the planned end, after 4 hours of a break, or when the notification is swiped away. `plan` also sends the after-the-end variant (`after_end`: body, detail, colour, "Over time since HH:MM") of a counting-down task, which the refresh switches to at the end of the planned time, so the over-time look is defined only in `notify::plan`. The notification's channel `tracking` is made by Kotlin (low importance); POST_NOTIFICATIONS is still asked by the notification plugin. `plan`'s `Ongoing` carries the clock anchor (epoch millis), count-down flag, progress seconds (and whether the bar repeats), the optional button and `after_end`. The timer catches up after the app was frozen (see Timer below).

**Rust ↔ Kotlin contract.** Rust decides what the notification says and when its look changes; Kotlin only draws it and keeps it moving between Rust's updates. *Over the bridge* (`ongoing_notification.rs`, `Payload`, camelCase; `show`, `clear`): `title`, `body`, `detail`, `color` (hex), `whenMs` (the clock anchor), `countDown`, `progressMax`, `progressDone`, `progressRepeats`, `action` (`"pause"`, `"resume"` or `""` for no button), and the optional `afterBody` / `afterDetail` / `afterColor` (the over-time look). Kotlin (`OngoingNotifier.kt`'s `OngoingState`) stores the last state in SharedPreferences. *Who owns what:* Rust owns the text, colour, clock anchor, progress figures and the plan (`notify::plan`, the only place the over-time look is defined); Kotlin owns the drawing (the wave frames, `ViewFlipper`), the progress recomputed from `whenMs` and the clock between updates (`progressDone`, the refresh alarm), the switch to the `after*` look once the planned end passes, and the chronometer. The button goes the other way: Kotlin (`OngoingReceiver`, `OngoingNative.action`) hands the action code to Rust over JNI, and Rust runs the command, which triggers a new `show` / `clear`. Change a field in both files and in `Payload` in one edit.

---

## Feature Specification

### Main Window - Tabbed Interface

#### Tab 1: Calendar View
**Purpose:** Plan and view tasks by specific date

**Layout:** A header over two stacked full-height pages (`main/PagedTab.svelte`, described under Code layout). The header takes the whole top, laid out exactly like the Weekly tab's: previous / next month icon buttons, "Go To Current" (selects today; disabled while the current month is shown) and the month name as a 2xl heading. Page 1: the selected day's tasks fill the page; a small calendar (`shared/Calendar.svelte` with `mini`: no header, 2rem day cells, number + marked dot, no hours; 14 rem tall, 18 rem wide from `md`) sits at the top left (padded). Below `md` the page scrolls itself (tasks, then the calendar) so nothing is clipped. Page 2: only the shown month's statistics (`WeekStats` and `WeekDoneTasks` over that month's tasks, as on the Weekly tab). The page not shown is `inert`. "Show month summary" (arrow down) sits at the bottom of page 1; "Show calendar" (arrow up) sits centred in the header row (the arrows, Go To Current and title stay left-aligned) and shows only on page 2.

**Components:**
- Mini calendar (top left, padded)
  - Month navigation lives in the page header (see Layout), not in the calendar
  - Highlight dates that have tasks (a dot; the mini calendar shows no day hours)
  - Current date indicator
  - Click a date to select it and populate the side panel
- Day panel (right of the mini calendar)
  - Header: selected date
  - Tasks for that date rendered as a **vertical stack of cards**, grouped by status (Todo / In Progress / Done / No Status), matching the status grouping used in the Today's Tasks board; each group has the status badge and its duration sum as header
  - Each task uses the same **compact entry** as the Weekly view: title (cut to the available width), spent / scheduled time (`H:MM / H:MM`), tag badge(s) — no per-task date (the panel header has it) and no timer buttons
  - "+ New Task" quick-add control at the bottom of each status group, same inline add pattern as the Kanban board

**Interactions:**
- Click date to view/manage tasks for that day
- Click a task card to open its full detail page
- Quick-add a task to the selected date via the side panel
- Delete a task with the Delete key or the right-click menu (asks for confirmation)
- Drag a task between status groups to change its status
- Drag a task onto a date in the calendar to reschedule it
- Drag a task out of the app into another program (Word, a text editor, a chat box) to insert it as a line of text, and drag text in onto a status group to create tasks from it — see "Dragging tasks as text" under As-built notes

**Data Display (per entry):**
- Task title
- Spent / scheduled time (`H:MM / H:MM`, both to the nearest minute; spent is the tracked time, live while the task is timed)
- Status (implicit via grouping)
- Tag badge(s)

---

#### Tab 2: Weekly View
**Purpose:** Plan tasks for the entire week at once, and read the week's timesheet

**Components:**
- Week selector (Previous/Next week arrows, a "Go To Current" button, disabled while the current week is shown, and the date range of the shown week)
- A 7-column grid (Monday through Sunday). Each day column shows the short day name and date, the day's total duration, its tasks **grouped by status** (Todo / In Progress / Done / No Status, each group headed by the status badge and its duration sum; all four groups are always shown) and a "+ New Task" quick-add (new tasks start as Todo; in these narrow columns its form has no −15 / +15 buttons and no clear-date button — `compact` on `TaskQuickAdd`). Undated tasks are not shown in this view. The seven columns sit together in one bordered box filling page 1 (a full screen). Each column scrolls inside itself when its tasks overflow (from `xl`; below it the box scrolls instead). Page 2 holds the statistics section (summary, hours by tag, Tasks Done). The two pages are stacked in one clipped box (`main/PagedTab.svelte`) with no free scrolling: "Show statistics" (arrow down) at the bottom of page 1 and "Show days" (arrow up, centred in the week header row while the arrows, Go To Current and date range stay left-aligned; shown only on page 2) scroll exactly one screen down / up (animated, instant under reduced motion), and the week selector stays fixed above.
- **Compact task entries** (the day columns are narrow): the title on one line, cut with "..." where it runs out of room (the cut follows the space actually available, not a fixed character count; the full title shows on hover), and below it the spent / scheduled time (`H:MM / H:MM`) followed by the tag badges (wrapping if needed). There is no status dropdown — the grouping shows the status. No per-task date (the column header already has it) and no timer start/stop buttons. Delete is a trash button on hover that asks for confirmation.
- **Statistics page, left (phone: first, above the day strip):** the summary (tasks done and hours done, each as `done / total` with a progress bar) and, below it, hours by tag as bars (tasks without a tag are listed as "Untagged"); the summary card is fixed-size and the hours-by-tag card takes the remaining height of the statistics page with its own scrollbar
- **Statistics page, right:** "Tasks Done" — every task done in the week with its duration and tags. Tasks that share the same name are **combined into one line**: their durations are added and their tags merged without duplicates. This is the list used to fill in the timesheet. It fills the top area's height and scrolls when long.

**Interactions:**
- Click a task to open its full detail page
- Quick-add a task to a specific day
- Drag a task onto another status group to change its status
- Drag a task to another day (dropping on a status group there sets both the day and the status; elsewhere in the column, only the day)
- Task text in and out: drag a task into another program, or drop text on a status group to create tasks (text elsewhere in the column is ignored) — see "Dragging tasks as text" under As-built notes
- Delete a task with the trash button that appears on hover (asks for confirmation)

---

#### Tab 3: Daily
**Purpose:** Kanban-style board of today's tasks, organized by status

**Header:** the weekday is the title (e.g. `Saturday`, `text-2xl` semibold), followed by the date as `10 October 2026` (day, long month name, year; no commas, no month number), in the muted base size. Both have a minimum width so the controls after them stay put across days. The current task sits after it in the same row.

**Layout:** Four columns — **Todo**, **In Progress**, **Done**, **No Status** — matching the Notion board structure. Columns grow with their content and the tab scrolls as a whole (no per-column scrollbar).

**Components:**
- Column header per status: status name (colored badge) + sum of task times in that column in decimal hours (exact times added, then rounded to 15 minutes) (e.g. `Done  8.00`)
- Task cards within each column, each showing:
  - Title
  - The spent / scheduled time as `H:MM / H:MM` (e.g. `0:40 / 1:15`: tracked time, then the planned duration, each to the nearest minute) — no date; the tab is about today
  - Tag badge(s) (colored)
- "+ New Task" control at the bottom of each column for inline quick-add
- Inline quick-add card (appears in place when "+ New Task" is clicked): name field ("Type a name..."), a date field (starts as today, empty in the Todo column; can be cleared), a duration stepper, "Add Tags" (opens searchable tag picker — see below). There are no Cancel / Add buttons: Enter or a click outside the card adds the task, Escape — or an empty name and a click away — cancels. Status is implicit from the column the card is created in.

- **Timer controls on cards:** each card has a small start control in front of its time (always visible; the top right of a card holds the timer button; delete is the Delete key or the right-click menu, both asking for confirmation); the card of the task currently being tracked shows **Pause** instead, and during a break the "Break" card shows **Resume**. There is no Stop button — pausing is the only way to stop tracking a task.
- **Day button** (bottom-left of the tab, on the same line as the timeline, larger than the task's pause / start button): starts and stops the day's tracking.
  - **Start** begins the day's tracking and times a **break** (nothing is tracked until a task is started). The day's start time is rounded **down to the previous quarter hour** (start at 8:02 → day starts 8:00; start at 8:25 → 8:15). The day always starts at its first tracked stretch (a break counts): delete the first task and the break left in its place, and the day starts at what is now first. It also follows that stretch earlier: resizing or moving the first block (or back-dating) to before the start moves the day's start to it (`trim_day_start`, both directions; a late first start's `late_secs` lead-in is kept in the later direction). Starting a task (from a card, the task page or the popup) also starts the day if it is not running, without a break.
  - **Stop** ends the day's tracking entirely and creates **no** break: whatever is being timed (a task, or a break) is credited and ended, the day clock stops and nothing is timed.
  - **Start again** the same day continues the day's tracking: the time between stop and start is not recorded as a break and does not count in the day clock (it is added to `frozenSecs`), and a new break is timed.
  - While the day is not being tracked the timer popup is hidden and the header's "Show timer popup" button is gone; starting the day shows the popup.
  - The day's exact time is still kept by the backend (`DayTracker`), but the Daily tab no longer shows a day progress bar or its figures; day sums live in the Weekly and Calendar views. "Started at <time>" stays at the far right of the header row.
- **Timeline** (desktop only, pinned at the bottom of the tab; the columns scroll above it): a strip of today's tracked stretches (editable: resize, move, swap, planned-end handle, card drops) (`Task.stretches` plus the running one, derived from the timer; breaks included, clipped to today) — `Timeline.svelte`, maths in `src/lib/timeline.ts`.
  - **Blocks** are rounded segments filled left to right with a gradient of all the task's tag colours (`TimelineBlock.tagColors`, derived at build time, not saved; `blockGradient` in `timeline.ts` makes the inline `background-image`; one tag = plain colour, neutral for none, muted for a break; the title keeps the first tag's text colour), with the title inside when it fits; the tracked block's only edge is the `border-x border-background` gap.
  - **Planned time** (`TimelineBlock.planEnd`, ms, set only when it reaches past `end`; `Stretch.planEnd` in the data): `start..end` is the tracked part (filled with the gradient), `end..planEnd` the planned part, drawn as a second element right of it (`PlacedBlock.planWidth`, `planFill`; `data-testid="timeline-planned"`, hover text `… · planned until HH:MM`): outlined with the same gradient at 60 % (a 2 px frame) around a fill of it (40 %), stronger where it lies before now; it joins the tracked part flat (square corners where they meet, only the outer ends rounded, no gap), so the block reads as one pill; a fully planned segment (`start == end`) has no tracked part (width 0, no link or handles). `layoutTimeline` includes planned ends in the strip's span and ticks, so the strip reaches past now to the day's latest planned end. The planned part is edited with the planned-end handle and by dropping cards (see Planned time on the timeline below).
  - **Running block's plan:** A running block is filled up to now and outlined after: its plan runs to the later of its stretch's `planEnd` and the moment the timer reaches its planned time (`readAt + plannedSecs − elapsedSecs`, when after now; none for a break or past the plan; `taskSpans`, TS only, kept in the draw-only `TimelineBlock.duePlanEnd`, and `layoutTimeline` cuts it at the next block's start so it never overlaps one — the block's `planEnd`, which the rules see, is only the saved one, as Rust's open block `plan_end = saved.max(now)`, so previews match what the backend accepts). The hover text's `planned until HH:MM` is the timer's due time (when the timer really reaches its planned time), not the drawn end: when the next block starts earlier, the outline stops there but the label still names the due time (`blockLabel` reads the raw `duePlanEnd`; covered in `e2e/desktop/timeline.spec.ts`).
  - **Continued blocks:** a stretch crossing midnight is drawn on each day it touches, cut to the day; the part on a later day is `continued` (`taskSpans` in `timeline.ts` sets it when the stretch starts before the day's start, `on_day` in Rust the same way). `continued` and `isBreak` are TS-only `RuleBlock` fields (so `cases.json` has no `continued` cases; its `_note` key says so) (`timelineRules.ts`); the Rust side reads the break flag from the task. Only the part on the day the stretch starts can be edited, so a continued part has no start-edge handle in `Timeline.svelte`.
  - **Strip start and edge hold:** The strip starts at the first block's start floored to the quarter hour, with no empty time before it, and ends at now / the last block or planned end. A drag reads its time from the pointer on the live strip (`wanted` in `timelineDrag.svelte.ts`: the pointer keeps the pixel distance to the edge it grabbed), kept inside what the strip shows. Holding the pointer within 24 px of the viewport's left or right edge (or past it) expands the day there: every 0.5 s (the first step after 0.5 s too) the strip shows a quarter hour more on that side (`layoutTimeline`'s `range`, held in the drag as `drag.range`: not before the day's midnight, not past its end, and past now only for a planned end or a block with a planned part), and the dragged time follows the resting pointer to the strip's new start / end; a zoomed strip that is scrolled first scrolls that way a step at a time (`scrollTo`, the only place the drag writes the scroll position), then expands. The left edge holds for a start-edge resize, the right edge for an end-edge / planned-end resize, both for a body move. What was added stays until the drag ends (release: until the backend has answered; Escape) (`EXPAND_*` constants and the hold timer in `timelineEdgeHold.ts`, `createEdgeHold`; `expand` in the drag); the scroll-keeping below is skipped meanwhile. A handle pressed and released without moving changes nothing.
  - **Scale:** the fit scale is `width / max(span from there to now, 150 min)` (`MIN_SPAN_MINUTES`), so early in the day blocks are large and the right part is still-empty future time (ticks run on to the edge), and from 2.5 hours on the whole day exactly fills the width.
  - **Zoom** (view state in a module-level `$state`, not saved): in from fit only, up to 20 px/min, with the wheel (up / down, Ctrl or not) around the pointer's time or the strip's `−` / `+` buttons (and `fit`) at its right end; zoomed in, the content is wider than the viewport and scrolls horizontally inside the strip only (a horizontal wheel, a swipe or Shift + wheel, slim scrollbar; the page never scrolls under the strip), staying at "now" while not scrolled away from the right end (when the origin moves, the time under the left edge is kept). `layoutTimeline(blocks, width, now, zoom)` is pure. The drag lives in `timelineDrag.svelte.ts` (`createTimelineDrag`), which the component feeds with getters and which never writes the scroll position; the scroll effects depend on it only through `drag.active`, the layout through `drag.dragStart`.
  - **Ticks, hover, errors:** Ticks are every 5 / 15 / 30 minutes or hours as room allows, with HH:MM labels; a red marker shows now. If the backend refuses a resize or swap, its message shows for ~4 s in an overlaid `role="status"` line above the strip. Hover / focus shows `Title · HH:MM–HH:MM · duration`; a click opens the task.
  - **Placing a task by drag:** a task card (the same drag that changes its status) dropped on the strip adds tracked time after the fact. While it is over the strip, `placeTask` (the TS preview of the backend's rule, `timelineRules.ts`) previews the spawned block (a ring-outlined overlay plus a `HH:MM–HH:MM` label; nothing when the rule refuses: a drop at or after now, onto a non-break or the running block, with no room, or for the running task), the drop time being the pointer's time rounded to the whole minute; on drop the command `place_task_at(taskId, at)` (`placeTaskAt` in `api.ts`) runs and a refusal shows in the status line. The dragged id comes from `draggedTaskId()` in `dnd.ts`; the handlers are `placeOver` / `placeLeave` / `placeDrop` in `timelineDrag.svelte.ts`. Not in focus mode.
  - **Editing** (pointer events with capture, not HTML5 drag-and-drop; rules in `src-tauri/src/timeline.rs`, previewed by `resizePreview` in `timelinePreview.ts`, which only moves the dragged edge and the pushed neighbour edge — the backend applies the rules, the stores update from its events).
    - **Resize:** every block with a tracked part has a handle on each edge, editing its tracked time directly with `resize_stretch` (no lock: time in the past is tracked time) (6 px, 3 px on blocks under 14 px wide, none under 8 px; none on the right edge of the running block; a planned part has its planned-end handle; a fully planned block starting before now has a tracked end handle, see Planned time on the timeline), visible on hover / focus; dragging snaps to the whole minute with an `HH:MM` label, Escape cancels until release, a focused handle goes to the previous / next **stop** with ←/→ (a minute, or a nearer neighbour edge; no Shift step; `nextStop` / `keyStop`). The running block's start is derived from the timer and would shift by a few milliseconds with every tick: `readingClock` counts a tick on from the last reading (within 1.5 s), so its start, its `{#each}` key (`<task>:running`) and a drag holding it stay put while the timer ticks.
    - **Stops** (`edge_stops` in `timeline.rs` builds them per edge and `EdgeStops::pick` chooses; the same in `timelineRules.ts`): the edge goes to the stop nearest the requested time — every whole minute of the clock (`STEP` / `STEP_MS`, the only grid: no 5- or 15-minute steps); every block's near and far edge on that side (and the whole minutes between, up to the limit), none in the minute next to a block's far edge (the last minute for an end edge, the first for a start edge; see consume below); the block's own minute (inner floor); for an end also `now`. A tie prefers the neighbour's edge, then the whole minute, then the later time; an edge between two minutes (8:24:30) is only a starting position (the next stops are 8:24 and 8:25), and a neighbour's edge off the minute is still a stop. The running block's start follows the same rule. The first block of the day has no left wall: its start (resize) and the block (move) may go as early as the day's midnight, the day's start following; every other block still stops at its neighbour. A block keeps at least a minute, an edge cannot go into the future, growing into free time is free, shrinking leaves a gap.
    - **Consume:** a growing edge **passes through** the blocks it grows into (of any task, breaks included) and takes their time: a block it passes completely is **consumed** — that stretch is removed from its task (`trackedSecs` drops by its length, `duration` re-derived, the task itself is never deleted; the log line, written by `note_cut`, says ` ("B" removed 08:52–08:53; "C" now 09:10–09:30)`; `settle` fixes `trackedSecs`), the block it stops inside is shortened and keeps at least a minute: a request leaving it less lands on the nearer of "a minute before its far edge" and "consumed" (a tie consumes), so no stop lies in the minute next to its far edge; a few-second block is no wall. Stops are every 5 minutes, each passed block's near and far edge (a block edge wins a tie), the limits. The running block is never consumed and keeps a minute of its open session (an end growing into it moves its start, at most to `now − 1 min`); the running block's own start consumes earlier blocks by the same rule. In the rules a consumed block is a `StretchChange` with `removed: true`; `resizePreview` returns `removed` (indices) and the strip hides those blocks while dragging (back when the drag returns). Each changed task's `trackedSecs` changes by exactly the seconds its stretches changed (time with no stretch is kept) and its `duration` is re-derived as crediting does.
    - **Running block:** its end is now and fixed; its start can move (the correction "I switched earlier / later"): the running timer's `elapsedSecs` changes by the same seconds, the block before it gives up the time (earlier) or a gap opens (later); a saved stretch touching the open block is part of it (moving its start changes that stretch, `trackedSecs` and `elapsedSecs` together; it cannot pass into the live part). A running task keeps its planned `duration`.
    - **Merge** (touching blocks of one task are one): after any edit (and any other change) two saved stretches of the same task that touch — the later starts at, before or within a second of the earlier one's end, on the same local day — become one stretch from the first start to the last end (`Store::merge_adjacent_stretches`, see Data Model; the TS rules return the merge as a change on the earlier block and a `removed` one on the later, cases in `cases.json`).
    - **Move:** dragging a block's body (after 5 px; a click still opens the task; Escape cancels until release) moves it with a live `HH:MM–HH:MM` label through `moveStretch` / `movePreview`: the block keeps its length and shifts inside the free space between its neighbours (previous block's end, planned part included … next block's start, not before midnight), its planned part moving with it (the whole planned range fits before the next block or the day's end, the tracked part stays before now), never stealing, overlapping or jumping; the new start is the nearest of the 5-minute stops for its start, its start touching the previous block's end, the latest start allowed, touching wins a tie, `trackedSecs` unchanged; the running block and a saved stretch merged with it are refused; command `move_stretch(taskId, stretchStart, toStart)`.
    - **Swap:** releasing the drag with the *pointer* over another block (highlighted) calls `swap_stretches` instead: the blocks from the earlier to the later one are laid out again from the earlier one's start with the two exchanged, every block keeping its length (planned part included, which moves with it; a gap is measured from the planned end) and the gaps keeping their order, refused when tracked time would land after now, so nothing overlaps and no `trackedSecs` changes; the running block can be neither dragged nor a target.
    - Commands: `resize_stretch(block, edge, to, steal?)`, `move_stretch(block, toStart)`, `delete_stretch(block)`, `swap_stretches(a, b)` (`block`, `a`, `b` each `{taskId, stretchStart}`), `place_task_at(taskId, at)`.
    - **Rule layers:** `timeline.rs` (with `timeline/place.rs`) is the reference for every timeline edit; `timelineRules.ts` mirrors it by hand for the drag preview and the e2e fake backend (no imports, epoch ms); `timeline/cases.json` is the shared contract both run (`timeline/cases.rs`, `timeline.cases.test.ts`); a case marked `rustOnly` or `tsOnly` is checked by one side only, for behaviour the other layer does not have. The `api.ts` timeline calls take a `StretchRef` (`{taskId, start}` in epoch ms, any `TimelineBlock` fits) and times in epoch ms, converting to RFC 3339 inside.
    - **The three handles:** a block's **edge handles** (`resize_stretch`) move its tracked start / end; the **planned-end handle** (`resize_planned_end`) moves only the planned end; the **tracked-end handle** of a fully planned block that starts before now (`set_stretch_range`) sets its tracked range exactly. Dragging the body moves or swaps (see above).
    - **Placing a task, in short:** dropped in the past it adds tracked time (a stretch of the remaining time, `place_task`); dropped at or after now it adds one fully planned segment (`plan_task`). Both go through `place_task_at`; the full rule is the next bullet.
    - **Duration after a timeline edit:** the task's plan (`duration`) is kept; planned segments never change it; a task at rest whose tracked time grows past it gets the tracked time exactly (`Task::fit_duration`); the timed task's elapsed time moves with its tracked time.
    - **Place a task** (`place_task` in Rust, mirrored by hand in `placeTask` in `timelineRules.ts`; the drop UI is `placeOver` / `placeDrop`): puts a task's remaining planned time on the timeline. **At or after now** it becomes one fully planned segment (`plan_task` → `add_planned`; `planTask` in TS): see *Dropping a task card at or after now* below. **In the past** it is fully tracked (never a planned tail in the past): the new stretch starts at the drop time `at` and lasts the task's remaining time (`duration` × 3600 − `trackedSecs`, e.g. 00:12 of 00:30 tracked gives 00:18; a task with none left spawns 15 minutes), stopping early at the next block that is not a break, at now or at the day's end; a break is free time: dropped onto a break's tracked part, the break becomes the stretch (it starts at the break's start; a drop on a break's planned part is refused like any planned part), a break in the way is trimmed or consumed (`carve_after`, then `apply_cuts` and `remove_consumed`, then `Task::add_span`). A task with no time left dropped onto a stretch of another task starts at the drop and takes a quarter hour from that stretch (at most to its end), splitting it when it lies inside. A stretch reaching now makes the task the running one (timer started with its plan by `Store::begin_timing`); `trackedSecs` follows the stretch sum (`settle`). The placed task keeps its plan (`duration`, raised to its tracked time if that is more): what the stretch could not take (stopped by a block, now or the day's end) stays planned time, off the timeline — planned time need not be on the timeline. Refused onto a block that cannot be taken, with no room, or for the task already running (unless dropped onto a break). This is the one full statement of the rule; `place_task` in `timeline.rs` and `placeTask` in `timelineRules.ts` implement it, and `cases.json` tests it.
    - **`steal`** (optional, default true = all of the above): with `steal: false` the adjacent block's facing edge (the running block's too) is the last stop and nothing is taken or consumed (`resize` / `resizeStretches(…, steal)` / `nextStop`, cases in `cases.json`); the task page's focus strips use it.
    - **Planned time on the timeline** (a block's `planEnd`, drawn outlined after its tracked part; a fully planned segment has no tracked part): a block with a planned part has a **planned-end handle** on the right edge of the planned part (`resize_planned_end`, `resizePlannedEnd` in `timelineRules.ts`, preview `planEndPreview`): only the planned segment changes (never tracked time nor the task's plan), it snaps to the whole minute and the next block's start, may lie after now, never passes the next block, dragging it back to the tracked end clears the plan, a fully planned segment keeps a minute; ←/→ moves it a minute. The **left edge** (tracked start) moves only the tracked start and keeps the planned end; a fully planned segment has no start handle; one starting before now has a **tracked end handle** that sets its tracked time exactly (`set_stretch_range`; the drag's `range` mode, `rangePreview` in `timelinePreview.ts`, over `setTrackedRange`: whole minutes, ←/→ a minute, at least a minute, by now, no snapping or stealing, stopping at the next block's start), the planned end staying; one starting at or after now has no tracked handles. Planned parts are occupied time for the rules: a growing edge (or `carve`) takes a planned block's time like a tracked one (its start moves, its plan stays); a start edge growing earlier cuts a block before it at that block's end even when it reaches past the edge (by milliseconds, as a stretch ending just after the derived start of the running block), never moving its start, and consumes a block starting at or after its new start even when that block reaches a little past the old start, stops and `placeTask` count it, a time inside a planned part is taken. **Dropping a task card at or after now** on the strip plans instead of tracking (`placeTask` → `planTask` in `timelineRules.ts` for the preview, its change is `start == end` with `planEnd`; the drop calls `place_task_at` whatever the time, which plans at or after now): a fully planned segment of the task's remaining time (a quarter hour when none is left) up to the next block or the day's end; a planned segment is not the plan: adding one never changes the task's `duration`; the strip only has room after now when it already reaches there (a planned part, or early in the day). The task page's strip works the same (same component; no drops there); there the other tasks' planned parts are drawn as muted outlines in their grey blocks (`mergeOthers` keeps `planEnd` and never merges such a block).
    - **Stretch rules (Rust, `timeline.rs`)**: **planned time** (`Stretch.plan_end`, `Block.plan_end` = `end` when none): a segment occupies `start..max(end, plan_end)` and no two segments overlap in that range (a planned part is not free time: `carve_after` / `carve_before` cut or consume it, `place_task` refuses it, `move_block` / `swap` move it whole, a tracked part never moves past now). The left edge (`resize_stretch` Start) changes the tracked start and keeps `plan_end`; `resize_planned_end` moves only `plan_end` (may be in the future, stops at the next segment, clears it when dragged back to the tracked end, never steals); `set_stretch_range` sets the tracked `start..end` of a saved segment (the UI does this only for the tracked end of a fully planned segment: no snapping, no stealing, refused on overlap, in the future or on the running block); `add_planned` (reached by `place_task_at` at or after now) adds a fully planned segment (start now or later, one day, no overlap). Fully planned segments have no tracked edges (`resize_stretch` refuses them), add 0 to the stretch sum and are kept by `trim_stretches`; `merge_stretches` keeps the later `plan_end`. The running block's plan needs a saved stretch, so before its first stop it cannot be planned after. Per-task timelines use the same stretches, so the same holds. `place_task_at` adds a stretch (`Task::add_span`, after `carve` cleared the span) for a task dropped on the timeline; no saved field changed. Rules are shared with `timelineRules.ts` through `timeline/cases.json` except `set_tracked_range` / `add_planned` (the `rustOnly` `range` / `addPlanned` cases); see Rules shared between Rust and TypeScript.
    - **Focus mode** (`Timeline` props `day`, `focusTaskId`): see Task Detail Page.
    - **Right-click menu** (`TimelineMenu.svelte`, one for the whole strip, desktop Today strip only — not the phone's `readonly` strip, the task page's focus strips; it opens for the block under the pointer (its link's `data-task-id`), a right-click on empty space or on the merged grey "other" blocks opens nothing and leaves the browser's menu alone): a block's **Open** (its task page), **Rename** (dialog, title pre-filled and selected, Enter saves, Escape cancels, empty refused; the same `updateTask` as the task page's title) and **Delete** (only that block: its stretch goes, the task stays with its other stretches and its tracked time shrinks; `delete_stretch`, refused for the running block); the same menu opens on the tasks of the desktop status columns (`StatusColumn`), where Delete is the usual `DeleteTaskDialog` (the whole task with all its blocks; a tracked task keeps its time as a break); breaks get all three, as on their task page. Also opens with the context-menu key / Shift+F10 on a focused block.
    - **Day twin (`find_day_twin`):** the other task of the same day (same `date`) whose title is the same after trimming and ignoring case; undated tasks and breaks have no twin, and a break is never a twin (several breaks a day are normal). The twin is what a task of that name would be merged with (`merge_tasks`: keep = the one that stays, with its id, title, status and date).
    - **Merge (`merge_tasks`, `Store::merge_tasks`):** refused for a break on either side and for a task into itself. Stretches are pooled (touching ones joined by the normalise pass), tracked time added, descriptions joined by a blank line, tags and custom properties (by id) unioned. A timer on either task keeps its elapsed time as the sum; a timer on the absorbed task, or a break resuming it, now points at the kept task. Duration: a timed task keeps its plan (the absorbed task's duration when the absorbed one was timed), a tracked task re-derives it from tracked time rounded to the quarter hour, and an untracked one adds the two durations. Emits `task-updated` for the kept task and `task-deleted` for the absorbed one.
- **Current task** (in the header row after the date, shown while something is timed: `● <title> [bar] [elapsed / planned] [duration]`; the title is as wide as its text (up to 24rem) and the bar takes the rest of the row): the popup's content laid out in the main window, sharing its pieces (`timerView` in `src/lib/tracking.ts`, `TimerBar`, `TrackingDot`). Times of an hour or more read `Xh MM:SS` (`formatMS`, e.g. 2h 57:00); under an hour `MM:SS`.
  - **No pause / start button** here: the pulsing dot is the recording icon. Pausing is done from the task's card (or the popup's notification on Android); a break is ended by starting a task.
  - The **progress bar** is the popup's squiggly bar: green while the task is within its planned time, red and overflowing once it is past it, red during a break (where it wraps every 15 minutes and the time shows only the running break time).
  - The **status dot** (the recording icon, first in the row) is green while a task is tracked and red otherwise (break, time up). It pulses by fading to nearly transparent (opacity 0.12) and back, ease-in-out, like a light switching off; with reduced motion it stays steady.
  - The **title** is **editable in place** (renames the task). The duration value can be typed and changes the tracked task's duration; there are no −15 / +15 buttons here (times are edited on the timeline), and the value is hidden during a break. "Started at <time>" labels the day's start at the far right of the row. When nothing is timed, none of this is shown.

- **Undated tasks (carry-over):** a task's date is optional. On the Today board the **Todo** column's quick-add starts with *no date* (the other columns start with today). A task with **no date** is not tied to a day: it shows on the Today board every day (typically waiting in Todo, with no duration) until it is given a date. A task created with a future date leaves the Today board and appears under that date. An undated task is stamped with today's date when it becomes In Progress or Done.

- **A task's time is tracked exactly, in seconds; its duration shows that rounded to 15 minutes.** Pausing or switching away from a tracked task stores the exact seconds tracked (`trackedSecs`) and writes them, rounded to the nearest 15 minutes, to the task's duration (14 of 30 min → `0:15`; the unused plan is dropped) — switching between two tasks every few minutes loses nothing. Starting or resuming a task that was tracked before continues from its exact time, planned to 15 minutes past its shown duration (14:00 tracked → the timer shows `14:00 / 30:00` and the duration becomes `0:30`, the plan). A task that was only planned starts at zero of its planned duration. A task with no duration at all (typically an undated Todo) is given 25 minutes when it is started. Editing the duration of a tracked task that is not running sets its exact time to the new duration.
- **Pause = break, shown as a live "Break" task.** Time not spent on a task is a break: a task titled "Break" carrying the fixed, undeletable **Break** tag (its `track` flag is off, so it is left out of totals). Pausing a task (card, popup or the current-task button) immediately tracks a Break task: dated today, In Progress on the board while the break lasts. The day clock keeps running during a break. Resuming returns to the paused task; starting any other task also ends the break. **A break under 7.5 minutes that ends by starting or resuming a task hands its exact time to that task** (`short_break_secs`): it shows as elapsed at once and the task's plan grows by the same amount, so the time remaining is unchanged, and the emptied Break task is deleted (a 5-minute break then a new 0:30 task → the timer shows `5:00 / 35:00`). A longer break keeps all its exact time and the task starts normally. While it runs such a task's duration can be a non-quarter value; it is rounded when the task is paused. One Break task per break. **A task with the Break tag is always timed as a break:** starting the timer on an existing Break card (e.g. one moved out of Done) runs it as a break — red, not tracked work, never in the "tracking was interrupted" question, taking no late-start minutes — continuing from its exact time; resuming afterwards returns to the task tracked before it (none if there was none).
- **Other untracked time is the same break**, with no task to return to: starting the day, and deleting the task that is being tracked, both start a live Break (popup red; the day clock keeps running) — after a delete the break starts at all the time that was tracked on the deleted task. Resuming such a break from the popup or the card just ends it. **A break that ends with no task to go to keeps its exact time** (shown rounded to 15 minutes, so a short one shows `0:00`); only a break with no time at all is removed. Deleting the Break task of a running break ends the break and drops its time; the day clock keeps running with nothing tracked. A **late first start** of the day — the minutes between the rounded day start and the first task, always under 15 (`late_secs`) — goes to the first task started, the same way as a short break (day starts 08:15, first task at 08:23 → it starts at `8:00`). Switching straight from one task to another leaves no gap.
- **A stretch under the minimum segment goes to the task switched to.** When tracking switches from an ordinary task A to another task B and A's current session (`elapsedSecs` minus A's credited `trackedSecs`, late-start and handed-over seconds included, a back-dated start's seconds excluded) is shorter than the setting `minSegmentSecs` (default 60 s, 0 = off), A is credited nothing for it (its time, stretches and `tracked` flag stay; a duration the start had changed is put back) and its seconds `s` start B as extra seconds, like a short break's, so B's stretch begins where A's session began; with a back-date `b` B counts `s + b` = the wall time since A's session began, once. So quick A → B → C → D leaves everything on D, while an earlier hour of A stays. The same when the session ends in a pause: the break starts with those seconds (and a short one hands them on to the next task). Stopping the day, midnight, start-up and deleting the timed task never apply it; breaks and Break-tagged tasks keep their own 7.5-minute rule. Log line: `"A" was tracked for 12 s, under the minimum: the time goes to "B"`.
- **Tracking across midnight splits the task.** If a task is being tracked when the date changes — also when the app was closed or crashed over midnight and is started the next day — yesterday's task keeps its time up to midnight and a copy (same title, tags, description; dated today; In Progress) is tracked from 00:00 with the remaining planned time (at least 15 minutes, and enough to cover the time since midnight). The new day's tracker starts at 00:00. A break is split the same way on its Break task, which keeps its exact time up to midnight. With nothing tracked at midnight, the new day simply starts when tracking next starts. (`Store::roll_over`, called from the timer thread on a date change and from `setup`.)
- **Break time stays on the day clock**; breaks and late-start minutes are kept exactly. The day clock stops only when the day is stopped with the Stop button, or when tracking was interrupted for over an hour (3 hours on Android; OopsPopup) — `frozenSecs` / `frozenSince` serve both, and also pauses saved by earlier versions. A stopped or frozen day counts as not tracked. **Sums add the tasks' tracked times (`taskSecs` in `src/lib/totals.ts`, never the plan: a task never tracked counts 0) and are rounded to 15 minutes afterwards** (column sums, Calendar, Weekly); the task being timed counts its live elapsed time from the timer, so the sums move with it and equal the cards' spent times added up exactly.
- **Tasks with a track-off tag are left out of totals.** Every tag has a `track` flag (off for Break; "Other" is an ordinary tag, counted unless the user switches its Track off): such tasks do not count towards the column / day / week totals or the Calendar side panel's group sums (they are still listed under "Hours by tag"). The rule is applied twice, to the same effect: `countedTasks` / `sumSecs` in `totals.ts` and `stats.rs` (`compute`), where a track-off task is also left out of the Stats tab's time figures but still counts as completed; Break tasks are left out of Stats altogether.

**Interactions:**
- Click a card to open its full detail page
- Drag card between columns to change status (Todo → In Progress → Done)
- Task text in and out: drag a card into another program, or drop text on a column to create tasks there — see \"Dragging tasks as text\" under As-built notes
- Drag a card between two others to reorder it — within its column or while moving it to another one; a thin line in the accent colour shows where it will land (drawn by `taskDropZone` in `src/lib/dnd.ts`, never moving the cards; none on the card's own place; in an empty column it sits under the header). The Calendar side panel and the Weekly columns show tasks in the same order but do not reorder. **Chronological order:** in every status group (Today, Weekly day columns, Calendar side panel, the phone lists) tasks with a start time come first, by first start (`chronological` in `src/lib/order.ts`; the task being timed counts from its open stretch); never-timed tasks follow in the manual order. Timed tasks cannot be reordered by hand: dropping one in its group leaves it where the clock puts it, an untimed card dropped above a timed one lands first among the untimed (`pinned` / `clampTarget` in `dnd.ts`, which also keep the line from showing between timed cards or at all for a timed card). Moving to another status or day works as before.
- Start or pause tracking a task directly from its card
- Start / stop the day with the day button; pause or resume the current task with its button
- Inline quick-add within a column
- Delete task with confirmation. A task with tracked time leaves that exact time behind as a Done Break task (Break tag, same date, in its place) and the confirmation says so; a never-tracked task leaves nothing, and deleting a Break task is the one way to drop time on purpose. A Break task is recognised by the Break tag.
- Edit tags directly from the card or detail page

**Tag Picker:**
- The tags field itself is the input: the selected tags show as pills and a short "Search..." text field sits after them (quick-add, detail page, phone detail); click the field and type, no separate search box. Backspace on an empty field removes the last tag.
- A popup under the field lists the tags matching the text (coloured pills; clicking one toggles it) with the hint "Press enter to select"; with no text it says "Select an option or type to create".
- The typed text shows a grey autocomplete hint with the rest of the first result's name; Enter selects (toggles) that first result.
- When nothing matches, the popup shows "Press enter to create" and a "New <pill>" row, the pill being the typed name in the colour the new tag will get (cycling through `NEW_TAG_COLORS` in `tagColors.ts`, same order as `TAG_COLORS` in store.rs - keep them in step); Enter creates it in the shared tag list and selects it. An existing name (any case) is reused, not duplicated.
- Tags are a shared, app-wide list — not per-task free text

---

#### Tab 4: Stats
**Purpose:** Read how productive a week or a month was (`/stats`, backend `get_stats(start, kind)` in `stats.rs`).

**Components:**
- A **Week / Month switch** (two buttons, week first), Previous / Next arrows, a "Go To Current" button (disabled while the current period is shown) and the period's title (a month name and year, or the week's date range). The page snaps its start to the Monday (week) or the 1st (month).
- Three **cards**: Tracked (exact tracked time, `H:MM`), Planned (the plan of tasks not timed yet) and Completed (tasks done).
- **Tracked per day:** one bar per day of the period (weekday names for a week, day numbers for a month), scaled to the longest day; the hover title gives the date, the tracked time and the tasks completed that day; the bars and cards count up when a period opens (`createCountUp` keyed `stats:<kind>:<start>`, so the 30-minute skip and reduced motion apply).
- **By tag:** one bar per tag, largest first, with the tag's colour and time (hover title: name and time); tasks without a tag are listed as "No tag".
- When nothing is tracked and nothing completed the bars are replaced by "Nothing tracked in this period." (the cards still show).

**Counting rules** (`stats.rs` header): a task counts on its own `date` (tracked time is not split at midnight); undated tasks and Break tasks are left out altogether; a task carrying a tag whose Track is off is left out of the time figures but still counts as completed; a task with several tags counts in each tag's bar.

---

### Task Detail Page

On the desktop, clicking a task (card, timeline block, menu **Open**, the popup's open-task event) opens it as a **panel over the current tab** (~65% x 70% of the window, centred, dark backdrop; the backdrop fades and the panel scales in and out over ~180 ms, none under reduced motion). The panel is `main/TaskPanel.svelte` in the `(main)` layout, which renders `main/TaskView.svelte` via SvelteKit shallow routing (`pushState('', { taskId })`), so the tab underneath stays mounted and the URL does not change. The `/task/[id]` route still exists for deep links and the phone, and renders the same `TaskView` as a full page, mirroring the Notion page pattern. On the phone, `TaskView` switches to `PhoneTask`.

**Opening and closing:**
- The `(main)` layout intercepts clicks on `/task/<id>` links (`taskHref`, `openTask`, `taskOpen` in `taskPanel.ts`) so they open the panel on the desktop; a task opened from inside the panel (nested) pushes another history entry. The phone always navigates.
- `PageState.taskId` (`src/app.d.ts`) carries the open task; the popup's open-task event (`windows.ts` `openTaskInMain`) opens it in the main window.
- Clicking the backdrop, Escape (shortcut, labelled "Close task") or the Back button closes it through `closeTask()` in `lib/taskPanel.ts`: `history.back()` when there is history to go back to, else the phone goes to `/today` and the desktop clears the panel with `replaceState`. Deleting the task closes it.

**Layout (top to bottom):**
- "Back" button (top-left) returning to the previous view
- Title — large heading, inline-editable; saves through `renameTask` in `lib/rename.ts`, so the same-day merge question is asked
- Inline properties row: **Date** and **Duration** (icon + label + value, always visible — not hidden behind "Add a property")
- **Properties** section:
  - **Status** — colored badge (Todo / In Progress / Done / No Status), editable via dropdown
  - **Tags** — colored badge(s), editable via the tag picker
  - **+ Add a property** — lets the user extend the schema per-task with custom properties (types: text, number, date, checkbox), not a fixed form
- **Description** — block editor below a divider, for notes related to the task (placeholder: "Notes…"; saves through `saveDescription` in `TaskFields.svelte`, which calls `patchTask` in `lib/stores/tasks.ts`): paragraphs, H1–H3, bullet / numbered / check lists (nestable with Tab / Shift+Tab), quote, code block, divider; inline bold, italic, strikethrough, code and links (Ctrl/Cmd+K). Type `/` in an empty block or after a space for the block menu, or use Markdown shortcuts (`# `, `- `, `1. `, `[] `, `> `, ` ``` `, `---`, `**bold**`)

**Actions:**
- Edit any field inline (title, date, duration, status, tags, custom properties)
- Edit the description in the block editor
- Read the **Tracked** list (`shared/TrackedTimes.svelte`, also on the phone task page): the task's stretches grouped by day, `Fri 9 Oct  09:15–10:02 (0:47)`, the open one as `10:30–now`, and the total; nothing for a task without stretches. It is the only place start / end times are listed (besides the timeline's hover text).
  - Above the list, a **timeline strip per day** the task has stretches on (the same `Timeline.svelte` in focus mode: props `day` = date key, `focusTaskId`; desktop and phone page alike, since both use `TrackedTimes`), newest day first with a small date label, the 7 latest days and a "Show older (n)" toggle; today also gets one while the task is timed with no saved stretch yet; nothing for a task without stretches. In a strip the task's blocks look and move as on Today (colour, title, handles, body-drag) but do not link and never steal or swap: resizing uses `steal: false`, a move is clamped to free space; every other block of that day is merged where touching (`mergeOthers`) into muted grey blocks with no title, link, handles or focus (hover text `Other tracked time HH:MM–HH:MM`). The now line and running block exist only on today. Each strip has its own zoom (the Today strip's is separate); in a strip the wheel works as on Today (a vertical wheel, Ctrl or not, zooms around the pointer; a sideways wheel or Shift + wheel scrolls the zoomed strip; the page never scrolls under it).
- Delete task (with confirmation)

**Implementation note:** The Description is a Tiptap (ProseMirror) editor, `shared/BlockEditor.svelte`, with `@tiptap/markdown` doing the conversion. It is stored as **Markdown in the existing `description` string** (no data-model change); plain-text descriptions open as they are, with single line breaks kept (`breaks: true`), and are not rewritten until the user edits. Saved on blur and 1 s after typing stops, only when the Markdown changed; a description changed elsewhere is loaded when the editor is not focused. The slash-menu items and filter live in `lib/blockEditor.ts` (tested). Characters Markdown would escape (`*`, `_`, `<`, `[`) are escaped in the saved text once the description is edited. Templates are not built.

**Formatting toolbar:** a `role="toolbar"` overlay (right-aligned, just above the editor, no layout space) with bold, italic, strikethrough, inline code, link, H1–H3, bullet / numbered / check list, quote and code block; each button has `aria-pressed` for the current selection and a hover hint. It fades in only while the pointer is over the description area or focus is inside it (editor, toolbar or link bar), and is `visibility: hidden` otherwise (not tabbable); on the phone only focus shows it, buttons are 44 px and the bar scrolls sideways. Buttons keep editor focus (mousedown prevented) and run the same commands as the slash menu (`apply` in `BlockEditor.svelte`; one row per button in the `tools` table there).

---

### Timer Popup Window

**Purpose:** See and change what is being tracked in a couple of seconds, then get out of the way.

**Layout (top to bottom):**
- **Tracking indicator** (status dot, the recording icon, first in the row) — green while a task is being tracked, red during a break or when the current task has run past its time; it fades nearly out and back (ease-in-out) while pulsing. It updates the moment the state changes. The main window shows the same dot, title, bar and time for the current task (see Tab 3: Daily).
- **Title** of the current task.
- **Progress bar, time** — one line: `{dot} {title} {bar} {elapsed / planned} {double gap} {×}`. The shared squiggly progress bar (see below) shows elapsed vs. allotted time; it can overflow its limit. The popup has no pause button; it is the recording indicator plus the duration buttons below.
- **During a break** the popup is red, titled "Break", shows only the running break time (no total). It stays visible for the whole break.
- **Second line** (below the title line), with the "Start new task" input (placeholder hint: "Start new task"):
  - **While tracking a task, or past its planned time (overtime; not on a break):** `{-15m} {+15m} - {Start new task}`: the two buttons (−15m disabled at the 15-minute minimum) change the running task's duration by a quarter hour (the shared `DurationStep` button, also used by `DurationStepper` and the phone Today card, `TimerCard.svelte`), then the input fills the rest of the line.
  - **Otherwise** (a break, or nothing running): the input alone.
- **Tags are chosen for the task just created, never before it:** the input and the tags are never shown together. The popup normally shows only the input. Right after a task is created from the popup, the input is replaced by the recent tags (up to 4, never "Break"; `recentTags` in `tracking.ts`, fixed when tagging starts) as pills; clicking a pill toggles that tag on the new task (coloured when set). There is no "Done" button: the step ends when the popup auto-hides (which saves the task), or on `popup-shown`, when the running task changes or a break starts. With no tags used yet the tag step is skipped.

**Only while the day is tracked:** the popup is hidden at start-up and when the day is stopped, and appears when the day is started (or a task is started, which starts the day). While the day is not tracked it cannot be shown (header button, shortcut, time-up alert all do nothing).

**Takes focus only on a click:** the window is created `focus: false` / `visible: false` (`tauri.conf.json`) and is shown without `setFocus()`, so appearing does not pull the keyboard away from what the user is typing in; clicking it focuses it, which is what lets the "Start new task" input be typed in. On KDE Plasma Wayland its KWin rule forces focus stealing prevention to Extreme (`fsplevel=4`) and `acceptfocus=true` (which also corrects the `acceptfocus=false` an earlier version installed). Other desktops have no such rule: there it rests on `focus: false` alone (not checked on GNOME, X11 or Windows).

**Window:** rounded corners (transparent window, rounded card). A dismiss "×" button at the top-right hides the popup in any state (`popup::dismiss`). Closing it by hand ("×" or the shortcut) sets a **manual override** (`ManualOverride` in `popup.rs`): nothing shows the popup by itself while it is set (`popup::show` is the automatic entry and returns without showing while the override is set; `popup::show_manual` clears the override first and then shows. Commands: `show_popup` (the header button, a manual show), `auto_show_popup` (the popup's own re-shows: time up, a new state), `dismiss_popup` (the "×")). The override clears when the user opens the popup by hand (header button "Show timer popup", the shortcut or `--show-popup` while it is hidden, starting the day), when a tracked task is paused into a break, or when a task reaches its planned time (a new popup reminder). It can also be toggled from anywhere with a keyboard shortcut: a press shows the popup while it is hidden and hides it while it is shown (so a quick double press shows and then hides it); a one-line D-Bus command (shown in Settings → Shortcuts; no path to the app needed) tells the already-running app to toggle the popup (the shortcut's action is `popup::toggle`) — running the app again with `--show-popup` does the same, so it also hides a shown popup and sets the override — and that command is bound to a key in the desktop's shortcut settings (works on Wayland, where applications cannot grab global keys themselves). Whenever the popup is shown again it is put back at the bottom-right corner and on top of other applications, exactly as at startup.

**Starting a new task from the popup:**
1. As soon as the user starts typing in the input, the title and progress bar fade out (the −15m / +15m buttons stay).
2. On submit, the typed text animates upward to become the new title.
3. A new progress bar fades in with **15 minutes** allotted (the default for a task started here); +15 adds more.

**Back-dating a new task:** if the current task has run past its time (the popup is red) and a new task is typed in, the new task is considered to have started **when the previous one finished**: its timer starts with the overrun already elapsed, and its allotted time is the overrun rounded to the nearest 15 minutes (minimum 15), and the previous task is credited only its own allotted time. With no previous timer, or one still within its time, a new task starts from zero with 15 minutes.

**Auto-hide:**
- **Green** (tracking) and no interaction with the popup for more than **3 seconds** → the popup hides itself. Any interaction (a click, a button, typing) restarts the 3 seconds, so it hides 3 seconds after the *last* interaction — including right after "+15m" brings an overrun task back into tracked time. The per-second timer tick does not restart the countdown: the effect keys on the boolean "tracking", not on the timer object (a regression once kept the popup open forever while a task had time left).
- **Red** (not tracking / time is up) → the popup stays visible until the user makes a change.

**Squiggly progress bar (shared component):**
- Fixed size; it shows only the *ratio* of elapsed to tracked/allotted time.
- The elapsed part is drawn as an animated wavy ("squiggly") line and the remaining part as a straight line — the style of the Android 13+ media player seek bar. The wave always flows; `slow` (set by `TimerBar` during a break) makes it 3x slower (3 s per wavelength instead of 1 s); `animated={false}` still pauses it.
- Used in both the main window (the current task, Daily tab) and the popup (a smaller variant), through the shared `TimerBar` component and the `timerView` rules.

**Styling:**
- Uses the same Nord theme/tokens as the main window (reads the shared `theme` setting so both windows match)
- Compact, non-intrusive design; clear, readable typography
- Green = `nord14`, red = `nord11`

---

### Settings

A settings section in the main window (reachable from the header) containing:
- **Export data** — save all tasks and tags to a file
- **Import data** — replace tasks and tags from a file (with confirmation)
- **Tags** — manage the shared tag list: rename, recolour, delete, and a **Track** toggle per tag (off = tasks carrying the tag are left out of time totals). The fixed **Break** tag is always there: it cannot be deleted or renamed (its colour can change) and its Track is off and locked
- **Appearance** — theme (dark / light), colour scheme (Nord / Catppuccin / Islands), contrast, vibrancy (0–100, default 50 = the theme's own colours; a mark on the track shows the default, the slider snaps to it within ±2, double-click or Reset returns to it), and — with more than one monitor connected — which monitor the timer popup sits on, and — on desktop — **Native window decorations** (switch, default on; off hides the system title bar and shows the app's own, in the current theme). Per device, in `settings.json`. Also a **Drag tasks out as text** switch (default off, `dragAsText`): on, a dragged task card also carries its text line so it can be dropped into another program, at the price of a text-file icon beside the pointer during every task drag. And a **Wheel effect on long lists** switch (default on, `wheelEffect`): when a status list overflows its scroll area, cards near the top and bottom edge shrink and fade, each edge only while there is more to scroll that way (off under reduced motion)
- **Tracking** — the minimum segment in seconds (0–3600, default 60): "A stretch shorter than this is given to the task you switch to. 0 turns it off." Per device, in `settings.json`
- **Developer** — developer mode toggle (shows the Logs tab)
- **Shortcuts** — the command that brings back the timer popup, to bind to a global key in the desktop environment

### Phone layout (Android)

In effect only when `isPhone` (build-time constant, `src/lib/platform.ts`); each route / layout switches at its top (`{#if isPhone}<Phone… />{:else}…desktop…{/if}`), so the desktop markup is untouched. Phone-only components live in `components/phone/`. View state (Today's status tab, the Weekly week / day, the Calendar month / date) is kept in module stores (`phone/viewState.ts`) so it survives opening a task and going back; it is not history.

**Shell:**
- No header. A fixed **bottom bar** (Daily, Weekly, Stats, Calendar, Settings: 5 items; icon above label, current one highlighted, 56 px tall); the document scrolls above it. `env(safe-area-inset-top)` pads the page, `env(safe-area-inset-bottom)` the bar (`viewport-fit=cover` in `app.html`). Logs (developer mode) is a row in Settings. Toasts are lifted above the bar; dialogs are capped to the screen width.
- `html[data-phone]` rules in `app.css`: every button / input at least 44 px, 16 px form text. No popup button, shortcuts help or hover hints; cards have no HTML5 drag; the only drag is the hold-and-drag below. A slim undo / redo button row (`phone/UndoRedoBar.svelte`) tops every phone page; on desktop Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y (`ShortcutsHelp.svelte`, not inside a text field) call `undo` / `redo`.

**Today:** a timer card (day start / stop, the timed task's dot + title linking to its page, progress bar, elapsed / planned, pause / resume, −15 / +15 while tracking or in overtime (−15 disabled at the minimum); a plain note when the day runs with nothing timed) with the **"Start new task"** field under it (same `newTaskTiming` back-dating as the popup). Under the card, a slim **read-only timeline** of today (`Timeline` with `readonly`: always the fit scale, no zoom buttons / wheel, no handles, no move / swap; blocks still link to their task; `touch-action: pan-y` so the page scrolls over it; nothing drawn until something is tracked). The phone task page's per-day focus strips are read-only too; pinch-zoom is a possible follow-up. **Other days:** back / forward buttons left of the day (`todayDay` in `viewState.ts`; null follows today) step the whole screen to another day: its read-only timeline (`Timeline day`), its own tasks (no undated ones) and quick add dated to it; the Start / Stop day button, timer, Start new task field and each card's timer button are hidden unless the day is today. Below, a segmented control of the four statuses (label + count, default Todo) and that status's cards with its time total and a quick add (title only; Todo starts undated).

**Weekly:** previous / next / Go To Current and the date range; a strip of seven day buttons (letter, number, total, today ringed); the chosen day's tasks grouped by status with quick add; then `WeekStats` and `WeekDoneTasks` stacked.

**Calendar:** the same `shared/Calendar.svelte` as the desktop, with `compact` (44 px day cells and buttons, one header row: previous / next, Go To Current, short month name) and its month bound to `viewState`; no drop zones (no `ondropday`). The chosen date's tasks grouped by status are below it; the whole page scrolls.

**Task page:** Back (`history.back()`, Today when there is no history) and Delete in the top row, the title, a full-width timer button, properties stacked label-above-control, the description editor full width.

**Settings:** the same cards stacked; **Export / Import** use the system pickers, whose `content://` addresses only Rust can open: Export shows the "save as" picker (default `task-tracker-YYYY-MM-DD.json`) and writes there with `export_to_uri`, Import shows the file picker, the usual confirmation, then `import_from_uri`; the status line names the file (`src/lib/dataFiles.ts`); no popup monitor and no Shortcuts card; a Logs link under Developer when developer mode is on; tag colours get 44 px tap areas.

**Moving tasks:** every card has an always visible "⋯" button (44 px) opening a bottom sheet (a Dialog): status (current marked), Move to date (Today, Tomorrow, a date field, No date for Todo / No Status tasks) and Delete (the usual confirmation).

**Hold and drag:** holding a card ~400 ms (moving under 8 px; moving earlier scrolls the list as usual) picks it up (`phone/holdDrag.ts`, pointer events + capture): a 10 ms vibration, the card dims, a floating copy follows the finger and the page cannot scroll. Drop targets are elements with `data-drop-target="<status>"`: the Today status tabs and a **drop bar** (`DropBar`, in `PhoneShell`, fixed above the bottom bar, shown only during a drag, so it works on Today, Weekly and Calendar). Releasing on one calls `updateTask` with the new status (as the sheet does) and shows a toast (the announcement); releasing elsewhere or `pointercancel` changes nothing; the click after a drag is swallowed. The Move sheet stays the keyboard / screen-reader path.

---

## Data Model

The types as built (`src/lib/types.ts`, mirrored by `src-tauri/src/store.rs` and `timer.rs`):

```typescript
type TaskStatus = 'todo' | 'in-progress' | 'done' | 'no-status';

interface Tag { id: string; name: string; color: string; track: boolean }   // color = Nord swatch name, e.g. "nord11"; track: counted in time totals (saved, default true; always false for the fixed "Break" tag, which always exists and cannot be deleted or renamed)

interface CustomProperty {
  id: string;
  name: string;
  type: 'text' | 'number' | 'date' | 'checkbox';             // no 'select' yet
  value: string | number | boolean | null;
}

interface Task {
  id: string;                    // UUID
  title: string;
  date: string | null;           // local YYYY-MM-DD; null = undated (carries over on the Today board)
  duration: number;              // decimal hours; for a tracked task, the time tracked rounded to 15 minutes (while it is timed, its plan); a timeline edit keeps it (planned segments never change it), only tracked time grown past it raises it to the tracked time exactly (`Task::fit_duration`)
  trackedSecs: number;           // exact seconds tracked; missing in older files, then taken from duration for a tracked task
  stretches: Stretch[];          // trackedSecs is their sum when there are any; oldest first; missing in older files (empty then)
  tracked: boolean;              // has been timed at least once
  status: TaskStatus;
  tagIds: string[];              // ids into the shared tag list
  description: string;
  customProperties: CustomProperty[];
  completedAt: string | null;    // RFC 3339, set when status becomes 'done'
  createdAt: string;
  updatedAt: string;
}

interface Stretch { start: string; end: string; planEnd?: string }   // RFC 3339 local times of one stretch of tracked time; planEnd (saved only when after end, missing in older files) ends the planned range start..planEnd: a fully planned segment has start == end (no tracked time), a running one is tracked up to now and planned after

interface Timer {                // one at a time; saved to data.json on every change
  taskId: string;
  plannedSecs: number;
  elapsedSecs: number;           // keeps counting past plannedSecs
  isBreak: boolean;              // a break: taskId is then the live break task (titled "Break", tagged Break)
  resumeTaskId: string | null;   // the task a break returns to, if any
}

interface DayTracker {           // today's working-day clock, stored in data.json
  date: string;                  // local YYYY-MM-DD
  startedAt: string;             // RFC 3339: rounded down to the quarter hour at start, then always the start of the day's earliest tracked stretch (a break counts; `Store::trim_day_start`, run by `changes::apply` after every operation, moves it later when the first stretches are deleted or cut away; kept while nothing is tracked)
  frozenSecs: number;            // time the clock was halted and then resumed (stopped or frozen; breaks do not stop it)
  lateSecs: number;              // seconds of a late first start not yet given to a task (missing in older files: 0)
  frozenSince: string | null;    // when the clock halted, null while it runs: either the user STOPPED the day (day button) or start-up FROZE it (tracking interrupted for over an hour; a pending InterruptedTracking Oops tells them apart, nothing saved does). Ending a break never touches it. Old files call these pausedSecs / pausedSince; both names load
}
```

A task's tracked time is also kept as **stretches** (start–end intervals), so one task can have many (interrupted by a break, worked on twice):

- **Sum.** The tasks' exact `trackedSecs` stay the timesheet; for a task that has stretches, `trackedSecs` is always their sum (every edit settles it; `Store::migrate` repairs a loaded file where it is not, logging `set the tracked time of "X" to its stretch sum on load (+N s)` and, like the merge, copying data.json first).
- **Plan.** The planned time is `duration` alone: tracked time never changes it except crediting / `rederive_duration` at rest, and a timeline edit, which keeps the plan: planned time need not be on the timeline, and planned segments (adding, resizing, cutting or deleting one) never change it; only a task at rest whose tracked time grows past its plan gets the tracked time as its plan, exactly, not rounded to 15 minutes (`Task::fit_duration` via `settle`; `fitDuration` in `timelineRules.ts` for the e2e fake, `plans` / `minutes` in `cases.json`; a timed task keeps its plan). Shrinking tracked time leaves the plan: the rest is planned time off the timeline. Editing a tracked task's duration down shortens the stretches from the end (tracked time follows), up only raises the plan: `trackedSecs` stays the stretch sum (a task with no stretches too: a duration edit never adds tracked time, and a saved `trackedSecs` of 0 loads as 0; only a file without the field takes it from `duration`).
- **Recording.** Every time `trackedSecs` grows by `delta` seconds through tracking, `Task::add_stretch` (called from `Store::credit_tracked` and `Store::end_break`, the only places tracked time is credited) records `[at - delta, at]`, `at` being when tracking ended (now; the saved / crash time at start-up; midnight in the roll-over); a stretch starting within a second of the previous one's end extends it instead. Breaks get stretches the same way; a break handing its seconds to a task, or a midnight split, falls out of the same rule. Old time has none (no migration). `Task::add_span(start, end)` saves a given stretch among the others (oldest first) without touching totals or neighbours: for placing a task on the timeline (see Place a task under the Today timeline).
- **Ownership.** The backend owns the list: `update_task` ignores the caller's copy. A deleted tracked task's stretches move to the break that takes over its time. The Today timeline edits stretches (resize, swap) through `timeline.rs`; its rules are under Tab 3: Daily → Timeline → Stretch rules.
- **Touching stretches of one task are always one.** `Task::merge_stretches` joins stretches whose gap is at most a second (the tolerance of `add_stretch`) or that overlap, on the same local day (a stretch ending at midnight and one starting then stay two), into one from the first start to the last end, sorted oldest first; `Store::merge_adjacent_stretches` runs it for every task, run by `changes::normalise` after every operation (timeline edits included), and on load / import (`Store::migrate`, so a file that already has such pairs is fixed when read). A closed gap or a removed overlap changes the stretch sum, and `tracked_secs` (and the timer's `elapsed_secs` for the timed task, which keeps its open block where it is, and the `duration` of a task at rest) changes with it, so `tracked_secs` stays the stretch sum. The open block of the timed task is not a saved stretch and is never merged here (`blocks()` attaches it to the last saved stretch).

---

## Storage & Persistence

- One JSON file, `data.json` in the app data dir (tasks, tags, today's day tracker, the running timer), rewritten on every change — written to `data.json.tmp` and renamed over the file, so a kill in the middle of a save cannot cut it off.
- `settings.json` beside it (per device, all platforms; `src-tauri/src/settings.rs`): `popupMonitor` (desktop only), `minSegmentSecs` (default 60, `#[serde(default)]`) and `nativeDecorations` (default true via `#[serde(default = "default_true")]`; desktop only, read before the main window is built in setup; `set_native_decorations` also applies it live except on Wayland). Loaded once into managed `SettingsState`; the setters update the state and rewrite the file, tracking reads the state, never the file.
- Export / import of tasks and tags from Settings. On Android the files are read and written through the system file pickers' `content://` addresses (Storage Access Framework), never a path. An import ends a running timer whose task is not in the imported data.
- Undo / redo (`history.rs`): in-memory only, never saved; up to 100 steps (`CAP`), each a snapshot of the store and timer taken before an operation that changed something. Settings (`settings.json`) are not covered. Undo / redo announce a full reload. The seconds a timer ran since the snapshot are not rewound: the same task's timer gets the snapshot's elapsed time plus the seconds run since (each snapshot keeps the elapsed time of the state that replaced it), so an edit of the elapsed time (moving the open block's start) is undone with it and the open block never overlaps the restored stretches. Background changes (midnight roll-over, resolving an interrupted tracking) are not recorded.
- Load-time stretch merge: `Store::migrate` joins touching or overlapping stretches of one task on every load (`merge_adjacent_stretches`, which may lower or raise `tracked_secs`); `oops::load_for_startup` returns one log line per affected task (`joined 2 stretches of "X" on load (tracked time unchanged)` / `(tracked time −42 s: they overlapped)`) that `lib.rs` writes to the app log.
- When that merge changed any task's tracked total, the file as it is on disk is first copied to `data.pre-merge-<timestamp>.json` beside it (same timestamp style as `*.broken-<ts>.json`), before anything is saved; a failed copy is only logged. There is no general rolling backup.
- **Future:** optional cloud sync, CSV export, Notion integration.

---

## UI/UX Details

### Color Schemes — Nord (default), Catppuccin and Islands

The app uses the [Nord](https://www.nordtheme.com/) palette end to end, with a **dark/light toggle** (defaulting to Nord Dark, matching the Notion mockups). Nord's four groups map cleanly onto shadcn-svelte's semantic tokens:

| Nord group | Swatches | Role |
|---|---|---|
| **Polar Night** | `nord0` `#2E3440` · `nord1` `#3B4252` · `nord2` `#434C5E` · `nord3` `#4C566A` | Backgrounds/surfaces in dark mode; text/borders in light mode |
| **Snow Storm** | `nord4` `#D8DEE9` · `nord5` `#E5E9F0` · `nord6` `#ECEFF4` | Text in dark mode; backgrounds/surfaces in light mode |
| **Frost** | `nord7` `#8FBCBB` · `nord8` `#88C0D0` · `nord9` `#81A1C1` · `nord10` `#5E81AC` | Primary/accent, links, focus rings |
| **Aurora** | `nord11` `#BF616A` red · `nord12` `#D08770` orange · `nord13` `#EBCB8B` yellow · `nord14` `#A3BE8C` green · `nord15` `#B48EAD` purple | Status/semantic colors, tag palette |

**Theme mapping (shadcn CSS variables):**

| Token | Dark (Nord) | Light (Nord) |
|---|---|---|
| `--background` | `nord0` | `nord6` |
| `--card` / `--popover` | `nord1` | `nord5` |
| `--border` / `--input` | `nord2` | `nord4` |
| `--foreground` | `nord6` | `nord0` |
| `--muted-foreground` | `nord4` | `nord2` |
| `--primary` | `nord8` | `nord10` |
| `--accent` | `nord7` | `nord9` |
| `--destructive` | `nord11` | `nord11` |
| `--hint` | 70% `--muted-foreground` mixed into `--background` (`color-mix`, in both themes) | same formula |

**Status badge colors (Aurora):**
- **Todo:** `nord12` orange
- **In Progress:** `nord15` purple
- **Done:** `nord14` green
- **No Status:** `nord3` (dark) / `nord4` (light) — neutral gray

**Tag palette:** cycle through the remaining Aurora + Frost hues so tags stay visually distinct from status badges and from each other — `nord11` red, `nord13` yellow, `nord7` teal, `nord8` light blue, `nord9` blue, `nord10` dark blue, plus `nord12`/`nord14`/`nord15` shared with statuses where needed. Color is assigned round-robin when a tag is created (or user-pickable from the swatch set), covering the user's existing 10+ tag Notion list with room to grow.

**Implementation:**
- The full Nord scale is defined in `src/app.css` (`@theme`, `--color-nord0`...`--color-nord15`; Tailwind v4 has no `tailwind.config`) so raw swatches are available as utility classes (`bg-nord8`, `text-nord11`, etc.)
- Map the semantic shadcn tokens (`--background`, `--primary`, ...) to Nord hex values via CSS custom properties, scoped under `:root` (dark, default) and `:root[data-theme="light"]` (or `.light` class)
- Theme toggle: a `theme` Svelte store (`'dark' | 'light'`) persisted in `localStorage`, flipping the root `data-theme` attribute; both the main window and the timer popup read the same stored preference so they stay visually in sync

**Catppuccin (Settings → Appearance → Colour scheme).** Same semantic tokens, set under `:root[data-scheme='catppuccin']` (dark = Mocha) and `:root[data-scheme='catppuccin'][data-theme='light']` (Latte), with the same contrast mixing. Background = base, card/popover = surface0 (Latte: mantle), border/input/muted = surface1, foreground = text, muted-foreground = subtext0, primary/ring = blue, accent = teal, destructive = red.
- **Swatches.** Tags still save a Nord swatch name. `--color-nordN` (the Tailwind utilities `bg-nord11` etc.) point at `--swatch-nordN`, which is the Nord hex by default and the nearest Catppuccin colour in that scheme: nord7 teal, nord8 sky, nord9 blue, nord10 sapphire, nord11 red, nord12 peach, nord13 yellow, nord14 green, nord15 mauve; nord0–6 the neutrals (Mocha base…text; Latte text…base). Text on coloured badges is `text-swatch-on` (`--swatch-on`; `--swatch-on-10` for nord10): Nord ink as before, Crust in Mocha; in Latte the ink is Catppuccin's darkest colour (Mocha Crust `#11111b`) on the light swatches and Latte Base `#eff1f5` on red, mauve and blue. Every ink is a Catppuccin palette colour (decision 2026-10-10: themes stay as specified, readability is handled per case later); the one pair knowingly below WCAG 4.5 is Latte blue with Base text (4.34), listed as `KNOWN_LOW` in `contrast.test.ts`. Islands' white ink is the IDE's own. The Android notification colours (Rust) stay Nord.
- **Storage.** `scheme` (`'nord' | 'catppuccin' | 'islands'`) is a `persisted` store in `src/lib/stores/settings.ts` beside `theme`: `localStorage` key `scheme`, applied as `data-scheme` on the root, picked up by the other window through the `storage` event; `app.html`'s inline script sets it before first paint.

**Islands (third scheme).** After the JetBrains Islands Dark / Light themes (palette from the IntelliJ `expUI_dark` / `expUI_light` theme JSON), set under `:root[data-scheme='islands']` and `…[data-theme='light']`, radius `0.875rem`. Plain grey page (dark `#191A1C`, light `#EBECF0`) with lighter islands for card/popover (dark `#313337`, light `#FFFFFF`); border/input/muted dark `#393B40`, light border `#D3D5DB` / muted `#EBECF0`; foreground `#DFE1E5` / `#1E1F22`; muted-foreground `#9DA0A8` / `#6C707E`; primary/ring `#548AF7` / `#3574F0`; accent teal; destructive `#DB5C5C` / `#DB3B4B`.
- **Swatches (dark / light).** nord7 teal `#42B1A4` / `#3FB3B8`, nord8 light blue `#83ACFC` / `#88ADF7`, nord9 blue `#548AF7` / `#3369D6`, nord10 dark blue `#366ACE` / `#2E55A3`, nord11 red `#E37774` / `#CC3645`, nord12 orange `#E5986C` / `#F2B181`, nord13 yellow `#F2C55C` / `#FDBD3D`, nord14 green `#5FAD65` / `#1F8039`, nord15 purple `#B589EC` / `#834DF0`; nord0–6 the grey scale. Ink `#1E1F22` by default and white where the swatch is dark (`--swatch-on-10`, `-nord9/11/14/15`); `text-swatch-on-nord14` (fallback `--swatch-on`) was added for light green. `contrast.test.ts` asserts 4.5 for both flavours.

**Vibrancy (Settings → Appearance).** `vibrancy` (0..100, default 50) is a `persisted` store beside `contrast`: `localStorage` key `vibrancy`, applied as `--vibrancy` on the root (`app.html` sets it before first paint, the popup gets it through the `storage` event). The scheme files hold the raw coloured values (`--raw-swatch-nord7..15`, and `--raw-primary` / `-accent` / `-ring` / `-destructive` in Catppuccin and Islands); one block in `app.css` derives the used `--swatch-nord7..15` and those four with `oklch(from var(--raw-…) l calc(c * var(--vibrancy-scale)) h)`, behind `@supports` (without relative colour syntax the slider is ignored). Scale: 0 → 0.25, 50 → 1 (identical to the theme), 100 → 1.6, linear on each side. Neutrals (nord0–6, backgrounds, borders, text, inks) are not touched. Needs WebKitGTK 2.46+ / Chromium 119+ (installed: WebKitGTK 2.52).

### Typography
- Sans-serif: Inter (variable, `@fontsource-variable/inter`)
- Clear hierarchy: headers, body text, secondary text
- Readable font sizes: 14-16px for body, 18-24px for headers

### Icons
- Icons from `@lucide/svelte`
- Consistent iconography across views

### Responsive Design
- The main window can be resized down to 640x480 (default 1280x800) and stays usable with no horizontal page scrolling; at 1024 px and wider it looks as it always did. Desktop windows only: no phone / touch layouts
- Tailwind breakpoints only (no JS measuring): `md` (768) and `lg` (1024) do the reflowing; the page padding is 16 px below `md`
- Header: below `lg` the "Task Tracker" title is hidden and the tab and gap spacing tighten
- Today: the board is 2 columns below `lg`, 4 from `lg`; the current-timer row wraps, its bar and title input are capped at the row width
- Calendar: below `md` page 1 scrolls itself, the day's tasks first and the mini calendar under them; from `md` the mini calendar sits bottom left beside the tasks. Both Calendar and Weekly tabs are two stacked pages (days / calendar, then statistics) moved by buttons, never by free scrolling, so page and inner scrollers never compete.
- Weekly: 2 / 4 / 7 day columns at `sm` / `lg` / `xl` (unchanged), toolbar wraps
- Task page, Settings, Logs: rows wrap instead of overflowing; dialogs and popovers are capped to the window width
- Popup is a fixed-size window placed at the bottom-right of the screen

### Native controls

On the desktop no control shows the system's own widget: numbers use `NumberField` (no spin buttons), dates use `DateField` (popover calendar); `color-scheme` follows the theme on `:root`. The phone keeps `type="date"` (the Android date picker suits a finger), including a date custom property there. No `<select>` or `type="time"` outside `ui/`.

### Accessibility
- Focus indicators on inputs and buttons (from shadcn-svelte)
- `aria-label`s on icon-only buttons and inline fields
- Keyboard navigation is whatever native elements provide; there is no dedicated keyboard handling or high-contrast mode

---

## Technical Implementation Details

### As-built notes

Decisions made during implementation.

- `boardTasks.ts` (`src/lib`): `boardTasks` picks the Today board's tasks (dated that day plus unfinished undated); `tasksInWeek` is the week filter shared by the desktop and phone weekly pages.
- `Store::create_or_merge_task` creates a task and, if a same-name task exists that day (`find_day_twin`), merges it into that one (the new task brings no duration) and returns the survivor and the absorbed id; if the merge fails the created task is kept with its duration restored. Twins that arise any other way are merged by `changes::normalise`.
- Timeline body drags end on a window-level `pointerup`/`pointercancel` listener (the pointer may leave the strip), removed on release and on Escape cancel.

- **The main window is created undecorated, not toggled.** On Wayland (KDE) a `set_decorations(false)` on an existing window does nothing: tao enables client-side decorations only while building the window (`platform_impl/linux/window.rs`), and the runtime request is a bare `gtk_window_set_decorated`. So `main` is left out of the auto-created windows (`"create": false`; Android's own config keeps it) and built in `setup` after `settings.json` is loaded; on Wayland the switch takes effect after a restart.
- **Tailwind v4, CSS-first.** There is no `tailwind.config.js`. The Nord scale (`--color-nord0`…`--color-nord15`) and the shadcn token mapping live in `src/app.css` (`@theme`, `:root` = dark, `:root[data-theme="light"]` = light); the Catppuccin and Islands scheme blocks live in `src/themes/` (`catppuccin.css`, `islands.css`, `@import`ed by `app.css`). The `dark:` variant is wired to "root is not `data-theme=light`".
- **SvelteKit routes instead of an active-tab store.** `/calendar`, `/weekly`, `/today`, `/stats` and `/task/[id]` (on the desktop a task opens as a panel over the tab instead, see Task Detail Page) live under `src/routes/(main)/` (shared header + tabs); the popup is `/popup`. The URL is the UI state.
- **Folder layout.** Components are in `src/lib/components/{layout,main,shared,popup,ui}` (`ui` = generated shadcn-svelte), stores in `src/lib/stores/`, helpers in `src/lib/{api,types,constants,utils,dates}.ts`.
- **Tasks reference tags by id.** `Task.tagIds: string[]` points into the shared tag list (no embedded `Tag` objects); deleting a tag strips it from every task. `Task.date` is a local `YYYY-MM-DD` string or `null` (undated) and timestamps are RFC 3339 strings. Custom properties (`text`, `number`, `date`, `checkbox`; no `select` yet) are stored on the task as `customProperties`.
- **Storage** is one JSON file, `data.json` in the app data dir, rewritten on every change (`src-tauri/src/store.rs`).
- **Commands.** Tasks/tags: `get_tasks`, `create_task`, `update_task`, `delete_task`, `move_task(id, before_id)` (manual order: the order of the `tasks` array in `data.json` is the order shown everywhere — there is no order field), `get_tags`, `create_tag`, `update_tag`, `delete_tag` (by-date/week/today filtering is done in the frontend from the full list). Timer: `get_timer`, `start_timer`, `pause_timer` (starts a break), `resume_timer` (ends it). Day tracker: `get_day`, `start_day` (starts or continues the day and times a break; no-op while running), `stop_day` (credits and ends the timer, creates no break, freezes the day clock, hides the popup; no-op unless running). `start_timer(task_id, elapsed_secs?)` reads the planned time from the task itself (`Store::begin_timing`, which also dates an undated task today); `elapsed_secs` back-dates a new task. Tracked time is written back by `Store::credit_tracked`; `Task.tracked` marks a task that has been timed; `Store::start_day` starts or resumes the day clock. Totals go through `sumHours` / `sumSecs` in `src/lib/totals.ts`, which leave out tasks carrying a tag whose `track` is off (Break always; any other tag, "Other" included, only if the user switches it off). `delete_tag` refuses the Break tag and `update_tag` keeps its name and `track` fixed. Data: `export_data(path)`, `import_data(path)` (file chosen with the Tauri dialog plugin; import replaces tasks and tags). On Android, `export_to_uri(uri)` / `import_from_uri(uri)` (`uri_files.rs`) open the picker's `content://` address through the fs plugin's Rust API (registered on mobile only, granted no JS permission) and use `Store::to_json` / `import_text`. A break is a `Timer` with `is_break` set (and `resume_task_id` when there is a task to return to), running on a break task, i.e. a task carrying the Break tag (`Store::start_break` / `end_break`; ending a break does not touch the day clock — starting a task resumes a stopped or frozen day through `Store::start_day`). A break that ends by starting or resuming a task and is under 7.5 minutes (rounds to 0:00 on the quarter hour; `short_break_secs`) hands its exact time to that task and stays with 0 minutes; a longer one keeps all its time. Old files migrate once, on load and import (`Store::migrate`): the Break tag is created if missing, and a task titled "Untracked" tagged Other becomes a "Break" task tagged Break (the Other tag stays, now ordinary); there is no paused timer state.
- **Events.** `task-created`, `task-updated`, `task-deleted`, `tasks-reordered` (every task id in the new order), `tags-changed`, `timer-tick` (carries the whole timer state after every change), `timer-elapsed`, `day-changed`, `popup-shown` (the popup was shown after being hidden, so it restarts its auto-hide countdown). Stores are updated only from these events, so both windows share one update path. The backend emits them in one place: operations record what they changed in a `Changes` value (`changes.rs`) and `announce` sends the events in a fixed order, saving `data.json` once per action; `notify::tracking_changed` (the hook that updates the Android notifications; a no-op on desktop) is called after every timer / day change. In development a reloaded page keeps being sent events for its old listeners and Tauri warns `Couldn't find callback id` once per tick; Tauri gives no way to remove them, so that one warning is kept out of the logs, and in development so is Tauri's `IPC custom protocol failed` warning that each reload produces (`isDevNoise` in `src/lib/logging.ts`).
- **Timer** state lives in Rust (`src-tauri/src/timer.rs`) and ticks once a second. Every change (start, pause, resume, end, planned time) is saved to `data.json` together with the moment it was saved (`Store.timer`, written by `change_timer` in `tracking.rs`), not every tick — plus a heartbeat once a minute while a timer runs, so the saved moment is also (to the minute) when the app last ran. On startup `timer::restore_timer` brings it back (unless the absence was over an hour — see OopsPopup): a running timer gets the time since it was saved added — **the time the app was closed, killed or rebuilt counts as tracked on that task** — a break comes back as a break (the closed time counts as break), and a timer whose task is gone is dropped. Closing the app does not end the timer. **Catch-up (mobile only):** Android freezes a backgrounded app, so when the once-a-second thread finds more than 2 seconds of wall-clock time since its previous iteration it adds the whole gap (`timer::tick_secs`, `Timer::advance`), so the frozen time counts as tracked; on desktop it is always one second (a suspended laptop does not count its suspended time). The once-a-minute save fires when a minute boundary was crossed (`timer::crosses_minute`), and a gap across midnight is added before the midnight split (`timer::split_for_rollover`). `TimerSession` history is not implemented. The timer keeps counting past the allotted time (so the bar can overflow) and fires `timer-elapsed` each time the limit is crossed.
- **Time formats.** A single task's duration and the timer are shown as clock time, not decimals: `H:MM` for durations (`1:15`), `M:SS` in the popup. Decimal hours (`1.25`) are used only where several tasks are **summed** (column / day / week totals). Durations are changed with **−15 / +15** buttons (task page, popup and phone Today card only while tracking or in overtime, and the non-compact `TaskQuickAdd` of the calendar and daily status columns, `StatusColumn`); in the main window the value between the buttons can also be typed (`1:30`, `1.5` or `90m` — `parseDuration` in `src/lib/utils.ts`). Changing the duration of the task being timed changes the timer's allotted time with it — the task's duration is the single source of truth. The day tracker's *tracked* time is the summed duration of today's tasks — the durations are the timesheet, the stopwatch time is not recorded.
- **OopsPopup.** Problems found at startup that the user must know about are shown in the main window as a dialog with a sad face that closes only through its buttons (`OopsPopup.svelte`; backend `oops.rs`: the `Oops` enum kept in `OopsState`, read with `get_oops`, cleared with `dismiss_oops`). Kinds so far: **corrupted `data.json`** — the file is moved aside as `data.broken-<date-time>.json` in the same folder (never deleted), the app starts empty, and the popup shows that location and the reason — in a **development build** the file is instead left where it is and nothing is saved over it until the app restarts (`oops::load_with_policy`, `store::block_saving`), because there the cause is almost always the code being edited. Loading is tolerant: a missing counter or optional field takes its default, and a `day` or `timer` that cannot be read is dropped on its own with a warning while tasks and tags load; **tracking interrupted** — the app comes back more than 1 hour (3 hours on Android) after it stopped running (crash, kill or quit) with a task tracked: the timer is not restored and today's day clock is frozen at the stop time until the user chooses **Extend to now** (the time away counts on the task, as a shorter absence does without asking) or **End at <time>** (the task gets what was tracked up to the stop; nothing is tracked and the time away stays out of the day clock). `resolve_interrupted_tracking(extend)`; what start-up does with a saved timer (restore, midnight split, or interrupted) is one tested function, `startup::start_up`. The answer is one tested pure function too, `startup::resolve_interruption` (extend: unfreeze the day at the stop time, restore the timer with the time away, split at midnight; end: credit the task, drop the saved timer); `tracking::resolve_interrupted_with` only locks, saves, emits and logs. Breaks never ask.
- **Errors.** Any failed backend command in the main window shows an error toast (one global `unhandledrejection` handler in `(main)/+layout.svelte`).
- **Dragging tasks as text.** A task card (`draggableTask` in `src/lib/dnd.ts`) puts the task id in the DataTransfer type `application/x-task-tracker-id` and, only when the setting **Drag tasks out as text** (`dragAsText`, default off) is on, its line (`formatTasks`, `Title (1:30) [Tag]`) in `text/plain`, with `effectAllowed = 'copyMove'`; the system shows a text-file icon beside the pointer for any drag carrying `text/plain`, and DataTransfer data cannot be added after `dragstart`, so showing the text only once the pointer leaves the window is not possible, hence the setting. With it on, dropping into another program inserts the line, and a drop carrying the id type is always an in-app move. During `dragover` only `dataTransfer.types` is readable, hence `dropKind` and the module-level dragged id. A `taskDropZone` with an `ontext` handler also takes plain text (no id type, not over an input / textarea / editor, no files): the zone highlights as for a card, and on drop `createTasksFromText` (`src/lib/textDrop.ts`) creates one task per `parseTasks` line, in order, with the zone's status and date (the same as its quick-add), the parsed duration, and the parsed tags by name (`createTag` first — it returns the existing tag, ignoring case). Zones with `ontext`: Today columns, Calendar side-panel groups, Weekly status groups. Calendar date cells and the Weekly column outside its groups have none and ignore text. The main window has `dragDropEnabled: false` in `tauri.conf.json` (the app uses no Tauri file-drop events) so the webview receives HTML5 drags from other programs.
- **Linux/Wayland.** The app runs natively on Wayland. Wayland compositors ignore client-side window positioning and always-on-top, so on **KDE Plasma Wayland** the app installs a KWin window rule for the popup at launch (`src-tauri/src/kwin.rs`: fixed rule id in `~/.config/kwinrulesrc`, matched on the popup's title "Task Timer", forcing position / keep-above / skip-taskbar / focus only on a click (`fsplevel=4`, `acceptfocus=true`); written only when missing or when a forced value differs (position changed, older rule), then `org.kde.KWin.reconfigure`). The position is computed at launch and again when the popup's monitor is changed in Settings, so a changed monitor layout is picked up on the next start; the popup cannot be dragged on KDE Wayland. Other Wayland desktops get no positioning yet. X11, Windows and macOS position the popup from the app as before. Setting `GDK_BACKEND=x11` by hand still gives the old XWayland behaviour.
- **Today's date** is the shared `today` store (`src/lib/stores/today.ts`): it changes at local midnight and is re-read when the window regains focus, so an app left open overnight shows the new day. Views must use `$today`, not a `todayKey()` read once; `todayKey()` is for the moment of a user action. The day tracker still belongs to one calendar date.
- **Theme** preference is stored in `localStorage` (`theme`), shared by both windows; the colour scheme (`scheme`) works the same way. Settings live in three places on purpose: what only the pages need (theme, contrast, developer mode) is in `localStorage`; what Rust needs at start-up (the popup's monitor) is in `settings.json`; and the backend-kept booleans (`skipRecentAnimations`, `wheelEffect`, `dragAsText`, `nativeDecorations`) are also in `settings.json` but the pages reach them only through commands (`boolSetting` / `backendSetting` in `src/lib/stores/settings.ts`).
- **Contrast** (Settings → Appearance): a slider from 0 to 100, default 0 (the theme's own colours; a mark on the track shows it, the slider snaps to it within ±2, double-click or Reset returns to it), stored in `localStorage` (`contrast2`), applied live in both windows as the CSS variable `--contrast`; `src/app.css` mixes the surface tokens and the text tokens away from each other by `contrast / 2` percent, in the direction that suits the theme (its own default is 0, so the look is right before any script runs). 0 is the plain Nord palette, 50 a 25% mix, 100 a 50% mix; accent, status and tag colours are never changed.
- **Popup monitor** (Settings → Appearance, shown only with more than one monitor): saved by monitor name in `settings.json` beside `data.json` (`popupMonitor`; absent / `null` = primary) because Rust needs it at start-up, before any page runs. `popup_monitor::pick_monitor` is the one place a monitor is chosen — the saved one if connected, else the primary, else the current / first — for both the app-side position and the KWin rule; the bottom-right maths is two pure functions (physical px for the app, logical px for KWin). `get_popup_monitors`, `set_popup_monitor(name | null)` (moves the popup at once and rewrites the KWin rule on KDE Wayland).
- **Icons** come from `@lucide/svelte`.
- **Tracking dot** (`TrackingDot`) pulses opacity only, never size, so it never shifts the layout.
- **Timer area reserves a fixed size** (`CurrentTimer`: `h-10`, a row of the title, `TimerBar` filling the rest and `TimerTime`), so the title line does not move when the timer starts or stops.
- **Tab order differs on purpose:** desktop `TABS` is Stats, Calendar, Weekly, Daily (shortcuts follow it); the phone's `PHONE_TABS` is Daily, Weekly, Stats, Calendar, Settings; both are built from one definition per tab in `constants.ts`.
- **Dev-server pre-bundling** (`vite.config.js`, dev only): the client `optimizeDeps.include` lists every third-party import under `src/` (bits-ui, svelte-sonner, tailwind-variants, the Lucide icons, the Tauri and Tiptap packages), so the dev server does not re-optimise mid-session; `svelte/*` is already added by vite-plugin-svelte. `ssr.optimizeDeps.exclude: ["svelte"]` stops the SSR side from pre-bundling Svelte into `deps_ssr`, which was re-made mid-session. When `tauri dev` reports "new dependencies optimized", add that import path to the list.

### Code layout

```
src-tauri/src/
├── lib.rs             // app setup, windows, the once-a-second timer thread
├── changes.rs         // `Changes` (what an operation changed), `apply` / `apply_unrecorded` (both go through `run`; locks in the order timer, store, history; one save; only `apply` records an undo step), `normalise` (one ordered pass after every operation: `merge_day_twins`, `merge_adjacent_stretches`, `trim_day_start`, then the saved-timer capture)  and `announce` (the only place events are emitted)
├── commands.rs        // task / tag / data commands
├── history.rs         // undo / redo: in-memory snapshot history (cap 100) recorded by `changes::apply`, `undo` / `redo` commands announce a full reload (unit-tested)
├── popup.rs           // the timer popup window: show / hide (only while the day is tracked), bottom-right position
├── tracking.rs        // task-timer and day-tracker commands (tests on the mock runtime in tracking/tests.rs; day.rs and store.rs keep theirs in day/tests.rs and store/tests.rs too)
├── store.rs           // data.json: the Store, task and tag CRUD (pure, unit-tested; tests in store/tests.rs)
│   └── store/merge.rs // merge: joining touching stretches (`merge_adjacent_stretches`, `MergeNote`) and merging tasks (`merge_tasks`, `find_day_twin`, `merge_day_twins`), child module of store
├── stats.rs           // `get_stats(start, kind)`: tracked / planned time, tasks completed, per-tag and per-day totals of a week or month; pure `compute` on the Store, tasks counted on their own date, Break tasks left out, untracked-tag tasks left out of time (tests in stats/tests.rs)
├── day.rs             // tracking rules on the Store: day tracker, crediting exact tracked time, breaks, midnight roll-over (pure, unit-tested)
├── notify.rs          // `tracking_changed`: hook called after every timer / day change; pure `plan` / `time_up_action` (unit-tested) decide the Android ongoing + "Time is up" notifications, a worker thread (mobile only) hands them to ongoing_notification.rs and the notification plugin
├── ongoing_notification.rs // (Android) registers the Kotlin ongoing-notification plugin, `show` / `clear`, and the JNI entry for its Pause / Resume button

├── blocks.rs          // owns `Block`, `blocks()` and `first_start`; `timeline.rs` and `day.rs` use it
│                      //   `blocks()`: saved stretches plus the open block derived from the timer, merged with a touching saved stretch
│                      //   `timeline.ts` `taskSpans` and the e2e fake mirror the rule; the open-block merge has no shared table
│                      //   `local_date` and `midnight` (local midnight) are the shared day helpers
│                      //   `on_day` (the day's blocks cut to midnight, `continued` on a part from an earlier day) is test-only, in `timeline/tests.rs`, and mirrors `buildBlocks` in `timeline.ts`
├── timeline.rs        // editing the Today timeline: the pure edits (`resize` / `move_block` / `swap` / `delete_block` / `resize_planned` / `set_tracked_range`), the commands live in `timeline/commands.rs` (re-exported)
│                      //   `resize` / `move_block` / `swap`: functions on the Store and timer, unit-tested in timeline/tests.rs; `place_task` / `plan_task` / `add_planned` (placing) live in `timeline/place.rs`, re-exported by `timeline.rs`
│                      //   `carve_after(blocks, lo, hi)` / `carve_before(blocks, lo)`: which blocks a cleared span consumes or trims, after an end edge / before a start edge (the same rule in `timelineRules.ts` as `carveAfter` / `carveBefore`; before: a block reaching past `lo` is cut at its end, one starting at or after it is consumed, never cut at its start); `locate` (the common opening of a one-block edit), `task_index`, `saved_not_open`, `span` (log formatter)
│                      //   `apply_cuts` applies those cuts and returns the consumed stretches, `remove_consumed` drops them
│                      //   `note_cut` words a cut for the log; `settle` fixes the tasks' totals (`settled` runs an edit between two `settle`s, `touch` marks a task as changed); `edge_stops` builds an edge's `EdgeStops` and `EdgeStops::pick` chooses its stop (the free `pick` snaps to the stops); `find` names a block
│   ├── timeline/commands.rs // the Tauri commands (`resize_stretch` / `move_stretch` / `swap_stretches` / `delete_stretch` / `place_task_at` / `resize_planned_end` / `set_stretch_range`, each taking `block: StretchRef` (`{taskId, stretchStart}`) and run through `edit`; planned time via `place_task_at`), `edit` / `record`, `resize_stretch_with`, `place_task_with`
│   ├── timeline/place.rs  // `place_task`, `plan_task`, `add_planned`, `timed` (use the helpers of `timeline.rs` through `use super::*`)
│   ├── timeline/tests.rs  // the unit tests of the pure edits and the helpers shared with `cases.rs`; test-only `on_day`
│   ├── timeline/cases.rs  // test-only: the runner of the shared table (`the_shared_cases`, `case_store`, `case_time`, `drawn`); helpers from `timeline/tests.rs`
│   └── timeline/cases.json // the shared table of timeline edits (day's blocks, resize / move / swap / place, now, expected blocks or refusal; blocks may carry a `planEnd`; `rustOnly` marks the 3 sub-millisecond `range` cases; `expect.minutes` gives a task's duration after the edit)
│                      //   run by `timeline/cases.rs` (reference) and `src/lib/timeline.cases.test.ts` against `src/lib/timelineRules.ts` (TS skips the `rustOnly` cases, Rust the `tsOnly` ones; one runner on the Rust side, `the_shared_cases`)
│                      //   its `constants` block (5-minute step, 60 s minimum block, `TOUCH_GAP_MS`, `fallbackMs` the 15-minute spawned stretch) is asserted against both sides, so changing one alone fails a test
│                      //   Rust names: `STEP_MS` / `MIN_MS` / `store::TOUCH_GAP_MS` / `FALLBACK_SECS`; TS names: `STEP` / `MIN_BLOCK` / `TOUCH_GAP_MS` / `FALLBACK_STRETCH`
│                      //   change a rule in all places by adding a case
├── clock.rs           // `clock::now()`: the one source of "now" for the commands (tests pin it per thread)
├── timer.rs           // the Timer value, saving / restoring it, quarter-hour rounding
├── settings.rs        // settings.json (popupMonitor, minSegmentSecs, nativeDecorations, skipRecentAnimations, wheelEffect, dragAsText) as managed SettingsState; get/set_min_segment_secs, get/set_native_decorations, get_window_decorated, get/set_wheel_effect, get/set_drag_as_text, get/set_skip_recent_animations, create_main_window
├── popup_monitor_mobile.rs // mobile stand-in for popup_monitor.rs: the two commands as stubs
├── popup_monitor.rs   // (desktop) which monitor the popup sits on: settings.json, monitor choice, position maths (unit-tested)
├── oops.rs            // startup problems shown in the OopsPopup (corrupted data file, tracking interrupted)
├── startup.rs         // what to do with the saved timer at start-up: restore, split at midnight, or flag as interrupted (pure, unit-tested)
├── logs.rs            // log files, log database, log commands
├── stderr_capture.rs  // copies stderr (GTK / WebKit output) into the logs (unix, not Android)
└── kwin.rs            // KWin window rule for the popup (KDE Wayland)

src-tauri/gen/android/app/src/main/ (hand-added, kept when the generated project is touched)
├── java/com/mike/task_tracker/
│   ├── OngoingNotificationPlugin.kt // @TauriPlugin: `show` / `clear` commands; runs a button action carried by the launch intent
│   ├── OngoingNotifier.kt           // builds / posts the notification (chronometer, progress, button), progress refresh alarm, last state
│   ├── OngoingReceiver.kt           // BroadcastReceiver (not exported): button and refresh alarm
│   └── OngoingNative.kt             // `external fun action(code)` into Rust
├── AndroidManifest.xml              // + the `OngoingReceiver` entry
└── ../proguard-rules.pro            // keep rules for the plugin classes

e2e/
├── fake-backend.ts    // the Tauri backend faked in the page (in-memory tasks, tags, timer, day; seed fixture; `tagColors` option)
├── fake/timelineRules.ts // injects `src/lib/timelineRules.ts` into the page as `window.__timelineRules`
├── helpers.ts         // openApp (passes `NEW_TAG_COLORS` from `tagColors.ts` as the fake's `tagColors`), localDateKey, clockOf, column, pxPerMin, dragHandleBy, dragBy, notesStretch, timelineStrip, taskStrip, fakeTask (a task of the fake by id or title), pageErrors, calls, expectNoHorizontalOverflow, shot, TODAY_HEADING, emitTick
└── desktop/, phone/   // Playwright specs per project

src/
├── routes/
│   ├── (main)/        // calendar, weekly, today, stats, task/[id], settings, logs — shared header + tabs; stats/+page.svelte is the Stats tab (week / month switch, previous / next, tracked / planned / completed, CSS bars per day and per tag from `getStats`, empty message; one page for desktop and phone)
│   └── popup/         // the timer popup window
├── themes/        // colour schemes: catppuccin.css and islands.css (imported by app.css; the Nord defaults stay in app.css)
└── lib/
    ├── api.ts         // one wrapper per backend command
    ├── stores/        // filled from backend events
    │   ├── tasks.ts       // tasks + tags
    │   ├── timer.ts       // the timer, and `runningTaskId`, which changes only when the timed task does — use it for sums and highlights
    │   ├── day.ts         // the day tracker
    │   ├── settings.ts    // settings. Factories: `percentSetting(key, initial, cssVar)` (a 0..100 value as a CSS variable, clamped, snapping within 2 of its default: `contrast`, `vibrancy`); `boolSetting(name, initial, get, set)` returns `{store, load, choose}` for a backend-kept boolean (`skipRecentAnimations`, `wheelEffect`, `dragAsText`), built on `backendSetting` (the load / choose pair; a failed save reloads the stored value); `nativeDecorations` uses `backendSetting` directly
    │   └── today.ts       // date key, changes at midnight
    ├── types.ts, constants.ts, dates.ts, totals.ts, utils.ts (exports `QUARTER_SECS` = 900, the one quarter-hour constant in seconds: durations, the break bar, the overrun and total roundings), dnd.ts, textDrop.ts, logging.ts, windows.ts
    ├── tagColors.ts   // `NEW_TAG_COLORS`, `TAG_COLOR_CLASS`, `tagColorClass` (a tag colour's badge classes) and `tagBgClass` (its background class); no imports, so Node can load it for the e2e fake; `NEW_TAG_COLORS` equals `TAG_COLORS` in store.rs, guarded by `tagColors.test.ts`
    ├── tagPicker.ts
    ├── timelineRules.ts // the TS timeline rules: `resizeStretches`, `moveStretch`, `swapStretches`, `placeTask`, `resizePlannedEnd`, `setTrackedRange`, `planTask`, `addPlanned`, `carveAfter` / `carveBefore`, `nextStop`, `fitDuration`; used by `resizePreview` / `movePreview` and injected into the e2e fake by `e2e/fake/timelineRules.ts`
    ├── timeline.ts    // blocks + layout of the Today timeline, `taskSpans`
    ├── timelinePreview.ts // drag previews and arrow-key steps over the rules in `timelineRules.ts` (`planEndPreview` for the planned end)
    ├── order.ts       // `chronological` order of a status group
    ├── dragBall.ts    // `startBall`: the pick-up ball (a solid circle in the highlighted card colour); on a desktop drop that moved or created the task it flies to the new card or block and expands there (the target is clipped to a circle growing from the ball's centre, so it grows out of the ball instead of appearing and being covered by a wave); the target card or block stays hidden until the ball arrives (a MutationObserver hides it before it paints; the ball follows its live position; a drop in the card's own list flies to the card it has); on desktop the ball is `z-index: 1`, below the today page's top row (progress bar) and bottom timeline row (`z-[2]`), on the phone (`{ topLayer: true }` option) it sits in the top layer (`popover="manual"`); only desktop flies the ball to the task; used by `dnd.ts` and `components/phone/holdDrag.ts`; the card being dragged gets `data-drag-source` (a dashed outline, styled in `app.css`) from pick-up until the drag ends
    ├── motion.ts         // `prefersReducedMotion()`: the one reduced-motion check (also true under Playwright), used by `dragBall.ts`, `wheel.ts`, `countUp.svelte.ts`; `motionMs(ms)` is a duration that is 0 under reduced motion (`TaskPanel`). Motion rule: everything animated honours prefers-reduced-motion, via `$lib/motion` in script and `@media (prefers-reduced-motion)` in CSS
    ├── wheel.ts          // `wheel` action: picker-wheel scale/fade of cards near the scroll edges (StatusColumn)
    ├── countUp.svelte.ts // the shared count-up animation for Timeline, StatusColumn, WeekStats and the Stats page — details under "`countUp.svelte.ts`" below the tree
    ├── rename.ts      // `renameTask` (the one way a task gets renamed: asks the same-day merge question through `mergePrompt` when a twin exists), `titleEdit` (the trimmed title, or null when empty or unchanged) and `commitTitle` (title fields)
    ├── taskPanel.ts   // the task panel: `taskHref`, `openTask` (phone navigates, desktop pushes `taskId` state), `taskOpen`, `closeTask` (history.back or phone /today / desktop replaceState)
    ├── newTask.ts     // `startNewTask` (also `submitNewTask`, the shared submit of TimerPopup and TimerCard): a typed title becomes a task for today, In Progress, with its timer started at once
    └── components/
        ├── layout/    // AppHeader, TabNavigation, ThemeToggle, ShortcutsHelp, TitleBar (own title bar when native decorations are off; shown by the main layout)
        ├── main/      // one file per bullet below the tree
        ├── phone/     // phone layout only — one file per bullet below the tree
        ├── popup/     // TimerPopup
        ├── shared/    // one file per bullet below the tree
        └── ui/        // generated shadcn-svelte components
```

**`countUp.svelte.ts`:**
- `runCountUp` / `scaled` / `scaledPercent(value, total, progress)` — the count-up animation itself and a scaled percent of a total (0 for a zero total)
- `createCountUp(intro, { always? })` — the component helper: starts on mount, reactive `.value`, 1 when off or skipped; WeekStats passes `{ always: true }` to count up without a key
- `runIntro(key, …)` — wraps it; with the saved setting `skipRecentAnimations` on (default; `settings.json` `skipRecentAnimations`, Settings page switch) it shows the end state if the key ran in the last 30 minutes, tracked in a module-level map
- `claimAnimation` — the pure decision; records the time
- `countUpReplay` (`$state` version counter) and `replayCountUps()` — forget the recent-animation records and re-run every `createCountUp` effect; bound to the development-only shortcut `r` (`import.meta.env.DEV`, listed in ShortcutsHelp)
- keys: `day:<date>:<part>`, `week:<start>`, `month:<yyyy-mm>`
- `intro` on Timeline and StatusColumn is a key set by the Today route, on WeekStats by Weekly / Calendar / PhoneWeekly; the Stats page makes its own key `stats:<kind>:<start>`; it does nothing under `navigator.webdriver` or reduced motion (`prefersReducedMotion`)

**`phone/` files** (phone layout only):
- `PhoneShell`, `BottomNav`
- `PhoneToday` + `TimerCard` + `StatusTabs`
- `PhoneWeekly` + `DayStrip`
- `PhoneCalendar` — uses `shared/Calendar`
- `PhoneTask`, `TaskGroups`, `PhoneTaskCard`, `PhoneQuickAdd`, `viewState`
- `TaskMenu` — the "Move to…" sheet
- `TaskContextMenu` — right-click / long-press-and-release menu: Open, Rename (uses RenameTaskDialog), Copy title, Move to…, Delete
- `holdDrag.ts` — hold-and-drag action, state machine, hit test, `dragging` store; with `DropBar`

**`shared/` files** (the list is not complete):
- `DurationStep` (one −15 / +15 duration button, used by `DurationStepper`, the popup and the phone `TimerCard`)
- `TaskCard`, `TimerButton` (one component for a task's start / pause / resume button; with `tinted`, task cards show a pulsing green dot (the TrackingDot of the timer bar and popup) instead of the button while the task records; the button/dot sits left of the title, and the idle record icon is muted, red on hover of the button or its card; the pause button turns yellow on hover; with no `task` it acts on the current timer: pause, or resume from a break, hidden when there is nothing to resume, used only by the phone `TimerCard`), `CompactTask`, `TaskQuickAdd`, `TagPicker`, `DurationStepper`, `SquigglyProgress`, `Calendar`
- `TimerTime` — the time text of the current timer, shared by the popup, the desktop `CurrentTimer` and the phone `TimerCard`
- `NumberField` — text-style numeric field with the app's − / + buttons, ↑ / ↓, clamping; the minimum segment and number properties
- `DateField` — button + popover month grid for a `YYYY-MM-DD` value, arrow / PageUp / PageDown keys, Today / Clear; helpers `monthGrid`, `addMonthsKeepDay` in `dates.ts`
- `BlockEditor` — Tiptap description editor + slash menu; helpers in `lib/blockEditor.ts`
- `RenameTaskDialog` — the "Rename task" dialog; saves through `renameTask`, closes when its task is gone
- `MergePrompt` — the same-day merge question `mergePrompt` holds; mounted in the (main) layout
- `lib/tooltip.ts` — `tooltipProps`: the app's hover descriptions, 150 ms, not on touch

**`main/` files** (the `(main)` layout's components, one per line):
- `TaskPanel.svelte` — the task panel over the tab, shallow route on `page.state.taskId`
- `TaskView.svelte` — the task page: title, timer, delete; the desktop layout, switching to `PhoneTask` on the phone
- `TaskFields.svelte` — property rows, tracked times and description, shared by `TaskView` and `PhoneTask`; `phone` prop
- `OopsPopup.svelte`
- `CurrentTimer.svelte` — the timed task on the Daily tab: title, bar, time, duration
- `Timeline.svelte` — the Today strip of tracked stretches: props, zoom / fit / wheel / scroll effects, markup
- `timelineDrag.svelte.ts` — `createTimelineDrag(deps)`: the strip's drag state machine (resize, planned-end resize, move, swap, drop of a card as tracked or planned time, Escape, keyboard steps) over getters for blocks / layout / now / focus / scroll; with unit tests
- `timelineEdgeHold.ts` — `createEdgeHold`, `expansionSteps`, the `EXPAND_*` constants: the day-expansion hold
- `TimelineMenu.svelte` — the strip's right-click menu for its blocks: Open, Rename, Delete (not on the task page's strips); bits-ui `ContextMenu` around the block list, Rename through `RenameTaskDialog`, Delete through `DeleteTaskDialog`
- `PagedTab.svelte` — the Weekly and Calendar tabs' two stacked full-height pages: no free scrolling between them, a bottom button on page 1 (label from `firstLabel`, default "Show statistics") sets the bindable `page`; the way back is a button `PeriodNav` draws in its centre column while the shared `page` is 1 (see `PeriodNav`). `page` scrolls exactly one screen (animated unless reduced motion)
- `StatusColumn.svelte`, `DayColumn.svelte`, `WeekStats.svelte`, `WeekDoneTasks.svelte`
- `PeriodNav.svelte` — the Weekly / Calendar page header: previous / next arrows (`unit` names the aria-labels), Go To Current (`currentDisabled`), the title (left-aligned; a grid whose centre column holds the back button while `page` is 1); callbacks `onprev` / `onnext` / `oncurrent`; the bindable `page` (the same one bound to `PagedTab`) and `backLabel` make it draw the shared "back to page 1" button (ghost, ChevronUp, `backLabel`, e.g. "Show days") in the centre column while `page` is 1
- `PeriodStats.svelte` — the Weekly / Calendar statistics page: `WeekStats` beside `WeekDoneTasks` in one grid (`tasks`, `intro`)
- `shared/ProgressBar.svelte` — the track + fill bar (props `percent`, `colorClass`, `height`, `class`) used by `WeekStats` and the Stats page
- `TagManager.svelte`, `DataCard.svelte`, `CustomProperties.svelte`, `PropertyRow.svelte`

**Tests:**
- **`cargo test`** in `src-tauri`: store, day, timer, kwin, stderr capture, and the tracking commands on Tauri's mock runtime — which is why the commands in `tracking.rs` run through a `*_with` function generic over the runtime (in `timeline/commands.rs` only `place_task_with` and `resize_stretch_with`; the other commands call `edit`). `src-tauri/src/test_util.rs` holds the helpers shared by the `day`, `store` and `tracking` tests (`at`, `new_task`, …). **`python3 scripts/test.py [fast|ui|all]`** runs the suites (svelte-check, vitest, cargo test, prettier and rustfmt checks for `fast`; Playwright for `ui`), one line per suite.
- **Time in tests:** all production code reads the time through `clock::now()`, which under `cfg(test)` can be pinned per thread; the tracking `Harness` pins it to 2026-10-09 10:07 with `advance` / `set_time`, so stretch starts and ends are asserted exactly.
- **`bunx vitest run`:** the shared timeline cases in `timeline.cases.test.ts` (also run by `cargo test` from the same JSON), dates, totals, utils, dnd, logging, `tagColors.test.ts` (the tag colours equal the Rust list), and `tracking.ts` — the decisions the components show: which timer button, the day's elapsed time, the OopsPopup's time texts.
- **UI smoke tests:** `bun run test:ui` (Playwright, `playwright.config.ts`; `test:ui:desktop` / `test:ui:phone` run one project) starts its own dev servers (desktop on 4310, phone on 4311 with `VITE_PHONE=1`, so `tauri dev` on 1420 is untouched) and renders the real frontend in Chromium with the backend faked in the page.
  - The fake: `e2e/fake-backend.ts` fakes `window.__TAURI_INTERNALS__`, the events and the commands in memory; tests read its state through `window.__fake`.
  - `desktop` project (1280×800): the smoke tests; it also asserts the phone-only UI is absent.
  - `phone` project (390×844, touch): the phone layout (`e2e/phone/`: every route at 390×844 and 360×740, bottom nav, Today timer card / start new task / status tabs, the Move menu, Weekly strip, Calendar, a 44 px touch-target check).
  - Deliberate screenshots land in `e2e/screenshots/<project>/` (git-ignored) so they can be opened and looked at.
  - It runs in Chromium, not WebKitGTK or the Android WebView, so it cannot cover window focus, drags to other programs or the real WebView.
- **Dev reloads:** Vite and Tailwind ignore `Project Overview/`, `logs/`, `Publish/`, `e2e/`, `.claude/` and `scripts/` (`vite.config.js`, `@source not` in `src/app.css`) — otherwise every edit to the notes reloads the running dev app.
- **Formatting:** the frontend is formatted with Prettier (`.prettierrc`: tabs, single quotes, 100 columns; Svelte and Tailwind plugins) — `bun run format` after editing `src/`, `bun run format:check` to verify. The Rust side is formatted with rustfmt (`src-tauri/rustfmt.toml`, 110 columns): `cargo fmt` in `src-tauri` after editing.
- **Type-check while `tauri dev` runs:** `bunx svelte-check --tsconfig ./tsconfig.json` rather than `bun run check` (its `svelte-kit sync` reloads the running app).

### Rules shared between Rust and TypeScript

- **Two implementations, one contract.** The Rust side is the reference: `src-tauri/src/timeline.rs` (`resize`, `move_block`, `swap`, `place_task`; its doc comments hold the full rule text). The TS side is `src/lib/timelineRules.ts` (`resizeStretches`, `moveStretch`, `swapStretches`, `placeTask`, `resizePlannedEnd`, `planTask`, `fitDuration`; move and swap carry the planned part and return the shifted `planEnd`), mirrored by hand and used by the drag previews (`timelinePreview.ts`) and by the e2e fake. Neither side is generated from the other.
- **`src-tauri/src/timeline/cases.json` is the shared contract.** It holds days, edits, expected blocks or refusals, and a `constants` block. `timeline/cases.rs` and `src/lib/timeline.cases.test.ts` both run it: TS skips the `rustOnly` cases (the 3 sub-millisecond `range` cases, whose fractional seconds the TS `time()` cannot write), Rust skips the `tsOnly` ones (a block continued from the day before). Rust to TS: `set_tracked_range` ↔ `setTrackedRange`, `add_planned` ↔ `addPlanned`, `resize_planned` ↔ `resizePlannedEnd`, `fit_duration` ↔ `fitDuration`, `plan_task` (via `add_planned`) ↔ `planTask` (shared through the `place` cases at or after now; the `addPlanned` cases run on both sides). To change a rule, add a case; a constant changed on one side alone fails a test.
- **The `place` rule** is stated once, under Place a task (Tab 3: Daily → Today timeline); Rust and TypeScript both follow it and `timeline/cases.json` tests it.
- **e2e fake is a partial mirror.** `e2e/fake-backend.ts` reimplements the commands in the page and lists its known differences from Rust in its header comment (the header is the full list; e2e tests must not assert those edge cases). The timeline rules come from `src/lib/timelineRules.ts` (injected by `e2e/fake/timelineRules.ts`), not a second copy. The break tag id is `BREAK_TAG_ID`; the in-page function repeats it as a local constant because it is serialised.
- **Tag colours are synced.** `NEW_TAG_COLORS` in `src/lib/tagColors.ts` must equal `TAG_COLORS` in `store.rs`; `tagColors.test.ts` checks it, and the e2e helpers pass the TS list to the fake.
- **Tag picker split.** `src/lib/tagPicker.ts` holds the pure key-press rules (`tagKeyAction`, tested in `tagPicker.test.ts`). `src/lib/components/shared/TagPicker.svelte` holds the search state, the matches and the DOM, and calls `tagKeyAction` on each key.
- **Renames always go through `renameTask`** (`src/lib/rename.ts`): the rename dialog, the title fields and the timeline menu all call it, so the same-day merge question is never skipped.
- **Day names are unique, after every operation.** A day's tasks have unique names (trimmed, case-insensitive): `changes::normalise` runs `Store::merge_day_twins` after any operation (a move to another day, an import, old data), `find_day_twin` in `store.rs` and `renameTask` find the twin. Undated tasks and breaks are exempt.

---

## Logging & Developer Mode

- **What is logged:**
  - *Warnings and errors:* console warnings and errors, uncaught errors and failed backend commands in both windows, backend panics, and (Linux/macOS) everything the app or its WebKit processes print to stderr — e.g. `GLib-GObject-CRITICAL` lines — as warnings with source `system` (`src-tauri/src/stderr_capture.rs`; an identical line repeating within 5 seconds is logged once).
  - *Info:* the activity trail — `app closed` when the main window is closed (a Ctrl+C or a killed run leaves no such line), `started time tracking` / `stopped time tracking` (the day tracker), `started tracking "X"` / `stopped tracking "X"` (a task's timer), `task "X" created`, `task "X" renamed to "Y"`, `task "X" deleted`.
  - Every line carries its level and exact date and time (NLog style), so messages do not repeat them.
- **Where:** a daily file `logs/YYYY-MM-DD.log`, `logs/errors.log`, which collects every warning and error of the current day (at the first warning or error of a new day the previous file is renamed to `logs/errors-YYYY-MM-DD.log`; archives older than 7 days are deleted), and the "log database" (`logs.json` beside `data.json`). Under `tauri dev` the `logs/` folder is in the project; a published build uses the system's app log folder.
- **Developer mode:** a toggle in Settings. When on, a **Logs** tab appears showing today's log entries live — oldest first, newest at the bottom, no auto-scroll, with enough scroll room below the last entry to bring it up into view so new entries appear under it — with a **Clear** button that empties the log database and, in development, also deletes today's log file.
- **Log review:** `errors.log` (and the newest `errors-YYYY-MM-DD.log` archive, if the day has changed) is checked once at the end of the day's development loop — and read whenever it helps with a task — and its warnings/errors are fixed (tracked in `LIVE-NOTES.md` → Log review).

---

## Running & Publishing

- **Run configurations (WebStorm):** shared configs live in `.run/`: "tauri dev" (`bun run tauri dev`), and a "Publish" folder with "linux", "windows" and "android".
- **Publish output:** release builds are copied to a top-level `Publish/` folder (not left nested under `src-tauri/target/…`), named `Task-Tracker-YYYY-MM-DD-HH-MM.appimage` (Linux), `Task-Tracker-YYYY-MM-DD-HH-MM.exe` (Windows) and `Task-Tracker-YYYY-MM-DD-HH-MM.apk` (Android).
- **Android publish:** needs the Android SDK (`ANDROID_HOME`, or one found in `$ANDROID_SDK_ROOT`, `~/Android/Sdk`, `/opt/android-sdk` — an IDE run configuration does not load `~/.bashrc`), an NDK (`NDK_HOME`, or the newest under `$ANDROID_HOME/ndk/`), JDK 21 (`JAVA_HOME`, or `/usr/lib/jvm/java-21-openjdk`; Gradle does not run on JDK 27) and the Rust Android targets. The first run does `tauri android init`. The APK is signed with the Android debug key for side-loading only (not a store release). `ANDROID_TARGETS` picks the ABI (default `aarch64`). First built on 2026-10-09: the generated project (`src-tauri/gen/android/`, from `tauri android init`; two hand-added files which deleting and re-creating the project would lose: `app/src/main/res/drawable/ic_stat_timer.xml`, and `app/src/main/res/raw/keep.xml`, which stops the release build's resource shrinker from removing that icon — it is only looked up by name at runtime. A resource used only by name always needs a line there; check with `aapt2 dump resources <apk>`) uses compileSdk / targetSdk 37 and minSdk 24 (Android 7.0); the first build needs the network (Gradle 9.6.1 and the SDK platform it wants are downloaded). The exports live in `~/.bashrc`, which only interactive shells read. `src-tauri/.taurignore` keeps `tauri dev` from watching `gen/android`.
- **Phone layout flag:** `isPhone` (`src/lib/platform.ts`) is a build-time constant, true in the Android build and in `bun run dev:phone` (browser preview with `VITE_PHONE=1`); it switches the views to the phone layout (see Phone layout (Android)).
- **Development loop files** (roles in `Project Overview/LOOP.md`): `LIVE-NOTES.md` is Mike's inbox, read only by the Bookkeeper agent, which turns notes into `GOALS.md` and answers into `ANSWERS.md` (one line each, searched with `grep` before a new question is asked, never read whole); the Orchestrator breaks goals into `TASKS.md` and moves finished work to `COMPLETED-TASKS.md`. `scripts/token-usage.py` writes the token usage of a Claude Code session, per agent, to `Project Overview/Token Usage/<day>.md`. Fixes that could not be checked are listed in `PENDING-VERIFICATION.md`.

---

## Dependencies

- **Runtime:** Tauri 2 (plugins: single-instance (desktop), dialog, opener, notification (mobile only: registered and used on Android / iOS)), Svelte 5 / SvelteKit (static adapter), Tailwind CSS v4, shadcn-svelte, `@lucide/svelte`. Rust: serde, chrono, uuid, libc (unix except Android), time (mobile, for the notification schedule).
- **Development:** TypeScript, Vite, vitest, svelte-check, Prettier (with `prettier-plugin-svelte`, `prettier-plugin-tailwindcss`), bun. Rust tests use Tauri's `test` feature (dev-dependency).

---

## Notes

- **Notion Reference:** Use existing Notion task structure as design reference
- **Minimal Popup:** Prioritize non-intrusive, lightweight design
- **Real-time Updates:** Ensure smooth timer updates and state sync
- **Platform Native:** Leverage Tauri for native file system access (no system tray yet)
- **Offline-first:** All data stored locally; optional cloud sync later
