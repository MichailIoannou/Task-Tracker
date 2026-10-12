# LIVE NOTES

The inbox of the development loop. The **Bookkeeper** agent reads it whenever it changes; how notes become goals and tasks is described in `LOOP.md`.

**How to use this file (keep this section unchanged):**
- **Writing notes:** draft in `WRITING-NOTES.md` and run "Submit notes" to move them here in one go (you can also type here directly). One note per bullet under *Bugs* or *Observations*; rough wording is fine; not sure where it goes → Observations.
- **A note disappears when it is scheduled**, not when it is done: it is deleted as soon as it is a goal in `GOALS.md`, quoted in your words. Open work is in `GOALS.md` / `TASKS.md`, finished work in `COMPLETED-TASKS.md`, doubted fixes in `PENDING-VERIFICATION.md`.
- **Agent Questions** are written by Claude. Answer under the question or at the end of its line (`a:` is enough); deleting a question means "the assumption is fine". Answers are kept in `ANSWERS.md`, so nothing is asked twice — if an old answer no longer holds, say so here.
- **Future Enhancements and Suggestions** are ideas Claude will not build unless you say so (a research verdict, an evaluator's idea, a "would also be nice"). Answer like a question: `a: yes` (add how, if you care) schedules it as a low-priority goal; `a: no` is kept in `ANSWERS.md`, so it is not suggested again; deleting the line means "not now" and records nothing.
- **Log review:** the end-of-day reading of `logs/errors.log` is noted at the bottom.
---

## Bugs
- 
## Observations
## Agent Questions
- [2026-10-12 06:10] Planned time after resizing (G-1012-0542): resizing now sets planned = tracked + drawn planned parts, exactly (0:40/0:40, 0:35/0:35). Stopping/switching a timer still rounds the planned time to 15 min (0:35 tracked -> 0:30, 0:40 -> 0:45, nothing drawn). Is that what you saw in test 5, and should stop round exactly too? Also: adding a planned block to a Todo task planned 2:00 with nothing drawn now makes it 0:00/0:30 - OK?
## Future Enhancements and Suggestions
- [2026-10-12 12:05] Complexity rework, low-risk first: split store.rs (868 lines) into task/migrate modules; split notify.rs plan() from its worker; extract settings sections and BlockEditor validation; then merge the 3 begin_break variants in tracking.rs. Why: largest non-test files, pure moves with tests as safety net. Size: 3 small/medium tasks.
  - Big/high risk, only if you want it: the stretch rules are written twice (timeline.rs 836 lines, timelineRules.ts 616) and timelineDrag.svelte.ts (582) / Timeline.svelte (543) mix drag, zoom and scroll. Needs big-task-agent with the existing tests as spec.
- [2026-10-11 10:40] **Recurrence:** Recurring tasks (daily, weekly, monthly)
- [2026-10-11 10:40] **Reminders:** Desktop notifications before/at task time
- [2026-10-11 10:40] **Themes:** Multiple color themes beyond light/dark
- [2026-10-11 10:40] **Cloud Sync:** Backend integration for task syncing across devices
- [2026-10-11 10:40] **Collaborative Tasks:** Share tasks/progress with others
## Log review