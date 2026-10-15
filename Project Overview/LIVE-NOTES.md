# LIVE NOTES

The inbox of the development loop. The **Bookkeeper** agent reads it whenever it changes; how notes become goals and tasks is described in `LOOP.md`.

**How to use this file (keep this section unchanged):**
- **Writing notes:** draft in `WRITING-NOTES.md` and run "Submit notes" to move them here in one go (you can also type here directly). One note per bullet under *Bugs* or *Observations*; rough wording is fine; not sure where it goes → Observations.
- **A note disappears when it is scheduled**, not when it is done: it is deleted as soon as it is a goal in `GOALS.md`, quoted in your words. Open work is in `GOALS.md` / `TASKS.md`, finished work in `COMPLETED-TASKS.md`, doubted fixes in `PENDING-VERIFICATION.md`.
- **Agent Questions** are written by Claude. Answer under the question or at the end of its line (`a:` is enough); deleting a question means "the assumption is fine". Answers are kept in `ANSWERS.md`, so nothing is asked twice — if an old answer no longer holds, say so here.
- [2026-10-14 03:00] Assumed: UI Kit 'day progress bar' = the app's shared/ProgressBar.svelte (WeekStats/stats page), as the app has no separate day bar. Speed slider in the kit does not replay by itself (minor: wipe/fade/wave react unevenly when moved without Replay).
- **Future Enhancements and Suggestions** are ideas Claude will not build unless you say so (a research verdict, an evaluator's idea, a "would also be nice"). Answer like a question: `a: yes` (add how, if you care) schedules it as a low-priority goal; `a: no` is kept in `ANSWERS.md`, so it is not suggested again; deleting the line means "not now" and records nothing.
- **Log review:** the end-of-day reading of `logs/errors.log` is noted at the bottom.
---

## Bugs
## Observations
## Agent Questions

- [2026-10-15 12:45] G-1015-1231 (break dragged into short gap, "That time is taken"): the code already shrinks a break to fit a short gap, so the cause is something else. Likely: the segment before the gap has a planned (outlined) part reaching into it, or a running break/timer sits there. What blocks sit around the gap (start, end, planned end, anything running) and where exactly did you drop?
- [2026-10-15 15:30] G-1015-1513 (popup shortcuts): the popup is deliberately shown without focus (`tauri.conf.json` focus:false, `popup.rs` "never given focus"), so the new keys work only after one click on it. Should the popup take focus when opened by hand (header button / shortcut), always, or stay click-first?
- [2026-10-15 12:35] G-1015-1228 (UI Kit, kits/default, kits/<name>): this repo has no kits/ directory, so the goal is blocked. Which project holds the kits, and should the Task Tracker repo be touched at all?
- [2026-10-15 14:15] G-1015-1408 (UI Kit rename): no new name was given; assumed `UI-Kit` (folder `../UI-Kit`). Tell me if you want another name.
## Future Enhancements and Suggestions
- [2026-10-11 10:40] **Recurrence:** Recurring tasks (daily, weekly, monthly)
- [2026-10-11 10:40] **Reminders:** Desktop notifications before/at task time
- [2026-10-11 10:40] **Themes:** Multiple color themes beyond light/dark
- [2026-10-11 10:40] **Cloud Sync:** Backend integration for task syncing across devices
- [2026-10-11 10:40] **Collaborative Tasks:** Share tasks/progress with others
- [2026-10-13 17:22] **Removing one copy of the stretch rules: not recommended.** The rework's agent and its evaluator both advise keeping the two (twin layout + shared `cases.json`); WASM would need the rules separated from `Store` / `Timer` first (days, a new toolchain), a backend preview command costs a round trip per pointer move and the e2e fake would still need the rules. Cheapest next step if wanted: an `addBreak` op kind in `cases.json` so `add_break` / `addBreak` are tested by both sides. Small.
## Log review