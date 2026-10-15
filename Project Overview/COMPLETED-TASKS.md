# Task Tracker - Completed Tasks

Tasks moved here from `TASKS.md` once they are done and checked, newest at the bottom: the order is the order of **completion**, while the time in each heading is when the task was written, so headings do not rise evenly (the completion time is on the `Completed` line). Everything here is moved to `Archive/Completed/<day>.md` when the next loop starts (`scripts/archive-completed.py --all`), so this file shows one loop's work. Each keeps its original creation time and gets a completion date and a one-line outcome. Never read by agents, only appended to.

---

### [2026-10-15 15:13:38] Popup keyboard shortcuts with a typing mode (medium)
Completed 2026-10-15 15:21.
Goal: G-1015-1513
> Add a task: keyboard shortcuts for the popup, since the popup takes focus when it is spawned:
>   - `space` pauses / unpauses.
>   - `-` / `_` or `=` / `+` reduce / increase by 15 minutes (shifted or not shifted both work, that is what I mean with the characters).
>   - Any letter starts writing a new task (typing mode). Enter or Esc leaves typing mode and goes back, which turns the shortcuts on again. While writing, the shortcuts are off (so you can type spaces or `-`).
> Add a task, 2nd feature: starting a new task in the popup shows the label options. The tags themselves already exist; the new part is a tag search input field among them, so fewer tags are shown to make room for it. It is part of the shortcuts above: the user can start typing letters to search for tags and select with Enter (like the tag input field); several tags can be selected this way, one after another.

Part 1 of 2 (the tag search is the next task). In the timer popup (`src/lib/components/popup/`, route `popup`): add the key handling above: space pause / resume, `-` `_` / `=` `+` change the duration by -15 / +15 min (the same action as the popup's existing −15 / +15 buttons), any letter starts typing a new task (focus the new-task input and put the letter in it). Enter or Esc leaves typing mode (blur) and re-enables the shortcuts; in typing mode the shortcuts are off. Add vitest tests for the key logic (a pure helper if possible) and a case in `e2e/desktop/popup.spec.ts`; update the Timer Popup Window section of `PROJECT.md`. UI-visible: evaluator runs `python scripts/test.py ui popup.spec.ts`.
- **Outcome:** Space, -/_ , =/+ and letter-to-type with Enter/Esc leaving typing mode; tests pass. Works once the popup has focus (it is shown unfocused by design: question asked).

### [2026-10-15 15:13:38] Popup tag search field while starting a new task (medium)
Completed 2026-10-15 15:26.
Goal: G-1015-1513
Second half of Mike's note on the first task "Popup keyboard shortcuts with a typing mode" (quoted there: read it, the briefing carries it whole). Do after that task is filed (same popup files). Starting a new task in the popup shows the label (tag) options; add a tag search input among them (fewer tags shown to make room). Typing letters searches tags, Enter selects the highlighted one (like the tag input field elsewhere), several tags can be selected one after another. Tests: vitest + `e2e/desktop/popup.spec.ts`; update `PROJECT.md` Timer Popup Window section.
- **Outcome:** Search tags input in the popup's tag step (3 recent pills), Enter toggles the match, several tags in a row; tests pass.

### [2026-10-15 15:34:25] Evaluation: popup shortcut / tag-search helpers reuse existing ones (low priority) (small)
Completed 2026-10-15 15:41.
Goal: evaluation
In `TimerPopup.svelte`: toggle-pause should switch on `currentTimerAction($timer)` (`tracking.ts`); share the ±15 min clamp with `shared/DurationStep.svelte` via a `stepDuration(value, direction, min)` in `tracking.ts`; rename `tagPicker.ts` action `'select-first'` to `'select-active'`; `recentTags` limit: pass 3, drop the `slice`; PROJECT.md Timer Popup Window "up to 4 … shrink to 3" → "up to 3". Add `popupKeys.ts` / `tagPicker.ts` to the PROJECT.md `lib/` tree.
- **Outcome:** stepDuration shared, select-active rename, recentTags 3, docs; accepted

### [2026-10-15 15:34:25] Evaluation: one `applyChanges` for the TS side, named running slack in Rust (low priority) (medium)
Completed 2026-10-15 15:41.
Goal: evaluation
Add one pure `applyChanges(blocks, changes)` to `timelineRules.ts` used by `e2e/fake-backend.ts` and `timeline.cases.test.ts` (the `timelinePreview.ts` copy in part). Rust `timeline.rs` `<= 3000` → `RUNNING_SLACK_MS` constant, also in the `constants` block of `cases.json` asserted by both sides. Delete the unused `let day` in `timeline/place.rs` `add_break` (if cargo warns). Make unknown ops in `cases.rs` / `timeline.cases.test.ts` fail instead of falling through to resize. Behaviour unchanged (refactoring of timeline files: deep-evaluator).
- **Outcome:** applyChanges in timelineRules.ts used by cases test, RUNNING_SLACK_MS shared via cases.json, unknown ops fail; fake-backend keeps its own (writes stretches)

### [2026-10-15 15:34:25] Evaluation: PROJECT.md timeline entries are stale (low priority) (small)
Completed 2026-10-15 15:41.
Goal: evaluation
Fix PROJECT.md: `taskSpans` lives in `timelineRules.ts` with `build` cases in `cases.json` (the "no shared table" remarks, ~lines 556, 618-619); `cases.rs` helpers / `cases.json` ops list `build`, `planEnd`, `range`, `addPlanned`, `addBreak`; `on_day` use; `timelineTestKit.ts` in the `main/` list; `timelinePlace` break-box drag; TS-only sections in twins. Also check whether Rust `blocks.rs` `plan_end = planned_end.max(now)` differs from TS `taskSpans` (add a `build` case if unsure).
- **Outcome:** PROJECT.md timeline entries updated
