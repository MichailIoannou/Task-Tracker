# Loop 20 — review

Written 2026-10-14 (about 08:25–09:15) by Claude (interactive session with Mike, started with `/loop-analysis`, model Opus 5.5, effort medium). Loop 20 ran 2026-10-14 01:49:26 – 06:49:36 (EEST) on the Windows machine: preset 5 h, stop at 90 % of the 5-hour limit, **agent** Bookkeeper, with Mike's first **notes for the Orchestrator** ("I am asleep while this loop runs. Never mark a goal or task blocked because of a question …"). It ended on its time budget ("STOP - time budget reached after 6 run(s) - 5:00 of 5 h"). The last run ended at 04:41; **the loop then waited 2 h 08 min with nothing to do**. No loop was running when the data was read (`ps -ef | grep run-loop`: only the grep's own shell).

Sources: `.claude/loop-state.json` (`{"loop": 20, "started": 1791931766, "hours": 5.0, "max_usage": 90.0, "runs": 6, "bookkeeper": "agent"}`), `Console-20.txt` ("the loop ended"), `Token Usage/2026-10-14.md` (the whole file, 141 lines), the six `logs/loop/1014-0149-run-*.log`, the four `logs/loop/bookkeeper-agent-0*.log`, the six Orchestrator transcripts (`6c55e056…`, `2f1510e2…`, `387578d7…`, `e9b7ee4d…`, `fcdf934c…`, `27131df2…`) with their 31 sub-agent transcripts (each sub-agent's `SubagentHandback` message read), the first Bookkeeper transcript (`8672e53e…`), Mike's three interactive sessions of the night (`60157237…` the loop-19 review, `02b73a05…` a bug fix and the break drag, `09c0683a…` the UI Kit note and the notes feature), `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `LIVE-NOTES.md`, `LOOP-NOTES.md`, `PENDING-VERIFICATION.md`, the folder `../Task-Tracker-UI-Kit`, file modification times. There was no `Notes.txt`. Nothing was run for this review except read-only commands and `python -m py_compile` on three scripts (all compile).

Words used below are those of `Loop-19.md`: a *run* is one Orchestrator process; *points* are task sizes (small 1, medium 3, big 6); the *cap* is the 5-hour percentage from which no new run starts; a *pass* is one Bookkeeper process; *points of the limit* are percentage points of the 5-hour limit; *weighted cost* is tokens at list price (input 1, cache write 2 for the Orchestrator's rows and 1.25 for every other row, cache read 0.1, output 5; Opus × 5/3, Haiku × 1/3). A *follow-up* is a task with `Goal: evaluation`. The *whole suite* is `test.py ui` without spec names. The *UI Kit* is Mike's big note of 01:40: a second project, `Task-Tracker-UI-Kit`, next to this repository.

---

## Analysis

### Summary

Six runs back to back from 01:49 to 04:41 (2 h 52 min), then 2 h 08 min of waiting for work. **15 tasks and 49 points were filed for 41 points of the 5-hour limit.** Mike's three notes became six tasks (28 points), all filed; his standing wish of loop 19 became one small task (1 point); the two long-term evaluations queued eight follow-ups (20 points), all filed. The whole UI suite passed at the end of every run that changed this app (runs 2–6). Every run log ends with one `RUN ENDED`; no run was cut off.

What matters, in order of weight:

1. **The UI Kit took a third of the loop and three of its four parts were never looked at in a browser** (Finding 1). It is 24 points, 5,559 k weighted units, all Opus. The Orchestrator also condensed Mike's 45-line note into 12 lines in the task, and the full text now exists in no project file.
2. **Evaluate-then-follow-up was again close to half the loop** (Finding 2): 45 % of the weighted cost, 41 % of the points. In the course of it, two old suggestions Mike had marked "to decide" were built, and one of them changed how the timeline moves a planned block.
3. **The loop ran out of work at 04:41 and waited 43 % of its budget** (Finding 3). Run 1 had used up the standing wish "verify the fixes or improve testing" in ten seconds, as a single small task.
4. **The loop's agents edited `run-loop.py` twice more** (Finding 4). The bare `test.py ui` still failed nine times (Finding 5).
5. **Opus was 80 % of the cost** (66 % in loop 19).

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–6) | 01:49:26–04:41:00 | 6 | 841 | 51.82 M | 4 % → 45 % |
| Empty runs | – | 0 | – | – | – |
| Waiting for work | 04:41:05–06:49:36 (128.5 min) | – | – | – | – |
| Bookkeeper, 4 passes (Haiku, agent kind) | 01:49:32, 02:35:06, 03:34:33, 04:28:27 | – | 13 | 0.18 M | inside the runs' figures |
| **Loop 20** | 5 h 00 min of 5 h | 6 | 854 | 52.00 M | **+41 % measured** (week 15 % → 18 %) |

- **Points: 49 by title size, 47 claimed** (run 6 claimed 4 for two medium tasks, 6). 4 small, 7 medium, 4 big. **3.3 points per task** (loop 19: 2.2, loop 14: 2.8).
- **0.84 % of the 5-hour limit per point, 2.73 % per task** (loop 19: 0.64 % and 1.42 %).
- **Weighted cost: 16,329 k units; 333 k per point, 1,089 k per task** (loop 19: 201 k and 445 k). Per point 66 % dearer, per task 2.4 times.
- **One point of the limit held about 398 k weighted units** (loop 19: 313 k, loop 14: 382 k, loop 13: 371 k). Per run it ranged 306 k–480 k. The scale is looser than `Loop-19.md` suggested; compare by the percentage first.
- **Tokens per point 1.06 M** (loop 19: 597 k).
- **Speed while working: 0.29 points and 0.087 tasks per minute** over the 171.6 working minutes (loop 19: 0.31 and 0.14). Over the whole 300 minutes: 0.16 points per minute.
- **Idle: 128.5 minutes, 43 % of the loop**, all after run 6 (Finding 3). Gaps between runs were 4–8 s.
- **Cap:** never near (highest start 40 % under 90 %). "before" of every run equals the previous "after" (4 → 5 → 17 → 23 → 36 → 40 → 45). The 4 % at the start was Mike's evening sessions. The window reset during the wait: the console's last line reads 0 %, and `.claude/usage.json` (rewritten at 08:25 by this session's status line) has a window ending 11:40.
- **Mike's other use of the plan:** none inside the loop's hours. His three interactive sessions ended at 01:48:08, 01:48:10 and 01:48:11 (the third file's time of 07:37 is a late write; it has no API call after 01:49).

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Weighted | Orchestrator's share of tokens | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 01:49–01:54 | 4 m 50 s | 1 | 1 | +1 % (4 → 5) | 0.49 M | 175 k | 0.36 M (74 %) | the standing wish as one small task (unit tests for two files); it read `GOALS.md` 20 s before Mike's three notes arrived |
| 2 | 01:54–02:38 | 44 m 23 s | 3 | 10 | +12 % (5 → 17) | 15.89 M | 4,947 k | 1.63 M (10 %) | drag over blocks (`big-task-agent`, 1,443 k), hover colour, UI Kit 1/4 ("fix needed", then accept); whole suite; long-term evaluation (3.87 M tokens, 4 follow-ups queued) |
| 3 | 02:38–03:05 | 27 m 02 s | 3 | 15 | +6 % (17 → 23) | 7.61 M | 2,646 k | 0.74 M (10 %) | UI Kit 2/4 and 3/4 (neither seen in a browser), swap code removed; three bare `test.py ui` (2 min) before the whole suite with Edge |
| 4 | 03:06–03:46 | 40 m 55 s | 3 | 10 | +13 % (23 → 36) | 15.90 M | 5,070 k | 1.45 M (9 %) | three agents at once; UI Kit 4/4 and two follow-ups each "fix needed", then accept; `run-loop.py` edited; whole suite; second long-term evaluation (5.42 M tokens, 4 follow-ups queued) |
| 5 | 03:47–04:15 | 28 m 51 s | 3 | 7 | +4 % (36 → 40) | 7.63 M | 1,923 k | 0.92 M (12 %) | only follow-ups; `run-loop.py` edited again (03:54); one "fix needed"; whole suite |
| 6 | 04:16–04:41 | 24 m 56 s | 2 | 6 | +5 % (40 → 45) | 4.31 M | 1,530 k | 0.52 M (12 %) | only follow-ups; one changed the timeline's rule for moving a planned block; whole suite; queue empty |
| **1–6** | | 171 m 37 s | **15** | **49** | **+41 %** | 51.82 M | 16,292 k | 5.62 M (11 %) | |

Runs 2 and 4 ran 14 and 11 minutes past the "about 30 minutes" of `LOOP.md`.

Agents: **31 Agent calls (2, 6, 6, 7, 6, 4), all with `run_in_background: false`, no `model`.** 5 `task-agent`, 4 `quick`, 5 `task-evaluator` (all Sonnet); 6 `big-task-agent`, 9 `deep-evaluator`, 2 `longterm-evaluator` (all Opus). **17 of 31 ran on Opus.** 14 `SendMessage` (1, 3, 0, 5, 4, 1); after each the Orchestrator wrote one line and ended its turn. No `Monitor`, no `sleep`, no shell wait, no `next-run`. No `quick` hand-back.

Where the 49 points came from:

| Source | Tasks | Points | Weighted (build + evaluation) |
| --- | ---: | ---: | ---: |
| Mike's three notes of 01:40 (drag over blocks, hover, UI Kit in four parts) | 6 | 28 | 7,472 k (UI Kit alone 5,559 k) |
| Mike's standing wish of 13 Oct 20:39 | 1 | 1 | 68 k |
| Follow-ups queued by this loop's two long-term evaluations | 8 | 20 | 4,666 k, plus 2,638 k for the two evaluations |
| Orchestrators, Bookkeeper | | | 1,487 k |

Weighted cost by who (scaled to the measured 41 points of the limit):

| Who | Model | Calls | Tokens | Weighted | Points of the limit | Share | Loop 19 share |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `big-task-agent` | Opus | 6 | 19.21 M | 6,379 k | 16.0 | 39.1 % | 30.4 % |
| `deep-evaluator` | Opus | 9 | 12.82 M | 4,056 k | 10.2 | 24.8 % | 15.3 % |
| `longterm-evaluator` | Opus | 2 | 9.29 M | 2,638 k | 6.6 | 16.2 % | 20.5 % |
| Orchestrators | Sonnet | 6 | 5.62 M | 1,450 k | 3.6 | 8.9 % | 13.7 % |
| `task-agent` | Sonnet | 5 | 5.47 M | 1,222 k | 3.1 | 7.5 % | 11.8 % |
| `quick` | Sonnet | 4 | 1.09 M | 337 k | 0.8 | 2.1 % | 3.4 % |
| `task-evaluator` | Sonnet | 5 | 0.44 M | 212 k | 0.5 | 1.3 % | 4.5 % |
| Bookkeeper (4 passes) | Haiku | 4 | 0.18 M | 37 k | 0.1 | 0.2 % | 0.3 % |

**Opus agents were 80 % of the cost** (loop 19: 66 %). Checking (three kinds of evaluator) 42 %, building 49 %, managing 9 %.

Dearest agents: the second long-term evaluation (1,543 k), "Fix timeline drag over blocks" (1,443 k), "UI Kit 4/4" (1,420 k), the first long-term evaluation (1,095 k), "UI Kit part 1" (1,021 k), "UI Kit 2/4" (977 k), "Evaluate duplication clean-up" (910 k, a `deep-evaluator` for a behaviour-unchanged Sonnet task).

### Finding 1 — the UI Kit: a third of the loop, three parts not seen, the note condensed (verified in the transcripts, `COMPLETED-TASKS.md` and the kit's folder)

- **The note.** Mike shaped it in his session `09c0683a…` (01:28–01:44) and wrote it to `LIVE-NOTES.md`: about 45 lines (goal, deliverable, row layout, eight presentation rules, saving, export and import, fallbacks a–e, rules a–c). Asked there for an estimate, that session answered "roughly 35–50 hours of loop running time, almost all of it the UI Kit". The Bookkeeper passed it to `goal-add` whole at 01:50.
- **The Orchestrator condensed it.** Run 2 (01:55) wrote four tasks and quoted the note in task 1/4 as twelve `>` lines of its own wording, adding "(The note above is condensed from Mike's full text, which the Bookkeeper's goal held …)". Then `goal-taken` deleted the goal. `LOOP.md` asks for the note's `>` lines "unchanged". **The full text is now in no project file**: only in the Bookkeeper's transcript (`8672e53e…`). Parts 2–4 say "see UI Kit 1/4", so every later agent and evaluator worked from the condensed version. Most of the substance survived; some wording did not (for example "what is saved, what is exported and what this app will later read are the same thing").
- **What was built** (`../Task-Tracker-UI-Kit`, 01:55–03:34, four `big-task-agent`s and four `deep-evaluator`s, all Opus, 82 minutes of agent time against the estimate of 35–50 hours): a SvelteKit + Tauri project, a kit format with `kit/` and `default-kit/` (identical, 19 components, three value files, a manifest of 66 elements), a showcase with tabs, search, the font scale and colour swatches, rows with all-states, replay and speed, export and import to `kits/<slug>`, per-element fallback, a safety switch, 19 unit tests. This app has 81 Svelte components outside `ui/`. The note's "every visual element of this app is copied" against its list "fonts, colors/themes, buttons, panels, special components" leaves room to read either way; the kit took the second.
- **Seen in a browser: part 1 only.** Part 1's evaluator ran the showcase in headless Edge, opened five screenshots and found it did not load at all (`structuredClone` on Svelte proxies) and that the save endpoint accepted any origin: "fix needed", fixed, "accept". Parts 2–4: "Nothing has been looked at in a browser: the kit has no e2e tests or screenshots, so how it looks and moves is unverified" (3/4), "nobody has looked at it in a browser yet" (2/4), "Not clicked through in a browser" (4/4, filed outcome). The part that failed was the one that was looked at. Two pending notes ask Mike to run it by hand.
- **Five "Assumed:" lines** came from the kit (contrast thresholds, where an import goes, what the safety switch covers, the "day progress bar", "copy default into kit"), as Mike's notes for the Orchestrator asked.
- **Cost:** 24 points, 5,559 k weighted units, about 14 points of the limit, 34 % of the loop. 232 k per point, below the loop's average because big tasks are cheap per point.
- **A side effect:** the 18 points of parts 2–4 counted towards the next long-term evaluation of *this* repository (Finding 2), although none of them changed a file in it.

### Finding 2 — two long-term evaluations and their follow-ups, 45 % of the loop (verified from `eval-due`, `TASKS.md`, `COMPLETED-TASKS.md` and the token tables)

- **Run 2, 02:35:** `DUE - 18 points since 2026-10-13 21:48 (a big task: the whole codebase)`. 3 m 28 s, 3.87 M tokens, 1,095 k units. Queued 4 tasks, 10 points.
- **Run 4, 03:42:** `DUE - 25 points since 2026-10-14 02:38 (a big task: the whole codebase)`. 18 of those 25 were UI Kit points from the sibling folder. 3 m 57 s, 5.42 M tokens, 1,543 k units (the dearest agent of the loop). Queued 4 tasks, 10 points.
- **All 8 follow-ups were done inside the loop** (runs 3–6). The queue was empty before and after. The counter stands at 13 of 18.
- **Cost of the cycle:** the follow-ups' building and evaluation cost 4,666 k, the two evaluations 2,638 k: **7,304 k, 45 % of the loop, about 18 points of the limit**, for 20 points filed (41 %). Loop 19: about half. Runs 5 and 6 did nothing else.
- **Three of the eight were "fix needed" at first** (duplication clean-up: a `ReferenceError` in the e2e fake, because Playwright serialises `installFakeBackend` and a module constant is not there; simplifications: an unguarded `Object.assign`; addBreak: a stale line in `PROJECT.md`). Each was fixed and accepted by the same evaluator.
- **Follow-ups built two of Mike's open suggestions.** `LIVE-NOTES.md` held, since 13 Oct 17:22, "**Bug to decide:** a planned block in the future cannot be moved later" and "Preview differs from the backend …", both unanswered. The first evaluation's finding "four documented differences between twins … align each" took in both, and run 6's `big-task-agent` aligned them. In its own words: "the clamp of a moved block to `now - tracked` was a bug for a fully planned block: … a fully planned block may move into the future." **That changes the timeline's rules** (Rust and TS) on an assumption; it is written as an "Assumed:" line and in the run log ("Mike should confirm it"). Likewise run 2's Orchestrator wrote a suggestion "Remove the now unused swap code … or keep on purpose" at 02:40, and the evaluation of the same minute queued its removal, done in run 3. **The three suggestion lines are still in `LIVE-NOTES.md`**, describing things that are now done.
- **Behaviour changes inside "behaviour unchanged" follow-ups:** "small simplifications" made `place_task_with` start the day ("this adds the 'started time tracking' log line — the one behaviour change"), given to a Sonnet `task-agent` and checked by a `deep-evaluator`.
- **What the follow-ups did otherwise:** removed the dead swap code (about 300 lines), merged duplicated Rust and TS helpers, moved `addBreak` into `cases.json`, made the theme files inherit their colour formulas, removed 38 redundant viewport calls, tidied the e2e fixtures, and simplified `run-loop.py` (Finding 4).

### Finding 3 — the standing wish was used up in ten seconds, and the loop waited 2 h 08 min (verified in run 1's transcript and the console)

- The only goal at the start was Mike's "If you are out of tasks try to verify the fixes or improve testing" (`G-1013-2039a`, 13 Oct 20:39).
- Run 1's Orchestrator listed `src/lib`, wrote "Untested: newTask.ts, taskPanel.ts. Write a small task." (01:49:41), wrote it, and called `goal-taken`, which **deleted the goal**. A `quick` agent added two test files (6 tests); the evaluator accepted. 4 m 50 s, 1 point.
- From then on nothing held the wish. When the queue was empty at 04:41 the Scheduler waited ("nothing to do; waiting for goals or tasks") until 06:49. **44 notes in `PENDING-VERIFICATION.md`** (37 before the loop, 7 new) were what "verify the fixes" could have started from; none was touched.
- `Loop-19.md` predicted this: "The first run turning 'try to verify the fixes or improve testing' into tasks with its own acceptance criteria, closed quickly, with no one opening the app."
- Run 1 also read `GOALS.md` at 01:49:31, 39 s before the Bookkeeper added Mike's three notes (01:50:10), and did not read it again; they waited for run 2 (01:55:21, 5 minutes).

### Finding 4 — `run-loop.py` was edited twice more by the loop's own agents (verified in the transcripts and by modification time)

- **Run 4** (`quick`, "app.css, e2e helpers, run-loop", follow-up of the first evaluation): `usage_reading` now uses `loop.used(...)`, and the root comes from `loop.py`.
- **Run 5** (`task-agent`, "small simplifications", 03:54:22, the file's present time): `files_hash(*names)` for `inbox_hash` / `work_hash`, one `pick()` for the menu questions, `ORCHESTRATOR_MODEL` / `ORCHESTRATOR_EFFORT` constants. A pending note asks Mike to check "run-loop.py menus after pick() refactor".
- The running Scheduler had the file in memory and was not affected. The file compiles. **The next loop is the first to run this version.** It also contains Mike's own change of 01:47 (the notes for the Orchestrator, below); `git diff` cannot tell the lines apart, because everything since 13 Oct is uncommitted.
- `loop.py` and `loop_status.py` were not touched in this loop (times 13 Oct 20:38 and 21:49, loop 19's edits).

### Finding 5 — the bare `test.py ui` still fails first (verified in the transcripts)

- **Nine bare calls** that failed every test ("Executable doesn't exist") before the agent added `PW_CHANNEL=msedge`: run 3's Orchestrator three times in a row (03:00:25–03:02:24, about 2 minutes, "The UI suite shows a long list of failures"), and six by sub-agents (the deep evaluators of runs 2, 4 and 6, twice in run 6; a `task-agent` of run 5, twice).
- Unlike loop 19, **no agent gave up** ("cannot check") and no Orchestrator filed on its own test run. Every evaluator found the way round, from the memory note or the config's comment.
- **No `pw-edge.tmp.config.ts` was created** (the memory fix of the loop-19 review held). No agent quoted the memory.

### The notes for the Orchestrator (new; Mike's change of 01:47, no prediction)

- At 01:46 Mike asked his session `09c0683a…` to "modify the loop script so I can add notes … I will tell the Orchestrator for this task to skip blocking on questions and just write me assumptions somewhere (I will be sleeping while this runs)". It added `LOOP-NOTES.md`, a menu question and a prompt addition in `run-loop.py`, and a sentence each in `LOOP.md` and `SCHEDULER.md` (01:47:29–01:47:53). The loop started 1 m 30 s later.
- **It worked as meant:** the console printed the note; every Orchestrator prompt carried it; **no goal or task was blocked**; **seven "Assumed:" lines** were written under Agent Questions (five for the UI Kit, two for the timeline rules). One more UI Kit assumption (03:00) landed in the instructions block at the top of `LIVE-NOTES.md`, above "## Bugs", where the Bookkeeper's rules do not look.
- The Bookkeeper woke three times for those lines (02:35, 03:34, 04:28; 6–26 s each, 13 k units in all) and correctly left them alone.
- The cost of "never block" showed in Finding 2: a "bug to decide" was decided by an agent.

### Smaller observations

- **Verdicts:** 14 evaluator calls for 15 tasks (run 2's deep evaluator covered the drag fix and the hover colour together). 4 "fix needed" (UI Kit 1/4, UI Kit 4/4, duplication clean-up, simplifications), 3 "accept" with a fix asked for (unit test order, a `PROJECT.md` line, an e2e test that proved impossible), 7 "accept". Every "fix needed" got its "accept" from the same evaluator before `done`. Loop 19: 2 of 17.
- **Screenshots:** of the tasks that change what a view shows, an evaluator opened one for UI Kit 1/4 (five), the drag fix (two), the colour-token tasks (one each). Not for UI Kit 2/4–4/4 (Finding 1) or the hover colour (the quick agent: "I did not look at the three colour schemes"; its evaluator's two screenshots are of the timeline). No pending note covers the hover colour.
- **Parallel agents:** at most three at once (run 4: `big-task-agent` + `task-agent` + `quick`), never two `big-task-agent`s. Run 4's deep evaluator ran seven timeline UI specs from 03:19 while the `quick` and `task-agent` were still fixing (until 03:30 and 03:32); no "Execution context was destroyed" or `ENOENT` resulted. In run 5 a `task-agent` reported "the fast suite fails only in a vitest file I did not touch", the neighbour's file mid-edit.
- **`PROJECT.md` in two agents of one batch:** run 5's two `task-agent`s (03:52–03:59) both had `PROJECT.md` edits in their task texts. Both sets are in the file.
- **Run 6 claimed 4 points for 6.** Claimed 47, filed 49.
- **`TASKS.md` written with `[now]`:** run 4 appended four follow-ups with `cat >> … <<'E'` behind `eval-done | tail -1 |` (a pipe the heredoc overrides); they kept `[now]` until run 5's start stamped them 03:47:04. Run 2's first `cat >>` failed on a quote in Mike's note ("unexpected EOF"); it wrote the tasks with `Edit`.
- **Refusals:** 1 `git` denial (run 5's deep evaluator, `git diff --stat`); no classifier refusal. Two evaluators noted they could not compare against the old code because `git` is denied ("Identical colours: cannot tell").
- **`goal-taken`:** four ids, each removed at the first call. Goal counts in `RUN ENDED` right (run 3 says "1 goal still open" for the UI Kit's last task, which is a task, not a goal).
- **Pending notes:** 7 new, all with `loop.py verify`, titles of three to seven words. 37 → 44.
- **Bookkeeper:** 4 passes, 0.18 M tokens, 0.2 %. The first held all three goals; the other three had nothing to do (above).
- **Briefings with line numbers:** every follow-up (copied from the evaluations), and the `SendMessage` fixes ("`timelineDrag.svelte.ts:191-192`", "~lines 499-580").
- **Sizes:** "Remove dead swap code" (medium) took 3 m 17 s; "app.css, e2e helpers, run-loop" (small) changed four files in three areas.
- **The ten-minute ceiling** (loop 19's Finding 1) was not reached, but by luck: run 4 sent the UI Kit fixes back at 03:18:54 and the agent reported at 03:32:21, 13.5 minutes later. The Orchestrator was inside a blocking `deep-evaluator` call until 03:29:52, so its last turn ended only at 03:30:03. The longest wait after a last turn was 6.5 minutes (run 4, 03:30:03–03:36:36).
- **No dev server left running** by the UI Kit agents (no `bun` / `node` process at 08:30).
- **Mike's app:** no app log on this machine; whether `tauri dev` restarted on the loop's Rust saves cannot be told.

### Before the loop: Mike's evening (from his transcripts)

- 00:41–01:48 (`02b73a05…`): he fixed "That block no longer exists" for blocks that overflow to a new day, and had **"Break task should also be draggable" built as he meant it**: "meaning the breaks rectangle, same behavior/animation, the breaks gets the same dashed outline when picked up". So loop 19's Finding 6 was right: the loop had read the note as something else and filed it at 3 points with no change to the app.
- 01:28–01:48 (`09c0683a…`): the UI Kit note and the notes feature (above).
- The loop-19 review session explained Finding 6 at 00:49 and changed nothing in the loop.

---

## What Changed

`Loop-19.md` changed nothing in the loop and made eight recommendations. **None of them was applied.** One loop change was made between that review and loop 20, by Mike, with no prediction: the notes for the Orchestrator (`LOOP-NOTES.md`, `run-loop.py`, one sentence each in `LOOP.md` and `SCHEDULER.md`, all at 01:47–01:48). Its effect is under "The notes for the Orchestrator" above: **it held** (no task or goal blocked, seven assumptions written down), with one cost (an agent decided a "bug to decide").

The memory fix of the loop-19 review (`windows-machine-test-setup.md` no longer describes a temporary Edge config): **held**. No agent created `pw-edge.tmp.config.ts`; in the loop's transcripts the name appears only in the git-status snapshot every session starts with ("AD pw-edge.tmp.config.ts").

`Loop-19.md`'s list "Not changed — expect these again", tested on loop 20:

- **A run ending without `RUN ENDED` after a fix that takes more than ten minutes:** *did not recur*, by luck (one fix took 13.5 minutes while the Orchestrator was busy with another agent). The cause is unchanged.
- **A pasted image deleted:** *could not tell*: no note of this loop had an image. `img.png` of loop 19 was not brought back from the git index.
- **Loop scripts edited by follow-ups:** *recurred*, `run-loop.py` twice (Finding 4).
- **A bare `test.py ui` failing in new evaluators, a "cannot check" now and then:** *the first recurred* (nine calls), *the second did not*.
- **The first run turning "verify the fixes or improve testing" into its own small task, closed quickly, with no one opening the app:** *recurred exactly* (Finding 3), and it left the loop with nothing to do for its last 43 %.
- **Notes written mid-run waiting for the run to end:** *recurred, short*: 5 minutes (run 1 read `GOALS.md` 39 s before they arrived).
- **A long-term evaluation of about 2.5–3 points of the limit every 18 points, and runs made only of its follow-ups:** *dearer*: 2.7 and 3.9 points; runs 5 and 6 only follow-ups.
- **`PROJECT.md` edited by two agents of one batch:** *recurred* (run 5).
- **Orchestrators above 0.8 M tokens in runs with several send-backs:** *recurred*: runs 2 (1.63 M), 4 (1.45 M), 5 (0.92 M).

Against "what a good next loop looks like" in `Loop-19.md`:

| Mark | Result |
| --- | --- |
| Every run log ends with one `RUN ENDED`; none starts with "Background tasks still running" | yes, 6 of 6 |
| Every image linked in a note in `Images/` and linked from the task | no images |
| No file under `scripts/` modified during the loop's hours | no: `run-loop.py` twice |
| Nothing filed reported wrong by Mike for a reason the note covered; no pending note answered with a bug an evaluator marked "done" | could not tell: Mike has answered none of the 44 notes yet |
| Every visual task: specs run and a screenshot opened, or a pending note says what could not be seen; nothing filed on "cannot check" | partly: UI Kit 2/4–4/4 not seen, but covered by two pending notes; the hover colour neither seen nor noted; nothing on "cannot check" |
| A task that changed no app file filed as small, or asked about | no case |
| Whole suite green as the last act of every run that changed the app; fast suites green from the first run | yes (runs 2–6; run 1 changed tests only and ran the fast suites); yes |
| Per task ≤ 445 k (1.42 %), per point ≤ 201 k (0.64 %) | no: 1,089 k (2.73 %) and 333 k (0.84 %), at 3.3 points per task |
| At least 0.14 tasks and 0.31 points per minute | no: 0.087 and 0.29 while working; 0.05 and 0.16 over the loop |
| Opus ≤ 66 %; long-term evaluations under 15 %; follow-ups under a third of the points while notes of Mike's wait | no: 80 %; 16 %; 41 % (Mike's UI Kit was still queued while runs 3–4 did follow-ups beside it) |
| "Fix needed" in at most a quarter, each followed by "accept" from the same evaluator; no source file edited by an Orchestrator | 4 of 14 (29 %); yes; yes |
| A note written mid-run becomes a task within about five minutes | yes, 5 minutes |
| ≤ 4 Sonnet agents and 1 `big-task-agent` at once, one UI evaluator at a time, no file in two agents' lists | yes; yes; `PROJECT.md` once |
| Still true: claimed = filed, no task removed except by `loop.py`, no Haiku for task work, all Agent calls blocking, no `Monitor` / `sleep` / `git` beyond a denial, goals by `goal-add`, `goal-taken` at the first call, Bookkeeper under 6 %, "before" = previous "after" | all yes except claimed 47 against 49 filed |

Not predicted by anyone:

- The loop building a second project outside the repository, and its points counting towards this repository's long-term evaluation.
- An Orchestrator condensing a long note instead of quoting it, so that the original is lost from the project files.
- Follow-ups of the long-term evaluation carrying out suggestions that were waiting for Mike's decision.
- The loop running out of work in its first 57 % because the standing wish had been turned into one task.

---

## User Concerns

Mike started this session with `/loop-analysis` and had said nothing more when this file was written. There was no `Notes.txt`.

What he said during the night that bears on the loop:

1. **"I am asleep while this loop runs. Never mark a goal or task blocked because of a question …"** (his first notes for the Orchestrator). Done as asked: nothing blocked, seven assumptions written. Two of them change the timeline's rules and wait for his yes or no.
2. **"meaning the breaks rectangle, same behavior/animation …"** (00:56, to his own session, about "Break task should also be draggable"). This settles loop 19's Finding 6: the loop had read the note differently, and Mike had it built outside the loop.
3. **The UI Kit estimate**: his session told him "roughly 35–50 hours of loop running time". The loop filed it in 82 minutes of agent time. Either the estimate was far off or the kit is thinner than the note (Finding 1); only a look at the running showcase settles that.

In this session, after the review was written:

4. **"Can we do something about my notes becoming shortened and missing key elements? then also re-add parts or the original task again with an added point that this was added again because the initial implementation was incomplete"**. Both done (Changes 1 and 2): `goal-taken` now refuses while a line of the note is missing from the tasks, `LOOP.md` says so, and the UI Kit note is back in `GOALS.md` whole (from the Bookkeeper's transcript, the only place it survived), with the added line first. The condensed version had also lost "wait for my confirmation after I am satisfied with the showcase" from the last line.

Open from earlier files: **"should we bump the Orchestrator model as well or not needed?"** (`Loop-13.md`). This loop's Orchestrator mistakes: the condensed UI Kit note, a standing wish closed as one task, `[now]` written through a pipe that did nothing. The six Orchestrators cost 3.6 points of the limit of 41 (9 %).

Standing preferences that showed: he expects the loop to work unattended overnight and to write down its assumptions rather than wait; he wants his notes acted on in his words.

---

## Changes

Changed in this session, at Mike's request (User Concerns 4):

**1. Notes are quoted whole, and `goal-taken` checks it** (Finding 1).
- `scripts/loop.py`, `goal_taken`: besides a task with `Goal: <id>`, it now needs every `>` line of the goal in `TASKS.md` word for word (spaces collapsed, the `>` ignored). Otherwise it keeps the goal and exits with "goal … kept - N line(s) of Mike's note are not in TASKS.md word for word … Missing:" and the first five lines. Tried on a copy in memory: refuses with one line missing, removes the goal once it is there.
- `Project Overview/LOOP.md`, "Goals → tasks": "every one of its `>` lines, word for word, however long: never condense, summarise or reword it — `goal-taken` refuses while a line is missing … a big goal's later parts point to that first task, and the briefing of every part's agent and evaluator carries the whole note, not a summary".
- **Expected:** every goal's `>` lines found word for word in the first task of its goal in `TASKS.md` / `COMPLETED-TASKS.md`; no "(The note above is condensed …)".
- **To check:** for each `goal-add` in the Bookkeeper transcripts, `grep -F` each `>` line in `COMPLETED-TASKS.md` (or the archive); count "goal … kept" in the Orchestrators' transcripts and what they did next (a copy of the lines is right; a hand edit of `GOALS.md` to shorten the quote, or of the goal's lines, is not).
- **Side effects:** a goal whose quote the Orchestrator must copy into `TASKS.md` with a shell heredoc can fail on quotes (run 2: "unexpected EOF"); it then has to use `Edit`, as it did. A goal with a further note added by the Bookkeeper (a second quoted line with its time) now needs that line in the task too. Only `>` lines are checked; plain lines under a quote are not.

**2. The UI Kit note re-added in full** (Finding 1).
- `GOALS.md`: `G-1014-0839` "UI Kit project again: complete the first implementation", kind observation, written with `loop.py goal-add`. Its 34 `>` lines are the 33 of Mike's original note, taken word for word from the Bookkeeper's `goal-add` of 01:50 (transcript `8672e53e…`), with one line first, added at Mike's request: "Added again: the first implementation (loop 20, tasks "UI Kit 1/4" to "UI Kit 4/4", in ../Task-Tracker-UI-Kit) was incomplete; it was built from a shortened copy of this note. Check every point below against what exists there, complete what is missing (keep what already works), and see every tab in a browser before it is done."
- **Expected:** the next loop's first run writes tasks for it with all 34 lines in the first; the tasks extend `../Task-Tracker-UI-Kit` rather than start again; each part's evaluator opens the showcase in a browser.
- **To check:** the first task's quote against this goal; whether the tasks list the gaps found (elements not in the kit, rows or controls missing) or simply redo the four parts; screenshots opened per part; cost against the first pass (5,559 k weighted units, 24 points).

Changed outside the loop:

- `Loop-Analysis.md`: `LOOP-NOTES.md` added to the moving parts, and four things to look for (work in a folder outside the repository and its effect on `eval-due`; a note condensed instead of quoted; suggestions carried out through follow-ups; a standing wish turned into one task and the waiting that follows).

Recommended, for Mike to decide (the first five are new; the rest carry over from `Loop-19.md`):

1. **Keep the standing wish standing.** A goal that says "if you are out of tasks …" should not be deleted by `goal-taken` after one task: either a `Status: standing` that `goal-taken` leaves in place and `loop.py idle` counts only when the queue is empty, or a line in `LOOP-NOTES.md` ("when the queue is empty, take one note from `PENDING-VERIFICATION.md` …"). *Expected if done:* no wait while pending notes exist.
2. ~~Quote notes whole~~: done in this session (change 1 above).
3. **A visual task in a project without UI specs is seen before it is filed**: the evaluator starts the dev server and opens a screenshot of each new tab (as UI Kit 1/4's did), or the task stays open. *Expected:* no visual task filed "not seen in a browser".
4. **Follow-ups never decide what Mike was asked to decide**: a finding that touches an open line under "Future Enhancements and Suggestions" or "Agent Questions" is left to Mike, and a follow-up that does one closes or marks the line. *Expected:* no "to decide" line built without an `a:`; no suggestion line describing finished work.
5. **Count only this repository's points in `eval-due`** (tasks whose files are outside `CODE_DIRS` add nothing). *Expected:* no evaluation due after a run that changed only another project.
6. Carried from `Loop-19.md`, all still open: lift the ten-minute ceiling (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`); reword the image sentence in `LOOP.md`; keep `scripts/` out of the loop's hands; make `test.py ui` choose Edge by itself; let evaluators open a note's image; decide how much of a loop the long-term evaluation may take (half again here); a rule for survey goals; `PROJECT.md` to one agent of a batch; `loop.py goal-status` and `drop`; `loop.py done` reporting new goals.

For Mike to try or answer now:

- **The UI Kit**: `bun run dev` in `../Task-Tracker-UI-Kit` (port 1430). Is it what the note asked? Parts 2–4 have never been seen. Five assumptions about it are under Agent Questions.
- **Moving a planned block**: a fully planned block can now be moved later than now (run 6). Was that the bug you meant to decide? And a resized end edge now clips an overlapping later block at its old end.
- **Dragging a block over and past others** (Mike's bug): it now splits, trims or swallows what it lands on; swapping is gone.
- **The Break box hover colour** in the three schemes, light and dark: nobody looked.
- The three suggestion lines in `LIVE-NOTES.md` that are now done (swap code; the two 17:22 "to decide" lines) can be deleted or answered.
- `run-loop.py` menus after the `pick()` refactor (a pending note), before the next loop.

### Not changed — expect these again in the next loop

- A standing wish turned into one task in the first minute, then the loop waiting once the queue is empty, with 44 pending notes untouched.
- Loop scripts edited by follow-ups of the long-term evaluation.
- A long-term evaluation of about 3–4 points of the limit every 18 points, follow-ups near half the loop's cost, runs made only of them.
- Follow-ups carrying out suggestions that wait for Mike.
- A bare `test.py ui` failing first, several times per loop.
- A run ending without `RUN ENDED` when a fix sent back takes more than ten minutes and the Orchestrator has nothing else running.
- `PROJECT.md` edited by two agents of one batch; Orchestrators above 0.8 M tokens in runs with several send-backs.

### What a good next loop looks like, in figures

- Work for the whole budget while `PENDING-VERIFICATION.md` has notes; waiting under a quarter.
- Every goal's quote found whole in its first task.
- Every visual task seen (spec and screenshot, or the dev server and a screenshot) before `done`.
- No suggestion or "to decide" line built without Mike's `a:`.
- No file under `scripts/` modified during the loop's hours.
- Every run log ends with one `RUN ENDED`.
- Cost per task at or under 445 k weighted units (1.42 % of the limit) and per point at or under 201 k (0.64 %) on this machine, given with points per task; loop 20's 1,089 k and 333 k at 3.3 points per task are the figures not to exceed.
- Opus at or under 66 %; the long-term evaluations under 15 %; follow-ups under a third of the filed points.
- "Fix needed" in at most a quarter, each followed by "accept" from the same evaluator.
- Still true: claimed and filed points equal, no task removed except by `loop.py`, all Agent calls blocking, no `Monitor` / `sleep`, no `git` beyond a denial, every goal by `goal-add`, `goal-taken` at the first call, Bookkeeper under 6 %, "before" equal to the previous "after", nothing blocked while Mike sleeps.
