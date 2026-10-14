# Loop 19 — review

Written 2026-10-14 (about 00:30–01:10) by Claude (interactive session with Mike, started with `/loop-analysis`, model Opus 5.5). Loop 19 ran 2026-10-13 19:57:15 – 22:13:43 (EEST): preset 2 h, stop at 85 % of the 5-hour limit, **agent** Bookkeeper. It ended on its time budget ("STOP - time budget reached after 5 run(s) - 2:16 of 2 h"). No loop was running when the data was read (no `run-loop.py` process; `pgrep` does not exist in Git Bash, `ps -ef` was used).

**This is the first reviewed loop on Mike's Windows machine** (`C:\Users\michaili\Personal\Task-Tracker`, Windows 11, Git Bash). The transcripts are in `~/.claude/projects/C--Users-michaili-Personal-Task-Tracker/`, not under the Linux path that `Loop-Analysis.md` named.

**Loops 16, 17 and 18 ran on the same day and have no review file.** They are summarised under "Since the last review" because two of this loop's findings started there. The previous review is `Loop-15.md`.

Sources: `.claude/loop-state.json` (`{"loop": 19, "started": 1791910635, "hours": 2.0, "max_usage": 85.0, "runs": 5, "bookkeeper": "agent"}`), `Console-16.txt` … `Console-19.txt` (19 ends with "the loop ended"), `Token Usage/2026-10-13.md` lines 161–290, the five `logs/loop/1013-1957-run-*.log`, the two `logs/loop/bookkeeper-agent-19*.log` / `-20*.log`, the five Orchestrator transcripts (`a8c59221…`, `c345a784…`, `04bd7605…`, `02b6d26a…`, `cc8d5496…`) with their 39 sub-agent transcripts, the two Bookkeeper transcripts (`f30f54be…`, `210abdef…`), `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `LIVE-NOTES.md`, `PENDING-VERIFICATION.md`, `git diff` of the loop's files. There was no `Notes.txt` in this folder. Nothing was run for this review except read-only commands and `python -m py_compile` on three scripts.

Words used below: a *run* is one Orchestrator process; *points* are task sizes (small 1, medium 3, big 6); the *cap* is the 5-hour percentage from which no new run starts; a *pass* is one Bookkeeper process; *points of the limit* are percentage points of the 5-hour limit; *weighted cost* is tokens at list price (input 1, cache write 2 for the Orchestrator's rows and 1.25 for every sub-agent and Bookkeeper row, cache read 0.1, output 5; Opus 5/3 of Sonnet, Haiku 1/3), computed from the token tables with the weights of `Loop-15.md`. A *follow-up* is a task with `Goal: evaluation`. The *whole suite* is `test.py ui` without spec names.

---

## Analysis

### Summary

Five runs back to back for 2 h 16 min, no waiting for work. **19 tasks and 42 points were filed for 27 points of the 5-hour limit.** Mike wrote ten notes (eight before the loop, two at 20:39); nine became tasks and were filed, the tenth is a standing wish that is open again for the next loop. The whole UI suite passed as the loop's last act (22:13, 151 tests).

Four things went wrong, in order of weight:

1. **Run 2 was killed by Claude Code itself**, ten minutes after its Orchestrator ended a turn to wait for an agent (Finding 1). The same happened to run 1 of loop 18.
2. **One of Mike's two screenshots was deleted** because the Orchestrator rewrote its link (Finding 2).
3. **Agents of the loop edited the loop's own scripts** (`loop.py`, `run-loop.py`, `loop_status.py`) while it ran, as follow-ups of the long-term evaluation (Finding 3).
4. **Half the filed points were follow-ups**, and the two long-term evaluations alone cost a fifth of the loop (Finding 4).

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–5) | 19:57:50–22:13:37 | 5 | 625 | 24.87 M | 0 % → 27 % |
| Empty runs | – | 0 | – | – | – |
| Waiting for work | 19:57:15–19:57:50 (35 s, the first Bookkeeper pass) | – | – | – | – |
| Bookkeeper, 2 passes (Haiku, agent kind) | 19:57:21, 20:39:33 | – | 13 | 0.18 M | inside the runs' figures |
| **Loop 19** | 2 h 16 min 28 s of 2 h | 5 | 638 | 25.05 M | **+27 % measured** (week 12 % → 14 %) |

- **Points: 42 by title size, 40 claimed** (run 1 said "about 12" and filed 13; run 2 wrote no `RUN ENDED` and filed 1; runs 3–5 were right: 12, 9, 7). 9 small, 9 medium, 1 big. **2.2 points per task** (loop 14: 2.8, loop 15: 2.7).
- **0.64 % of the 5-hour limit per point, 1.42 % per task** (loop 14: 0.40 % and 1.12 %).
- **Weighted cost: 8,447 k units; 201 k per point, 445 k per task** (loop 14: 153 k and 429 k). Per task the cost is where loop 14 was (+4 %); per point it is 31 % higher because the tasks were smaller.
- **One point of the limit held about 313 k weighted units** (loop 13: 371 k, loop 14: 382 k, loop 15: 288 k). The scale holds on the Windows machine.
- **Tokens per point 597 k** (loop 14: 468 k).
- **0.31 points and 0.14 tasks per minute** over the loop's 136.5 minutes (loop 14: 0.70 and 0.25). The loop was half as fast as loop 14. Part of that is the machine: the fast suites take 75–100 s here per call and the whole UI suite 3.5–5.5 minutes in Edge (53 s on Linux in loop 15), and every evaluator runs the first and most run some of the second.
- **Idle: none by the Scheduler's meaning.** Gaps between runs were 3–9 s. Lost time: the ten minutes of run 2 after the Orchestrator's last turn, in which the agent worked and was then cut off (7 % of the loop, Finding 1).
- **Cap:** never near (highest start 23 % under a cap of 85 %). The window was new (0 % at the start). "before" of every run equals the previous "after" (0 → 10 → 16 → 18 → 23 → 27). `.claude/usage.json` now reads 0 %: it was rewritten at 00:31 by this session's status line.
- **Mike's other use of the plan:** none inside the loop's hours. His last interactive session ended at 19:57 (it had proposed the "breaks as an overlay" idea at 19:40, which he then wrote down as a note).
- **The status block's 5-hour estimate** was not replayed: the cap was 58 points away.

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Weighted | Orchestrator's share of tokens | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 19:57–20:37 | 39 m 41 s | 7 | 13 | +10 % (0 → 10) | 8.70 M | 2,877 k | 1.91 M (22 %) | seven of Mike's eight notes; 5 `SendMessage`; whole suite at the end (5 failures → a task); long-term evaluation (2.82 M tokens, 5 tasks queued) |
| 2 | 20:37–21:01 | 24 m 02 s | 1 | 1 | +6 % (10 → 16) | 3.90 M | 1,446 k | 0.26 M (7 %) | "Breaks as overlay" (big) built, evaluated "fix needed", sent back; **killed 10 minutes later, no `RUN ENDED`**, no suite |
| 3 | 21:01–21:27 | 25 m 26 s | 5 | 12 | +2 % (16 → 18) | 2.39 M | 847 k | 1.01 M (42 %) | re-checked and filed the big task; Mike's 20:39 note; the 5 failing UI specs and 5 failing Rust tests (both Windows leftovers) |
| 4 | 21:27–21:48 | 20 m 50 s | 3 | 9 | +5 % (18 → 23) | 5.87 M | 1,841 k | 0.87 M (15 %) | only follow-ups; whole suite passed (151); second long-term evaluation (3.23 M tokens, 3 tasks queued) |
| 5 | 21:48–22:13 | 25 m 10 s | 3 | 7 | +4 % (23 → 27) | 4.01 M | 1,411 k | 0.43 M (11 %) | only follow-ups; whole suite passed (203 s) as the last act |
| **1–5** | | 135 m 09 s | **19** | **42** | **+27 %** | 24.87 M | 8,421 k | 4.49 M (18 %) | |

Run 1 ran 10 minutes past the "about 30 minutes" of `LOOP.md` and one point past the 12.

Agents: **39 Agent calls (13, 4, 10, 6, 6), all with `run_in_background: false`, no `name`, no `model`.** 8 `task-agent`, 6 `quick`, 10 `task-evaluator` (all Sonnet); 6 `big-task-agent`, 7 `deep-evaluator`, 2 `longterm-evaluator` (all Opus). **15 of 39 ran on Opus.** 8 `SendMessage` (5, 1, 1, 1, 0); after each the Orchestrator wrote one line and ended its turn, as `LOOP.md` says. No `Monitor`, no `sleep`, no shell wait, no `next-run`. No Haiku row except the Bookkeeper's. No `quick` hand-back (the shortest: 31 s, 5 tool calls, task done).

Small tasks by who did them: `quick` 6, `task-agent` 2, `big-task-agent` 1 (the scrollbar under the timeline, timeline work).

Where the 42 points came from:

| Source | Tasks | Points |
| --- | ---: | ---: |
| Mike's ten notes (nine became tasks) | 9 | 20 |
| Follow-ups queued by this loop's two long-term evaluations | 8 | 18 |
| Leftovers of the move to Windows, written as `Goal: evaluation` (5 UI specs failing on the machine's date order, 5 Rust tests with stale expectations) | 2 | 4 |

Of Mike's 20 points, 4 are repairs of earlier loop work in his words: "the pulsing dot is touching the Title, introduced in the last few runs" (1 point; the dot was unified in loop 16) and "an old bug that has re-appeared, stuck circles when dragging tasks" (3 points). 2 more are changes of mind about loop 16–18 work ("changed my mind on this" for the Daily header; the break box as one button).

Weighted cost by who (scaled to the measured 27 points of the limit):

| Who | Model | Calls | Tokens | Weighted | Points of the limit | Share | Loop 14 share |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `big-task-agent` | Opus | 6 | 6.71 M | 2,572 k | 8.2 | 30.4 % | 24.4 % |
| `longterm-evaluator` | Opus | 2 | 6.05 M | 1,734 k | 5.5 | 20.5 % | 15.9 % |
| `deep-evaluator` | Opus | 7 | 2.77 M | 1,291 k | 4.1 | 15.3 % | 23.7 % |
| Orchestrators | Sonnet | 5 | 4.49 M | 1,155 k | 3.7 | 13.7 % | 13.8 % |
| `task-agent` | Sonnet | 8 | 3.20 M | 1,000 k | 3.2 | 11.8 % | 18.6 % |
| `task-evaluator` | Sonnet | 10 | 0.82 M | 384 k | 1.2 | 4.5 % | 2.4 % |
| `quick` | Sonnet | 6 | 0.82 M | 285 k | 0.9 | 3.4 % | 0.9 % |
| Bookkeeper (2 passes) | Haiku | 2 | 0.18 M | 26 k | 0.1 | 0.3 % | 0.3 % |

**Opus agents were 66 % of the cost** (loop 14: 64 %). Checking (three kinds of evaluator) 40 %, building 46 %, managing 14 %.

Dearest agents: "Breaks overlay big task" (run 2, `big-task-agent`, 46 API calls, 2.90 M tokens, 1,014 k units — 12 % of the loop, and the one that was cut off); the two long-term evaluations (920 k and 814 k); "Break draggable in timeline" (`big-task-agent`, 485 k, changed no app code); "Frontend duplication refactor" (`big-task-agent`, 467 k).

### Finding 1 — run 2 was ended by Claude Code ten minutes after the Orchestrator's last turn (verified in the run log and two transcripts)

- 20:51:36 the deep evaluator said "fix needed" on the big task (the title drawn on every piece of a joined bar; no test or screenshot showing a break dot). 20:51:41 the Orchestrator sent both fixes to the `big-task-agent` with `SendMessage`, wrote "Waiting for the big-task agent's report on the title and e2e fixes." and ended its turn. That is exactly what `LOOP.md` asks.
- **21:01:43, ten minutes later to the second**, the agent's transcript ends with "[Request interrupted by user]" and the run log's first line reads: `Background tasks still running 10m after the last turn (subagent "Breaks overlay big task"); stopping them. Set CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 to wait indefinitely.` The process ended; the Scheduler started run 3 nine seconds later.
- The agent was in its last step: the fixes were written and it was 131 s into a run of six UI specs. Nothing was lost on disk.
- **What it cost:** the run filed 1 point; the evaluator that had the context never gave its second verdict; run 3 handed the task out again (a fresh `big-task-agent`, 2 m 30 s, which found everything "already built" and added one unit test) and a fresh `deep-evaluator` (4 m 25 s). That second pass was 0.55 M tokens, about 250 k units, close to one point of the limit, plus the ten minutes. The filed outcome line now says "Already built", which hides that it was built in this loop.
- **The same line is the first line of `logs/loop/1013-1425-run-1.log`** (loop 18, run 1, subagent "Planned time rounding"). On Linux, in loops 12–15, agents resumed with `SendMessage` reported back within a minute or two and no such line appears. Whether the ceiling is new in the Claude Code version installed here or was never reached before is not established; the message names the setting, and nothing in `run-loop.py` sets it.
- Every fix sent back to an agent that needs more than ten minutes will end the run this way. In this loop the other seven `SendMessage` fixes took 10 s to 70 s.

### Finding 2 — one of Mike's screenshots was deleted (verified in the console, the Bookkeeper's and the Orchestrator's transcripts)

- Mike's two bug notes carried pasted images: `![img.png](img.png)` (the popup dot) and `![img_1.png](img_1.png)` (the stuck circle).
- 19:57:37 the Bookkeeper wrote both goals with the links unchanged. That was right.
- 19:58:15 run 1's Orchestrator wrote the tasks and **changed the links to `![img.png](Images/img.png)` and `![img_1.png](Images/img_1.png)`**, then removed the goals. `LOOP.md` tells it to keep "image links `![…](Images/…)` included", and it took the example as the form to write. The sweep of `images.py` had not yet moved the images (it leaves a Markdown file alone while it was saved in the last seconds, and the Bookkeeper and the Orchestrator had been writing for 40 s).
- 19:58:18 the console: "deleted img.png: no Markdown file links to it". No file linked `img.png` any more and it was over ten minutes old.
- 19:58:28 the Orchestrator noticed, moved `img_1.png` to `Images/img-1013-1957b.png` by hand and wrote "(screenshot img.png was missing on disk)" into the task.
- **Effect:** the `quick` agent fixed the popup dot without the picture ("the screenshot was lost, so I assumed the broken case is the non-pausable dot (break or not tracking) … If the dot touches the title there too, the cause is elsewhere"). A pending note exists ("Popup dot gap on break and idle"). Whether the fix hits the case Mike saw is open.
- **The image is not gone:** WebStorm had added both files to the git index. `git cat-file -s ":Project Overview/img.png"` answers 3,580 bytes. `git show ":Project Overview/img.png" > "Project Overview/Images/img-1013-1957.png"` brings it back.
- A second thing kept the other picture from being used: the deep evaluator of the stuck-circles fix wrote "The screenshot: not viewed. My rules say open nothing in `Project Overview/`". The implementer did open it.

### Finding 3 — the loop's agents edited the loop's own scripts while it ran (verified in three transcripts and by modification time)

- `loop.py eval-due` lists changed files under `CODE_DIRS`, and `scripts` is one of them. So the long-term evaluator reads the loop's scripts and writes findings about them.
- **Run 2, 20:38:** the `quick` agent changed `scripts/loop.py` (`eval-due` now skips `.output` and `screenshots`), `playwright.config.ts` (`PW_CHANNEL`) and `package.json` (`test:ui:edge`), as the first evaluation had asked. It did not run `eval-due` afterwards. `loop.py` is started fresh on every call, so the running loop used the changed file from then on.
- **Run 5, 21:49:27:** a `task-agent` rewrote imports in `scripts/run-loop.py` and `scripts/loop_status.py` with `sed -i` (the paths `DIR`, `STATE`, `USAGE`, `WRAPUP` now come from `loop.py` instead of being built again). Its evaluator ran `python scripts/loop_status.py` and loaded `run-loop.py` as a module to see that the imports resolve. The running Scheduler had both files in memory, so it was not affected.
- All three files compile (`python -m py_compile`, run for this review), and the diff reads as correct. **But nobody has run a loop with these scripts**: the next loop is the first test of the changed `run-loop.py`.
- These edits sit in the same uncommitted diff as Mike's own work on the Windows port, so `git diff` does not show which lines are whose.
- The first evaluation also gave the cleanest finding of the loop: the temporary Edge config and the debug spec that loop 18 had left in the tree.

### Finding 4 — two long-term evaluations, a fifth of the loop, and 43 % of the points (verified from `eval-due`, `TASKS.md` and the token tables)

- **Run 1, 20:34:** `DUE - 37 points since 2026-10-13 13:03 (a big task: the whole codebase)`. The 37 points were loops 16–18 and the work of Mike's interactive session in the afternoon, plus run 1. 36 API calls, 2.82 M tokens, 814 k units, about 2.6 points of the limit. It queued 5 tasks, 11 points.
- **Run 4, 21:44:** due again after 23 points. 36 API calls, 3.23 M tokens, 920 k units, about 2.9 points of the limit. It queued 3 tasks, 7 points.
- `Loop-15.md` expected "about 1–2 points of the limit" each. Both read the whole codebase here, the first because a big task had been filed.
- **All 8 follow-ups were done inside the loop** (runs 2–5). The follow-up queue was 0 before the loop and is 0 after it. The counter stands at 7 of 18.
- **Runs 4 and 5 did nothing else:** 16 points for 3,252 k units, 9 of the loop's 27 points of the limit. With the two evaluations' own cost, the cycle "evaluate, then do what the evaluation asks" was about 4,100 k units, **close to half the loop**. Mike's nine tasks, with their evaluations and the Orchestrators of runs 1–3, were the other half.
- What the follow-ups did: removed dead state (`frozen_secs`), merged duplicated lookups and constants, shared helpers in the tests, corrected `PROJECT.md`. Every evaluator accepted them as behaviour-unchanged; the last one saw three screenshots and the whole suite passed afterwards.
- **One follow-up went to the wrong agent by `LOOP.md`'s own rule:** "Frontend duplication refactor" was briefed as "medium, behaviour unchanged refactor, touches timeline source files" and given to the Opus `big-task-agent` (467 k units). `LOOP.md` sends behaviour-unchanged refactoring to the Sonnet `task-agent`, "even inside the timeline files", and only its evaluation to Opus. Run 4 followed the rule for the same kind of task.

### Finding 5 — `test.py ui` as written in `LOOP.md` does not run on this machine, and each agent found the way round by itself (verified in the transcripts)

- Playwright's own Chromium is not installed here; a bare `python scripts/test.py ui` fails every test with "Executable doesn't exist". Up to 20:38 the way round was `bunx playwright test -c pw-edge.tmp.config.ts`, a temporary config left in the tree by loop 18; from run 2 on it is `PW_CHANNEL=msedge python scripts/test.py ui`.
- **Four evaluators first ran the bare command, saw everything fail, and then looked for the cause** (run 1's first evaluator; the deep evaluators of runs 2, 4 and 5). Run 5's deep evaluator lost about a minute and then ran the eight specs twice (2 × 134 s). **Run 4's deep evaluator gave up**: "the UI run failed because of the environment, so I have no new screenshots of Settings > Appearance … Task B: I can't fully check it."
- **Run 4's Orchestrator then filed that task on its own test run**: it read the memory file, re-created `pw-edge.tmp.config.ts` (the file run 2 had just removed as a follow-up), ran the whole suite (151 passed), deleted the config and filed both tasks. `LOOP.md`: "Your own test run or a look at the file is not a verdict." Nobody looked at the reworked Appearance card in run 4; run 5's deep evaluator opened `settings-vibrancy.png` for a later task.
- **Where the agents get the way round:** the auto-memory of this project (`~/.claude/projects/…/memory/windows-machine-test-setup.md`), written by Mike's interactive sessions. `claude -p` loads it for the loop's processes too. Run 1's evaluator: "My memory file records the same five failing on 2026-10-13". That file still described the temporary config after run 2 had replaced it; it was corrected in this session.
- **The fast suites were red through runs 1 and 2 and most of run 3**: five Rust tests failed (four in `day::tests`, one in `tracking::tests`). The evaluators of those runs accepted work with "the known baseline". Run 3 made them a task: the tests were stale (they still expected the quarter-hour floor of the day's start that loop 18 removed, when `cargo test` could not start on this machine). The agent changed only test expectations; the evaluator checked each against `PROJECT.md` and the code.
- **The whole suite found five failures at the end of run 1**: four date assertions that expect "Oct 23" where this machine writes "23 Oct", and the leftover debug spec. Run 3 made the specs accept both orders and deleted the debug spec. From 21:19 on the suite is green here.

### Finding 6 — "Break task should also be draggable" was filed as three points with no change to the app (verified in the transcript; the reading of the note is this review's)

- Mike: "Break task should also be draggable (like the task) so you can drag and drop it in the timeline".
- The `big-task-agent` (4 m 18 s, 485 k units): "Break blocks on the timeline can already be dragged, so I changed no app code, only added tests." It added three shared cases, a unit test and an e2e test. The evaluator accepted; a pending note asks Mike to try dragging a break block.
- **The note can be read another way**: a task is dragged from the list onto the timeline, and the Break ("like the task") should be too, for example from the break box. Nobody asked. When a note says something "should be" possible and the agent finds it already is, the note was probably about something else; `LOOP.md` has Agent Questions for that.
- The same shape, smaller: "The stats in Daily and Monthly" was read as the Weekly and Calendar tabs. There the evaluator flagged it and it reached Mike as the pending note "Show Statistics on Weekly and Calendar".

### Smaller observations

- **Verdicts:** 17 evaluator calls for 19 tasks. 2 "fix needed" (the scrollbar task: a stale comment; the big task: no test, repeated titles), 3 "accept" with an addition asked for (a visible cue that the break box resumes; a replacement test for the Daily header; a leftover comment), 1 "cannot fully check" (above), the rest "accept". The scrollbar fix and the resume cue each went back to the same evaluator and got "accept". The Daily header's replacement test was added and its spec run, then filed, which `LOOP.md` allows. Loop 14: 9 "fix needed" in 21.
- **Screenshots:** of eight tasks that change what a view shows, an evaluator opened a screenshot for four (scrollbar, breaks overlay, Daily header, frontend refactor). Not for the popup dot (no popup shot exists), the stats button, the break box as a button ("No screenshot shows the break box") and the resume cue. Each of those four has a pending note.
- **Parallel agents:** at most three at once (run 1: `quick` + `big-task-agent` + `task-agent`), never two `big-task-agent`s. Every UI-running evaluator ran with no other agent editing `src/`. In run 5 a `deep-evaluator` and a `task-evaluator` ran the fast suites side by side.
- **`PROJECT.md` in two agents of one batch, twice** (run 1's first batch: one `Edit`, one `sed -i`; run 5: two `sed -i` four minutes apart). All edits are in the file. One check failed in a neighbour's files (run 5: cargo compile errors while the other agent was mid-edit; a rerun passed).
- **How long Mike's notes waited:** the eight of 19:57 were goals at 19:57:37, tasks at 19:58:17 and filed at 20:04, 20:04, 20:08, 20:18, 20:18, 20:28, 20:28 and 21:09 (the big one, 72 minutes, of which about 20 are Finding 1). **The two of 20:39 waited 22 minutes to become a task** (goals at 20:39:47, read by run 3 at 21:02) and the Daily header was filed at 21:12. No Orchestrator re-read `GOALS.md` after its first command.
- **The standing wish** "If you are out of tasks try to verify the fixes or improve testing" (`G-1013-2039a`): run 3 set it to blocked with `Edit`, run 5 set it back to open as its last step, as `LOOP.md` asks. Nothing was done for it. It is the only goal for the next loop.
- **The Orchestrator's own writes:** `GOALS.md` twice with `Edit` for that status (there is no command); `TASKS.md` once with `Edit` after its `cat >>` was refused; `pw-edge.tmp.config.ts` created and removed in run 4. No source file was edited by an Orchestrator; no task left `TASKS.md` except by `loop.py done`.
- **Refusals:** 2 `git` denials, both `task-evaluator`s trying `git diff` to see the old code (they went on by reading the new code); 1 Bash append to `TASKS.md` refused in run 4 (cause not established); 1 `sed -i` on `GOALS.md` refused in run 5 by the auto-mode classifier after 20 s ("judged this action dangerous (it gave no explanation)"). Each time the same edit was made with the Edit tool.
- **`goal-taken`:** ten ids, each removed at the first call. **Goal counts in `RUN ENDED`:** right in runs 3–5; run 1 named the open tasks instead and missed nothing (the two notes came later).
- **Pending notes:** 8 new, all written with `loop.py verify`, titles of four to seven words; 29 before the loop, 37 after.
- **Bookkeeper:** two passes (33 s and 15 s, 0.18 M tokens, 0.3 %), both with work, both with `goal-add`; the quotes in its commands are Mike's lines unchanged.
- **Briefings with line numbers:** the follow-ups, copied from the evaluations' findings ("timelineDrag.svelte.ts:208,218,402"), and one `SendMessage` ("PROJECT.md … ~line 145"). No `Read` of `PROJECT.md` without a range.
- **Sizes:** "Rust duplication in day.rs" (medium) took its agent 66 s; "Stats animation" (small) changed four source files; "Break draggable" (medium) changed none.
- **Mike's app:** there is no app log under `logs/` on this machine, so whether `tauri dev` was open, and whether it restarted on the loop's Rust saves, cannot be told from the files.
- **One `RUN ENDED` per log in runs 1, 3, 4, 5**, with the usual waiting lines before it; none in run 2.

### Since the last review: loops 16, 17 and 18 (from the consoles, run logs and token tables; not reviewed in depth)

| Loop | Time (13 Oct) | Budget | Runs | Filed | 5-hour | Weighted | What happened |
| ---: | --- | --- | ---: | --- | ---: | ---: | --- |
| 16 | 12:39–13:09 | 0.5 h, 80 % | 2 | 6 tasks, 14 points | +6 % | 2,200 k | **`task-agent` and `big-task-agent` did not exist**: an unquoted ": " in the `description` of their files dropped them without an error. The Orchestrator used five `general-purpose` agents instead (54 % of the cost) and blocked four tasks. "The UI suite and cargo tests could not run here." |
| 17 | 13:55–14:24 | 1 h, 85 % | 1 | 0 | +1 % | – | the same; three tasks written and blocked; Mike stopped it after 29 minutes |
| 18 | 14:25–15:36 | 1 h, 85 % | 2 | 3 tasks, 7 points | +13 % | 3,307 k | agent files fixed at 14:23. **Run 1 ended by the ten-minute ceiling** (Finding 1). One `big-task-agent` call, "Planned time rounding", cost 1,407 k units (31 minutes, 4.45 M tokens). 472 k units per point. |

Between loop 18 and loop 19 an interactive session of Mike's did the queued low-priority tasks and one new one (five entries in `Archive/Completed/2026-10-13.md`, 16 points; they count in the first `eval-due` of loop 19) and wrote three suggestions at 17:22.

---

## What Changed

`Loop-15.md` changed nothing in the loop and made six recommendations. **None of them was applied.** The loop's files did change between that review and loop 19, all for the move to Windows and none with a prediction: `python3` → `python` in `LOOP.md`, `SCHEDULER.md`, `BOOKKEEPER.md` and the evaluators' files; quoted `description` lines in three agent files; in the scripts a retry around file replacement (`retried`), the lock, the process group and `taskkill` for Windows, the transcript folder's name, the status line's command. These are uncommitted, as are the three script edits the loop made itself (Finding 3).

What the port did, seen in loops 16–19: the loop runs on Windows; the console, the token tables, the lock and the image sweep work; no "another loop is already running", no `PermissionError` in a run log. What it did not cover is in Findings 1 and 5.

`Loop-15.md`'s list "Not changed — expect these again", tested on loop 19:

- **A survey goal closed quickly and sized medium:** *could not tell*. The one goal of that kind ("try to verify the fixes or improve testing") was not started. The neighbouring case, a task filed at 3 points with no change to the app, did occur (Finding 6).
- **The whole UI suite skipped at the end of a run that changed `src/`:** *did not recur*. Runs 1, 4 and 5 ran it; in run 3 the triage agent ran it after the last source change; run 2 was killed before its end. It was green as the loop's last act.
- **A loop that runs out of work in minutes:** *loop 17 yes* (though its cause was the missing agents), *loop 19 no*: work for the whole budget.
- **Goals added mid-run wait for the next run:** *recurred*, 22 minutes.
- **"Fix needed" for a UI test a refactoring broke:** *did not recur* (0 of 2).
- **A task filed on "incomplete" or "cannot check":** *recurred once* (run 4, on the Orchestrator's own suite run).
- **Orchestrators above 0.8 M tokens after several send-backs:** *recurred*: run 1 1.91 M (5 `SendMessage`, 40 minutes), run 3 1.01 M, run 4 0.87 M.
- **Vite errors in Mike's window:** *could not tell* (no app log here).
- **A long-term evaluation of about 1–2 points of the limit every 18 points, queuing three or four follow-ups:** *dearer*: 2.6 and 2.9 points, 5 and 3 tasks.

Against "what a good next loop looks like" in `Loop-15.md`:

| Mark | Result |
| --- | --- |
| Work for the whole budget, waiting under a quarter | yes: 35 s of waiting |
| Nothing filed reported wrong by Mike for a reason the note covered; no pending note answered with a bug an evaluator marked "done" | could not tell: he has answered none of the 37 notes and wrote nothing after 20:39 |
| Every visual task: agent and evaluator each ran a UI spec and opened a screenshot | no: an evaluator opened one for 4 of 8 |
| No task text narrower than its note | none found; one note possibly misread (Finding 6) |
| A task that changed no file filed as small | no: "Break draggable" changed no app file and is medium |
| The whole UI suite green as the last act of every run that changed `src/` | 3 of 5 runs by the Orchestrator, 1 by an agent, 1 run killed; green at 22:13 |
| Cost per point ≤ 153 k (0.40 %), per task ≤ 429 k (1.12 %) | 201 k (0.64 %) and 445 k (1.42 %), at 2.2 points per task |
| At least 0.25 tasks and 0.6 points per minute | 0.14 and 0.31 |
| Opus ≤ 64 %; checking under 42 % | 66 %; 40 % |
| "Fix needed" in at most a quarter, none for a failing UI test, each followed by an "accept" from the same evaluator; no source file edited by an Orchestrator | 2 of 17; none; one of the two got its "accept" from a fresh evaluator because the run was killed; none |
| A note becomes a task within about five minutes; goal count in `RUN ENDED` right | 40 s for the first eight, 22 minutes for the two written mid-run; right |
| ≤ 4 Sonnet agents and 1 `big-task-agent`, one UI evaluator at a time, no file in two agents' lists | yes; yes; `PROJECT.md` twice |
| Still true: claimed = filed, no task removed except by `loop.py`, no Haiku for task work, all Agent calls blocking, no `Monitor` / `sleep` / `git` beyond a denial, goals by `goal-add`, `goal-taken` at the first call, Bookkeeper under 6 %, "before" = previous "after", no repair on Mike's data | all yes except: 40 claimed against 42 filed (run 2 wrote no `RUN ENDED`); 2 `git` denials; "repair on his data" could not be told |

Not predicted by anyone:

- A run ended by Claude Code's ten-minute limit on background agents in `-p` mode.
- An image deleted because an Orchestrator "corrected" its link to the form `LOOP.md` shows.
- Loop agents editing `run-loop.py`, `loop.py` and `loop_status.py`.
- The loop's processes reading the project's auto-memory, and acting on a line of it that was out of date.
- Agent files silently dropped for an unquoted colon (loops 16 and 17).
- The auto-mode classifier refusing a `sed -i` on `GOALS.md`.

---

## User Concerns

Mike started this session with `/loop-analysis` and had said nothing more when this file was written. There was no `Notes.txt`. Following his standing request from `Loop-13.md`, the usage by agent type is in the summary he was given.

What he wrote during the loop that bears on it:

1. **"introduced in the last few runs"** and **"an old bug that has re-appeared"** (his two bug notes of 19:57). This is his concern of `Loop-12.md` again: "we are failing to fix and are actually returning back again and again to the same issues". 4 of his 20 points in this loop repaired earlier loop work. The stuck-circle fix names a cause that no test reaches (the tests turn animations off) and rests on reading the code; it is in the pending notes for him to try.
2. **"If you are out of tasks try to verify the fixes or improve testing"** (20:39). The loop did not get to it: the queue was never empty of follow-ups until the last minute. It will be the first thing the next loop does, and it is the kind of goal `Loop-15.md` saw closed by two minutes of `grep`. 37 pending notes are what "verify the fixes" would start from; most need the real app, which no agent can open.
3. **"changed my mind on this"** (20:39, the Daily header). Done in 33 minutes from the note, 22 of them waiting for run 2 to end.

Open from earlier files: **"should we bump the Orchestrator model as well or not needed?"** (`Loop-13.md`). This loop's Orchestrator mistakes: the rewritten image link (it followed `LOOP.md`'s example), filing on its own test run, one follow-up sent to Opus against the rule, one note possibly misread without asking. The first is the instruction's fault. The five Orchestrators cost 3.7 points of the limit of 27.

Standing preferences that showed: he works on two machines and expects the loop to run on both.

---

## Changes

**Nothing in the loop was changed in this session** (no script, `LOOP.md` or agent file).

Changed outside the loop:

- `Loop-Analysis.md`: the Windows paths and commands, and six things to look for (the ten-minute ceiling, image links rewritten by an Orchestrator, loop agents editing `scripts/`, the auto-memory read by the loop's processes, agent types missing from a session, loops that ran without a review).
- The memory note `windows-machine-test-setup.md`: it told readers to create a temporary Edge config and listed failures that loop 19 fixed. It now names `PW_CHANNEL=msedge python scripts/test.py ui`. **Expected:** no agent creates `pw-edge.tmp.config.ts` again. **To check:** `grep -l "pw-edge" ` over the next loop's transcripts.

Recommended, for Mike to decide:

1. **Lift the ten-minute ceiling for the loop's processes** (Finding 1): set `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` in the environment `run-loop.py` gives each `claude -p`. The Scheduler's own 75-minute limit still ends a run that hangs. The setting's name comes from Claude Code's message and has not been tried. *Expected if done:* no run log starting with "Background tasks still running"; every run ends with `RUN ENDED`.
2. **Reword the image sentence in `LOOP.md`** (Finding 2): "copy the note's `>` lines exactly as they stand in the goal, image links untouched; never change the path of a link". And bring `img.png` back from the git index if the popup fix needs it.
3. **Keep the loop's scripts out of the loop's hands** (Finding 3): drop `scripts` from `CODE_DIRS` in `loop.py`, or add `Edit(scripts/**)` to `OFF_LIMITS`. Then read the three script diffs once before the next loop.
4. **Make `test.py ui` choose Edge by itself where Playwright's Chromium is missing** (Finding 5), so that `LOOP.md` and the evaluators' files are true on both machines. *Expected:* no bare `test.py ui` that fails every test; no "cannot check … because of the environment".
5. **Ask Mike what "Break task should also be draggable" meant** (Finding 6), and add to `LOOP.md`: an agent that finds the wished behaviour already there writes an Agent Question instead of filing the task at its size.
6. **Let evaluators open an image the note links** (one exception to "open nothing in `Project Overview/`").
7. **Decide how much of a loop the long-term evaluation may take** (Finding 4): half of this one. Options: due every 30 points instead of 18; "the whole codebase" only when Mike asks; follow-ups done only when no note of his is waiting.
8. Carried from `Loop-15.md`, all still open: a rule for survey goals (now due: the standing wish is next); `PROJECT.md` to one agent of a batch; commands `loop.py goal-status` and `loop.py drop`; `loop.py done` reporting goals that are not yet tasks, so that a note written mid-run is seen; which rule wins for "cannot check".

For Mike to try or answer now:

- **The popup dot**: does it still touch the title, and in which state (running task, break, not tracking)? The fix assumed break or not tracking.
- **Dragging the running task and dropping it**: is the stuck circle gone?
- **Short breaks as dots on the bar**, in a light scheme too; hover a dot; zoom until a break becomes a segment again.
- The other six notes of 13 Oct 20:04–21:09 in `PENDING-VERIFICATION.md`, and the three suggestions of 17:22 in `LIVE-NOTES.md` (two small timeline bugs "to decide", one "not recommended").
- `git diff scripts/` before the next loop.

### Not changed — expect these again in the next loop

- A run that ends without `RUN ENDED` whenever a fix sent back with `SendMessage` takes its agent more than ten minutes; its task handed out again by the next run.
- A pasted image deleted when its note becomes a task in the first minute of a loop.
- Loop scripts edited by follow-ups of the long-term evaluation.
- A bare `test.py ui` failing on Windows in each new evaluator, and a "cannot check" now and then.
- The first run turning "try to verify the fixes or improve testing" into tasks with its own acceptance criteria, closed quickly, with no one opening the app.
- Notes written mid-run waiting for the run to end (here 22 minutes).
- A long-term evaluation of about 2.5–3 points of the limit every 18 points on this codebase, and runs made only of its follow-ups. The counter stands at 7.
- `PROJECT.md` edited by two agents of one batch.
- Orchestrators above 0.8 M tokens in runs with several send-backs.

### What a good next loop looks like, in figures

- Every run log ends with one `RUN ENDED`; none starts with "Background tasks still running".
- Every image linked in a note is in `Images/` after the loop and linked from the filed task.
- No file under `scripts/` modified during the loop's hours.
- Nothing filed in the loop reported wrong by Mike for a reason the note covered; of the 37 pending notes, none answered with a bug an evaluator had marked "done".
- Every task that changes what a view shows: an evaluator ran its specs and opened a screenshot, or a pending note says what could not be seen. No task filed on "cannot check".
- A task that changed no app file filed as small, or asked about.
- The whole UI suite green as the last act of every run that changed `src/`, `src-tauri/src/` or `e2e/`; the fast suites green from the first run on.
- Cost per task at or under 445 k weighted units (1.42 % of the limit) and per point at or under 201 k (0.64 %) on this machine; give both, with points per task. Loop 14's 429 k and 153 k remain the Linux figures.
- At least 0.14 tasks and 0.31 points per minute here.
- Opus at or under 66 % of the cost; the long-term evaluations under 15 %; follow-ups under a third of the filed points while notes of Mike's are waiting.
- "Fix needed" in at most a quarter of the evaluations, each followed by an "accept" from the same evaluator before `done`; no source file edited by an Orchestrator.
- A note written mid-run becomes a task within about five minutes.
- At most four Sonnet agents and one `big-task-agent` at once, one UI-running evaluator at a time, no file in two agents' lists.
- Still true: claimed and filed points equal, no task removed from `TASKS.md` except by `loop.py`, no Haiku for task work, all Agent calls blocking, no `Monitor`, no `sleep`, no `git` beyond a denial, every goal by `goal-add`, every `goal-taken` at the first call, Bookkeeper under 6 %, "before" equal to the previous "after".
