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
- Might be related to "a planned block in the future cannot be moved later" but I cannot move segments over the currently tracked plan, or move them past it to go to the future
- If I drag a segment in the past or future I believe the day extends that works, if I drag a task to the timeline though, the day cannot be extended
## Observations
## Agent Questions

## Future Enhancements and Suggestions
- [2026-10-14 02:40] Remove the now unused swap code (`swap` in timeline.rs, `swap_stretches` command, `api.swapStretches`, TS `swapStretches`) or keep on purpose; small.
- [2026-10-11 10:40] **Recurrence:** Recurring tasks (daily, weekly, monthly)
- [2026-10-11 10:40] **Reminders:** Desktop notifications before/at task time
- [2026-10-11 10:40] **Themes:** Multiple color themes beyond light/dark
- [2026-10-11 10:40] **Cloud Sync:** Backend integration for task syncing across devices
- [2026-10-11 10:40] **Collaborative Tasks:** Share tasks/progress with others
- [2026-10-13 17:22] **Removing one copy of the stretch rules: not recommended.** The rework's agent and its evaluator both advise keeping the two (twin layout + shared `cases.json`); WASM would need the rules separated from `Store` / `Timer` first (days, a new toolchain), a backend preview command costs a round trip per pointer move and the e2e fake would still need the rules. Cheapest next step if wanted: an `addBreak` op kind in `cases.json` so `add_break` / `addBreak` are tested by both sides. Small.
## Log review