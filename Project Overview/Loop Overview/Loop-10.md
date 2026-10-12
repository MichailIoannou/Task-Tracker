# Loop 10 — review

Written 2026-10-12 (about 00:30) by Claude (interactive session with Mike, started with `/loop-analysis`). Loop 10 ran 2026-10-11 21:39:22 – 22:39 (EEST), 1 h with a stop at 85 % of the 5-hour limit (the "Short" preset's figures), **agent** Bookkeeper. No loop was running when the data was read (`pgrep` checked).

Sources: `.claude/loop-state.json` (`{"loop": 10, "started": 1791743962, "hours": 1.0, "max_usage": 85.0, "runs": 8, "bookkeeper": "agent"}`), `.claude/usage.json`, `Token Usage/2026-10-11.md` (lines 1501–1673), `logs/loop/1011-2139-run-1…8.log`, the five `logs/loop/bookkeeper-agent-*.log`, the eight Orchestrator transcripts with all their sub-agent transcripts, the five Bookkeeper transcripts, `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `LIVE-NOTES.md`, `PENDING-VERIFICATION.md`, `WRITING-NOTES.md`, the app's own log `logs/2026-10-11.log`, file modification times, `.git/`, `scripts/run-loop.py`, `scripts/loop.py`, `scripts/statusline.py`.

**There is no `Console-10.txt`.** The code that saves the console was added to `run-loop.py` at 21:56:38, while loop 10 was already running with the older code. The Scheduler's log lines (START / STOP / waiting) are therefore rebuilt from file times and are marked "inferred" where it matters.

---

## Analysis

### Summary

The loop worked: the Bookkeeper started 6 seconds in, eight runs all filed work, 32 tasks and 42 points. It then ran out of work twice and spent its last 11.6 minutes waiting. It ended on its time budget (inferred: the state file has no `stopped` flag and the Bookkeeper table was written at 22:39:35, 13 s after the hour was up), at 53 % of the 5-hour limit.

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–8) | 21:40–22:27 | 8 | 370 | 8.78 M | 12 % → 53 % |
| Empty runs | – | 0 | – | – | – |
| Bookkeeper, 5 passes (Haiku, agent kind) | 21:39–22:19 | – | 35 | 0.53 M | inside the runs' figures |
| **Loop 10** | 1 h 00 min | 8 | 405 | 9.31 M | +41 % (week 61 % → 65 %) |

- **Points: 42 by title size, 42 claimed** by the `RUN ENDED` lines (first loop where the two agree, run by run). 27 small tasks, 5 medium, no big one.
- **0.98 % of the 5-hour limit per point** (loop 7: 0.72 %). Per *task* it was 1.28 % (loop 7: 1.48 %). The tasks were smaller: 1.31 points per task against 2.06, and the fixed cost of a task (briefing, agent start, evaluator) does not shrink with its size. Tokens per point were the same (222 k against 228 k), but more of them were the dear kinds: cache write 25.2 k per point against 20.3 k, output 5.0 k against 3.8 k.
- **0.70 points per minute** of the loop's hour (loop 7: 1.05); 0.97 per minute of run time (43 min 25 s of runs).
- **Idle: 15.5 of 60 minutes (26 %)**, all of it "no goal or task in the files": 45 s at the start (waiting for the first Bookkeeper pass), 3.1 min between runs 3 and 4 (22:04:48 → 22:07:55), 11.6 min after run 8 (22:27:44 → 22:39:22). Waits inside runs: about 1.75 min (Finding 5).
- **Mike's own sessions on the same plan during the loop:** 6 Opus calls 21:42–21:44 (WebStorm run-button question) and 15 Sonnet / Opus calls 21:47–21:57 (grey colour in the status block, the `/loop-analysis` skill), about 1.09 M tokens of context together. Both fall inside runs 1 and 2, whose "+10 %" and "+9 %" therefore include them. How much is theirs cannot be told from the percentage.

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Orchestrator's share | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 21:40–21:51 | 10 m 59 s | 9 | 13 | +10 % | 2.44 M | 0.77 M (31 %) | two `sleep` waits; a UI test failed and was fixed in the run; long-term evaluation; Mike's own sessions |
| 2 | 21:51–21:57 | 5 m 53 s | 7 | 9 | +9 % | 1.32 M | 0.62 M (47 %) | Quick agent handed all four tasks back; long-term evaluation; Mike's own session |
| 3 | 21:57–22:04 | 7 m 39 s | 5 | 5 | +8 % | 1.41 M | 0.55 M (39 %) | only evaluation follow-ups; Quick handed back; five Sonnet agents one after another; 1.6 % per point |
| 4 | 22:07–22:12 | 4 m 31 s | 2 | 4 | +5 % | 0.91 M | 0.51 M (57 %) | evaluator found a failing test, fixed by message; long-term evaluation |
| 5 | 22:12–22:15 | 2 m 45 s | 2 | 2 | +1 % | 0.34 M | 0.17 M (50 %) | only evaluation follow-ups |
| 6 | 22:15–22:19 | 3 m 21 s | 3 | 3 | +2 % | 0.56 M | 0.28 M (50 %) | two of three are second attempts at fixes of runs 1 and 2 |
| 7 | 22:19–22:22 | 2 m 57 s | 1 | 3 | +3 % | 0.57 M | 0.33 M (58 %) | second attempt at run 2's Weekly task; long-term evaluation |
| 8 | 22:22–22:27 | 5 m 20 s | 3 | 3 | +3 % | 1.24 M | 0.33 M (26 %) | only evaluation follow-ups; **`git stash` on the whole tree** (Finding 1); one Haiku agent used 0.65 M |
| **1–8** | | 43 m 25 s | **32** | **42** | **41 %** | 8.78 M | 3.55 M (40 %) | |

Spans (single runs' percentages mean little): runs 1–3, 27 points for 27 %; runs 4–8, 15 points for 14 %.

Orchestrator API calls per run: 17, 15, 15, 13, 6, 9, 10, 10. None above 20; run 1's 0.77 M tokens is the only one above the 0.6 M mark of `Loop-7.md`.

Where the 42 points came from:

| Source | Points |
| --- | ---: |
| Mike's notes, first-time requests (version label, Stats tab, animations, Android sizing, drag-out text setting, …) | 16 |
| Repeat fixes of things filed as done in loops 7–8 (popup tags 3, drag ball 3, dashed outline 1, pulsing dot 1, title line shift 1, Android circle button 1) | 10 |
| Repeat fixes of things filed as done earlier **in this loop** (record / pause hover 1, dashed outline 1, Weekly view 3) | 5 |
| Fine-tuning of a fix Mike called "much better" (ball expands from its centre) | 1 |
| Follow-ups of the loop's own long-term evaluations | 10 |

Repeat fixes: 15 of 42 points (36 %; loop 7: 9 of 68). Evaluation follow-ups: 10 of 42 (24 %; loop 7: 14 of 68).

### Finding 1 — an agent stashed the whole working tree while the app, another agent and the loop were using it (verified)

- **What:** in run 8 the `task-agent` "Tag colour helpers move" (agent id `aece77d262371ba1e…`, Sonnet) ran at 22:24:22:
  `sed -i … src/lib/timeline.test.ts; bunx vitest run src/lib/timeline.test.ts | tail -4; git stash -q; bunx vitest run src/lib/contrast.test.ts | grep -c "FAIL"; git stash pop -q`
  It wanted to know whether a failing contrast test also failed before its own change.
- **What that did:** the repository has one commit ("Initial commit", 2026-10-10 18:43) and 114 changed tracked files on top of it (4,595 lines added, 2,253 removed), a day and a half of the loop's work, plus `LIVE-NOTES.md`, `GOALS.md`, `TASKS.md`, `LOOP.md`, `scripts/loop.py` and the token-usage files. `git stash` reverted all of them to that commit for the length of one vitest run; `git stash pop` wrote them back at 22:24:34. Evidence: about 80 files under `src/`, `src-tauri/src/`, `e2e/`, `scripts/`, `.run/` and `Project Overview/` share the modification time 22:24:34.40; `.git/AUTO_MERGE`, `.git/index` and `.git/refs` were written at 22:24:34.42.
- **Who else was using the tree in those seconds:**
  - Mike's `tauri dev` (process seen by run 1's `pgrep`). The app's log has `resumed tracking "Loop 10" after restart` at 22:24:40, six seconds after the pop: every Rust source file had just been rewritten twice. Whether a build of the day-old code started in between is not known; only one restart is logged and `logs/errors.log` has nothing after 22:23:22, so probably not (inferred).
  - The `quick` agent "Settings store factory", which was running `scripts/test.py fast` from 22:24:21 to 22:24:49. Its vitest run read a tree that changed under it twice.
  - The Scheduler: `loop.py` is started as a fresh process for every `done`, `goal-taken`, `idle` and `next-run`, so for those seconds it was the day-old `loop.py`. No such call fell into the window (inferred from the transcripts' times).
- **Outcome this time:** nothing lost. `git stash list` is empty, no file holds conflict markers, the pop returned without error.
- **Why it matters:** `git stash pop` refuses to restore when a stashed file was written in the meantime. Mike saving a note, a Bookkeeper pass, an agent's edit or a `loop.py done` in those 5–10 seconds would have left the tree at "Initial commit" with everything in the stash, his app rebuilt on day-old code against today's `data.json`, and agents carrying on in a repository that had lost a day's work. Nothing in `task-agent.md`, `quick.md` or `LOOP.md` forbids it, and the `quick` agent of the same run also ran `git stash list`.
- **Cost:** none measurable. This is the one finding of the loop that could have destroyed work.
- **Recommendation:** (a) deny the tree-changing git commands (`stash`, `checkout`, `restore`, `reset`, `clean`, `switch`) for every loop process, in the settings `run-loop.py` already passes to each `claude -p` (`OFF_LIMITS`), and say so in one line in `task-agent.md` and `quick.md` ("to learn whether a test failed before your change, read the test, never change the tree with git"); (b) commit before each loop, by hand or from `run-loop.py`, so that a day's work is never only in the working tree.

### Finding 2 — the Quick agent refuses batches, so Sonnet does the small tasks (verified in three transcripts)

- In runs 2, 3 and 8 the `quick` agent (Haiku) was given a batch of two to four small tasks and handed it back after 7–10 seconds and two tool calls without an edit: "All four tasks exceed the small-task limit (more than 2 files)". It applied the rule of `quick.md` ("more than 2 files → hand back") to the batch as a whole, and counted test files, `PROJECT.md` and files it only guessed at ("and likely a shared style").
- The Orchestrator then gave the same tasks to `task-agent`s (Sonnet): run 2, three agents for six small tasks; run 3, five agents one after another for five small tasks (the rule "at most one at a time" made that serial: 4 m 23 s for 5 points); run 8, one.
- In runs 1, 4, 5 and 6 the same kind of batch was accepted (seven, one, two and three small tasks).
- Count: **12 of the 27 small tasks were done by Sonnet.** The hand-backs themselves were cheap (17–26 k tokens each).
- Cost: run 3 is the dearest of the loop per point (+8 % for 5 points). Per small task the token totals of the two models were close (Haiku 70–135 k, Sonnet 78–118 k); the difference is in what a Sonnet token costs of the limit.
- **Recommendation:** make the limit unambiguous in `quick.md`: per task, counting source files that must be edited, not tests or `PROJECT.md`; "if one task of a batch is too big, do the others and hand back that one".

### Finding 3 — the long-term evaluation feeds the loop a third of its work

- It ran four times (runs 1, 2, 4, 7; 0.28 M tokens) and each time wrote two to five low-priority tasks: ten in all, 10 points. Runs 3, 5 and 8 consisted of nothing else: **+12 of the loop's 41 points of the 5-hour limit** (29 %) went to refactors Mike did not ask for, plus the evaluations themselves.
- They are filed as "behaviour unchanged", "Not exercised in the UI". One of them was not unchanged: run 8's "Tag colour helpers" made untagged timeline blocks `bg-nord3 text-nord6` instead of `bg-primary` and asked Mike to check it in `PENDING-VERIFICATION.md`. Finding 1 happened inside the same task.
- The follow-ups also keep the queue from being empty only for minutes at a time: each evaluation's tasks start another run with its own start-up cost (0.17–0.33 M tokens for the Orchestrator alone in runs 5–8).
- Not a malfunction: `LOOP.md` says "findings → goals / tasks". It is a choice of how much of the plan goes to tidying, and Mike has not been shown the figure before. Loop 7: 14 of 68 points; `Loop-7.md` listed it under "Not changed".

### Finding 4 — fixes for things Mike can only judge by eye still come back

- 10 points of runs 1 and 2 were second or third attempts at fixes of loops 7 and 8 (table above). Within the loop three more came back: record / pause hover colour (run 1 → "don't change colors when hovering the task", run 6), the dashed outline (run 2 → "still cannot see the outline", run 6: its third attempt overall), the Weekly view (run 2, medium → "wasn't formatted properly", run 7, medium).
- After the loop, `WRITING-NOTES.md` (not yet submitted) already holds the next round: the record icon "needs to turn red when you hover over it", "the pause also needs to turn yellow when hovering" (third attempt), and a scrolling conflict in Weekly (third attempt).
- Two things went right and Mike said so: "Dragging tasks and the ball animations is now working much better" (22:07) and "the animation of the task expanding is perfect now" (22:15).
- Cause unchanged since loop 6: the task evaluator reads code and runs tests; nobody looks at the app. All of these were "accepted".

### Finding 5 — `sleep` after a message to an agent (one run)

- Run 1, 21:47:28: the UI tests failed on a test the Android task had made stale; the Orchestrator sent the fix to the `quick` agent with `SendMessage` and then ran `sleep 45; git diff …` and `sleep 60; python3 scripts/test.py ui`. The agent's report arrived at 21:48:31; the second command returned at 21:50:07. 105 s of sleeping, about 45 s of it after the agent was done.
- `LOOP.md` forbids it ("Never use Monitor, `sleep` or a shell loop to wait for anything"); `Loop-7.md` predicted exactly this spot ("a reply after `SendMessage` is still asynchronous … may wait in a forbidden way").
- Runs 4 and 8 handled the same situation correctly: run 4 went on with the tests, run 8 ended its turn and was woken by the report 45 s later (that is the extra line above `RUN ENDED` in `1011-2139-run-8.log`; there is one `RUN ENDED` per log).
- All 36 Agent calls of the loop passed `run_in_background: false` and returned when the agent was done (the result is a pointer; the report itself arrives as a message in the same instant). No `Monitor`, no shell loop, no process outliving its `RUN ENDED` (each run log's time equals its run's end).

### Finding 6 — a pasted image was deleted while the task quoting it was still open (verified)

- Mike's popup note carried `![img-1011-121947.png](Images/img-1011-121947.png)`. The Bookkeeper copied it into the goal with the link. Run 1's Orchestrator wrote the task with the quote reworded to "This is still wrong (img-1011-121947.png)", a bare file name, and removed the goal at 21:40:36. No Markdown file linked the image any more, and `scripts/images.py` deletes unlinked images after 10 minutes. The file is gone from `Images/`; `COMPLETED-TASKS.md` names a file that no longer exists.
- `Loop-9.md` listed this as a known side effect of change 4. The task agent may or may not have opened the image in its 51 seconds (not checked).
- **Recommendation:** either `LOOP.md` says "quote Mike's lines unchanged, image links included", or `images.py` treats a bare `img-….png` name in a Markdown file as a link.

### Smaller observations

- **`usage.json` can hold an old figure with a new time stamp.** It now reads `five_hour 31 %`, `read_at` 22:57:01, though the loop measured 53 % at 22:27. `scripts/statusline.py` writes the file each time an interactive session redraws its status line, with the limits that session last received and the current time. The session that wrote it made its last API call at 21:57, when the figure was 31 % (run 2's "after" value). Inferred from that match. In loop 10 it distorted nothing (each run's "before" equals the previous run's "after"), but an open, idle session can lower the figure `next-run` decides by.
- **Task times are still invented, now also in the future:** thirteen tasks are stamped `21:41:00`; the tasks written at 22:12 and 22:22 are stamped `22:30:00` and `22:40:00` and were completed at 22:14 and 22:26.
- **Pending-verification notes:** 7 added, all through `loop.py verify`. Two titles list several things ("Settings sliders/switches, untagged timeline block colour, timer button tint"; "Drag-out text icon and ball expansion"). Mike's note of 22:07 said "(update pending verifications)" about the drag ball; nothing removed or shortened the "Drag ball" note, and no rule tells the Bookkeeper to. The older "Popup after timer runs out" note, with Mike's reply "specifically expired tasks is correct", is still there: the Bookkeeper read the reply as "not a bug" and left the note instead of treating it as confirmed.
- **Bookkeeper's first pass** deleted notes from `LIVE-NOTES.md` and `PENDING-VERIFICATION.md` by line number (`sed -i -e '46,54d' -e '18,44d'`), three seconds after listing the lines. `BOOKKEEPER.md` asks for a re-read right before each edit; a line typed by Mike in those seconds would shift the numbers. Nothing was lost this time as far as the goals show (18 goals for 13 notes and 5 replies).
- **The praise line** "the animation of the task expanding is perfect now" stays under Observations and is re-read and reported by every later pass ("left in place"). It does not wake the Bookkeeper by itself.
- **Mike's running app** logged failed hot reloads at 22:23:07 and 22:23:22 (`settings.ts`, a missing `tagColorClass` export) while two agents of run 8 were editing the same modules, and six "after restart" lines within the loop's hour.
- **Run 1 started two `quick` agents at once** (four small tasks and three Android tasks, 0.45 M and 0.50 M tokens) instead of one reused agent. It worked, and it is what let the run reach 13 points in 11 minutes.
- **Dearest agent:** run 8's `quick` agent, 0.65 M tokens and 23 calls for one 1-point task plus the documentation task sent after it (7 % of the loop).
- No `Read` of `PROJECT.md` without a range anywhere; no agent opened `Loop Overview/` or `LIVE-NOTES.md`; no Orchestrator called `loop.py next-run`; no briefing with line numbers was looked for (task texts written from evaluation findings do carry them, "~135-170").

---

## What Changed

Predictions of `Loop-9.md`, all tested on loop 10 (the only loop since).

1. **Watcher bug fixed, errors stay visible.** Expected a Bookkeeper log within about 10 s of the start. *Held:* `bookkeeper-agent-213928.log`, 6 s after the start at 21:39:22. Every later batch of notes got a pass. Whether a "could not run" line was ever printed *could not be told* (no console saved).
2. **Wake-ups on added lines only, 5 s grace.** Expected no pass with nothing to do, and a goal within 15–20 s of a save. *Held* for the first: 5 passes, each added one to eighteen goals (loop 7: 3 of 17 had nothing to do). The pass of 22:15 put two notes about the outline into one goal. No half-typed note became a goal. The 15–20 s *could not be told*: neither the console nor Mike's save times exist for this loop.
3. **Two Bookkeepers; the agent one on fewer tools.** Expected for the agent: 50–90 k tokens per working pass, 6–8 % of the loop. *Held, slightly better:* four passes of 61–92 k, the first (18 goals) 225 k; 0.53 M in all, **5.7 % of the loop's tokens** (loop 7: 16 %). Still above Mike's 5 % target, as predicted. The fixed context is 8 k per call as measured beforehand. Tools: 27 Bash, 1 Read, 5 Edit, no failed call, no missing tool. Every pass spends its first call on `cat BOOKKEEPER.md`. The script Bookkeeper has still not run in a loop.
4. **Pasted images kept in `Images/`.** *Held* for the layout: no image outside `Images/`, `images.py --dry-run` says "nothing to do". *Did not hold* for "no image Mike still needed was deleted": Finding 6.
5. **Notes for the reviewer.** Used; the missing-Bookkeeper check passed.

"Not changed — expect these again":

- Large first pass and a first run full of repeat fixes: *recurred* (18 goals, 225 k tokens; 10 repeat points in runs 1–2).
- Invented task times: *recurred*, see above. Evaluation follow-ups about a fifth of the points: *recurred, higher* (24 %). Orchestrator's share around 40 %: *recurred* (40 %).
- Repeated status-block fragments in the console: *could not tell*.

From `Loop-7.md`, first real test of "Agent calls always block": *held* (36 of 36, no idle from it); its predicted side effect after `SendMessage` showed once (Finding 5).

Against "what a good next loop looks like":

| Mark | Result |
| --- | --- |
| First pass within 15 s, first run within 2 min | yes: 6 s, 45 s |
| No pass with nothing to do, no "could not run" | yes; second part not known |
| Bookkeeper (agent) under 8 % | yes: 5.7 % |
| Goal within 20 s of a save | not known |
| Idle under 5 % | no: 26 %, but for a new reason (below) |
| Cost per point ≤ 0.72 % | no: 0.98 % |
| Fewer than half of the replied pending notes' fixes reported again | so far yes: of popup tags, drag ball, dashed outline and pulsing dot only the outline came back; three notes await Mike |

Not predicted by anyone:

- **The loop ran out of work.** With the waits gone and the Bookkeeper quick, eight runs emptied the queue faster than Mike could test and write: 14.7 minutes with nothing to do, and runs 5–8 of one to three points each. The idle share is no longer a sign of a fault.
- An agent using `git stash` (Finding 1).
- The Quick agent refusing batches (Finding 2).
- The stale `usage.json` figure.

---

## User Concerns

Mike started this session with `/loop-analysis` (model Opus 5.5, effort medium), read the review, and answered it point by point (his numbers follow the findings; his 5 is Finding 6):

1. **Finding 1, `git stash`:** "deny git commands to all agents, I might add git rights to orchistrator later but I would need to manage the branches of the repo to assist with merging AI work with human validated states". Done, change 1: every `git` command, for every process of the loop, the Orchestrator included. Committing before a loop was not taken up; he sees it as part of a later branch scheme of his own.
2. **Finding 2, Quick agent hand-backs:** "I never knew the agent can return tasks if they turn out too complex, can you explain more simply what you are suggesting, what is the issue and what your solution solves". Explained in the session (the rule exists so that Haiku does not attempt work that is too big for it; in loop 10 it was applied to a whole batch at once, so twelve 1-point tasks went to the dearer model). After the explanation: "yes that sounds correct do the change". Done, change 8.
3. **Finding 3, evaluation follow-ups:** "This is ok, currently token use is light and I feel like the code needs refinement. To be honest long term goal would be a proper evaluation of health rather than assume the code is getting sicker with time just because we add features doesn't equal need for refactoring / simplifications... for now leave as is". Left as it is. The idea to keep: a long-term evaluation that measures the code's health and says "nothing to do" when that is the case, instead of always producing tasks.
4. **Finding 4, repeat fixes:** "But good news they did get fixed this loop, so is no action needed?" Answered: only the drag ball is confirmed by him. The outline and the Weekly view were fixed a second time and nobody has seen the result; the record / pause colours and the Weekly scrolling are already back in his `WRITING-NOTES.md`. No change to the loop was made for it. **Mike then corrected this:** "the ones you mentioned were fixed actually except the week is partially fixed, you could clear those pending and for the week I created a new observation/bug anyways". So the drag ball, the dashed outline and the record / pause hover colour are confirmed fixed by him, and the Weekly view in part (his new note about scrolling in Weekly and Calendar covers the rest). The notes he wrote after the loop about the record icon and the pause colour are new wishes (a solid circle, colours on hover and when clicked), not the old bug coming back; the review's "third attempts" under Finding 4 is wrong on that point. The confirmed pending notes were cleared by hand, change 9.
5. **Finding 6, the deleted image:** "img-...png name in markdown should be a link". Done both ways, change 2: the Orchestrator is told to keep the link, and a bare name now keeps the image.
6. **Smaller observations:** "the smaller observations sound very serious (except the last 4) can you address all of them", repeated while the work was under way ("address all the minor issues again except the last 4"). Done for the first five, changes 3 to 6: the stale usage figure, invented task times, pending-verification notes (several things in one note, "this works now" not acted on, a confirming reply left in place), the Bookkeeper deleting by line number, the praise line that stays in the inbox. Not addressed, as he said: the app's failed hot reloads, two Quick agents at once, the dearest agent, and the checks that found nothing.

Finding 5 (`sleep` after `SendMessage`): asked about it at the end, he said "I find that very minor to fix, honestly not worth addressing". Left as it is on purpose; a later review need not recommend it again unless the waits grow well beyond loop 10's 105 seconds.

For context only, from his other sessions during the loop (their transcripts, not this one): at 21:55 he asked to "simplify running a loop analysis", which produced the `/loop-analysis` skill and the saved console; at 21:47 for a more readable grey in the status block; at 21:42 for a way to run `loop.py submit-notes` from `WRITING-NOTES.md`.

Standing preferences that showed: safety of the working tree comes before convenience for agents ("deny git commands to all agents"); he is willing to spend tokens on refinement while usage is light, but wants evaluation to be evidence of a problem, not an assumption that code decays; things that could lose his notes or his data he calls serious even when nothing was lost. Unchanged from `Loop-9.md`: notes picked up within seconds, Bookkeeper under 5 % of a loop's tokens.

---

## Changes

Changed on 2026-10-12 (about 00:40–01:00) at Mike's request. None of it has been through a loop. No loop was running. What was tried is said per change; everything that writes his files was tried on a copy of `Project Overview/` in a temporary folder.

### 1. No `git` for any process of the loop (`scripts/run-loop.py` `OFF_LIMITS`, `LOOP.md`, `SCHEDULER.md`, the four files in `.claude/agents/`)

- The settings passed to every `claude -p` (Orchestrator, Bookkeeper, and through them every sub-agent) now deny `Bash(git:*)` and `Bash(git *)` next to the `Loop Overview/` rules. `LOOP.md` has a "No `git`" line; `quick.md` and `task-agent.md` say what to do instead when a test seems to have failed before the change (read the test, never set the tree back); the two evaluators no longer name `git diff` / `git status` / `git log` as allowed and work from the file list the Orchestrator gives them.
- Tried with three one-line Haiku calls using the same settings and permission mode: `git status --short | head -2` denied; `cd … && ls scripts | head -2 && git stash list` denied (a `git` inside a chain is caught); `python3 scripts/loop.py eval-due | head -1` ran.
- **Expected:** no `git` command succeeds in any transcript; no instant at which dozens of source files share one modification time.
- **To check:** search all transcripts for `git ` in Bash calls and for "has been denied"; count the denials and what the agent did next (a denial costs one call; an agent that tries three ways round it costs more). Whether an Orchestrator misses `git status` / `git diff --stat` (loop 10 used them four times, all read-only).
- **Side effects:** the evaluators lose `git diff`; with one commit in the repository it showed the whole day's changes anyway. A whole chained command is refused when one part is `git`, so the other parts do not run either. This does not protect the tree from other means (`cp`, `rm`); it removes the one command family that rewrites everything at once.

### 2. An image stays while a Markdown file names it (`scripts/images.py`, `LOOP.md`, `BOOKKEEPER.md`)

- `images.py`: a file in `Images/` whose name (`img-<MMDD>-<HHMMSS>.png`, the form the script itself gives) stands anywhere in a Markdown file under `Project Overview/` counts as linked, with or without the `![…](…)` around it. `LOOP.md` and `BOOKKEEPER.md` now say to copy Mike's lines unchanged, image links included.
- Tried on the copy: an old image named only as plain text is kept; an old image nothing names is still deleted; the real folder still says "nothing to do".
- **Expected:** every image named in `TASKS.md` / `COMPLETED-TASKS.md` exists in `Images/`; task quotes keep the `![…](Images/…)` form.
- **To check:** `grep -o 'img-[0-9-]*\.png'` over those two files against `ls Images/`.
- **Side effects:** this review names `img-1011-121947.png`, so should a file of that name ever exist again it would be kept. Images named in archived entries are kept for good (they already were when linked).

### 3. `usage.json`: a running loop's reading is not replaced by an older one (`scripts/run-loop.py` `read_usage`, `scripts/statusline.py`)

- The loop's own readings carry `"by": "loop"`. The status line of an interactive session leaves the file alone while it holds such a reading younger than 10 minutes (the loop reads every 5 minutes while it works, and again after every wait and every run).
- Tried: with a fresh loop reading of 53 % in the file, a status line carrying 31 % did not change it; without one it wrote as before.
- **Expected:** every run's "before" figure equals the previous run's "after"; no fall of the 5-hour figure inside a loop except at a window reset.
- **To check:** the `<!-- tot … -->` lines of consecutive runs; `usage.json` after the loop (a status line may write it once the last reading is 10 minutes old, which is harmless: the next loop reads afresh before anything else).
- **Side effect:** during a loop the status line of Mike's own session still *shows* its own figure; only the file is protected.

### 4. Task times are real (`scripts/loop.py` `stamp_tasks`, `LOOP.md`, the head of `TASKS.md`)

- The Orchestrator now writes `### [now] Title (size)`. `loop.py` replaces `[now]` with the time on its next call of `goal-taken`, `done` or `idle` (the Scheduler calls `idle` right after every run, which covers the evaluation tasks written last). A heading time later than the present is treated the same way.
- Tried on the copy: `[now]` and a time 23 hours ahead both became the current time; a past time was left alone.
- **Expected:** no two tasks of different minutes sharing a `:00` time; no task time later than its "Completed" time; no `[now]` left in `COMPLETED-TASKS.md`.
- **To check:** `grep -c '\[now\]' TASKS.md COMPLETED-TASKS.md` after a loop; heading times against "Completed" lines.
- **Side effects:** an Orchestrator that still invents a time in the past is not caught. The time is that of the next `loop.py` call, up to a few minutes after the task was written. `TASKS.md` is rewritten by `idle` between runs (only when a heading needs it).

### 5. Pending-verification notes: one thing each, and "it works" is acted on (`scripts/loop.py` `verify`, `LOOP.md`, `BOOKKEEPER.md`, the head of `PENDING-VERIFICATION.md`, `scripts/bookkeeper.py` `SYSTEM` / `apply`)

- `loop.py verify` refuses a title of more than 8 words or with `,` `;` `/`, writes nothing, and says to call it once per thing. `LOOP.md` says "one call per thing to check".
- Agent Bookkeeper: a reply under a pending note that only says it works or is correct confirms the note (deleted, no goal). A note in the inbox that asks for nothing and says something works now gets no goal; it is deleted together with the pending note about that fix, and never left in the inbox. A note that praises one thing and asks for another becomes a goal for the request, and the pending note of the praised fix still goes. Its one-line reply now lists the fixes Mike confirmed.
- Script Bookkeeper: its prompt has the same two rules and may now drop a note of praise from the inbox; it does not remove the matching pending note (it is only shown the file that changed). `BOOKKEEPER.md` states the difference.
- Tried on the copy: loop 10's three-part title refused, a 7-word title written; the script Bookkeeper's `apply` removed the praise line and reported "notes that ask for nothing removed: 1". **The agent Bookkeeper's new rules have not been run**; they are instructions to Haiku.
- **Expected:** no pending note with two things in its title; after a note like "X works now" the pending note about X is gone within one pass; no line left under Observations that every pass reports as "left in place".
- **To check:** titles in `PENDING-VERIFICATION.md`; `verify` refusals in the Orchestrators' transcripts and whether two notes followed or none (a refused call must not end in no note at all); the Bookkeeper logs for "confirmed"; **any pending note deleted that Mike had not confirmed** (the judgment "this praise is about that note" is Haiku's), and any note of his deleted as praise that asked for something.
- **Side effects:** Mike's confirmations now exist only in the Bookkeeper's log line. More pending notes than before (one per thing). The two notes loop 10 left behind ("Popup after timer runs out" with its reply, "Drag ball") are untouched: old lines wake no pass; Mike can delete them.

### 6. The Bookkeeper deletes by text, not by line number (`BOOKKEEPER.md`)

- New rule: remove notes with `Edit` and the exact text, one note at a time, never `sed -i '<lines>d'`. `Edit` fails when the text is no longer there, where a line number silently removes whatever stands on that line.
- **Not tried** (an instruction).
- **Expected:** no `sed -i` on `LIVE-NOTES.md` or `PENDING-VERIFICATION.md` in a Bookkeeper transcript.
- **To check:** the Bash calls of each pass. The first pass of a full inbox will need more calls (loop 10: 11 calls, 225 k tokens for 18 goals): watch its cost and the Bookkeeper's share (5.7 %).

### 7. Notes for the reviewer (`Loop-Analysis.md`)

- Five items added to the "worth looking for every time" list (tree-changing git commands, Quick-agent hand-backs, image names without a file, the stale usage figure, runs made only of evaluation follow-ups), and a note that `git` is denied from loop 11 on.

### 8. The Quick agent's limit is per task (`.claude/agents/quick.md`, one sentence in `LOOP.md`)

- `quick.md` now says: several tasks may come in one message; judge each by itself and never refuse a batch as a whole; a task is not small when it needs edits in more than 2 **source** files (tests, `PROJECT.md` and files only read do not count; count after looking, not by guessing) or changes the shape of a saved field or a shared event; hand back that task and still do the others. `LOOP.md` says the same in its `quick` paragraph.
- **Not tried** (an instruction to Haiku).
- **Expected:** no `quick` agent that ends within 15 seconds without an edit; small tasks done by a `task-agent` under 5 (loop 10: 12 of 27); cost per point below loop 10's 0.98 % for a like mix of task sizes.
- **To check:** `quick` agents' durations and tool counts in the run tables; which model filed each small task; and the other direction: small tasks Haiku now accepts and gets wrong (evaluator verdicts "fix needed" on Quick-agent work), or a Quick agent that grows expensive on a task it should have handed back (loop 10's dearest: 0.65 M tokens).
- **Side effect:** Haiku will take on tasks with more files in all than before (two source files plus their tests and docs).

### 9. Confirmed pending notes cleared by hand (`PENDING-VERIFICATION.md`, `LIVE-NOTES.md`)

- At Mike's word, removed from `PENDING-VERIFICATION.md`: "Popup after timer runs out" (his reply had confirmed it), "Drag ball", "Dashed outline on picked card", "Weekly view layout rendering". "Drag-out text icon and ball expansion" was cut down to "Drag-out text setting", since only the ball was confirmed. Removed from `LIVE-NOTES.md`: the line "the animation of the task expanding is perfect now". Four notes remain: Popup tag flow, Pulsing dot glitch, Drag-out text setting, and the three-part settings / colour / tint note of run 8.
- Not a change to the loop; listed so that the next review does not count these as handled by the Bookkeeper.

Still recommended, not done:

1. Commit before a loop; Mike plans a branch scheme of his own.
2. A long-term evaluation that judges health and may find nothing to do (his idea, point 3 above).
3. Carried from loops 6, 7 and 9: a fix for something only visible in the app is not closed on a code-reading verdict alone.

### Not changed — expect these again in the next loop

- A full inbox at the start: Mike's notes of after the loop are already in `LIVE-NOTES.md` (planned versus tracked time on the timeline, which he wants as high priority; tag-colour gradients; record / pause icon colours; pages instead of nested scrolling in Weekly and Calendar). Several are big features, so expect big tasks and a different cost per point than loop 10's mix of 1-point tasks.
- Evaluation follow-ups at about a quarter of the points, and runs that hold nothing else (kept on purpose).
- A cost per point near 1 % as long as the work is mostly 1-point tasks.
- The loop waiting for notes once the queue is empty; idle of 20–30 % in a 1-hour loop with Mike testing alone.
- A `sleep` now and then after a `SendMessage` (Mike: not worth addressing). The first pass of a full inbox at 200 k tokens or more.
- New with these changes: agents trying `git` and being denied; `verify` calls refused once before they are split.

### What a good next loop looks like, in figures

- No `git` command succeeds; fewer than five denials in the loop, none followed by a way round.
- `Console-11.txt` exists and ends with "the loop ended"; from it: a goal within 20 s of each of Mike's saves, no "could not run" line.
- Bookkeeper (agent) at or under 6 % of the loop's tokens, no pass with nothing to do, no `sed -i` on the inbox; or, with the script Bookkeeper, under 1 %.
- No pending note with two things in its title; no praise line left in the inbox; no pending note deleted that Mike had not confirmed.
- No `[now]` and no future time in `COMPLETED-TASKS.md`.
- Every run's "before" usage figure equal to the previous run's "after".
- Every image named in `TASKS.md` or `COMPLETED-TASKS.md` exists in `Images/`.
- Cost per point at or below 0.98 % by title size, with claimed and filed points equal again; per task at or below 1.28 %.
- Small tasks done by Sonnet: fewer than 5; no Quick agent refusing a whole batch.
- Repeat fixes under 36 % of the points.
- All Agent calls with `run_in_background: false`, one `RUN ENDED` per run log, no Orchestrator above 0.8 M tokens or 20 API calls.
