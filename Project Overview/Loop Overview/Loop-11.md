# Loop 11 — review

Written 2026-10-12 (about 01:45–02:10) by Claude (interactive session with Mike, started with `/loop-analysis`, model Opus 5.5). Loop 11 ran 2026-10-12 01:01:10 – 01:21:57 (EEST): the "Short" figures (1 h, stop at 85 % of the 5-hour limit), **agent** Bookkeeper. It ended after 20 min 47 s on the usage cap. No loop was running when the data was read (`pgrep` checked). Mike's `tauri dev` was running during the loop and during the review.

Sources: `.claude/loop-state.json` (`{"loop": 11, "started": 1791756070, "hours": 1.0, "max_usage": 85.0, "runs": 2, "bookkeeper": "agent"}`), `.claude/usage.json`, `Console-11.txt` (first loop with a saved console; it ends with "the loop ended"), `Token Usage/2026-10-12.md` (whole file, 60 lines), `logs/loop/1012-0101-run-1.log` and `-run-2.log`, the four `logs/loop/bookkeeper-agent-01*.log`, both Orchestrator transcripts (`b533d5c0…`, `f63ada31…`) with their 15 sub-agent transcripts, the four Bookkeeper transcripts, `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `LIVE-NOTES.md`, `PENDING-VERIFICATION.md`, `ANSWERS.md`, the app's logs `logs/2026-10-12.log` and `logs/errors.log`, the app's data folder `~/.local/share/com.mike.task-tracker/`, `scripts/run-loop.py`, `scripts/loop.py`, `scripts/loop_status.py`, `scripts/images.py`, `scripts/statusline.py`, and Mike's `Notes.txt` in this folder (two notes, quoted under "User Concerns"; the file was deleted at his request once they were recorded here).

Words used below: a *run* is one Orchestrator process; *points* are task sizes (small 1, medium 3, big 6); the *cap* is the 5-hour percentage from which no new run starts; a *pass* is one Bookkeeper process.

---

## Analysis

### Summary

Two runs, both full, no waiting between them, 7 tasks and 25 points in 21 minutes. The loop then stopped because the 5-hour limit stood at 90 %, five points over the cap of 85 %, with 39 minutes of its hour unused. The limit's window reset at 01:40, 18 minutes later (inferred from `usage.json`: 0 % at 01:42 with `resets_at` 06:40).

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–2) | 01:01:44–01:21:54 | 2 | 165 | 5.52 M | 65 % → 90 % |
| Empty runs | – | 0 | – | – | – |
| Bookkeeper, 4 passes (Haiku, agent kind) | 01:01–01:12 | – | 23 | 0.32 M | inside the runs' figures |
| **Loop 11** | 20 min 47 s of 1 h | 2 | 188 | 5.85 M | +25 % (week 66 % → 68 %) |

- **Points: 25 by title size, 25 claimed** (13 + 12). 1 small task, 4 medium, 2 big. 3.57 points per task (loop 10: 1.31).
- **1.00 % of the 5-hour limit per point** (loop 10: 0.98 %, loop 7: 0.72 %). Per task 3.57 % (loop 10: 1.28 %): the tasks were nearly three times as large. Tokens per point 234 k (loop 10: 222 k); cache write 22.7 k per point (25.2 k), output 4.9 k (5.0 k). 0.234 M tokens per point of the limit (loop 10: 0.227 M), so the readings of the two loops agree with each other.
- **1.20 points per minute** of the loop's 20.8 minutes (loop 10: 0.70 over its hour); 0.42 per minute of the hour that was budgeted.
- **Idle: 43 s of 20 min 47 s (3 %)**: 34 s at the start (first Bookkeeper pass), 4 s between the runs, 3 s at the end. No waits inside runs.
- **The loop started at 65 %.** Loop 10 had ended at 53 %; the 12 points in between are the Opus review session of loop 10 (two transcripts ending 01:00; inferred). That left room for 20 points under the cap, and one run costs 11–14.
- **Mike's own sessions during the loop:** none (no transcript other than the loop's was written between 01:01 and 01:22).

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Orchestrator's share | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 01:01–01:10 | 8 m 30 s | 5 | 13 | +11 % (65 → 76) | 2.36 M | 0.94 M (40 %) | `goal-taken` failed for 4 of 5 goals, `GOALS.md` cut by hand; read 13 lines of `LIVE-NOTES.md`; one `verify` refused and split; UI tests ok (56 s); long-term evaluation; the app repaired Mike's real data mid-task (Finding 4) |
| 2 | 01:10–01:21 | 11 m 34 s | 2 | 12 | +14 % (76 → 90) | 3.16 M | 0.55 M (17 %) | started 9 points under the cap, ended 5 over; one agent 1.62 M tokens; Quick agent handed back, a second one did work that was never filed; never re-read `GOALS.md`; UI tests ok (50 s); long-term evaluation |
| **1–2** | | 20 m 04 s | **7** | **25** | **25 %** | 5.52 M | 1.49 M (27 %) | |

Orchestrator API calls: 19 and 13. Run 1's Orchestrator used 0.94 M tokens, above the 0.8 M mark of `Loop-10.md` (its context grew to 68 k; five task agents and three evaluations in one run).

Agents (from the run tables): run 1: 4 `task-agent` (Sonnet; 0.72 M, 0.13 M, 0.11 M, 0.13 M), 1 `quick` (Haiku, 0.14 M), 2 `task-evaluator` (0.05 M each), 1 `longterm-evaluator` (0.08 M). Run 2: 2 `task-agent` (1.62 M and 0.48 M), 2 `quick` (0.08 M and 0.26 M), 2 `task-evaluator` (0.03 M, 0.06 M), 1 `longterm-evaluator` (0.08 M).

Where the 25 points came from:

| Source | Points |
| --- | ---: |
| Mike's notes, first-time requests (tracked time ≠ segments 3, tag gradients 3, Calendar layout 3, planned time: backend 6 and rendering 6) | 21 |
| Continued work on something filed before (Weekly / Calendar scrolling, which he called "partially fixed" after loop 10) | 3 |
| Record / pause icons (new wishes per his correction in `Loop-10.md`; reported wrong again 7 minutes after it was filed, Finding 5) | 1 |
| Follow-ups of the loop's own long-term evaluations | 0 filed (7 tasks, 11 points, queued) |

### Finding 1 — the cap is checked only between runs, and nothing looks at when the limit resets (verified in the code and the console)

- **What:** `loop.py next-run` starts a run while the 5-hour figure is below the cap. Run 2 was started at 76 % (cap 85 %). The two runs of this loop cost 11 and 14 points; loop 10's first three cost 10, 9 and 8. Run 2 ended at 90 %. The cap was passed at about 01:17 (reconstruction below), with the rendering task, its evaluation, the UI tests and the long-term evaluation still to come.
- **Reset:** the 5-hour window ended at 01:40 (inferred: at 01:42 `usage.json` read 0 % with `resets_at` 06:40:00, exactly five hours later). The loop's hour ran until 02:01. `next-run` printed `STOP - token budget reached` at 01:21:57 and the script exited; had it waited 18 minutes it would have had 0 % and 21 minutes left. Neither `next-run` nor the status block uses `resets_at`, which is in the file.
- **Cost:** 5 points over the cap Mike chose; 39 unused minutes; the planned-time editing task (big), 7 low-priority tasks and 2 goals left waiting.
- **Recommendation:** (a) `next-run` refuses a run when the figure plus the dearest run of the loop so far (12 % before any run has finished) would pass the cap; (b) when the cap stops the loop and the window resets inside the loop's remaining time, wait for the reset (the console line would say so) instead of ending; (c) show the reset time in the status block.

### Finding 2 — the status block's 5-hour figure stood still for the first five minutes (reconstructed; see Mike's note 1)

- **How the figure is made** (`loop_status.py` `estimate`): the last real reading plus a rate, the rate being the rise since the oldest reading of the last 20 minutes that is at least 120 s older. Real readings come from a one-word Haiku call every 300 s (`USAGE_EVERY`), after each run and after each wait.
- **Reconstruction:** the console does not record the estimate, so the true curve was rebuilt from the 188 API calls of the loop's transcripts (each call's tokens weighted by list price: input 1, cache write 1.25, cache read 0.1, output 5, Haiku a third of Sonnet; scaled so that the loop's total is its measured 25 points). The estimator was then replayed on readings at 01:01:10, 01:01:44, 01:06:10, 01:10:19, 01:11:10, 01:16:10, 01:21:10 and 01:21:55. The poll times are assumed from the code, not logged. The curve's value at the one known point (76 % at 01:10:19) fits.

  | Clock | True (rebuilt) | Shown (replayed) | Error |
  | --- | ---: | ---: | ---: |
  | 01:02 | 66 | 65 | −1 |
  | 01:03 | 69 | 65 | −4 |
  | 01:05 | 72 | 65 | −7 |
  | 01:06 (first poll) | 73 | 72 | −1 |
  | 01:10 | 77 | 78 | +1 |
  | 01:15 | 83 | 85 | +2 |
  | 01:20 | 88 | 89 | +1 |

- **So:** until the first poll five minutes in there are no two readings 120 s apart, the rate is zero and the block shows the starting figure, while the first task agent alone used 0.72 M tokens. The worst error is 7–8 points just before 01:06, then a jump of 7. After that the replayed figure stays within 2 points. The same flat stretch follows every wait (the readings before a wait say nothing of the rate after it).
- **What this cannot show:** what Mike compared the block with. If "way off" meant the block against the cap (90 % under "stops at 85 %") it is Finding 1; if it meant the block against the figure of his own Claude status line or the usage page, that was not looked at and needs his word.
- **Recommendation:** read the real figure every 60–90 s while a run is going (the call is one word to Haiku), or better, drop the time-based rate and add to the last reading the tokens the loop's own transcripts have gained since it, at the loop's measured rate of about 0.23 M tokens per point. The second follows bursts; the first only shortens the flat stretch.

### Finding 3 — the Bookkeeper wrote four goal headings `loop.py` cannot find, and the Orchestrator cut `GOALS.md` by hand (verified)

- The first pass turned five notes of the same minute into five goals. The head of `GOALS.md` says "if two goals fall in the same minute add `a`, `b`". Haiku added the letter to the id **and** to the time: `### [2026-10-12 01:01]a G-1012-0101a Timeline segments …`. `take_entry` in `loop.py` wants `### […] ` followed by a space, so `goal-taken G-1012-0101a` (and `b`, `c`, `d`) answered "0 entries in GOALS.md match", twice.
- The Orchestrator of run 1 then removed the four goals itself (01:02:21): a Python one-liner that kept everything before the first `]a` heading and wrote the file back. Nothing was lost; a goal added by the Bookkeeper between its read and its write would have been. In the same command it added its Agent Question by reading `LIVE-NOTES.md` whole, replacing a string and writing it back, and seven seconds earlier it had printed lines 10–22 of `LIVE-NOTES.md` (`sed -n 10,22p`), a file `LOOP.md` says it does not read. The inbox was empty by then, so it read no note.
- `loop.py idle` counts entries with a looser pattern (`^### \[`), so the Scheduler saw those goals as work while `goal-taken` could not remove them: the combination that stalls a loop if an Orchestrator does not improvise.
- The question was stamped `[2026-10-12 01:10]` at 01:02 (an invented time, in the future; `stamp_tasks` only covers `TASKS.md`).
- **Cost:** three extra Orchestrator calls (about 0.13 M tokens of context re-sent). The risk is the hand edit of two files Mike and the Bookkeeper write to.
- **Recommendation:** make `take_entry` accept a letter after the bracket (or have `loop.py` add goals, so the format is not Haiku's to get right), say in the head of `GOALS.md` "the letter goes on the id only", and give the Orchestrator a `loop.py ask "<question>"` so it never opens `LIVE-NOTES.md`.

### Finding 4 — a data repair ran on Mike's real data before anyone had evaluated it (verified in the app's log)

- Run 1's first task (medium, Sonnet `task-agent`, 01:02:26–01:04:07) made tracked time equal the sum of a task's timeline segments, with a repair on load in `Store::migrate`.
- Mike's `tauri dev` restarts on every saved Rust file. `logs/2026-10-12.log` shows the repair running at 01:03:23, 01:03:36 and 01:03:45, while the agent was still editing: `set the tracked time of "Loop 10" to its stretch sum on load (-3600 s)` (the mismatch he reported, so intended), and two tasks named "Break": **−616 s and −1799 s**. Each start logged the same three lines and wrote a copy first: `~/.local/share/com.mike.task-tracker/data.pre-merge-2026-10-12-01-03-23.json` (and `-36`, `-45`; all 27,256 bytes).
- The task evaluator ran afterwards (01:04–01:05) and named exactly this: time tracked before segments existed is not covered by any segment, and the repair removes it; "one risk Mike should decide on". It accepted because of the copy and the log line. What reached Mike is a pending-verification note ("check log for 'set the tracked time' lines (negative = time lost)"). The goal was closed.
- Whether the 40 minutes taken from the two breaks were wrong before or are wrong now is Mike's to judge; the copy holds the old values.
- **Recommendation:** a change that rewrites saved values on load is a decision before it is code: an Agent Question first, or the repair built behind a flag that is off until the evaluator and Mike have seen it. At the least the rule in `LOOP.md` "While Mike's app is running" should name it next to renames of saved fields.

### Finding 5 — the Quick agent's work on visual fixes came back within minutes, and Mike asked for a bigger agent

- "Recording and pause icons" (small) went to the `quick` agent (Haiku; 40 s, 8 calls, 0.14 M tokens), was accepted by the evaluator from reading the code and filed at 01:05. At 01:12 Mike wrote: "Can we have a bigger agent work on this issue because it keeps coming back. The Colors of the recording/pausing icons are still wrong, red for pause is showing". The Bookkeeper made it goal `G-1012-0112` and removed the pending note "Record and pause icon colours" (correct: it had become a goal).
- Nothing picked the goal up (Finding 7), and it is no longer in `GOALS.md`: the file was saved at 01:31, ten minutes after the loop, and `LIVE-NOTES.md` now holds a larger note of his ("Overhaul of the recording button and layout change"). Inferred: he replaced the goal himself.
- This is the fourth round on these two icons since loop 10 (run 1 and run 6 of loop 10, run 1 of loop 11, now the overhaul). Cause as in every review since loop 6: nobody looks at the app.
- **Recommendation:** a task written from a note that says a fix is "still wrong" goes to a `task-agent`, whatever its size, with the earlier outcome lines quoted; one line in `LOOP.md`.

### Finding 6 — work done that is in no task and was never evaluated (verified in run 2's transcript)

- Run 1's long-term evaluation produced three "small" low-priority tasks. Two of them each bundled several findings: a shared header component, a shared stats grid and a tidy-up of the calendar page in one; a `TimerButton` rewrite, a colour constant and a helper in the other.
- Run 2 gave both to a `quick` agent. It looked (26 s, 9 tool calls, 0.08 M tokens), edited nothing and handed both back with a file count and a split for each: 4 source files and 3. That is the per-task rule of `quick.md` applied as written (change 8 of `Loop-10.md`); the tasks were mis-sized by the Orchestrator, not refused wholesale.
- The Orchestrator then briefed a second `quick` agent with the two parts that fit (calendar page tidy-up; colour constant and helper in `tagColors.ts` / `timeline.ts`). It did them (1 m 10 s, 0.26 M tokens; svelte-check and vitest passed). The Orchestrator said "Filing the accepted backend task and the finished small cleanups now", filed only the backend task, and rewrote the remaining tasks so that they no longer mention the parts that were done.
- **Result:** three source files changed with no entry in `COMPLETED-TASKS.md`, no evaluator, no points. `eval-due` did list two of them among the changed files of the next evaluation.
- **Recommendation:** in `LOOP.md`: one evaluation finding is one task; after a hand-back, split the task in `TASKS.md` first and brief from the new entries, so that everything an agent does can be filed.

### Finding 7 — run 2 read `GOALS.md` once and ended with "0 goals open" while two were waiting

- Run 2 read `GOALS.md` at 01:10:23. The Bookkeeper added `G-1012-0111` at 01:11:10 (Mike: clicking a segment opens the task view, so it cannot also lock the segment; "I am open for suggestions") and `G-1012-0112` at 01:12:46. The Orchestrator never read the file again (`LOOP.md`: "Re-read it after every task") and ended at 01:21:54 with "0 goals open"; the status block of the same second says "Goals 2 open".
- `G-1012-0111` changes the design of the next task in the queue (planned-time editing: "Clicking a segment locks it in place"). That task was not started, so nothing was built against his correction; had the cap allowed a third run, it would have found the goal.
- Cost: none this time. The `RUN ENDED` line cannot be trusted for goals.

### Smaller observations

- **Dearest agent:** run 2's `task-agent` for the planned-time backend: 5 m 20 s, 25 API calls, 26 tool uses, 1.62 M tokens (28 % of the loop, about 7 points of the limit by the price weighting) for a 6-point task. `task-agent.md` asks it to stop "after about 15 tool rounds if the task is not nearly finished"; it went on and finished, tests green.
- **Run 2 wrote no pending-verification note** for 12 points of timeline work. Its rendering evaluator listed things "Mike should try by hand" and one risk (`timelineRules.ts` may drop zero-length planned blocks during a drag); the risk was written into the next task, the things to try reached nobody.
- **Evaluators without `git`:** both task evaluators of run 1 said which files they had *not* opened; run 2's backend evaluator accepted a big task after 3 calls and 38 s, "with a limited review", not having read the carve / move / swap logic. `LOOP.md` asks, for a big task, for "every reader/writer of what changed and loading an older `data.json`".
- **Mike's running app** restarted twelve times in the loop (three at 01:03, nine between 01:12 and 01:15:30, during the backend task) and logged 16 errors from `Timeline.svelte:465` within five seconds at 01:07:19–24, while the gradient task agent was editing that file. Nothing after 01:07 in `logs/errors.log`.
- **Bookkeeper:** 4 passes, 63–97 k tokens each, every one added a goal; 0.32 M tokens, **5.6 % of the loop**. From the console line "new line(s)" to the goal on disk: 20 s, 13 s, 9 s, 13 s (plus the 5 s of stillness before the line). Every pass still spends its first call on `BOOKKEEPER.md`. The first pass removed five notes with one `Edit` (by text, not one note at a time). The answer to the Agent Question travelled in 4 minutes: asked 01:02, answered and recorded 01:06, built from 01:10.
- **No `git` command, no denial, no `sleep`, `until`, `Monitor` or `SendMessage`** in any of the 21 transcripts. All 15 Agent calls passed `run_in_background: false` and no `name`. One `RUN ENDED` per run log. No `Read` of `PROJECT.md` without a range; briefings name sections by heading (two say "after about ~15 tool rounds", which is not a line number). No agent opened `Loop Overview/`. No Orchestrator called `next-run`.
- **Sub-agents edit `PROJECT.md` with `sed -i` and Python string replacement** (three task agents). It worked; `sed` with a pattern that no longer matches fails silently.
- **`usage.json`:** run 2's "before" (76) equals run 1's "after". After the loop the status line of this review session wrote 0 % at 01:42 and 3 % at 01:46: true figures of the new window, not stale ones.

---

## What Changed

Predictions of `Loop-10.md`, tested on loop 11 (the only loop since). The loop was short and its tasks large, so several changes were hardly exercised.

1. **No `git` for any process.** Expected no successful `git` and fewer than five denials. *Held:* no `git` command was attempted at all, so no denial either. The side effect to watch showed mildly: evaluators list what they did not read (above).
2. **An image stays while a Markdown file names it.** *Could not tell:* no image was pasted or named in this loop. No image file was created anywhere in the repository after 2026-10-11 12:06, `Console-11.txt` has no `image …` or `deleted …` line, `images.py --dry-run` says "nothing to do". See Mike's note 2 under "User Concerns".
3. **A loop's usage reading is not replaced by an older one.** *Held as far as it shows:* "before" equals the previous "after". No interactive session wrote during the loop, so the protection itself was not exercised.
4. **Task times are real.** *Held:* headings carry 01:02:11, 01:10:19, 01:10:35, 01:17:28, 01:21:57, each the time of the next `loop.py` call; none is later than its "Completed" line; no `[now]` is left (the one hit in `TASKS.md` is the format line in its head). Not covered, as it turned out: the time on an Agent Question (Finding 3).
5. **Pending notes: one thing each; "it works" acted on.** First part *held:* `verify "Weekly/Calendar stacked pages and gradients"` was refused ("/"), and two notes followed in the next call. Four notes written, all with titles of 4–5 words. Second part *not exercised:* Mike wrote no praise and no confirming reply. No pending note was deleted that he had not answered (the one deletion had become a goal).
6. **The Bookkeeper deletes by text.** *Held:* 9 `Edit` calls, no `sed -i`, in four passes. The feared cost did not come: the first pass was 97 k tokens for 5 goals (loop 10: 225 k for 18).
7. **Notes for the reviewer.** Used.
8. **The Quick agent's limit is per task.** *Partly, on thin evidence:* one of three `quick` agents ended without an edit, but after 26 s and 9 tool calls, with a per-task file count, and it was right (Finding 6). The one small task that was filed was done by Haiku; none by Sonnet (loop 10: 12 of 27). The other direction showed once: that Haiku task was reported wrong by Mike within seven minutes (Finding 5).
9. **Confirmed notes cleared by hand.** Not a prediction; the four older notes are still in `PENDING-VERIFICATION.md`, one of them with loop 10's three-part title.

"Not changed — expect these again":

- A full inbox at the start, with big features: *recurred* (10 lines, 5 goals; 2 big and 4 medium tasks).
- Evaluation follow-ups about a quarter of the points, and runs of nothing else: *did not recur*: none was filed. Two evaluations (0.16 M tokens) queued 7 tasks worth 11 points, which the next loop will meet first.
- Cost per point near 1 %: *recurred* (1.00 %), though the prediction tied it to 1-point tasks and this loop's were 3.6 points each. Two loops with opposite task mixes cost the same per point.
- The loop waiting for notes, idle 20–30 %: *did not recur*; idle was 3 %, the loop ended on the cap.
- A `sleep` after `SendMessage`: none (no `SendMessage`). First pass of 200 k or more: no, 97 k.
- Agents trying `git`: none. A `verify` refused once and then split: *recurred* as predicted.

Against "what a good next loop looks like":

| Mark | Result |
| --- | --- |
| No `git` succeeds; under five denials | yes: none tried |
| `Console-11.txt` exists, ends "the loop ended"; goal within 20 s of a save; no "could not run" | yes; 14–25 s counting the 5 s of stillness; no such line |
| Bookkeeper (agent) ≤ 6 %, no idle pass, no `sed -i` | yes: 5.6 % |
| No two-thing pending title from this loop; no praise left; nothing deleted unconfirmed | yes (praise: not exercised) |
| No `[now]`, no future time in `COMPLETED-TASKS.md` | yes |
| "before" = previous "after" | yes |
| Every named image exists | nothing named |
| Cost per point ≤ 0.98 %, claimed = filed; per task ≤ 1.28 % | 1.00 %; equal (25 / 25); per task 3.57 %, not comparable |
| Small tasks by Sonnet < 5; no batch refused whole | yes: 0; none |
| Repeat fixes under 36 % | yes: 3 of 25 points continued earlier work; 1 point came back inside the loop |
| All Agent calls blocking, one `RUN ENDED`, no Orchestrator above 0.8 M tokens or 20 calls | no on the last: run 1's Orchestrator 0.94 M (19 calls) |

Not predicted by anyone:

- The loop ending on the cap after a third of its time, five points over it, 18 minutes before the limit reset (Finding 1).
- Goal headings that `loop.py` cannot match, and an Orchestrator editing `GOALS.md` and `LIVE-NOTES.md` directly (Finding 3).
- A repair changing Mike's saved data before its evaluation (Finding 4).
- Agent work outside any task (Finding 6), and an Orchestrator that does not re-read `GOALS.md` (Finding 7).

A correction to `Loop-10.md`: it expected the stale-figure problem to matter for `next-run`. What mattered in loop 11 was not a stale figure but a fresh one read too late: the cap is only consulted between runs.

---

## User Concerns

Mike started this session with `/loop-analysis` and, while the data was being read, wrote: "Review my Notes.txt and delete the file afterwards". `Notes.txt` (saved 01:19, during the loop) held two notes. The file was deleted after they were copied here.

1. **"in loop 11 I noticed the 5h use was way off, should we revisit how we extrapolate the rate of token use?"** Answered by Findings 1 and 2. Rebuilt from the transcripts, the block showed 65 % for the first five minutes while about 7 points were used, then jumped; afterwards it was within 2 points. Separately the loop ran 5 points past "stops at 85 %", because the cap is only checked before a run starts. Yes, the extrapolation is worth revisiting: reading more often, or counting the loop's own tokens since the last reading, and a start rule that leaves room for a run. Open: which of the two he saw, or whether he compared the block with another display of his plan's usage (not examined).
2. **"did something happen to pasting images, it looks like pasting no longer works (are images deleted due to being unreferenced before they get a chance to be added to the Markdown?)"** Nothing in loop 11's data shows the loop touching an image: `images.py` logs every move and every deletion to the console, and `Console-11.txt` has neither; no image file newer than 2026-10-11 12:06 exists in the repository outside the test screenshots; no Markdown file in `Project Overview/` holds an image link. His suspicion does not fit the code either: an image nothing links to is deleted only when its file is 10 minutes old (`UNLINKED_AGE`, by modification time), and a fresh paste is seconds old. So either WebStorm created no file (the paste failed before the loop's script could see anything), or the image was pasted outside a loop's hours, when nothing sweeps. Loop 10's change to `images.py` only added a way of counting an image as linked. One case the code would get wrong, not seen here: a file pasted with an old modification time (a copied file instead of a screenshot) would be deleted at the next 5-second sweep if its link is not yet saved, and the console would say `deleted …`. Open: what he saw (no link inserted, a link without a file, or an image that vanished), and in which file. At 01:41 he was typing a note in `LIVE-NOTES.md` that breaks off at "I also see nothing was added to pad the", possibly the next attempt.

3. **After reading the review:** "I will skip on making any changes to the loop, we have many tasks left". None of the recommendations under "Changes" was taken up; the app's tasks come first. The two open questions (what exactly he saw of the 5-hour figure, and of the image paste) were not answered, so both stay open for the next review.

From his notes during the loop, because it is about how the loop works: "Can we have a bigger agent work on this issue because it keeps coming back" (01:12, the record / pause icon colours; Finding 5).

Standing preferences that showed: he watches the 5-hour figure while a loop runs and expects it to be right minute by minute, and he expects the cap to be a cap. Unchanged from `Loop-10.md`: the safety of his data and notes comes first (Finding 4 belongs there), notes picked up within seconds, Bookkeeper around 5 % of a loop's tokens.

---

## Changes

**Nothing in the loop was changed in this session** (scripts, `LOOP.md`, agent files untouched). Two things were done in this folder: `Notes.txt` deleted at Mike's word, and `Loop-Analysis.md` given the new things to look for (a `Notes.txt` from Mike, the cap and the reset, goal headings `loop.py` cannot match and hand edits of the loop's files, work without a task, goals added mid-run, repairs in the app's log).

Recommended, for Mike to decide (in the order of what they would save):

1. **Cap and reset** (`loop.py next-run`, `run-loop.py`): no run when the figure plus the dearest run so far (12 % by default) passes the cap; wait for the window's reset when it falls inside the loop's remaining time; show the reset time. *Expected if done:* no loop ends above its cap; a loop that reaches the cap shortly before a reset carries on after it.
2. **The 5-hour figure in the status block** (`loop_status.py`, `run-loop.py`): a reading every 60–90 s during a run, or tokens counted from the loop's transcripts since the last reading. *Expected:* never more than 2–3 points from the next real reading, also in the first minutes of a run.
3. **Goal ids** (`loop.py take_entry`, the head of `GOALS.md`): accept or prevent the letter after the bracket; `loop.py ask` for Agent Questions. *Expected:* no "0 entries match" in an Orchestrator transcript, no direct write to `GOALS.md` or `LIVE-NOTES.md` by one.
4. **Repairs of saved data** are asked about before they are built (Finding 4), and Mike decides about the two "Break" tasks using the copy in the app's data folder.
5. **"Still wrong" goes to a `task-agent`** (his own request, Finding 5).
6. **One finding, one task; split before briefing; re-read `GOALS.md` before `RUN ENDED`** (Findings 6 and 7), and the three changed files of run 2's second Quick agent (`calendar/+page.svelte`, `tagColors.ts`, `timeline.ts`) get an evaluation.
7. Carried from `Loop-10.md`: commit before a loop; a long-term evaluation that may find nothing to do; a visual fix is not closed on a code-reading verdict alone.

### Not changed — expect these again in the next loop

- A run started close under the cap and the loop ending above it; no use of the reset. With the window fresh after 01:40 the next loop starts near 0–10 %, so this will show only late in a long loop.
- The status block flat for the first five minutes of the loop and after every wait, then a jump.
- A first run that meets 7 queued low-priority evaluation tasks (11 points), the planned-time editing task (big) with Mike's correction `G-1012-0111` beside it, and his new notes (recording-button overhaul, page buttons at the top, calendar position, the popup that returns after being closed). The editing task as written contradicts `G-1012-0111`; watch whether the Orchestrator rewrites it before starting it.
- Several goals in one minute getting `]a` headings and `goal-taken` failing, followed by a hand edit.
- Small visual fixes done by Haiku and reported again by Mike.
- The app restarting on his data during every Rust task; any new repair on load runs there first.
- Cost near 1 % of the limit per point.
- Evaluators accepting big tasks after a short look and saying so.

### What a good next loop looks like, in figures

- The loop never ends more than 2 points above its cap; if it reaches the cap, the console says how long until the reset.
- Cost per point at or below 1.00 % by title size, claimed and filed points equal.
- No "0 entries in GOALS.md match" and no direct write to `GOALS.md` or `LIVE-NOTES.md` in an Orchestrator transcript; no read of `LIVE-NOTES.md` by one.
- Every agent that edited a source file is covered by a filed task and an evaluation; no `quick` agent briefed with work that is not in `TASKS.md`.
- The goal count in each `RUN ENDED` line equals the status block's.
- No `set the tracked time … (-N s)` or other repair line in the app's log that Mike was not asked about first.
- Nothing filed in the loop reported wrong again inside it.
- Still true: no `git`, no `sleep` / `Monitor`, all Agent calls blocking, one `RUN ENDED` per log; Bookkeeper at or under 6 % with no idle pass and no `sed -i`; no `[now]` or future time in `COMPLETED-TASKS.md`; "before" equal to the previous "after"; no Orchestrator above 0.8 M tokens.
- If an image is pasted: a console line `image … -> Images/…` within about 10 s of the save, and the file in `Images/`.
