# Loop 13 — review

Written 2026-10-12 (about 05:06–05:45) by Claude (interactive session with Mike, started with `/loop-analysis`, model Opus 5.5). Loop 13 ran 2026-10-12 03:03:25 – 05:05:22 (EEST): 2 h, stop at 85 % of the 5-hour limit, **agent** Bookkeeper. It ended on its time budget ("STOP - time budget reached after 8 run(s)"); Mike did not stop it. No loop was running when the data was read (`pgrep` checked). Mike's `tauri dev` was running during the loop and he was testing in it.

Sources: `.claude/loop-state.json` (`{"loop": 13, "started": 1791763405, "hours": 2.0, "max_usage": 85.0, "runs": 8, "bookkeeper": "agent"}`), `.claude/usage.json` (read by the loop at 05:05:22: 31 %, `resets_at` 07:40, week 3 %), `Console-13.txt` (ends with "the loop ended"), `Token Usage/2026-10-12.md` lines 181–365, the eight `logs/loop/1012-0303-run-*.log`, the seven `logs/loop/bookkeeper-agent-03*.log` / `04*.log`, the eight Orchestrator transcripts (`f62a63c0…`, `19c6fcff…`, `a7eacdfe…`, `be0418fe…`, `0662996d…`, `193dec22…`, `b9a27eb7…`, `4f59e782…`) with their 47 sub-agent transcripts, the seven Bookkeeper transcripts, `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `LIVE-NOTES.md`, `PENDING-VERIFICATION.md`, the app's logs `logs/2026-10-12.log` and `logs/errors.log`, the app's data folder. There was no `Notes.txt` in this folder.

**This is the first loop on the Max 5x plan and the first with the five changes of `Loop-12.md`** (no Haiku for task work; the files set up; task evaluation against Mike's note with UI specs and screenshots; long-term evaluation on Opus; Opus for big and timeline tasks). The 5-hour percentage is a new series: do not set it against loops 6–12.

Words used below: a *run* is one Orchestrator process; *points* are task sizes (small 1, medium 3, big 6); the *cap* is the 5-hour percentage from which no new run starts; a *pass* is one Bookkeeper process; *points of the limit* are percentage points of the 5-hour limit; *weighted cost* is tokens at list price (input 1, 5-minute cache write 1.25, 1-hour cache write 2, cache read 0.1, output 5; Opus 5/3 of Sonnet, Haiku 1/3), computed from the token tables (sub-agents' output is the tables' estimate) — a reconstruction, not a measurement.

---

## Analysis

### Summary

Eight runs, 30 tasks and 54 points in 2 h 02 min, the 5-hour limit from 2 % to 31 %. Every one of Mike's notes that asked for work was built and filed inside the loop (14 tasks, 28 points); the other 26 points were follow-ups of the loop's own evaluations. The evaluators did what they were changed to do: 5 of 21 evaluations said "fix needed" and each named a real defect. Four things went against the loop: 15½ minutes lost in two shell waits, a queue of evaluation follow-ups that grew from 14 to 41 points, three tasks filed after "fix needed" or with no evaluation of the last change, and a spec misworded by the Orchestrator that the evaluator then confirmed.

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–8) | 03:03:25–05:05:18 | 8 | 834 | 27.69 M | 2 % → 31 % |
| Empty runs | – | 0 | – | – | – |
| Waiting for work | – | – | – | – | – |
| Bookkeeper, 7 passes (Haiku, agent kind) | 03:03–04:59 | – | 37 | 0.47 M | inside the runs' figures |
| **Loop 13** | 2 h 01 min 57 s of 2 h | 8 | 871 | 28.16 M | +29 % (week 0 % → 3 %) |

- **Points: 54 by title size, 65 claimed** (run 1 claimed 18 and filed 12; run 3 claimed 8 and filed 6; run 8 claimed 6 and filed 3; the other five lines were right). 18 small tasks, 12 medium, no big. 1.8 points per task.
- **0.54 % of the 5-hour limit per point** on Max 5x (new series). Per task 0.97 %.
- **Tokens per point 521 k** (loop 12: 409 k); cache write 38 k per point (33 k), output 7.7 k (7.5 k).
- **Weighted cost per point: 199 k units, 2.16 times loop 12's 92 k** (same method applied to both loops). `Loop-12.md` set "under about twice" as the mark: just over it.
- **One point of the limit on Max 5x bought 371 k weighted units; on Pro (loop 12) 76 k: a ratio of 4.9.** That fits "5x", so the list-price weighting (Opus at 5/3 of Sonnet) is close to how the limit counts. In Pro terms loop 13 would have been about 142 % of a window.
- **0.44 points per minute** of the loop's 122 minutes (loop 12: 0.72, loop 11: 1.20).
- **Idle: 15 min 27 s of 121 min 57 s (12.7 %)**, all inside runs 1 and 4 (Finding 1). Gaps between runs: 4–6 s each. The loop never waited for work.
- UI tests: the whole suite ran 9 times (three of them by one `quick` agent in run 1), about 8½ minutes; evaluators ran single specs 17 times (7–23 s each). Green at the end (run 8, 05:03:44, 58 s).
- **Cap:** never near (highest start 29 %, end 31 %). The window resets at 07:40, so it began about 02:40, after loop 12; the week's figure also started again at 0 % (the plan change; inferred).
- **Mike's own sessions during the loop:** none made an API call. The loop 12 review session's last write was 03:03:06, 19 s before the start; it is the 2 % the loop started at.
- "before" of every run equals the previous "after" (2 → 7 → 11 → 17 → 19 → 23 → 27 → 29 → 31). `.claude/usage.json` agrees with the last "after".

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Orchestrator's share | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 03:03–03:31 | 27 m 43 s | 6 | 12 (18 claimed) | +5 % (2 → 7) | 5.30 M | 0.75 M (14 %) | the four bug goals of `Loop-12.md`, month calendar, the 2 failing UI tests; a shell wait of 10 min and a process alive 3 m 39 s after its work; said "0 goals open" with 2 in the file; long-term evaluation (4 tasks queued) |
| 2 | 03:31–03:43 | 12 m 38 s | 4 | 8 | +4 % (7 → 11) | 2.86 M | 0.72 M (25 %) | two replies to pending notes fixed in 2 and 5 minutes; one small timeline task filed with no evaluation; never saw the 4 goals added at 03:35; one `verify` refused and repeated; long-term evaluation (2 tasks) |
| 3 | 03:43–04:03 | 19 m 04 s | 4 | 6 (8 claimed) | +6 % (11 → 17) | 6.54 M | 1.36 M (21 %) | three evaluations of one timeline batch, two "fix needed"; "4 entries match"; one `git diff` denied; `GOALS.md` written by hand three times; two premature `RUN ENDED` lines; a visual task filed "not seen rendered"; long-term evaluation (5 tasks) |
| 4 | 04:03–04:19 | 16 m 43 s | 2 | 6 | +2 % (17 → 19) | 2.28 M | 0.61 M (27 %) | only evaluation follow-ups; a shell wait of 5 m 52 s; filed after "fix needed" without a second evaluation |
| 5 | 04:19–04:35 | 15 m 50 s | 6 | 10 | +4 % (19 → 23) | 4.14 M | 1.03 M (25 %) | only evaluation follow-ups; long-term evaluation (6 tasks) |
| 6 | 04:35–04:50 | 14 m 35 s | 6 | 6 | +4 % (23 → 27) | 2.68 M | 0.96 M (36 %) | only evaluation follow-ups; nine agents, eight of them Opus, for six small tasks; filed after "fix needed" without a second evaluation; long-term evaluation (4 tasks) |
| 7 | 04:50–04:59 | 9 m 19 s | 1 | 3 | +2 % (27 → 29) | 2.56 M | 0.59 M (23 %) | Mike's overlap-error note, 34 s after it became a goal; the evaluator found the real cause in his data; no UI suite at the end although `src/` changed |
| 8 | 04:59–05:05 | 5 m 25 s | 1 | 3 (6 claimed) | +2 % (29 → 31) | 1.32 M | 0.64 M (49 %) | Mike's overtime note, filed 4 minutes after he wrote it; long-term evaluation (1 task); started at 1:56 of 2 h |
| **1–8** | | 121 m 17 s | **30** | **54** | **29 %** | 27.69 M | 6.67 M (24 %) | |

Orchestrator API calls: 17, 17, 28, 15, 20, 22, 15, 17. Context at the end: 62 k, 57 k, 68 k, 50 k, 73 k, 61 k, 50 k, 45 k.

Agents: **47 Agent calls (6, 8, 7, 4, 7, 9, 3, 3), all with `run_in_background: false`, no `name`, no `model`.** 14 `big-task-agent` (Opus), 16 `deep-evaluator` (Opus), 6 `longterm-evaluator` (Opus), 4 `quick` (Sonnet), 2 `task-agent` (Sonnet), 5 `task-evaluator` (Sonnet). 36 of 47 ran on Opus. Eight `SendMessage` calls, each to send an agent a fix or the next batch. No Haiku row except the Bookkeeper's. No `quick` hand-back; the shortest `quick` (20 s, 5 tool calls) did its work.

Tasks by who did them: small — 9 by `quick`, 8 by `big-task-agent`, 1 by `task-agent`; medium — 11 by `big-task-agent`, 1 by `task-agent` (the popup, not timeline). Every timeline task went to `big-task-agent`, and every evaluated timeline task to `deep-evaluator`.

Where the 54 points came from:

| Source | Points |
| --- | ---: |
| The goals set up by `Loop-12.md` (four bug goals 10, month calendar 1, failing UI tests 1) | 12 |
| Mike's notes during the loop about earlier loops' work (phantom tracked time 3, nav buttons centred 1, tasks overlapping 3, overtime +15 m 3) | 10 |
| Mike's notes during the loop correcting work filed in this loop (title left / buttons centred 1, pill join 1, faint fill 1, overlap error on release 3) | 6 |
| Follow-ups of task evaluations (running plan vs backend 3, tests that can fail 1, fake backend sort 1) | 5 |
| Follow-ups of long-term evaluations: loop 13's own 16, queued by loops 11–12 5 | 21 |

Weighted cost by who (scaled to the loop's 29 points of the limit):

| Who | Points of the limit | Share |
| --- | ---: | ---: |
| `big-task-agent` (14) | 10.3 | 35.5 % |
| `deep-evaluator` (16) | 6.5 | 22.3 % |
| `longterm-evaluator` (6) | 5.9 | 20.2 % |
| Orchestrators (8) | 4.6 | 15.8 % |
| `quick` (4) | 0.8 | 2.6 % |
| `task-evaluator` (5) | 0.6 | 1.9 % |
| `task-agent` (2) | 0.3 | 1.1 % |
| Bookkeeper (7 passes) | 0.2 | 0.6 % |

Checking (three kinds of evaluator) was 44 % of the loop, building 39 %, managing 16 %. In loop 12 checking was 18 %. Opus agents were 78 % of the cost. By run: 5.3, 3.5, 6.1, 2.5, 4.3, 3.3, 2.6, 1.3 points (weighted), close to the measured 5, 4, 6, 2, 4, 4, 2, 2.

Dearest agents: "Timeline pill fixes" (`big-task-agent`, run 3: three tasks, 5 points, two send-backs; 45 API calls, 2.28 M tokens, 1.9 points of the limit); the long-term evaluations of runs 3, 1 and 5 (1.60 M, 1.28 M, 1.15 M tokens; 1.6, 1.3, 1.2 points); "Fix tracked-time overlap error" (run 7: 38 calls, 1.28 M, 1.3 points, one send-back).

### Finding 1 — 15½ minutes lost waiting for an agent that had been resumed with `SendMessage` (verified in the transcripts of runs 1 and 4)

- **Run 1:** at 03:11:01 the Orchestrator sent the `quick` agent its third task (the failing UI tests) with `SendMessage`, as `LOOP.md` describes. Instead of ending its turn it ran `while pgrep -f "scripts/test.py ui" >/dev/null; do sleep 10; done` (03:11:07). The pattern matches the shell that runs it, so it never ended: the Bash call hit its 10-minute limit at 03:21:08 and was moved to the background, where it lived until 03:31:08. The agent had finished at 03:15:12. Lost: 5 m 56 s blocked, then 3 m 39 s in which the process stayed alive after `RUN ENDED` (03:27:30) and the Scheduler could not start run 2. The run log has two `RUN ENDED` lines for that reason. Without it run 1 was 18 minutes.
- **Run 4:** after sending a fix at 04:11:17 it ran three waits: a `for` loop reading the file, `until grep -q "Math.max" …` (20 s, fine), then `until pgrep -f "cargo|vitest|svelte-check" …; while pgrep -f … ; do sleep 5; done` under `timeout 400`. Same mistake; it ran to the timeout at 04:18:28. The agent had finished at 04:12:36. Lost: 5 m 52 s.
- **The other six `SendMessage` calls:** run 5 and run 8 ended their turn with one line and were woken by the report 19 s and 15 s later — the cheap, correct way. Run 3 ended its turn too, but wrote a full `RUN ENDED` line each time (two premature ones in the log) and, believing the run was over, wrote a goal `G-1012-0400` into `GOALS.md` for "the next run" (stamped 04:00 at 03:51), updated it by hand at 03:56 and cut it out again at 03:59. Run 6 slept 45 s and run 7 polled the file with `until grep` for 40 s; both then went on without the agent's report.
- **Cause:** `LOOP.md` says what not to do ("Never use Monitor, `sleep` or a shell loop") and that the report "arrives by itself as a message", but not what to do in the turn after `SendMessage`. Six of eight Orchestrators improvised.
- **Cost:** 12.7 % of the loop's wall clock; no tokens to speak of.
- **Recommendation:** one sentence in `LOOP.md`: "After `SendMessage`, write one line (not `RUN ENDED`) and end your turn; the agent's report wakes you. `pgrep -f` matches its own shell." Optionally deny `pgrep` to the Orchestrator.

### Finding 2 — the long-term evaluation makes work faster than the loop does it (verified from `TASKS.md` / `COMPLETED-TASKS.md` stamps)

- Six long-term evaluations (runs 1, 2, 3, 5, 6, 8; every run that filed 6 points) queued **22 tasks worth 48 points**: 4 tasks / 8 points, 2 / 4, 5 / 13, 6 / 10, 4 / 10, 1 / 3. The loop filed 16 points of them, plus 5 points queued by loops 11–12.
- **The queue grew from 6 tasks / 14 points before the loop to 15 tasks / 41 points after it**, all "low priority", 13 of them medium.
- **Runs 4, 5 and 6 did nothing else**: 22 points of work for 10 of the loop's 29 points of the limit and 47 minutes. With the six evaluations themselves (5.9 points) and the three task-evaluation follow-ups, **evaluation follow-ups were 26 of 54 points (48 %)** (loop 12: 29 %) and the long-term machinery took about half the loop's limit.
- Were they worth it? Mixed. Real defects found by reading: `Outcome.updated` holding two copies of a task (run 3's evaluation, fixed in run 4), the TS preview not carrying the planned part on move and swap, Rust and TS disagreeing on a drop onto a break's planned part, a spurious `day-changed`. The rest are helpers, renames, comment wraps and `PROJECT.md` lines. One finding per task was mostly kept (Opus); none was handed back or re-split.
- **Side effect on Mike's own request:** his two notes of 03:07 ("Only if out of tasks, make an overview search of the entire ui design …" and the complexity review) became goals `G-1012-0307` / `0307a`, and run 2 blocked them: "TASKS.md still holds ~10 low-priority evaluation tasks. Decide whether to start it now." With this evaluator the loop is never out of tasks, so they will not start until he says so.
- **Recommendation (for Mike):** pick one — the long-term evaluation once per loop at the end, or at 12–18 points instead of 6; only findings that are probable bugs become tasks and the rest one Suggestion line each; or a cap of two follow-up tasks per evaluation. And say whether "out of tasks" counts the low-priority evaluation queue.

### Finding 3 — the point-by-point evaluation works; three tasks were filed around it (verified in the evaluators' reports)

- **21 evaluations, 5 "fix needed", 16 "accept"** (loop 12: 1 of 8 found anything). Every report has the "note, point by point" part with file and line; none says the code was not read.
- What "fix needed" caught: (run 3) the overlap Mike reported did not come from undo, as the agent had concluded, but from dragging the running block's start earlier — found in the app's log; then a second gap in that fix (a block wholly inside the dragged range); (run 4) a join that did not keep the later planned end; (run 6) two wrong statements in new documentation and a missing sort; (run 7) the overlap error still occurring on Mike's data because his `data.json` holds stamps with sub-millisecond digits — found by reading his real data. Run 7's is the best case for the change: no test and no screenshot could show it, and the first fix would have been reported again.
- Run 1's deep evaluator marked three points "cannot tell" (should a locked block have handles at all; a planned segment's start; whether "unplanned time" meant saved planned segments too). They became two pending notes for Mike instead of silent assumptions.
- **Filed around the evaluation:**
  - Run 4, "timelineRules.ts: move and swap carry the planned part" (medium): "fix needed" at 04:11, fix sent back, filed at 04:18 after the Orchestrator's own `test.py fast`; no second evaluation, and the agent's report was not waited for.
  - Run 6, "Fake backend: sort stretches …" and "route the 3 planned commands" (2 small): "fix needed" at 04:46, filed 54 s later after a `sleep 45` and a `grep`.
  - Run 2, "Timeline duePlanEnd: tests that can fail" (small, timeline tests, `big-task-agent`): never given to an evaluator ("The UI suite passed, so the follow-up task is filed without a separate evaluation").
  - Run 3, "centre only the Show calendar / Show days buttons" (small, visual): the `task-evaluator` was started while the `big-task-agent` was editing and was told not to run UI tests; filed "accepted (not seen rendered)". `LOOP.md` asks for that evaluator to run alone with the view's spec.
  - Run 8: the UI test the evaluator asked for was added after the evaluation (the whole suite then passed).
- **UI evaluations:** 16 of the 21 evaluators ran `test.py ui <spec files>` (the other five checked backend or test-only changes, or were told not to); 13 opened screenshots (1–4 each). No "Execution context was destroyed", no `ENOENT`: no agent was saving while a UI evaluation ran (the one time it would have happened, run 3, the evaluator skipped the UI instead).

### Finding 4 — what Mike reported wrong inside the loop, and where each slipped through (verified against his notes)

Six points were corrections of work filed earlier in this loop (loop 12: 2 of 28, plus 4 points of adjustments):

- **"There is no 'fainted fill color' as the specifications"** (03:35, about run 1's planned-time task, filed 03:25). His note for that task said only "unplanned time is not visible at all". Run 1's Orchestrator added "drawn on the strip as specified: outline only, no fill". The original request (`G-1012-0101`, loop 11) says "outlined in the filler colour **with a muted fill**". The agent built no fill, the deep evaluator confirmed "no fill" (the task text was all it had), a UI test asserts it. This is the failure `Loop-12.md` listed under "Not changed": the Orchestrator words the task, and the evaluator can only hold the work against the note.
- **"the tracked / planned time is not connecting into 1 pill"** (03:35, same task). Not in any note; the evaluator opened two screenshots and did not see it. His words: "very subtle".
- **"I meant to keep the title … left aligned, only center the buttons"** (03:35, about run 2's task filed 03:32). His reply had been "They need to be centered at the top"; the agent centred the whole row; the evaluator looked at four screenshots and accepted; the Orchestrator did write a pending note asking him to check. Second attempt filed 03:51, not seen rendered.
- **"Editing the tracked time after locking a task looks right, the moment I let go I get error"** (04:49, about run 1's lock task, filed 03:25, evaluator: "done"). The e2e fake backend skips the overlap check and its data has whole milliseconds, so no spec could fail. Fixed in run 7 (see Finding 3). The app's error log has three `rangeEdge` exceptions (`timelineDrag.svelte.ts:98`) at 03:27–03:28 while he was dragging tracked edges of "test", and one in `taskSpans` at 03:08 (a frontend saved mid-task); not traced further.
- **Of the four bug goals `Loop-12.md` set up:** the pulsing icon (`0256`) and the strip extending past now (`0259`) were not reported again; lock / resize (`0257`) came back once (the release error); planned time visible (`0258`) came back twice (fill, join).
- **Turnaround** from his note reaching `GOALS.md` to the fix filed: 2 min and 5 min (the two replies of 03:30), 16 min and 24 min (the four notes of 03:35, which waited 8½ minutes for run 2 to end), 10 min (04:49), 4 min (04:58).
- **Not known yet:** what he finds after the loop. Twelve notes wait in `PENDING-VERIFICATION.md`, nine of them written in this loop.

### Finding 5 — a Bookkeeper pass cut the end off one of Mike's notes in `GOALS.md` (verified in the pass's transcript)

- Goal `G-1012-0307a` was written at 03:07:30 with his whole note: "… evaluate if the complexity can be simplified without causing issues or better if issues can be fixed by a rework (make sure functionality is not lost)".
- The pass of 03:30:56 looked at the end of the file with `tail -5 GOALS.md | cat -A | cut -c1-200`, saw the last line cut at 200 characters ("… without causing issues or be") and used that as the `old_string` of an `Edit` that appends two goals. The edit matched the start of the line, so the rest of his sentence ("tter if issues can be fixed by a rework (make sure functionality is not lost)") ended up glued behind the last new goal, `G-1012-0330a`, and left the file when run 2 took that goal 19 s later.
- **Now:** `GOALS.md` ends "… without causing issues or be". The goal is blocked, so nothing was built from the short version. The three later passes appended the same way, each time matching the already-cut line.
- **Recommendation:** restore the sentence (one line; Mike or this session); and in `BOOKKEEPER.md` or better in a script: goals are appended with `loop.py` (or `cat >>`), never by replacing the last line.

### Finding 6 — `goal-taken` and hand edits of `GOALS.md`, third loop (verified)

- Run 3: `goal-taken G-1012-0335` → "4 entries in GOALS.md match" (the Bookkeeper had made `0335`, `0335a`, `0335b`, `0335c` of one batch). Worked round with a trailing space (`goal-taken "G-1012-0335 "`). Run 2 took `0330a` before `0330` and so never met it. Run 1's six goals had ids of different minutes, as set up, and all went first time.
- Run 3 wrote `GOALS.md` directly three times (Finding 1), once with a time nine minutes ahead. No Orchestrator wrote to `LIVE-NOTES.md`; run 5 `grep`ped it and `PENDING-VERIFICATION.md` once for three goal ids. No Agent Question was asked in the loop.
- **Recommendation (unchanged from `Loop-11.md` and `Loop-12.md`):** `take_entry` in `loop.py` matches the id as a whole word; a `loop.py goal "<title>" "<text>"` for the rare goal an Orchestrator has to add.

### Smaller observations

- **"Touches the timeline" is read widely.** Test files, `e2e/fake-backend.ts` and Rust helpers went to `big-task-agent` + `deep-evaluator`: run 6 used eight Opus agents for six small tasks (4 points of the limit for 6 points of work; 0.67 % per point against run 5's 0.40 %). The rule as written covers them (`timelineRules.ts`, `timeline.rs`); whether cleanups with unchanged behaviour need Opus twice is Mike's call.
- **`big-task-agent` and the 15 tool rounds:** 14 agents with 6–45 API calls; four had more than 25 (26, 27, 38, 45), the two largest including one and two send-backs. None stopped to report "what is left". No agent reached loop 12's 2.46 M tokens for one medium task; 2.28 M bought three tasks and two corrections.
- **Goal counts in `RUN ENDED`:** run 1 said 0 (2 in the file since 03:07; it never re-read `GOALS.md` and left them unblocked), run 2 said 2 (6 in the file since 03:35), run 6 said 2 (3 since 04:49:54, thirty seconds before it ended). No run picked up a goal added while it was running; the next run did, 4–6 s after the previous ended.
- **Short runs at the end:** runs 7 and 8 filed one medium task each and stopped (run 7: "stopped after about 10 minutes of the 30-minute budget", eleven low-priority tasks not started). It suited the loop: Mike's next note was picked up within a minute each time.
- **Run 7 ran no UI suite** although `timelineDrag.svelte.ts` changed; run 8's suite covered it. Run 1's suite was run by the `quick` agent (three times in four minutes), not at the end; nothing under `src/` changed after it.
- **Pending notes:** nine written with `loop.py verify`, titles of 4–8 words. One call refused (run 2, a title with a comma) and repeated correctly. "Timeline overlap fix and faint fill" (03:59) holds three things to try in one note, against "one call per thing to check". Mike's reply "correct" under "Popup auto-hides while tracking" was acted on by the Bookkeeper at 03:31 (note removed, no goal): the first "it works" seen in these reviews.
- **Repairs:** none ran on Mike's data. The two fixes that leave old data wrong say so in pending notes ("Existing test task shows phantom hour"; "Repair today's Loop 11 Analysis/Loop 13 overlap by hand"). No `data.pre-merge-*` copy from the loop's hours. The app log shows 36 "resumed tracking … after restart" lines in the two hours: one restart per saved Rust file, as before.
- **Bookkeeper:** 7 passes, 0.47 M tokens, 1.7 % of the loop's tokens (0.6 % by weighted cost), 4–20 s each. One changed nothing (03:03, woken by the start of the loop; the five old suggestions). No `sed -i`. Goals appeared 9–15 s after the console line. Apart from Finding 5 its goals were right, including the two "only if out of tasks" notes kept as two goals.
- **Images:** three pastes moved and still in `Images/`, each linked from `COMPLETED-TASKS.md` (`031824`, `031858`, `045250`). Two more (`033828`, `033906`, pasted 03:38–03:39) were deleted at 04:49:13 as unlinked; no agent quoted them and `WRITING-NOTES.md` holds a draft line without a picture ("I don't like how the planned but not tracked time looks, can you"), so Mike most likely removed them himself (inferred). Run 8's Orchestrator opened the screenshot of the overtime popup before wording the task.
- **`scripts/images.py`** has a creation and modification time of 03:44:21, inside run 3. No transcript of the loop wrote to it (searched all 62); a new inode points to an editor's safe write. Inferred: Mike or his IDE. Worth a word from him.
- **`git`:** one command, one denial (run 3, `git diff --stat`, to see whether an agent was still editing); the Orchestrator then called `ListAgents` four times in eight seconds. Five evaluator reports mention that they could not compare with the old code.
- **Briefings with line numbers:** 22 of 47, all source lines copied from evaluation tasks ("~733-735"); `PROJECT.md` sections were named by heading. No `Read` of `PROJECT.md` without a range. No agent opened `Loop Overview/`. No `Monitor`. No Orchestrator called `next-run`; runs 1–8 without a gap.
- **Agents edit with Python string replacement and `sed -i`** (18 `sed -i` in implementers' transcripts); it worked.
- **The status block's 5-hour estimate** was not replayed: the cap was 54 points away at its closest.

---

## What Changed

From the "Changes" of `Loop-12.md`, tested on loop 13 (the only loop since):

**1. No Haiku for task work (`quick` on Sonnet).**
- *Expected:* no small task reported wrong for a reason its text covered; `quick` rows near 25–30 % of weighted cost.
- *Observed:* every agent row is Sonnet or Opus. One `quick` task came back (the centred row), for a reason the note did not cover. The `quick` rows were **2.6 %** of the cost, not 25–30 %: only 9 of 18 small tasks went to `quick`, the timeline ones went to Opus.
- *Verdict:* **held** on quality; the cost prediction **did not hold**, because change 5 took the work away from `quick`.

**2. The files set up for loop 13.**
- *Expected:* the first run turns the goals into tasks and starts with the timeline bugs; no low-priority timeline refactor while a timeline bug is open; `goal-taken` first time for every goal.
- *Observed:* run 1 took all six goals in one command at 03:03:39, first time; handed out lock / resize first, then planned visibility and the strip's range, then the small ones. The low-priority tasks started in run 4, after the bugs. `G-1012-0258` ("unplanned time") was not asked about; it was read as planned-but-untracked time of the running task, the evaluator flagged the doubt, and a pending note asks Mike.
- *Verdict:* **held**.

**3. Task evaluation against Mike's note, with UI specs and screenshots.**
- *Expected:* a left-out or reversed part of a note is named before filing; evaluations take 1–3 minutes; no work in parallel with a UI evaluation.
- *Observed:* 5 of 21 "fix needed", all real (Finding 3); every report point by point; evaluations 32 s – 2 m 55 s (median about 1 m 30 s); no overlap with a UI run. Against it: three tasks filed after "fix needed" without a second look, one with no evaluation, one visual task not rendered; and the one reversed spec of the loop (no fill) was in the Orchestrator's task text, which the evaluator took as given (Finding 4).
- *Verdict:* **held** for what the evaluators do; **partly** for the loop, because the Orchestrator can still file round them and can still put its own reading between the note and the evaluator.

**4. Long-term evaluation on Opus.**
- *Expected:* fewer, better-founded follow-ups, sized correctly; about 1.7 times the cost.
- *Observed:* 3.7 tasks and 8 points per evaluation (loop 12: 2.5 tasks, 5.5 points): **more, not fewer**. Sizes held (none re-split). Share of the loop's cost 20 % (loop 12: 7 %); per evaluation 0.98 points of the limit in this loop's terms, about 4.9 Pro points against loop 12's 1.3.
- *Verdict:* better-founded and correctly sized **held**; "fewer" **did not hold**; the cost is about four times loop 12's per evaluation, not 1.7 (more files read per evaluation: 0.34–1.60 M tokens against 0.11–0.35 M).

**5. Opus for big tasks and everything on the timeline.**
- *Expected:* the three timeline bugs fixed in one attempt each and not reported again; no timeline agent above 30 API calls.
- *Observed:* one attempt each (23 and 25 calls). `0259` not reported again; `0257` and `0258` came back with three notes (Finding 4), none of them a misbuilt rule: one misworded spec, one visual detail, one data-precision case. Two agents above 30 calls (45, 38), both with send-backs. No timeline task went to `quick` or `task-agent`; one small timeline test task was not evaluated.
- *Verdict:* **partly**. The agent type was always right; "not reported again" did not hold for two of three.

**Budget.** *Expected:* roughly twice loop 12's cost per point by list price. *Observed:* 2.16 times. **Held.**

"Not changed — expect these again", tested:

- **The Orchestrator words the tasks; a note misread there reaches the agent wrong:** *recurred* once (the fill).
- **Behaviour no UI spec exercises stays unseen:** *recurred* (the release error; the fake backend skips the check). The evaluator's reading of real data is what caught it at the second attempt.
- **The 5-hour percentage moving about a fifth as far:** *held* (ratio 4.9); the loop ended on its time.
- **`goal-taken` "N entries match":** *recurred* once (run 3), trailing-space workaround; hand edits of `GOALS.md` *recurred* (three, for another reason).
- **An Orchestrator printing or rewriting `LIVE-NOTES.md`:** *did not recur* (no question was asked).
- **`RUN ENDED` overstating points and miscounting goals:** *recurred* (65 against 54; three wrong goal counts).
- **Visual work reported wrong within half an hour:** *recurred*: 6 points in four notes (3–84 minutes after filing).
- **Any timeline task costing twice its points; an Orchestrator above 0.8 M tokens with more than six agents:** the first cannot be compared across the plan change; the second *recurred* (runs 3, 5, 6: 1.36 M, 1.03 M, 0.96 M with 7, 7 and 9 agents).
- **Evaluation follow-ups at a quarter to a third of the points:** *worse*: 48 %.
- **A wrap-up that still evaluates and files:** not exercised (no Ctrl-C).
- **Images pasted between loops waiting:** not exercised.
- **The status block behind for the first minutes:** not replayed.

Against "what a good next loop looks like" in `Loop-12.md`:

| Mark | Result |
| --- | --- |
| Nothing filed in the loop reported wrong or incomplete; the four bug goals not reported again | no: four notes, 6 points; two of the four bug goals came back |
| No Haiku row but the Bookkeeper's; timeline and big tasks by `big-task-agent`, checked by `deep-evaluator`; every visual task's evaluator ran a spec and opened a screenshot | first two yes (one small timeline task unevaluated); third no for two tasks (run 3's header, run 8's popup: spec run, no screenshot) |
| Weighted cost per point under about twice loop 12's; claimed = filed | 2.16 times; 65 claimed, 54 filed |
| No agent above 1.5 M tokens for a medium task; no Orchestrator above 0.8 M or 20 calls | agents yes (2.28 M was a batch of three); Orchestrators no (three above 0.8 M, two above 20 calls) |
| No "entries match" refusal, no write to `GOALS.md` / `LIVE-NOTES.md` from an Orchestrator's shell, no read of `LIVE-NOTES.md` | no: one refusal, three writes to `GOALS.md`, one `grep` of `LIVE-NOTES.md` |
| No task left blocked on a filed task | yes (0 blocked tasks) |
| UI tests green at the end; loop 12's two failures fixed in the first run | yes, yes |
| Evaluation follow-ups under 29 % | no: 48 % |
| Ctrl-C | not exercised |
| No `git`, no `Monitor`, no wait longer than a resumed agent's work, all Agent calls blocking, one `RUN ENDED` per log | no `Monitor`, 47 of 47 blocking; one `git` denial; two waits of 10 and 7 minutes; runs 1 and 3 have two and three `RUN ENDED` lines |
| Bookkeeper ≤ 6 %, no `sed -i` | 1.7 %, none; but one note cut short (Finding 5) |
| "before" = previous "after" | yes |
| No repair line Mike was not asked about | yes: none |
| A note becomes a goal within 20 s | yes: 9–15 s |

Open predictions of older files: **`Loop-10.md` change 5, second part ("it works" acted on): held** — the Bookkeeper removed "Popup auto-hides while tracking" on Mike's "correct" (03:31:53).

Not predicted by anyone:

- The improvised waits after `SendMessage` (Finding 1): loop 12 had two `SendMessage` calls and no trouble; with evaluators that send work back there were eight.
- The queue of follow-ups tripling, and Mike's "only if out of tasks" goals being starved by it (Finding 2).
- An evaluator reading Mike's `data.json` and the app's log to find a cause (run 3, run 7).
- A Bookkeeper edit shortening a note (Finding 5).
- Checking costing more than building.

---

## User Concerns

Mike started this session with `/loop-analysis`; there was no `Notes.txt`. After reading the summary he wrote:

1. **"what was the usage based on agent type, this is one important metric you didn't give me."** The table "Weighted cost by who" above was in the file but not in the summary he was given. He was shown it with tokens, model and cost per agent: Opus 22.7 of the 29 points (78 %), Sonnet 6.3, Haiku 0.2; a long-term evaluation about 1 point each; `quick`, `task-agent` and `task-evaluator` together 1.7 points. **For the next reviewer: give the per-agent-type table in the summary, not only in the file.**
2. **"looks like task-agent are very cheap, can we spawn more than 1 of them, say max of 4 sonnet agents if tasks allow so and the orchistrator makes that judgment call."** Done, change 5. A caution he was given: they looked cheap partly because only 11 of 47 agents were Sonnet task agents or evaluators; the saving is wall clock, not usage.
3. **"should we bump the Orchistrator model as well or not needed?"** Answered: not now. Of the Orchestrator's four kinds of mistake in loop 13, three were gaps in `LOOP.md` that changes 1 and 3 close (waiting, filing round the evaluator, premature `RUN ENDED`); only the misworded spec is a judgement a stronger model might have made better, and that one has its own untaken recommendation (4 below). On Opus the Orchestrator would go from 4.6 to about 7.7 points of the limit per 2-hour loop. Look again after loop 14.
4. **"implement all your points 1-4, 18 points needed for longterm, low-priority are still tasks."** Done, changes 1–4. "Low-priority are still tasks" answers the question of Finding 2: his "only if out of tasks" goals wait until the evaluation queue is empty.
5. **"Did I miss anything?"** He was told what the four points leave out: the Orchestrator adding a specification to a task (recommendation 4), the Bookkeeper's append (5), `goal-taken` matching the whole id (6), and that nothing yet makes the 41 queued points shrink except doing them.
6. **His answers to that list:** on the Orchestrator adding a specification to a task: "but this may also sometimes fix mistakes in my wording, let's leave it for now" (not changed; the Orchestrator may still say more than his note); the Bookkeeper's append: "fix it" (change 6); `goal-taken`: "fix it" (change 7); the 41 queued points coming before his UI design sweep: "no it's ok"; the wide reading of "touches the timeline": "if you have a better idea do it" (change 8, my wording, not his).

Open from earlier files:

1. **"I see we are failing to fix and are actually returning back again and again to the same issues"** (`Loop-12.md`, why he stopped loop 12). Loop 13's answer in figures: 6 of 54 points came back inside the loop, against a far stronger check; the four notes are a misworded spec, a visual detail, an ambiguous reply and a data-precision case, not misbuilt rules. He let this loop run its two hours. Whether it feels fixed is his to say after trying the twelve pending notes.
2. **"we can refine usage later if we overplayed the budget increase"** (`Loop-12.md`). Two hours cost 29 % of a 5-hour window and 3 % of the week. There is room; the question is rather where it goes (44 % checking, a fifth of the loop on long-term evaluations).
3. **"in loop 11 I noticed the 5h use was way off"** and **"did something happen to pasting images"** (`Loop-11.md`): nothing new; three pastes worked during the loop.

Standing preferences that showed: he wants the usage split by agent type in front of him; he decides quickly on a short numbered list; he tests while the loop runs and writes in small batches (six in two hours), and replies under pending notes ("correct", or what he saw); he says when a note is meant to wait ("Only if out of tasks").

---

## Changes

Eight changes were made in this session, all at Mike's word (no loop was running; `loop.py idle` says `GO` and `eval-due` "0 of 18" afterwards). `Loop-Analysis.md` was given the new things to look for: waits after `SendMessage`, tasks filed after "fix needed", the growth of the follow-up queue, a spec added by the Orchestrator, the Bookkeeper's append, the plan's ratio, parallel Sonnet agents.

### 1. What the Orchestrator does after `SendMessage`

- **Files:** `LOOP.md` (the Orchestrator's first bullet).
- **What is new:** after a `SendMessage` it writes one line (never the words `RUN ENDED`) and ends its turn; the report wakes it; it does not go on, file or evaluate before the report is in. The reason `pgrep -f` loops never end is stated.
- **Expected:** no Bash call over 60 s in an Orchestrator's transcript; idle under 3 % of the wall clock (loop 13: 12.7 %); one `RUN ENDED` per run log, with one short line before it per `SendMessage`.
- **To check:** every Orchestrator Bash call over 60 s; the time between each resumed agent's last transcript line and the Orchestrator's next action (loop 13: up to 5 m 56 s); the count of `RUN ENDED` lines per log; goals written into `GOALS.md` by an Orchestrator.
- **Known side effect:** if a resumed agent dies without a report, nothing wakes the run; the Scheduler kills it after 75 minutes. Not seen so far.

### 2. Long-term evaluation every 18 points; low-priority tasks are still tasks

- **Files:** `scripts/loop.py` (`EVAL_POINTS` 6 → 18), `LOOP.md` (the `longterm-evaluator` bullet; the Questions bullet: a goal written "only if out of tasks" stays blocked while `TASKS.md` holds any task, and the run that files the last task sets it back to open, because a loop with only blocked entries starts no run), `GOALS.md` (the status lines of `G-1012-0307` / `0307a` say so).
- **Expected:** two or three long-term evaluations in a 2-hour loop instead of six; their share of the cost near 8–10 % (loop 13: 20 %); follow-ups under a third of the filed points (48 %); the queue of 41 points shrinking. Each evaluation covers three times as many files, so one will cost more than loop 13's average of 1 point of the limit (run 3's, after 13 points, was 1.6).
- **To check:** number of evaluations, tasks and points queued by each, tokens of each (none above about 2.5 M); points with `Goal: evaluation` in `TASKS.md` before and after; whether `G-1012-0307` was opened by the run that emptied `TASKS.md`, and not before.
- **Known side effect:** with 41 points queued and nothing else to do, a loop will spend its first hour on low-priority cleanups before the UI design sweep starts. That is what he chose.

### 3. Nothing is filed without an "accept"

- **Files:** `LOOP.md` (a new bullet under "Evaluators").
- **What is new:** after "fix needed" or "incomplete" the fix goes to the agent that did the work, and the same evaluator is then sent the report with `SendMessage` for a new verdict; the Orchestrator's own test run is not a verdict; a task no evaluator saw is not filed; an "accept" that asks for an addition is filed once the addition is in and its suite has passed.
- **Expected:** 0 tasks filed after "fix needed" without a later "accept" (loop 13: 3), 0 filed unevaluated (1). A few more `SendMessage` calls and about a minute per "fix needed".
- **To check:** for each "fix needed", the next verdict on the same task and its time against the `loop.py done` call; evaluators resumed against fresh ones started; with change 1, each of these is one more turn ended on a line.

### 4. The cut sentence of `G-1012-0307a` restored

- **Files:** `GOALS.md` (the last line again ends "… or better if issues can be fixed by a rework (make sure functionality is not lost)").
- How the Bookkeeper appends is change 6.

### 5. Up to four Sonnet agents at once

- **Files:** `LOOP.md` (a new bullet after `task-agent`; the `big-task-agent` bullet now says "at most one `big-task-agent` at a time; Sonnet agents may work beside it on other files"), `.claude/agents/task-agent.md` (description).
- **What is new:** `quick`, `task-agent` and `task-evaluator` together may be four at once, as several Agent calls in one message, when no two edit the same file; the Orchestrator judges, names in each briefing the files it may edit and the files the others are editing, and does not parallelise a task whose files it cannot name. A UI evaluation and the UI suite still run alone.
- **Expected:** more points per minute on runs of independent small and medium tasks (loop 13's runs 5 and 6 did them one after another: 16 points in 30 minutes); no change in usage per point. Little effect while most tasks are timeline tasks, which stay with the one `big-task-agent`.
- **To check:** the largest number of agents at work at once per run (≤ 4 Sonnet, ≤ 1 `big-task-agent`); two agents reporting the same changed file; checks failing in another agent's files; an agent at work during a UI evaluation ("Execution context was destroyed", `ENOENT`); points per minute of the runs that used it.
- **Known side effects:** several Agent calls in one message return together, so the Orchestrator waits for the slowest; `bun run format` formats all of `src/`, including a file another agent is in the middle of; every agent's `svelte-check` and `cargo test` sees the others' half-done work; each saved Rust file still restarts Mike's app.

### 6. Goals are appended by a command, not by an edit of the last line

- **Files:** `scripts/loop.py` (new `goal-add <bug|observation|answer> "<title>"`, the note's lines on stdin: it takes this minute's id, with a letter when taken, writes heading, kind and `Status: open`, and appends), `BOOKKEEPER.md` (always this command for a new goal; a further note on an open goal goes under that goal's heading and status lines, both given whole), the head of `GOALS.md`, `LOOP.md` (Scripts: the Orchestrator's own rare goal uses it too, never a hand write).
- **Tried** on a copy of the files: a 300-character line arrives whole; two goals in one minute get `…0539` and `…0539a`; input without a `>` line is refused.
- **Expected:** no goal whose quote is shorter than the note the pass first read; no `Edit` of `GOALS.md` by a Bookkeeper pass except to add a line to an existing goal or to reopen one; no heading written by hand (loop 11's `]a` cannot recur); no write to `GOALS.md` from an Orchestrator's `cat >>` or Python.
- **To check:** each pass's tool calls on `GOALS.md` (a `goal-add` per new goal); each goal's quote against the note in the pass's first read; "nothing written" refusals and what the pass did next.
- **Known side effect:** the agent Bookkeeper is Haiku and may still use `Edit` out of habit; the script Bookkeeper was never affected.

### 7. `goal-taken` takes the goal whose id is exactly the one given

- **Files:** `scripts/loop.py` (`take_entry`: an exact match of the first word wins; only when there is none is the key tried as the start of a title).
- **Tried** on a copy: with `G-…0539` and `G-…0539a` both listed, `goal-taken G-…0539` removed the first only; a partial id still answers "2 entries match".
- **Expected:** no "N entries in GOALS.md match" for an id that exists (loops 12 and 13: three), no trailing-space or title-word workaround, no hand cut of `GOALS.md`.
- **To check:** every `goal-taken` result in the Orchestrators' transcripts.

### 8. "Timeline work" means a change to how the timeline behaves or looks

- **Files:** `LOOP.md` (the `big-task-agent` and Evaluators bullets), the descriptions in `.claude/agents/big-task-agent.md`, `deep-evaluator.md`, `task-evaluator.md`, `task-agent.md`.
- **What is new:** Opus twice (`big-task-agent`, `deep-evaluator`) for big tasks and for anything that changes the strip's behaviour or looks. Tests only, `e2e/` with the fake backend, `PROJECT.md`, comments and behaviour-unchanged refactoring go by size to `quick` / `task-agent`. The evaluator of a behaviour-unchanged refactoring of `timeline.rs`, `timelineRules.ts`, `timelineDrag.svelte.ts` or `Timeline.svelte` is still the `deep-evaluator`; tests-only, `e2e/` and documentation tasks go to the `task-evaluator`.
- **Why this cut:** in loop 13 the Opus implementers earned their cost on Mike's bugs, and the catches that mattered came from the deep evaluator; run 6's six small cleanups (fake backend, test helpers, comment wraps) took eight Opus agents and 4 points of the limit. Of loop 13's 19 tasks done by `big-task-agent`, about 9 (15 points) would now go to Sonnet agents, 5 of them still checked by the `deep-evaluator`.
- **Expected:** Opus near 60 % of the weighted cost (78 %); the 41 queued points, nearly all of this kind, done by Sonnet agents, several at once (change 5); no more "fix needed" verdicts per task than loop 13's 5 in 21.
- **To check:** who did and who checked each task with `Goal: evaluation`; a behaviour change of the timeline done by `quick` / `task-agent` (the mistake to look for); a "behaviour unchanged" refactoring that changed behaviour, and whether the deep evaluator caught it; anything Mike reports on the timeline after a loop of cleanups.
- **Known side effect:** the Orchestrator has to judge "behaviour unchanged" from the task text; loop 12's dearest and least reliable agents were Sonnet agents inside these files, on features, which stay with Opus.

**Not done, and why:** the Orchestrator stays Sonnet (User Concerns 3); the Orchestrator may still add a specification to a task (User Concerns 6: it sometimes repairs his wording).

Still recommended, for Mike to decide (numbers 1, 2, 3, 5, 6 and 7 are done above; 4 he declined for now):

1. **Say what to do after `SendMessage`** (Finding 1): one line in `LOOP.md`. *Expected if done:* no Bash call over 60 s in an Orchestrator's transcript; idle under 3 %; one `RUN ENDED` per log.
2. **Slow the long-term evaluation down** (Finding 2): once per loop or every 12–18 points; only probable bugs become tasks; and decide what "out of tasks" means for `G-1012-0307` / `0307a`. *Expected if done:* follow-ups under a third of the points, the queue not growing, the long-term evaluator under 10 % of the cost.
3. **"Fix needed" is not filed without a second verdict** (Finding 3): the fix goes back to the same evaluator with `SendMessage` (cheap: it has the context), and a task with no evaluation is not filed. *Expected:* 0 tasks filed after "fix needed" without an "accept".
4. **The task text may not add a specification the note does not hold** unless it names where it comes from (a `PROJECT.md` heading, an `ANSWERS.md` line, the original goal), and the evaluator is given that source (Finding 4). *Expected:* no report of the kind "not as the specification".
5. **Restore the cut sentence of `G-1012-0307a`; the Bookkeeper appends goals with a command, not by replacing the last line** (Finding 5).
6. **`goal-taken` matches the whole id; `loop.py goal` for an Orchestrator's own goal** (Finding 6; third review to ask).
7. **Narrow "touches the timeline"** to changes of behaviour, so that test, fake-backend and documentation cleanups go to `quick` + `task-evaluator`. *Expected:* Opus under about 60 % of the cost with the same catches.
8. **The fake backend runs the same overlap check as Rust** (it already shares `timelineRules.ts`), and one e2e fixture has stamps with sub-millisecond digits, so that a release error can fail a spec.
9. Carried, still open: `RUN ENDED` counted by `loop.py` instead of by the Orchestrator; re-read `GOALS.md` before `RUN ENDED`; the wrap-up rule rewritten to what works; commit before a loop.

### Not changed — expect these again in the next loop

- Runs made only of evaluation follow-ups until the 41 queued points are done; `G-1012-0307` / `0307a` blocked until then.
- A task text that says more than the note, confirmed by the evaluator (left as it is on purpose).
- A release or drag error that only real data shows.
- `RUN ENDED` lines overstating points by a fifth and miscounting goals; goals added mid-run picked up only by the next run.
- About 0.5 % of the 5-hour limit per point; a 2-hour loop ending on its time near 30 %.

### What a good next loop looks like, in figures

- Nothing filed in the loop reported wrong by Mike for a reason the note or the named spec covered; of this loop's nine pending notes, none answered with a bug that an evaluator had marked "done".
- Idle under 3 % of the wall clock; no Bash call over 60 s in an Orchestrator's transcript; one `RUN ENDED` per log.
- At least 0.6 points per minute (this loop: 0.44; without the waits and at loop 12's follow-up share it would have been about 0.6).
- Weighted cost per point at or under 199 k units (0.54 % of the limit per point); checking under 40 % of it, Opus near 60 %.
- Evaluation follow-ups queued in the loop under a third of the points filed; at most three long-term evaluations in two hours; `TASKS.md` holding fewer points at the end than at the start (41).
- No more than four Sonnet agents and one `big-task-agent` at once, no file edited by two agents at a time, no agent at work during a UI run.
- Every "fix needed" followed by an "accept" before `loop.py done`; no task filed without an evaluation; every visual task's evaluator ran a spec and opened a screenshot.
- Claimed and filed points equal; goal count in `RUN ENDED` equal to the file's.
- No "entries match" refusal for an id that exists; no write to `GOALS.md` from an Orchestrator's shell.
- No Orchestrator above 0.8 M tokens or 20 calls.
- Still true: no Haiku for task work, every timeline task by `big-task-agent` and `deep-evaluator`, all Agent calls blocking, no `Monitor`, no `git` beyond a denial, Bookkeeper under 6 %, "before" equal to the previous "after", no repair on Mike's data he was not asked about, the UI tests green at the end.
