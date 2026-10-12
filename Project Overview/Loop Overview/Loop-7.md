# Loop 7 — review

Written 2026-10-11 by Claude (interactive session with Mike), right after the loop. Loop 7 ran 2026-10-11 11:05:28 – 12:10:30, preset 1 h with a stop at 85 % of the 5-hour limit. No loop was running when the data was read (`pgrep` checked).

Sources: `Token Usage/2026-10-11.md` (section "Loop 7"), `logs/loop/1011-1105-run-*.log`, `logs/loop/bookkeeper-11*.log` / `-12*.log`, the eight Orchestrator transcripts and their 48 sub-agent transcripts under `~/.claude/projects/-home-mike-Programming-Web-Task-Tracker/`, `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `PENDING-VERIFICATION.md`, `LIVE-NOTES.md`, `ANSWERS.md`, `scripts/run-loop.py`, `scripts/loop_status.py`. The Scheduler's console lines were not available except the closing summary Mike pasted:

```
LOOP 7 ENDED · 8 run(s) · 1:05 elapsed · 5h 59% · 7d 58%
  Tasks   64 total · 59 done · 0 blocked
  Goals   1 open · 0 blocked
  Inbox   0 bugs · 0 observations · 0 agent questions · 5 suggestions
  Verify  1 fixes pending verification
```

---

## Analysis

### Summary

The loop ended on its time budget, not on the usage cap, with work left (1 open goal, 5 low-priority tasks). All eight runs filed work; there was no empty run. It used 49 points of the 5-hour limit (10 % → 59 %) in 65 minutes.

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–8) | 11:06–12:10 | 8 | 500 | 13.07 M | 10 % → 59 % |
| Empty runs | – | 0 | – | – | – |
| Bookkeeper, 17 passes (Haiku) | 11:05–12:09 | – | 90 | 2.42 M | inside the runs' figures |
| **Loop 7** | 1 h 05 min | 8 | 590 | 15.49 M | +49 % (week +5 %) |

Cache reads are 13.85 M of the 15.49 M tokens.

### The runs (baseline for the next loop)

Points are counted from the size in each filed task's title in `COMPLETED-TASKS.md` (small 1, medium 3, big 6), which is also what `loop.py done` counts. The Orchestrators' own `RUN ENDED` lines claim more in three runs (run 1: 14, run 6: 7, run 7: 13), 75 in total.

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Orchestrator's share | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 11:06–11:14 | 7 m 38 s | 8 | 10 | +6 % | 3.01 M | 0.59 M | one Haiku agent used 1.72 M |
| 2 | 11:14–11:20 | 6 m 36 s | 4 | 10 | +7 % | 1.34 M | 0.59 M | |
| 3 | 11:20–11:24 | 4 m 01 s | 2 | 7 | +5 % | 0.82 M | 0.40 M | |
| 4 | 11:25–11:29 | 4 m 13 s | 3 | 7 | +5 % | 0.92 M | 0.34 M | 1 UI test failed, became a task |
| 5 | 11:29–11:37 | 7 m 55 s | 4 | 8 | +4 % | 0.94 M | 0.57 M | ~3 min improvised wait |
| 6 | 11:37–11:44 | 6 m 59 s | 3 | 5 | +5 % | 1.05 M | 0.57 M | |
| 7 | 11:44–12:03 | 19 m 02 s | 6 | 12 | +10 % | 3.80 M | 2.56 M | work done at 11:54; 9 min 17 s late exit |
| 8 | 12:03–12:10 | 6 m 59 s | 3 | 9 | +7 % | 1.19 M | 0.54 M | all three tasks were repeat fixes |
| **1–8** | | 63 m | **33** | **68** | **49 %** | 13.07 M | 6.16 M (47 %) | |

Ratios, with loop 6's in brackets:

- **0.72 % of the 5-hour limit per point** by title size; 0.65 % by the run logs' claimed 75 points (loop 6: 0.63 %, taken from the run logs' claims, so 0.65 % is the like-for-like figure). Cost per point did not improve.
- **1.05 points per minute** of wall clock, 68 / 65 (loop 6: 0.87); about 1.3 once the idle minutes are taken out (loop 6: 1.5).
- **Idle: about 12.5 of 65 minutes, 19 %** (loop 6: about 40 of 96, 42 %).
- 5-hour % per minute while working: 0.75 (loop 6: 0.55). The loop is denser, not cheaper.

Where the 68 points came from: Mike's bugs and observations 27; the three suggestions he answered "yes" (wheel 3, undo/redo 9, analytics 6) 18; follow-ups from the loop's own evaluations 14; repeat fixes of things already filed as done 9.

### Finding 1 — the idle waits come from one missing parameter

- Verified across all 48 Agent calls of the loop: the 37 calls that passed `run_in_background: false` returned the agent's report directly. The 11 calls that left the parameter out all returned "Async agent launched successfully". Leaving it out means background in this Claude Code version. (Loop 6's review said its calls were all "without `run_in_background`" and blamed the version; loop 7 shows the parameter decides.)
- Which runs: run 3 (1 call, no harm: the next call blocked long enough), run 5 (2 calls), run 7 (all 8 calls). Runs 1, 2, 4, 6 and 8 always passed `false` and had no wait at all.
- Run 5: the Orchestrator improvised a shell loop watching the agents' output files (`stat` every ~40 s until six unchanged readings). Agents finished at 11:31:24, the loop returned at 11:34:34: about 3 minutes idle.
- Run 7: the Orchestrator loaded the `Monitor` tool and started 13 watchers (`while pgrep -f "<agent id>" …`, `sleep 240; echo tick`). The reports arrived by themselves as notifications each time; no watcher ever helped. The `pgrep -f` ones could not end: the pattern matches the watcher's own shell, so all five ran to their 5- or 10-minute expiry.
- Cost in run 7: `RUN ENDED` was written at 11:54:09, but the process stayed alive for the watchers until 12:03:26, and was woken six more times to repeat the line. 49 Orchestrator API calls against 10–16 in the other runs, 2.56 M Orchestrator tokens against 0.34–0.59 M, the loop's most expensive run (+10 % for 12 points, 0.83 % per point; the other seven: 39 % for 56 points, 0.70 %).
- Those 9 minutes mattered: Mike filed bugs at 11:55 and 12:00 that waited until 12:03, and the loop then had time for only one more run.
- Also verified in run 7: the Orchestrator ended its turn about ten times while agents ran ("Waiting for …") and nothing was killed; each report re-invoked it. The sentence in `LOOP.md` and in the run prompt, "ending a turn ends the run and kills every agent", is not true in this version. It is what pushes the Orchestrator to invent a wait.
- **Recommendation:** in `LOOP.md` and the prompt in `run-loop.py`, replace "start agents in the foreground" by "pass `run_in_background: false` on every Agent call", and add "never use Monitor, sleep or a shell loop to wait; a report arrives by itself". Expected: idle near 0, no run like run 7.

### Finding 2 — four fixes filed as done did not work in the app

- Pulsing dot glitch: Mike's note 11:32 → fixed by the Haiku quick agent in 25 s and accepted (run 6) → Mike 11:55 "still glitching" → run 8 changed it again, "cause not reproduced".
- Travelling circle drawn over the timeline: note 11:39 → run 7 raised a z-index "without finding the cause" → note 12:00 → run 8 moved it to the browser's top layer.
- Same-named tasks merging: goal of 11:05 → filed in run 1 → note 12:00 "not merged in the task list" → run 8.
- Progress bar shifting the title line: note 11:42 → filed in run 7 → Mike's note in `LIVE-NOTES.md` at 12:11, after the loop: "still bumps the entire title line".
- All of run 8 (9 points, 7 % of the limit) was the second attempt at the first three. Every one had been accepted by a task evaluator, which reads code and runs the fast tests but never sees the app. This is loop 6's "no visual review", now with a measured cost.
- The loop did flag its doubt: `PENDING-VERIFICATION.md` holds notes for all of these. But Mike was testing live and found them himself first.

### Finding 3 — the closing summary undercounts pending verification

- `PENDING-VERIFICATION.md` holds 6 notes; the summary says 1. `loop_status.py` counts lines starting `- **(`, the format the file's header asks for. Five notes were written by Orchestrators as `- [2026-10-11] …` (three by `echo` in runs 1 and 6, two in run 7). Only run 8's note has the right form, and its time, 12:20, is ten minutes after the loop ended.
- Same habit in `TASKS.md`: task stamps are invented (a task written at 11:54 is stamped 12:40:00).

### Finding 4 — Bookkeeper: more passes, same cost per pass

- 17 passes, 2.42 M tokens (loop 6: 13 passes, 1.38 M). That is 16 % of the loop's tokens, all Haiku.
- A pass that does something costs 130–187 k (5–7 API calls); a pass with nothing to do 73 k (3 calls).
- Three passes had nothing to do (11:12, 11:46, 12:09). Each followed an Orchestrator writing a note into `PENDING-VERIFICATION.md`, which is part of the inbox hash in `run-loop.py`. About 220 k tokens.
- Four passes fell within three minutes (11:39, 11:40, 11:40, 11:42) while Mike typed four notes one by one. As in loop 6.
- It made no mistake found: 11 goals and 6 answers in the first pass, and every later note became one goal with his words.

### Smaller observations

- Run 8's log says "0 goals open", but goal `G-1011-1206` (tags shown in the timer-finished popup) was added at 12:06 during that run and is open. `LOOP.md` asks for `GOALS.md` to be re-read after every task; run 8 did not. The closing summary shows it correctly.
- The quick agent is rarely reused: one `SendMessage` in the whole loop (run 7). Run 1 started two quick agents; the first did 4 tasks in 45 tool calls and 1.72 M tokens, the largest agent of the loop (its context reached 70 k; every other sub-agent stayed under 37 k).
- Run 6: a "small" task covering `PROJECT.md` plus four source files was handed back by the quick agent, correctly, after one call, then done by a Sonnet task agent for 258 k tokens while still filed as small (1 point).
- Run 7's Orchestrator edited an e2e test itself with `sed` (a stale tab list after the Stats tab was added), although it "writes no code".
- The long-term evaluation ran in 6 of 8 runs (not in 2 and 6). Its follow-ups were 14 of the 68 points, and all 5 tasks left in `TASKS.md` come from it.
- UI tests: failed once in run 4 (fixed in run 5) and once in run 7 (fixed on the spot); nothing carried further.
- Mike was active throughout: 16 notes during the loop, 3 suggestions answered "yes". No other session of his shows in the usage figures; each run's starting percentage equals the previous run's end.

---

## What Changed

All observations are from loop 7, the only loop since the Loop 6 review.

1. **Scheduler: no run after a run that changed nothing.** Expected at most one empty run in a row. Observed: no empty run at all, so the guard never had to act. *Could not tell.* The target it served was met: 0 % spent on empty runs (loop 6: 32 %). Mike had removed the leftover `TASKS.md` entry before the loop.
2. **Orchestrator marks what it will not start; never calls `next-run`.** Run numbers 1–8 have no gap and no transcript contains `next-run`: *held*. No unstartable entry occurred, so the marking was *not exercised*.
3. **Console output.** The closing block appeared as designed and matches the files for tasks, goals and inbox. *Held, with one defect:* the Verify line shows 1 where there are 6 notes (Finding 3).
4. **Demo.** Not part of a loop; nothing to observe.
5. **"Future Enhancements and Suggestions".** *Held.* Mike answered 6 before the loop; the first Bookkeeper pass recorded all 6 in `ANSWERS.md`, made two goals titled `(low priority)` for the two "yes" and none for the four "no". A third "yes" at 11:37 (analytics) was handled the same way. Unanswered suggestions were left alone in all 17 passes. Low-priority work was done after the other tasks of its run. The wheel effect, lost in loop 6, was built in run 2. The predicted risk of larger passes did not show: the smallest pass is 73 k against 72 k. *Could not tell:* whether agents add suggestions and `grep` first; none was added, every evaluator idea became a task.
6. **`PROJECT.md` reading.** No transcript contains a `Read` of `PROJECT.md` at all, whole or ranged; agents used `grep` and `sed`: *held*. Briefings name sections by heading (run 1's does for all four tasks): *partly*, because run 6 named `PROJECT.md` line numbers in two briefings ("lines ~92, 111, 121, 141", with "don't trust numbers" added), and runs 2, 4 and 5 named source-file line numbers, which the rule does not cover. The "docs task under 150 k" target *could not be tested*: the only docs task was mixed with code and went to Sonnet (258 k).
7. **Loop Overview folder.** No tool call in the 8 Orchestrator or 48 sub-agent transcripts names the folder: *held*. The Bookkeeper's sessions were not scanned.

"Not changed — expect these again":

- **Stalled waits:** recurred in 2 of 8 runs, 12.5 minutes instead of 40. The review expected about 40 % idle and called an improvement "a surprise worth explaining". Explanation: Finding 1. Most Orchestrators happened to pass `run_in_background: false`; nothing was fixed.
- **Bookkeeper pass frequency:** recurred (Finding 4).
- **Orchestrator's share:** 47 % (loop 6: 43 %); 39 % without run 7.
- **Leftover `TASKS.md` entry:** gone, removed by Mike.
- **No visual review:** recurred, and cost a full run (Finding 2).

Against "what a good loop 7 looks like": no empty runs, yes. Cost per point at or below 0.63 %, no (0.65 % like for like, 0.72 % by title size). Ended on the time budget, yes. No whole-file `PROJECT.md` read, yes. Idle unchanged at about 40 %, no: 19 %.

Not predicted: the loop spent the limit faster per minute than loop 6's working runs (0.75 % against 0.55 %), because the dead time shrank while the cost per point stayed the same. A 2-hour loop at this rate would reach the 85 % cap after about 1 h 50 min.

---

## User Concerns

1. **"Read Loop-Analysis.md and analyze the last Loop."** with the closing summary pasted. The analysis above is the result.
2. **"Tasks were left uncompleted / fixes were ineffective. This is probably an issue with the effort of the sonnet agent, maybe medium tasks need medium effort."** Checked: the task agent already runs Sonnet at medium effort. Three of the four failed fixes (dot, circle over the timeline, progress-bar shift) were sized "small" and done by the Haiku quick agent at low effort; the fourth (same-name merge, Sonnet medium) fixed the popup path and missed the task-list path. Every one was accepted by the task evaluator, Sonnet at low effort, from the code alone. So the lever is who gets a bug Mike saw in the app, not Sonnet's effort. Mike's answer: he has little faith in Haiku for fixes, but Sonnet for every small task would cost too much; "maybe with the proper description of the issue they will be ok, maybe raise the Quick agent effort". Done, change 3.
3. **Goals and tasks exist at the same time, which double counts in his metrics; "the moment the orchestrator turns goals into tasks it should delete the goals", perhaps renaming goals to "Unprocessed-Tasks".** By design today a goal stays in `GOALS.md` as `Status: in tasks (N)` until its last task is filed, and the board counts it under Goals while its tasks count under Tasks. Mike agreed to deletion with his note moved into the first task. Done, change 5. The file keeps its name `GOALS.md`; the rename was not done.
4. **"I would like Completed Tasks to be cleared using the archived completed tasks between loops, so I have a clear idea what is being completed in a given loop."** Done, change 1.
5. **"I cannot digest the pending verification … the wording is too verbose … 'Travelling circle above timeline: z-index rais....' should really be 'Check Circle Overlapping elements again', maybe the added details need to be added in a new line. I want to be able to identify the issue at a glance."** Done, change 2.
6. **"Ending the turn doesn't kill the agents, I want the agents to finish their work and the run/loops to end gracefully. Is that what you are referencing?"** Yes. The agents do finish; what is wrong is the instruction that says they would be killed, which makes the Orchestrator invent waits, and the watchers that then keep the process alive after `RUN ENDED` (Finding 1). Mike asked what "waiting" meant; once it was clear that the Orchestrator, not the agent, is the one left waiting when a call goes to the background, he said yes. Done, change 6.
7. **"Bookkeeper shouldn't listen to pending verification should they? maybe to catalog answers they should. The token usage is very high, is it file changes wake ups or idle timer ticking?"** Only file changes; the Scheduler's polling costs nothing. Every wake-up is a fresh process that costs at least 73 k tokens before it does anything. Of 17 wake-ups, 14 followed Mike's notes or answers and 3 the Orchestrator's own notes in `PENDING-VERIFICATION.md`. The Bookkeeper needs that file only for Mike's replies. Mike: "Do that", and for later: replace this agent by "a very complex and intelligent script that does everything instantly at 0 cost". Done, change 4; the script is an idea for a later date.

Standing preferences that showed: Mike reads the files to follow the loop, so each must be scannable (one loop per completed file, one glance per pending note, no item counted twice). The loop 6 ones still apply.

---

## Changes

Changed on 2026-10-11 after loop 7, at Mike's request. None of it has been through a loop; the scripts compile and the new commands were tried by hand.

### 1. `COMPLETED-TASKS.md` holds one loop (`scripts/archive-completed.py`, `scripts/run-loop.py`)

- `archive-completed.py` gained `--all` (today's entries move too). `run-loop.py` runs it when a loop starts, before the loop is initialised. A dry run today would move all 143 entries to `Archive/Completed/2026-10-11.md`.
- **Expected:** after a loop, the file holds exactly what that loop filed; the board's "done" equals the number of `### [` entries in it.
- **To check:** the first entry's `Completed` time is later than the loop's start; the earlier entries are in `Archive/Completed/<day>.md`.
- **Side effects:** two loops on one day share an archive file, so only the newest loop is separate. The archive is one file per completion day, not per loop.

### 2. Pending-verification notes readable at a glance (`scripts/loop.py`, `scripts/loop_status.py`, `LOOP.md`, `PENDING-VERIFICATION.md`)

- New command `loop.py verify "<what to check, a few words>" "<what changed>" "<what to try>"` writes `- **Title** (real date and time)` and two indented lines, `Changed:` and `Try:`. `LOOP.md` now names the command instead of the file (same length of instruction). The file's header describes the form with Mike's own example.
- The board counts every top-level bullet under "Pending", whatever its form.
- The six existing notes were rewritten in the new form; the two older dot and circle notes were merged into the newer ones, and the progress-bar half of the day-switching note was dropped because Mike has reported it again.
- **Expected:** every note written in loop 8 has a title of a few words starting with what to check; the Verify line equals the number of notes; no note carries an invented time.
- **To check:** `grep -c '^- ' PENDING-VERIFICATION.md` against the closing summary; no `echo … >> PENDING-VERIFICATION.md` in an Orchestrator transcript.

### 3. Quick agent at medium effort, bugs briefed in Mike's words (`.claude/agents/quick.md`, `LOOP.md`)

- `quick` stays Haiku; effort low → medium. `LOOP.md`: for a bug, the briefing gives what Mike saw, in his words, and where it shows.
- **Expected:** fewer small fixes reported again by Mike (loop 7: 3 of the 4 failed fixes were quick-agent work). Quick agents cost somewhat more per task.
- **To check:** fixes reported again, by which agent did the first attempt; tokens per quick-agent task (loop 7: about 3.0 M Haiku tokens for 17 small tasks, 1.72 M of it in one agent); whether bug briefings quote the note.
- **Not done:** the task evaluator is still Sonnet at low effort and reads code only. If quick-agent fixes keep failing, the next step is the Sonnet task agent for a bug that comes back.

### 4. Bookkeeper wakes less often (`scripts/run-loop.py`, `BOOKKEEPER.md`)

- The inbox hash is now `LIVE-NOTES.md` plus only Mike's reply lines in `PENDING-VERIFICATION.md` (lines under "Pending" that are not a note's title, `Changed:` or `Try:` line). A note added by the Orchestrator or deleted by Mike wakes nothing. Tried by hand: adding a note does not change the hash, a reply does.
- Stillness before a pass: 20 s → 60 s.
- **Expected:** no pass with nothing to do (loop 7: 3 of 17); notes typed within a minute of each other share a pass (loop 7: 4 passes in 3 minutes). Fewer passes for the same number of notes, at the price of a goal appearing up to 40 s later.
- **To check:** passes per note of Mike's (loop 7: 17 passes for 16 notes and 3 answers); passes costing about 73 k with "nothing to process" in their log.
- **Side effect:** a reply that Mike starts with `Changed:` or `Try:` would be missed.

### 5. A goal is deleted once it is tasks (`scripts/loop.py`, `LOOP.md`, `GOALS.md`)

- `GOALS.md` now holds only what is not yet a task. The Orchestrator writes the tasks (each with a `Goal: G-…` line, the first with Mike's note quoted), then runs the new `loop.py goal-taken <G-id>`, which deletes the goal and refuses while no task names it. `Status: in tasks (N)`, `loop.py goal-done` and the "Goal reached" entries in `COMPLETED-TASKS.md` are gone. A blocked goal stays in `GOALS.md`.
- **Expected:** the board's Goals figure is the number of notes not yet broken down, 0 for most of a run; nothing is counted as a goal and as tasks. `COMPLETED-TASKS.md` holds task entries only.
- **To check:** `GOALS.md` at the end of each run holds only goals added after the Orchestrator's last look, or blocked ones; no `Status: in tasks` anywhere; the first task of each goal carries `>` lines.
- **Side effects:** a further note on something already in tasks becomes a new goal instead of joining the old one. Nothing announces that a goal is fully done except its last task being filed. An Orchestrator that forgets `goal-taken` leaves the goal and its tasks both listed, and the next run may write the tasks twice.

`Loop-Analysis.md` in this folder gained items in its "worth looking for every time" list (the `run_in_background` parameter, Monitor watchers, repeat fixes, pending notes written without `loop.py verify`) and a note on counting points from task titles.

### 6. Agent calls always block (`LOOP.md`, `scripts/run-loop.py`)

- `LOOP.md`, first Orchestrator rule: every Agent call passes `run_in_background: false`; never Monitor, `sleep` or a shell loop to wait; `RUN ENDED` only when no agent runs and no task is open. The sentence "ending a turn ends the run and kills every agent" is gone, from `LOOP.md` and from the run prompt in `run-loop.py`, which now carries the same parameter rule. `LOOP.md` also says that a report after `SendMessage` to the quick agent arrives by itself.
- **Expected:** all Agent calls carry `run_in_background: false`; idle near 0 (loop 7: 12.5 min, 19 %); every run's process ends within seconds of its `RUN ENDED`; no Orchestrator above about 0.6 M tokens or 20 API calls (run 7: 2.56 M, 49); one `RUN ENDED` line per run log.
- **To check:** count Agent calls with and without the parameter per run; search Orchestrator transcripts for `Monitor`, `sleep`, `pgrep`; compare the time of `RUN ENDED` with the run's end in the token table.
- **Possible side effect:** a reply after `SendMessage` is still asynchronous. The Orchestrator may end its turn while it waits (harmless, it is woken by the report, as run 7 showed) or may wait in a forbidden way. If idle time shows up, look there first.

Still recommended, not done:

1. A task whose result can only be judged in the running app is not closed on a code-reading verdict alone: the goal stays open until Mike confirms, or the fix must find the cause before it is filed. The task evaluator is still Sonnet at low effort.
2. Replace the Bookkeeper by a script (Mike's idea, for a later date).

### Not changed — expect these again in loop 8

- Fixes of visual bugs accepted without anyone seeing the app, and Mike reporting them again.
- Tasks in `TASKS.md` with invented times.
- Evaluation follow-ups as about a fifth of the points, and the queue never empty because each long-term evaluation adds tasks.
- Orchestrator's share around 40 % of the runs' tokens.
- Still open from loop 7: goal `G-1011-1206`, five low-priority tasks, six pending-verification notes, and Mike's 12:11 observation on the progress bar in the inbox.

### What a good loop 8 looks like, in figures

Loop 8 is the first loop with all six changes above; `COMPLETED-TASKS.md` will be emptied into the archive when it starts.

- No empty runs; no run longer than 10 minutes for 12 points or fewer.
- Idle under 5 % of wall clock (loop 7: 19 %, loop 6: 42 %).
- Cost per point at or below 0.65 % by the run logs' count, 0.72 % by title size.
- Orchestrator's share at or below 40 % of the runs' tokens.
- No fix reported again by Mike within the same loop more than once or twice (loop 7: three, plus one right after).
- Verify line equal to the number of notes in `PENDING-VERIFICATION.md`.
