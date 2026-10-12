# Loop 6 — review

Written 2026-10-11 by Claude (interactive session with Mike), after the loop. Loop 6 ran 2026-10-11 04:27 – 06:15, preset "Long" (2 h, stop at 85 % of the 5-hour limit), started from the WebStorm "Loop" configuration.

Sources: `Token Usage/2026-10-11.md` (section "Loop 6"), `logs/loop/1011-0427-run-*.log`, the session transcripts under `~/.claude/projects/-home-mike-Programming-Web-Task-Tracker/`, `scripts/run-loop.py`, `scripts/loop.py`.

How to use this file for the next review: compare the next loop against the baseline figures in "Analysis" and against each "Expected" line in "Changes"; write what was actually observed into "What Changed" of the next loop's file.

---

## Analysis

### Summary

The loop ended on the usage cap (85 %), not on the time budget, after 1 h 48 min. Of the 85 points of the 5-hour limit it used, 53 went to seven working runs and 32 went to 62 empty runs that started back to back in the last 11.5 minutes. Inside the working runs, about 40 of 97 minutes were spent waiting on nothing.

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–7) | 04:27–06:04 | 7 | 490 | 11.96 M | 0 % → 53 % |
| Empty runs (8–70, no 62) | 06:04–06:15 | 62 | 212 | 5.35 M | 53 % → 85 % |
| Bookkeeper, 13 passes (Haiku) | 04:28–04:56 | – | 52 | 1.38 M | inside the runs' figures |
| **Loop 6** | 1 h 48 min | 69 | 754 | 18.69 M | +85 % (week +7 %) |

Token totals are dominated by cache reads (15.76 M of 18.69 M), which are billed at a fraction of the input price, so the 5-hour percentage is the figure to compare, not the token total.

### The working runs (baseline for the next loop)

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Orchestrator's share | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 04:27–04:39 | 12 m 00 s | 8 | 15 | +12 % | 3.01 M | 1.18 M | |
| 2 | 04:39–04:56 | 17 m 09 s | 4 | 10 | +7 % | 1.66 M | 0.89 M | ~9 min stalled wait |
| 3 | 04:56–05:07 | 10 m 12 s | 11 | 24 | +8 % | 1.73 M | 0.65 M | best run: 3 points per 1 % |
| 4 | 05:07–05:17 | 10 m 09 s | 5 | 11 | +10 % | 2.10 M | 0.76 M | |
| 5 | 05:17–05:37 | 20 m 26 s | 5 | 14 | +8 % | 1.65 M | 0.75 M | ~9.5 min stalled wait + ~4 min late exit |
| 6 | 05:37–05:42 | 4 m 51 s | 4 | 6 | +5 % | 0.98 M | 0.51 M | |
| 7 | 05:42–06:04 | 21 m 08 s | 2 | 4 | +3 % | 0.83 M | 0.34 M | ~10 min stalled wait + ~9 min late exit |
| **1–7** | | 96 m | **39** | **84** | **53 %** | 11.96 M | 5.09 M (43 %) | |

Baseline ratios: **0.63 % of the 5-hour limit per point**, **1.6 points per 1 %**, **0.87 points per minute** of wall clock (84 points / 96 min), or about 1.5 points per minute once the ~40 idle minutes are taken out.

### Finding 1 — 62 empty runs burned 32 % of the limit

- `TASKS.md` held one entry that was not a task: "Left over when the loop of 2026-10-09 / 10 was stopped (token budget)" — an APK build for Mike and an undo idea, no size, no goal, no acceptance criteria.
- `idle()` in `scripts/loop.py` counted every `### [` entry without a `Status: blocked` line as work, so it never said WAIT. `next-run` said START.
- Each Orchestrator read `LOOP.md`, `GOALS.md`, `TASKS.md` and the index, correctly decided the entry was not startable, and ended after 6–9 seconds with "no tasks filed, 0 points" (all 62 logs say this in their own words). It did not mark the entry, so the next run found the same.
- Cost per empty run: 3–4 API calls, 75–103 k tokens (about 17 k of it cache *write*, since every run is a fresh process), about 0.5 % of the 5-hour limit — roughly what a small task costs. One run every 11 seconds.
- Nothing stopped it but the 85 % cap. Mike's assumption "usage dropped at run 8 because all tickets were closed" was right about the tickets and wrong about the usage: per run it dropped, in total it kept burning at about 2.8 % per minute, faster than any working run.
- Run 62 does not exist: the Orchestrator of run 61 called `loop.py next-run` itself (out of curiosity about the budget), which increments the run counter.

### Finding 2 — about 40 idle minutes inside the working runs

- All 57 Agent calls of the loop were made without `run_in_background`, as `LOOP.md` asks ("start all agents in the foreground"). Even so, the first agents of a run came back as "Async agent launched successfully", i.e. this Claude Code version started them in the background. Later calls in the same run returned their report directly.
- With `LOOP.md` saying "never poll or sleep" and "ending a turn ends the run", the Orchestrator had no sanctioned way to wait, so it improvised shell loops (`for i in $(seq 1 55); do sleep 10; … stat … done`, `until grep -q …`, `while pgrep -f "playwright test" …`). Three of them never saw their condition and ran to the 10-minute Bash timeout although the agents had finished in 1–2 minutes:
  - run 2: 04:40 → 04:49 (the `find` in the loop errored on this machine's `bfs`),
  - run 5: 05:18 → 05:27,
  - run 7: 05:44 → 05:54.
- Timed-out waits were moved to the background by the harness; the process then stayed alive after `RUN ENDED` until they finished: run 5 05:34 → 05:37, run 7 05:55 → 06:04. In both cases the Orchestrator was woken once more by the notification and answered "that was only my leftover wait loop".
- These minutes cost almost no tokens, but they are why runs 5 and 7 took 20 minutes for 14 and 4 points, and why only 7 working runs fit in 96 minutes.
- Evidence worth keeping: in runs 5 and 7 the `claude -p` process did *not* exit while a background command was still running, and it was re-invoked when that command ended. So "ending the turn kills everything" may not hold for background work in this version; plain waiting for the agent's report may work. Not tested.

### Finding 3 — where the tokens of the working runs went

- **Orchestrator: 43 %** of the working runs' tokens (5.09 M of 11.96 M), nearly all cache reads of its own growing context (up to 24 API calls per run).
- **Bookkeeper: 1.38 M tokens in 13 passes**, all Haiku. Nine passes were the minimum of three API calls (~72 k tokens each); five of those fell between 04:39 and 04:43, about one per minute, while Mike was typing notes (the pass starts 20 s after the inbox stops changing).
- **`PROJECT.md` reads:** the Haiku agent "PROJECT.md doc update" (run 4) used 417 k tokens for a 36-second docs task. Its first call was `Read` of the whole file with no range (59 k characters returned, cut off by the tool's cap, so expensive *and* incomplete); a later ranged read of 100 lines returned 29 k characters because the lines are whole paragraphs. The resulting ~58 k-token context was then re-sent on each of about nine further calls. The Section index existed but the agent was never told about it, and the Orchestrator's briefing named line numbers ("around lines ~157, ~354, ~489-490") instead of sections.
- Other expensive single agents for comparison: "Context menu on status tasks" (Sonnet, 461 k, run 1), "Four small UI tasks" (Haiku, 321 k, run 1), "Task pickup ball animation" (Sonnet, 317 k, run 2).

### Finding 4 — a research goal was closed without telling Mike

- Mike's note of 04:28 asked to "determine how feasible" a wheel effect on long status lists (tasks tilted and squished at the top and bottom, text included). The Bookkeeper filed it as goal `G-1011-0428j` "Feasibility study"; the Orchestrator made one small research task; the Haiku quick agent wrote the verdict into `PROJECT.md` "Future Enhancements" item 15; the goal was marked reached at 05:02.
- The loop did what the words asked, but the answer landed in a file Mike does not read, no question was put in `LIVE-NOTES.md`, and nothing said a decision was waiting. Mike expected either an implementation or a question and saw neither.
- The verdict itself ("feasible as a setting; scroll listener with small per-card 3D transforms; text softness, drag-and-drop offsets and long lists are the risks") was reasoned, not prototyped, and not tried on WebKitGTK or the Android WebView.

### Smaller observations

- Runs 2, 4 and 5 ended with UI-test follow-ups (one failing phone e2e each in runs 2 and 4, fixed in the next run or on the spot); run 4 re-ran only the fixed spec, not the suite.
- Run 3 noted itself that "no agent reviewed the visual and animation changes in a running app" — the loop's animation work of this session is unverified by eye.
- The long-term evaluation ran in runs 1, 3, 4, 5 and 6 (five times in 96 minutes) and each time produced follow-up tasks, which is where most of runs 5–7's work came from once Mike's goals were done.

---

## What Changed

*(Empty for loop 6: this is the first review, so there are no earlier changes to check. In the next loop's file, this section holds what was observed for each "Expected" line under "Changes" below.)*

---

## User Concerns

What Mike asked or said about loop 6 during the review, in order, with what came of it.

1. **"Analyze the usage of the last session (nearly 2 hours). It looks like on run 8 usage dropped, I assume all the tickets were closed."** — The tickets were closed, but usage per minute went *up*: 62 empty runs took 32 % of the limit (Finding 1). Mike had the console log only from run 3 on and the token tables; the cause was the leftover `TASKS.md` entry.
2. **Fixes:** Mike asked for the Scheduler guard and the `LOOP.md` rule, and said he would deal with the leftover `TASKS.md` entry himself. *At the time of writing that entry is still in `TASKS.md`, unblocked.* If it is still there when the next loop starts, the expected behaviour is: the first Orchestrator marks it blocked (new rule), or failing that the Scheduler stalls after one empty run.
3. **"Update the demo script so that it shows me how a stalling run would look."** — done (`scripts/loop-demo.py`).
4. **The console output:** Mike wanted a line separating the chosen configuration from the log lines, and at the end a line followed by the final numbers, chiefly the bottom part of the live block (tasks done, goals, inbox, agent questions, pending verification). — done.
5. **An accidental real loop** (started while trying the demo, 10:11, 15 seconds, one empty run, about 1 % of the limit) was erased from the counter, state, token table and logs, so the next loop is again loop 7. Worth knowing when reading the figures: that run's Orchestrator, under the new `LOOP.md` rule, *did* mark the leftover entry `Status: blocked` on its own; the line was removed again in the clean-up because Mike wants to handle the entry himself.
6. **"Before loop 6 I wrote a very complex visual for tasks (a wheel…). I don't see that implemented nor an agent question for it — what happened?"** — Finding 4. Mike's concern is the general one: work that needs his decision must come back to him, not disappear into documentation.
7. **A "Future Enhancements and Suggestions" category in `LIVE-NOTES.md`**, under the agent questions but separate: a "no" is catalogued like an answer, a "yes" is scheduled as a low-priority task. Explicit constraint: **keep the Orchestrator's and Bookkeeper's instructions for it minimal, so their starting context does not bloat.**
8. **Move all Future Enhancements out of `PROJECT.md`**, update the index, remove the mentions. — done; they are now 14 open suggestions in the inbox.
9. **"Wouldn't the indexing save the agent from loading the entire `PROJECT.md`?"** — It should, and did not, because sub-agents were never told to use it (Finding 3). Mike asked for all three remedies.
10. **This folder and file:** reviews are kept in `Project Overview/Loop Overview/`, which no agent may read or write, so that the loop cannot be steered by, or tidy up, the record it is compared with.

Standing preferences that showed in these requests: Mike watches the 5-hour percentage rather than token counts; he wants the loop to stop spending when there is nothing to do; he wants agent instructions short; and he wants decisions surfaced in `LIVE-NOTES.md`.

---

## Changes

Everything below was changed on 2026-10-11 after loop 6. None of it has been through a full loop yet; the scripts compile and the demo runs.

### 1. Scheduler: no run after a run that changed nothing (`scripts/run-loop.py`, `scripts/loop.py`)

- `run-loop.py` hashes `GOALS.md` + `TASKS.md` before and after each run. If both are unchanged, the run is "stalled": a yellow log line (`run N changed nothing in GOALS.md / TASKS.md - stalled: …`), the header shows `stalled - waiting for a change in GOALS.md / TASKS.md`, and no run starts until one of the files changes, the loop is stopped, or its time is up. Usage polling pauses during the wait. `loop.py` gained `over()` (stopped or out of time), used by `idle()` too.
- **Expected:** at most **one** empty run in a row, ever. An empty stretch costs about 0.5 % instead of 32 %. A loop with nothing to do ends on the time budget with usage well under the cap.
- **To check:** no two consecutive runs with 0 points in the token table; the "stalled" line appears at most as often as there are unstartable entries.
- **Known side effect:** a run that dies before touching either file (API error at start, kill) also counts as stalled, so the loop waits instead of retrying. If a loop is found waiting with real work in `TASKS.md`, this is why.

### 2. Orchestrator: mark what it will not start (`LOOP.md`, "Blocked")

- Any entry the Orchestrator decides not to start (leftover note, idea without acceptance criteria, something only Mike can do) gets `Status: blocked - <why, and what Mike should decide>` before the run ends. Also: the Orchestrator never calls `loop.py next-run`.
- **Expected:** the stall of change 1 should rarely trigger, because marking an entry changes `TASKS.md` and `idle()` then says WAIT ("nothing to do; waiting for goals or tasks"). Run numbers have no gaps.
- **To check:** unstartable entries carry a `Status: blocked` line after the first run that met them; no missing run number. (Seen once already, in the erased 15-second loop.)

### 3. Console output (`scripts/loop_status.py`)

- A rule is printed between the chosen configuration and the first log line. When the loop ends, the live block is replaced by: a rule, `LOOP n ENDED · runs · elapsed · 5h % · 7d %`, and the four count lines (Tasks, Goals, Inbox, Verify). The Inbox line now also counts suggestions.
- **Expected:** the end state of a loop is readable from the terminal without opening files. No effect on usage.

### 4. Demo (`scripts/loop-demo.py`)

- Plays: run → stalled → run → plain wait → run → wrap-up → kill → stop, then the closing summary; invented figures. `loop-demo.py 40` keeps each state about 4 seconds.

### 5. "Future Enhancements and Suggestions" in `LIVE-NOTES.md` (`LIVE-NOTES.md`, `BOOKKEEPER.md`, `LOOP.md`)

- New section between Agent Questions and Log review. `a: yes` → `ANSWERS.md` line plus a goal titled `(low priority)`; `a: no` → `ANSWERS.md` line only (so the existing grep-before-asking prevents a repeat); deleting the line = "not now", nothing recorded.
- Instruction cost: one sentence in `BOOKKEEPER.md`, two in `LOOP.md` (research / feasibility verdicts and evaluator ideas beyond the task go there as one line, are not built, and the goal is not closed silently; low-priority goals become low-priority tasks done after the others).
- The 13 items of `PROJECT.md` "Future Enhancements" were moved there, plus the wheel effect with its full verdict: **14 open suggestions**. The section, its index row and the two in-text mentions are gone from `PROJECT.md`.
- **Expected:** a note that asks "is this feasible / would it be nice" ends as a suggestion line Mike can answer, never as a silently reached goal. Answered suggestions disappear from the inbox and show up in `ANSWERS.md` (and `GOALS.md` for a yes).
- **To check:** does the Bookkeeper (Haiku) handle yes / no correctly and leave unanswered suggestions alone? Does a yes get the `(low priority)` title and get worked last? Do agents add suggestions at all, and do they `grep` first? **Risk:** the Bookkeeper reads the whole inbox on every pass, so 14 open suggestions (the wheel one is long) make each of its passes somewhat larger than loop 6's ~72 k minimum until Mike answers or deletes them; a Haiku model may also wrongly turn unanswered suggestions into goals.

### 6. `PROJECT.md` reading (`.claude/agents/quick.md`, `.claude/agents/task-agent.md`, `LOOP.md`, `PROJECT.md`)

- Both agent files: never `Read` `PROJECT.md` whole; find the section with `grep -n '^#'` or a file's entry with `grep -n '<file name>'` and read only that range. The same warning is in the Section index intro.
- `LOOP.md`: briefings name `PROJECT.md` sections by heading as in the Section index, never by line number.
- "Code layout" was restructured from 79 lines (one of about 1,900 characters, plus a 4,000-character "Tests" paragraph) to 144 lines, longest 347: one file per line, long descriptions as short continuation lines, bullet lists for `countUp.svelte.ts`, `phone/`, `shared/` and the tests. Content was reorganised, not rewritten.
- **Expected:** no sub-agent transcript contains a `Read` of `PROJECT.md` without `offset` / `limit`. Docs-only Haiku tasks come in well under loop 6's 417 k tokens (a reasonable target: under 150 k). Briefings contain section names.
- **Not done:** 13 lines elsewhere in `PROJECT.md` are still over 1,200 characters (two of about 4,000, in the window and Daily tab sections), so a ranged read of those sections remains heavy.

### 7. Loop Overview folder (`scripts/run-loop.py`, `LOOP.md`, `.claude/agents/task-agent.md`)

- This folder. Every `claude -p` the Scheduler starts (Orchestrator and Bookkeeper, and the agents they spawn) gets extra settings that deny `Read` and `Edit` under `Project Overview/Loop Overview/`. `LOOP.md` lists the folder as "no agent"; `task-agent.md` names it; the other agent files already forbid everything in `Project Overview/` they were not given.
- **Tested:** one Haiku `claude -p` call with these settings was refused when it tried to `Read` this file.
- **Limits:** the deny rule covers the file tools; a shell `cat` is held back only by the instructions. Interactive sessions (like the one that wrote this) are not restricted, on purpose.
- **Expected:** no loop transcript touches this folder.

### Not changed — expect these again in loop 7

- **The stalled wait loops (Finding 2).** Nothing was done about agents launching asynchronously or the Orchestrator's improvised shell waits. Expect 10-minute dead stretches in some runs and late exits again. Candidate fix, untested: tell the Orchestrator that a report of an agent arrives by itself and that it should simply wait for it; or give it one sanctioned, bounded wait command.
- **Bookkeeper pass frequency** (one pass per pause in Mike's typing; 20 s stillness).
- **The Orchestrator's 43 % share** of the working tokens.
- **The leftover `TASKS.md` entry**, unless Mike has removed or blocked it.
- **No visual review** of animation work by any agent.

### What a good loop 7 looks like, in figures

- No consecutive empty runs; total spent on empty runs ≤ 1 % (loop 6: 32 %).
- Cost per point at or below 0.63 % of the 5-hour limit.
- Ends on time budget or on "stalled / waiting", not on the usage cap, unless there was real work for all of it.
- No whole-file `Read` of `PROJECT.md` by any sub-agent.
- Idle minutes inside runs: unchanged from loop 6 (about 40 %) would be the expected result, since nothing addressed them — an improvement there would be a surprise worth explaining.
