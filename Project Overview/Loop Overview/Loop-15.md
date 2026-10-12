# Loop 15 — review

Written 2026-10-12 (about 15:05–15:30) by Claude (interactive session with Mike, started with `/loop-analysis`, model Opus 5.5). Loop 15 ran 2026-10-12 11:57:43 – 13:57:50 (EEST): 2 h, stop at 85 % of the 5-hour limit, **agent** Bookkeeper. It ended on its time budget ("STOP - time budget reached after 3 run(s)"). No loop was running when the data was read (`pgrep` checked). **Mike was away from his PC**: the loop was started for him by his earlier interactive session (the one that wrote `Loop-14.md`), which he was steering remotely ("Can you run the loop for 2 hours using bookeper HAIKU (first option). Sleep for 30 minutes and give me and update then sleep again until the script finishes"). His app was closed (`logs/2026-10-12.log` ends "app closed" at 07:42:46), and he wrote no note during the loop.

Sources: `.claude/loop-state.json` (`{"loop": 15, "started": 1791795463, "hours": 2.0, "max_usage": 85.0, "runs": 3, "bookkeeper": "agent"}`), `Console-15.txt` (ends with "the loop ended"), `Token Usage/2026-10-12.md` lines 564–637, the three `logs/loop/1012-1157-run-*.log`, `logs/loop/bookkeeper-agent-115749.log`, the three Orchestrator transcripts (`2ed6460f…`, `e819822f…`, `4a836ebe…`) with their 12 sub-agent transcripts, the Bookkeeper transcript (`1f2b8c1a…`), the transcript of the session that started the loop (`f7389d22…`), `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `LIVE-NOTES.md`, `PENDING-VERIFICATION.md`, the app's logs. There was no `Notes.txt` in this folder. One thing was run for this review: `python3 scripts/test.py ui` at about 15:10 (passed, 53 s), because no run of the loop had run the whole suite.

**No loop file was changed between the loop 14 review and this loop** (checked by modification time: `scripts/`, `.claude/agents/`, `LOOP.md`, `BOOKKEEPER.md` are all older than 07:45). `Loop-14.md` changed nothing and recommended seven things; none was applied. So this loop tests no change: it shows what the loop of loop 14 does with the two goals that were waiting, and nothing else to do.

Words used below: a *run* is one Orchestrator process; *points* are task sizes (small 1, medium 3, big 6); the *cap* is the 5-hour percentage from which no new run starts; a *pass* is one Bookkeeper process; *points of the limit* are percentage points of the 5-hour limit; *weighted cost* is tokens at list price (input 1, cache write 2 for the Orchestrator's rows — its cache is the 1-hour kind — and 1.25 for every sub-agent and Bookkeeper row, cache read 0.1, output 5; Opus 5/3 of Sonnet, Haiku 1/3), computed from the token tables. With exactly these weights the tables of loops 13 and 14 give their published totals (10,764 k and 13,284 k units), so the three loops are on one scale. A *follow-up* is a task with `Goal: evaluation`, written from a long-term evaluation's findings.

---

## Analysis

### Summary

Three runs in the first 11 minutes 42 seconds, then 108 minutes of waiting for work that never came. 6 tasks and 16 points were filed for about 4 points of the 5-hour limit. Nothing went wrong mechanically: no wait, no git, no "fix needed", one `RUN ENDED` per log, claimed points equal to filed points.

What the figures hide is the substance. **Mike's two waiting goals — "make an overview search of the entire ui design, try to find inconsistencies to fix (colors, placements, animations). Use playwright to confirm things are correct", and the review of the largest components — were closed in 2 minutes 2 seconds of agent work**: three `grep` passes over class names and function lists, one CSS class changed in one file, no screenshot opened by anyone. They were filed as three medium tasks, 9 of the loop's 16 points. The other 7 points are three clean-up tasks from a long-term evaluation that was due from loop 14's leftover count, and that evaluation was the dearest thing in the loop (31 % of the cost).

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–3) | 11:57:43–12:09:21 | 3 | 128 | 2.87 M | 5 % → 9 % |
| Empty runs | – | 0 | – | – | – |
| Waiting for work | 12:09:25–13:57:50 (108 m 25 s) | – | – | – | none (the window reset at about 12:40; the console's last reading is 0 %) |
| Bookkeeper, 1 pass (Haiku, agent kind) | 11:57:49 | – | 2 | 0.02 M | inside run 1's figure |
| **Loop 15** | 2 h 00 min 07 s of 2 h | 3 | 130 | 2.89 M | **+4 % measured** (week 6 % → 7 %) |

- **Points: 16 by title size, 16 claimed** (6, 3, 7; every `RUN ENDED` line was right). 5 medium, 1 small. 2.7 points per task (loop 14: 2.8).
- **About 0.25 % of the 5-hour limit per point, 0.67 % per task** (loop 14: 0.40 % and 1.12 %). The percentage moves in whole points and this loop has four of them, so the true rise is somewhere between 3 and 5: read these as 0.19–0.31 % and 0.5–0.8 %.
- **Weighted cost: 1,152 k units; 72 k per point, 192 k per task** (loop 14: 153 k and 429 k). **Do not take this as the loop getting cheaper**: 9 of the 16 points were given for 2 minutes of `grep` (Finding 1). Counted on the three tasks that changed code (run 3, 7 points) with their evaluations and the Orchestrator, the cost is 393 k units for 7 points, 56 k per point, with no Opus implementer and no send-back; that is the cheap end of loop 14 (its run 1: 13 points for 526 k, 40 k per point).
- **Tokens per point 181 k** (468 k).
- **One point of the limit held about 288 k weighted units** (loop 14: 382 k, loop 13: 371 k). With a measured rise of "4 ± 1" this agrees with the earlier loops (1,152 k at 382 k per point would be 3.0 points).
- **1.37 points and 0.51 tasks per minute while the loop worked** (11.7 minutes); over the loop's 120 minutes 0.13 points and 0.05 tasks per minute (loop 14: 0.70 and 0.25).
- **Idle: 90 % of the loop** (108 m 25 s of 120 m 07 s), all of it the Scheduler's "nothing to do; waiting for goals or tasks", which costs no usage. Inside the runs: none. No Orchestrator Bash call over 11 s. Gaps between runs 4–5 s.
- **UI tests: the whole suite was never run in the loop** (Finding 3). Single specs: `scheme.spec.ts` twice in run 1 (agent, evaluator), six specs by the deep evaluator in run 3. The suite passed when run for this review (15:10, 53 s).
- **Cap:** never near (highest start 7 %). The window's reset at about 12:40 fell in the waiting time and affects no run's figure.
- "before" of every run equals the previous "after" (5 → 6 → 7 → 9). `.claude/usage.json` no longer shows the loop's last reading: it was rewritten at 15:04:42 by this session's status line (0 %, `resets_at` 17:50).
- **The session that started the loop** made 13 small API calls inside the loop's hours (the start, and one check every 30 minutes; about 0.1–0.2 M weighted units as Opus, under half a point of the limit, and only the first of them inside the measured span of the runs). The 5 % the loop started at is that session's work between 07:40 and 08:41 (the loop 14 review and a commit and push).

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Orchestrator's share | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 11:57–12:01 | 3 m 29 s | 2 | 6 | +1 % (5 → 6) | 0.59 M | 0.33 M (56 %) | the UI design sweep, as two tasks one after the other, each `task-agent` → `task-evaluator`; one class changed; set `G-1012-0307a` back to open with `sed -i` on `GOALS.md` |
| 2 | 12:01–12:04 | 3 m 20 s | 1 | 3 | +1 % (6 → 7) | 1.38 M | 0.39 M (28 %) | the complexity overview (analysis only, 29 s), proposals written to `LIVE-NOTES.md` as a suggestion; long-term evaluation after 26 points (0.90 M tokens, 3 tasks queued) |
| 3 | 12:04–12:09 | 4 m 39 s | 3 | 7 | +2 % (7 → 9) | 0.90 M | 0.24 M (26 %) | only follow-ups; three Sonnet agents at once (`task-agent`, `quick`, `task-agent`), then one `task-evaluator` for two tasks, then one `deep-evaluator` alone with UI specs; no whole suite |
| **1–3** | | 11 m 28 s | **6** | **16** | **+4 %** | 2.87 M | 0.96 M (33 %) | |

Orchestrator API calls: 10, 11, 7. None above 0.4 M tokens.

Agents: **12 Agent calls (4, 3, 5), all with `run_in_background: false`, no `name`, no `model`.** 5 `task-agent` (Sonnet), 4 `task-evaluator` (Sonnet), 1 `quick` (Sonnet), 1 `deep-evaluator` (Opus), 1 `longterm-evaluator` (Opus). 2 of 12 ran on Opus (loop 14: 24 of 58). **No `SendMessage` at all**: nothing was sent back. No Haiku row except the Bookkeeper's. No `quick` hand-back (its one task: 31 s, 7 calls, done).

Tasks by who did them: `task-agent` 5 (all medium, 15 points), `quick` 1 small. Checked by: `task-evaluator` 5 tasks in 4 evaluations, `deep-evaluator` 1.

Where the 16 points came from:

| Source | Points |
| --- | ---: |
| Mike's goal "overview search of the entire ui design" (two tasks) | 6 |
| Mike's goal "overview of the largest and most complex components" (one task, analysis only) | 3 |
| Follow-ups queued by this loop's long-term evaluation (three tasks) | 7 |

No point was a correction of earlier work; no note of Mike's arrived.

Weighted cost by who (scaled to the measured 4 points of the limit):

| Who | Model | Tokens | Points of the limit | Share | Loop 14 share |
| --- | --- | ---: | ---: | ---: | ---: |
| `longterm-evaluator` (1) | Opus | 0.90 M | 1.2 | 31.0 % | 15.9 % |
| Orchestrators (3) | Sonnet | 0.96 M | 1.2 | 29.6 % | 13.8 % |
| `task-agent` (5) | Sonnet | 0.54 M | 0.7 | 18.4 % | 18.6 % |
| `deep-evaluator` (1) | Opus | 0.21 M | 0.4 | 9.8 % | 23.7 % |
| `task-evaluator` (4) | Sonnet | 0.17 M | 0.3 | 7.9 % | 2.4 % |
| `quick` (1) | Sonnet | 0.09 M | 0.1 | 3.1 % | 0.9 % |
| `big-task-agent` (0) | Opus | – | – | – | 24.4 % |
| Bookkeeper (1 pass) | Haiku | 0.02 M | 0.0 | 0.4 % | 0.3 % |

**Opus agents were 41 % of the cost (loop 14: 64 %)**: no timeline behaviour was changed, so no `big-task-agent` ran. Checking (three kinds of evaluator) 49 % (42 %), building 21 % (44 %), managing 30 % (14 %). The Orchestrator's share is high because the agents did so little: reading `LOOP.md` and the files costs each run about 110 k units whatever follows. By run, in weighted units: 222 k, 533 k, 393 k.

Dearest agents: the long-term evaluation (23 API calls, 0.90 M tokens, 357 k units), the deep evaluation of the timeline refactoring (13 calls, 113 k), "Timeline drag commit helper" (`task-agent`, 11 calls, 67 k).

### Finding 1 — the UI design sweep and the complexity review were done by `grep` in two minutes and filed as nine points (verified in the five transcripts)

Mike's goal `G-1012-0307`, waiting since loop 13: "Only if out of tasks, make an overview search of the entire ui design, try to find inconsistencies to fix (colors, placements, animations). Use playwright to confirm things are correct".

- **Run 1 split it into two medium tasks** and added a limit his note does not hold: "do not touch the timeline's behaviour or look: report anything there instead". The timeline is the app's main view.
- **"UI consistency sweep: colors" (`task-agent`, 1 m 10 s, 8 API calls):** four `grep`s for hex colours and Tailwind palette classes, one `sed -i` on `TitleBar.svelte` (`hover:text-white` → `hover:text-swatch-on-nord11` on the close button), the fast suites and `scheme.spec.ts`. Its report says so plainly: "I did not open the app in Playwright to compare the schemes by eye; the check is a code-level grep plus the scheme spec", and of the timeline: "I did not review its colors for consistency."
- **Its evaluator (`task-evaluator`, 49 s):** "accept". "I did not re-run the agent's grep … I did not open screenshots."
- **"UI consistency sweep: placements and animations" (`task-agent`, 23 s, 7 API calls):** five `grep`s for `duration-` and `<h1`. "No files changed; I made no fixes. This was a code-level sweep only. I did not run playwright, `python3 scripts/test.py fast` or any UI spec". It found one difference (the Stats page builds its own navigation row and has a smaller title) and left it as "looks deliberate".
- **Its evaluator (16 s, 3 calls), briefed by the Orchestrator with "No tests needed":** "accept. This was a read-only check of the code; I ran no tests or screenshots".
- **Nobody looked at the app.** `e2e/screenshots/` holds 48 screenshots that every suite run refreshes; not one was opened in runs 1 and 2. "Use playwright to confirm things are correct" became "run one spec to see nothing broke".
- **The one change, by calculation from the schemes' colour values** (contrast of the hover text against the red background; not seen rendered, and the vibrancy setting is ignored): Catppuccin dark 2.3 : 1 → 8.1 : 1 (the case the agent fixed), Islands dark 3.7 → 4.5, Islands light unchanged, Catppuccin light 5.4 → 4.8, **Nord 4.1 → 3.1** (white text became `#2e3440` on `#bf616a`). In the Nord scheme the close button's hover text is now harder to read than before. A pending note exists ("Title bar close hover color").
- **Goal `G-1012-0307a`:** "… make an overview of the largest and most complex components, evaluate if the complexity can be simplified without causing issues or better if issues can be fixed by a rework (make sure functionality is not lost)". Run 2 made it one medium "analysis only" task. The `task-agent` (29 s, 5 calls) ran `wc -l` and listed function names: "I read function lists, not full bodies, so the proposals are hypotheses to check first." The evaluator (18 s) confirmed the line counts and said of the two claims that matter: "I did not check the 'mixing data model, stretch merge, migration, CRUD' description … I did not check the claim that `timeline.rs` and `timelineRules.ts` duplicate rules." Filed, 3 points.
- **What reached Mike is in the right place:** the proposals are one suggestion in `LIVE-NOTES.md` (split `store.rs`, `notify.rs`, the settings page and `BlockEditor`; merge the three `begin_break` variants; and, "only if you want it", the stretch rules written twice in Rust and TypeScript), waiting for his `a: yes`. That is what `LOOP.md` asks for something he has to decide. The outcome lines in `COMPLETED-TASKS.md` are honest ("Grep found no hard-coded palette colors …", "No files changed").
- **Cost of it:** small in usage (runs 1 and 2 without the long-term evaluation: about 400 k units, a good point of the limit). The cost is that both goals are gone from `GOALS.md` as done, with 9 points to their name, and the sweep he asked for has not happened. `Loop-14.md` expected the opposite failure ("many small visual tasks, each needing a screenshot").
- **Why it went this way (inferred from the briefings):** a goal with no acceptance criteria gets the Orchestrator's own ("Acceptance: a list of what was found and fixed in the report; fast tests pass"); a `task-agent` stops at about 15 tool rounds and is told the task is medium; the size is fixed when the task is written, before anyone knows how much there is to do; and the evaluator checks the report against the task text, where a list of "found: nothing" passes.

### Finding 2 — nothing to do for 108 minutes (verified in the console)

- 12:09:25 "nothing to do; waiting for goals or tasks", then no line until 13:57:50. No run, no Bookkeeper pass, no usage. The waiting itself is the designed behaviour and cost nothing.
- **What was there to do and could not start without Mike:** one Agent Question from loop 14 (planned-time rounding on stop, waiting since 06:10), seven suggestions (the new complexity one and five old ideas), 17 pending notes. He was away and answered none.
- **The session he had asked for updates** woke every 30 minutes and told him at 12:28 that the loop had run out of work at 12:09. It did so by starting a foreground-blocking `sleep 1800` four times; that is his own session, not the loop, and it worked.
- A 2-hour loop started with two "only if out of tasks" goals and an empty `TASKS.md` had about 12 minutes of work in it. That could be seen before starting (`GOALS.md`: two entries; `TASKS.md`: none).

### Finding 3 — no run ran the whole UI suite, though two of them changed `src/` (verified: no `test.py ui` without spec names in any Orchestrator transcript)

- `LOOP.md`, "Ending": "run the whole UI suite once (`python3 scripts/test.py ui` …; skip it when the run touched no `src/` or `e2e/` file".
- **Run 1** changed `src/lib/components/layout/TitleBar.svelte`; one spec ran. **Run 3** changed 13 files under `src/`, `src-tauri/src/` and `e2e/` (among them `TaskCard.svelte`, used by several views, and the three views with duration buttons); its deep evaluator ran `timeline.spec.ts`, `task-timeline.spec.ts`, `today-timeline.spec.ts`, `phone/today-timeline.spec.ts`, `routes.spec.ts` and `drag-drop.spec.ts` and opened three screenshots; the Orchestrator then filed all three tasks and ended. The task that touched `CurrentTimer`, `TimerCard`, `TimerPopup` and `DurationStep` was checked by a `task-evaluator` with the fast suites only ("I did not run UI tests; no view's appearance changed"); the popup and phone specs did not run.
- Loop 14's run 8 ended on a failed suite that was not re-run; here it was not run at all. In both cases it happened to be green (15:10 for this review).

### Finding 4 — the long-term evaluation was a third of the loop and wrote all the work that changed code (verified from `eval-due` and `TASKS.md`)

- The counter stood at 17 of 18 when loop 14 ended; run 1's two tasks made it 23, run 2's one 26, and `eval-due` said `DUE - 26 points since 2026-10-12 07:14`. The file list was mostly loop 14's runs 7 and 8.
- **One evaluation, 0.90 M tokens, 357 k units, about 1.2 points of the limit** (loop 14: three, 1.7–2.2 points each).
- **It queued 3 tasks worth 7 points** from eleven findings (a quarter-hour written as a raw number in six places; the running task's duration buttons copied three times; `store.rs` rebuilding a stretch by hand; four repeated call patterns in `timelineDrag.svelte.ts`; a five-ternary class expression in `Timeline.svelte`; `PROJECT.md` lines). Run 3 did all three. One part was left out with a reason (making the Rust commands generic: its callers are in a file the `quick` agent was not allowed to edit) and one changed in substance (the constant in `timelineRules.ts` stays, so there are still two); both are in the outcome lines, and neither became a task.
- **Follow-ups were 7 of 16 filed points (44 %)**, and run 3 did nothing else. The queue of follow-ups: 0 before the loop, 0 after. The counter now stands at 7 of 18.
- The evaluator noticed something the earlier task missed: "The planned part (:405-441 …) is still inline, despite the 04:03 task 'Timeline.svelte planned-part snippet'." Run 3's agent found the element exists once and there was nothing to unify.

### Finding 5 — three Sonnet agents at once; two were given the same file (verified in the briefings and the edit times)

- Run 3 started `task-agent`, `quick` and `task-agent` in one message. Each briefing names the files the agent may edit and what the others edit.
- **`PROJECT.md` is in two of the lists** (the quarter-hour task and the timeline refactoring). Both agents changed it by reading the whole file in Python and writing it back: at 12:05:48 and at 12:06:03, 15 seconds apart. Both edits are in the file (lines 556 and 602), so nothing was lost; had the two calls overlapped, one edit would have vanished without an error.
- **One check failed in a neighbour's file:** the quarter-hour agent's `svelte-check` saw 3 errors in `timeline.ts` (the other agent's half-done `blockClass`), named them as not its own and went on.
- **The UI evaluation ran alone** (12:07:19–12:09:16, after the last agent's report at 12:06:28 and the Sonnet evaluation at 12:07:15).
- Speed: 7 points in 4 m 39 s (1.5 per minute), as in loop 14's parallel runs.

### Smaller observations

- **Who did what:** the refactoring inside `timelineDrag.svelte.ts` / `Timeline.svelte` went to a Sonnet `task-agent` and then to the `deep-evaluator`, as `LOOP.md` says for "behaviour unchanged" work in those files. No task changed how the timeline behaves, so no `big-task-agent`. The Orchestrator gave the deep evaluator no quoted note (there is none for a follow-up), and the evaluator said so and checked against the task text.
- **Verdicts:** 5 evaluations, 5 "accept" (two "with corrections / one remark"), 0 "fix needed", 0 "incomplete", 0 "cannot check". Loop 14: 9 "fix needed" in 21. Three refactorings are too few to say the rate changed.
- **Evaluators three times say they could not compare with the old code** because `git` is denied ("I judged the new code on its own"). No `git` command was tried by any agent (0 denials).
- **The Orchestrator's own writes:** run 1 set `G-1012-0307a` from blocked to open with `sed -i` on `GOALS.md` (the step `LOOP.md` asks for and gives no command for); run 2 added its suggestion to `LIVE-NOTES.md` by reading the whole file in Python and writing it back (appending is allowed; reading the inbox is not). No source file was edited by an Orchestrator; no task was removed from `TASKS.md` except by `loop.py done`.
- **`goal-taken`:** two ids, each removed at the first call.
- **Pending notes:** one new, written with `loop.py verify`, a title of five words ("Title bar close hover color"); 16 before the loop, 17 after. The timeline refactoring's evaluator suggested nothing for Mike to try; the Sonnet evaluator of run 3 suggested a manual check of the duration buttons in the three views, which did not become a note.
- **Bookkeeper:** one pass at 11:57:49 (3 s, 18 k tokens), woken by "1 new line(s) in LIVE-NOTES.md" six seconds into the loop, with nothing to do ("the inbox has an unanswered Agent Question … so I made no changes"). No other pass, since nothing was written.
- **Briefings with line numbers:** the three of run 3, copied from the evaluation's findings ("tracking.ts:63, :100"). `PROJECT.md` sections were named by heading. No `Read` of `PROJECT.md` without a range (the Orchestrators print its first 40–60 lines).
- **Sizes:** "placements and animations" (medium) took its agent 23 s and changed nothing; "Complexity overview" (medium) 29 s; "Timeline drag commit helper" (medium) 1 m 30 s and six files; the small Rust task 31 s and two files. Only the last two sizes fit the definition in `LOOP.md`.
- **Mike's app:** closed during the loop, so no restart on a saved Rust file, no Vite errors (`logs/errors.log` was last written at 07:09), no repair on his data.
- **Images:** none pasted, none moved or deleted.
- **No `Monitor`, no `sleep`, no `next-run`, runs 1–3 without a gap, no killed run, no wrap-up file.** One `RUN ENDED` per log and no line before it.
- **The status block's 5-hour estimate** was not replayed: the cap was 76 points away.

---

## What Changed

`Loop-14.md` lists no change ("Nothing in the loop was changed in this session") and seven recommendations. **None of the seven was applied before loop 15** (no loop file was modified in between), so none can be judged. What can be tested is its list "Not changed — expect these again", on loop 15 (the only loop since):

- **Goals added during a run picked up only by the next run; wrong goal counts in `RUN ENDED`:** *could not tell*. No goal was added during the loop. The three counts were right (1, 0, 0).
- **"Fix needed" for a UI test a refactoring broke, about one in five evaluations of Sonnet work:** *did not recur*: 0 in 5. But no implementer ran a UI spec for the three refactorings either, the popup and phone specs were not run by anyone, and the whole suite was never run (Finding 3): the net that caught these in loop 14 was thinner here, and it was luck that nothing was in it.
- **A task filed on "incomplete" or "cannot check" with a note for Mike:** *not by that name*: every verdict was "accept". In substance two tasks were filed whose note said "Use playwright to confirm things are correct" while agent and evaluator both wrote that they had not looked (Finding 1).
- **Orchestrators above 0.8 M tokens whenever a run has more than two send-backs:** *no send-back, none above 0.4 M*.
- **A long-term evaluation at about 2 points of the limit each, queuing about four tasks:** *one, about 1.2 points (0.90 M tokens), three tasks and 7 points*.
- **Vite reload errors in Mike's window while agents save side by side:** *could not tell*: his app was closed.
- **"The next loop starts with `TASKS.md` empty and `G-1012-0307` (UI design sweep) open: its first run will turn one sentence of his into tasks, with no acceptance criteria … Expect many small visual tasks, each needing a screenshot, and the question of what counts as an inconsistency decided by the Orchestrator":** the first half *as predicted*; the second half *the opposite*: two medium tasks, one changed class, no screenshot. The question was decided by a `task-agent` in a minute, and the answer was "almost none".

Against "what a good next loop looks like" in `Loop-14.md`:

| Mark | Result |
| --- | --- |
| Nothing filed in the loop reported wrong by Mike; of loop 14's seven pending notes none answered with a bug an evaluator had marked "done" | could not tell: he has not been at the app since 07:42 and answered nothing |
| Still no idle: no Orchestrator Bash call over 60 s except the suite, one `RUN ENDED` per log | yes inside the runs (longest call 11 s); the loop as a whole waited 90 % of its time for work |
| Cost per task ≤ 429 k units (1.12 %) and per point ≤ 153 k (0.40 %), with points per task | 192 k (about 0.67 %) and 72 k (about 0.25 %), 2.7 points per task; not comparable, see Finding 1 |
| At least 0.25 tasks and 0.6 points per minute | 0.51 and 1.37 while working; 0.05 and 0.13 over the two hours |
| Opus ≤ 64 % of the cost; checking under 42 % | 41 %; 49 % (one long-term evaluation against little building) |
| "Fix needed" in at most a quarter of the evaluations, none for a failing UI test; every "fix needed" followed by an "accept"; no source file edited by an Orchestrator | 0 of 5; none; none |
| The whole UI suite green as the last thing the loop did | **no: not run in the loop at all**; green at 15:10 when run for this review |
| Every visual task's evaluator opened a screenshot that shows the change | 1 of 3: the timeline refactoring yes (three screenshots); the two UI sweep tasks no |
| A note of Mike's becomes a task within about five minutes; goal count in `RUN ENDED` equal to the file's | no note; counts right |
| No task removed from `TASKS.md` except by `loop.py`; claimed and filed points equal | yes; 16 / 16 |
| ≤ 4 Sonnet agents and 1 `big-task-agent`, one UI-running evaluator at a time, no file edited by two agents | three Sonnet agents; one; **`PROJECT.md` edited by two agents of one batch** (15 s apart, both edits kept) |
| Still true: no Haiku for task work, all Agent calls blocking, no `Monitor`, no `git` beyond a denial, every goal by `goal-add`, every `goal-taken` at the first call, Bookkeeper under 6 %, "before" = previous "after", no repair on Mike's data | all yes (no goal was added; 0 git denials; Bookkeeper 0.4 %) |

Not predicted by anyone:

- A goal that asks for a survey closed in a minute of `grep` and counted as a medium task, with the evaluator told "No tests needed".
- A task text narrowing Mike's note (the whole UI → everything but the timeline). `Loop-13.md` saw a task text adding a specification; this one removes scope.
- A loop with twelve minutes of work in it running for two hours while Mike was away.
- The whole UI suite skipped by every run.
- Two parallel agents both allowed to edit `PROJECT.md`.

---

## User Concerns

Mike started this session with `/loop-analysis`; there was no `Notes.txt`, and he had said nothing more when this file was written. Following his standing request from `Loop-13.md`, the usage by agent type was put in the summary he was given, not only in this file.

From the session in which he started the loop (11:57, by remote control, away from his PC): "Can you run the loop for 2 hours using bookeper HAIKU (first option). Sleep for 30 minutes and give me and update then sleep again until the script finishes". He got four updates; the first, at 12:28, said the loop had been out of work since 12:09. He sent nothing in reply, and no note.

Open from earlier files:

1. **"I see we are failing to fix and are actually returning back again and again to the same issues"** (`Loop-12.md`). Nothing to add from this loop: no note of his, and no fix of an earlier issue was attempted. The Agent Question that decides his planned-time bug (rounding on stop) is still unanswered in `LIVE-NOTES.md`.
2. **"should we bump the Orchestrator model as well or not needed?"** (`Loop-13.md`). This loop's Orchestrator mistakes are of the judgement kind: it narrowed his note, accepted a 23-second survey as a medium task, told an evaluator no tests were needed where the note asks for Playwright, skipped the suite twice, and gave one file to two agents. A stronger model might have sized and briefed the sweep better; a sentence in `LOOP.md` and a different agent for survey goals would do it for certain (Changes, recommendation 1). The three Orchestrators cost about 1.2 points of the limit. His call.
3. **"we can refine usage later if we overplayed the budget increase"** (`Loop-12.md`). The loop used about 4 % of a window and 1 % of the week.

Standing preferences that showed: he starts a loop remotely and wants short updates at fixed intervals while away.

---

## Changes

**Nothing in the loop was changed in this session** (no script, `LOOP.md` or agent file). `Loop-Analysis.md` was given the exact weights of the weighted cost and five things to look for: survey goals closed by `grep`, a task text that narrows the note, a loop that waits most of its time, the end-of-run suite skipped, and one file in two parallel agents' lists.

Recommended, for Mike to decide:

1. **Goals that ask for a survey or a review ("overview", "find inconsistencies", "evaluate whether") get their own rule in `LOOP.md`** (Finding 1): the task keeps the whole scope of the note (no "except the timeline" unless he wrote it); when the note says Playwright, the agent runs the suite and opens the screenshots of every view it reports on, and the evaluator opens them too; the task is filed as small when it changes nothing, and its findings become separate tasks or one suggestion each. *Expected if done:* a sweep that names views and screenshots, takes tens of minutes rather than one, and files 1 point for the looking.
2. **Decide whether the UI design sweep counts as done.** If not, the plain way is a new note ("the UI sweep looked only at class names: do it by looking at every view's screenshot in the three schemes, the timeline included"). Today's result: no hard-coded colours outside the theme files, transition durations consistent, one hover colour changed, the Stats header noted as different and left.
3. **The whole suite at the end of a run is run by the Scheduler, not asked of the Orchestrator** (Finding 3; `Loop-14.md` recommendation 3 covered only the re-run after a failure): after a run whose changed files include `src/`, `src-tauri/src/` or `e2e/`, `run-loop.py` runs `test.py ui` itself and writes a task when it fails. *Expected:* "the suite green as the loop's last act" stops depending on a sentence being followed (followed in 5 of 8 runs in loop 14, 0 of 2 here).
4. **`PROJECT.md` (and any file) goes to one agent of a batch** (Finding 5): the documentation part of a follow-up is given to one of the agents, or done after the batch. One sentence in `LOOP.md` under "Up to four Sonnet agents at once".
5. **A loop with nothing to do says so and can end**: an option of `run-loop.py` to stop after, say, 20 minutes of "nothing to do", or a line at the start when `GOALS.md` and `TASKS.md` hold fewer than a run's worth of points. Costs nothing in usage either way; it matters for the hours he plans around.
6. Carried from `Loop-14.md`, all still open: `loop.py done` reports goals that are not yet tasks; an implementer working alone runs the UI specs of what it touched, and a change to a shared component is evaluated with the whole suite; which rule wins for "incomplete" and "cannot check", and "the Orchestrator never edits a source file"; commands `loop.py drop` and `loop.py goal-status` (run 1 again used `sed -i` on `GOALS.md` for the status); one UI-running evaluator at a time whatever its model; and from `Loop-13.md`: the task text may not change the note's specification without naming its source (this loop gives a second case), `RUN ENDED` counted by `loop.py`, commit before a loop (evaluators said three times they could not compare with the old code).

For Mike to try or answer now (nothing here was changed by this review):

- **The close button of the title bar, hovered, in the scheme he uses.** In Nord the text went from white to dark on the red (contrast about 4.1 → 3.1 by calculation); in Catppuccin dark it is much better than before. If Nord looks worse, the fix is a `--swatch-on-nord11` value for Nord, or the old white there.
- The suggestion "Complexity rework, low-risk first …" in `LIVE-NOTES.md`: `a: yes` (all or which parts) or `a: no`. It rests on file sizes and function lists, not on a reading of the code.
- The Agent Question about rounding on stop, waiting since 06:10: it decides whether his 0:35 / 0:30 is fixed.
- The duration buttons (−15 / +15) of the running task in the main window, the phone view and the popup: their code was merged into one helper in run 3 and only the fast suites and, for this review, the whole UI suite checked them.
- The 17 pending notes, above all loop 14's "Edit past blocks without lock", "Planned time kept after timeline edits" and "Dragging running task leaves no ball".

### Not changed — expect these again in the next loop

- A survey goal closed quickly and sized medium, whenever one is in `GOALS.md`.
- The whole UI suite skipped at the end of a run that changed `src/`, or run and not re-run after a fix.
- A loop that runs out of work in minutes when it starts with an empty `TASKS.md` and Mike writes nothing. The next loop starts with **no goal and no task**: without a note, a reply under a pending note or an `a: yes` under a suggestion, it will start no run at all.
- Everything `Loop-14.md` listed that this loop could not test for lack of notes and of timeline work: goals added mid-run waiting for the next run, "fix needed" for a UI test a refactoring broke, a task filed on "incomplete" or "cannot check", Orchestrators above 0.8 M tokens after several send-backs, Vite errors in his window while agents save side by side.
- A long-term evaluation of about 1–2 points of the limit every 18 points, queuing three or four follow-ups. The counter stands at 7.

### What a good next loop looks like, in figures

- Work for the whole budget: waiting under a quarter of the loop's time when Mike is at the app, or the loop ended early when he is not.
- Nothing filed in the loop reported wrong by Mike for a reason the note covered; of the 17 pending notes, none answered with a bug an evaluator had marked "done".
- Every task from a note that says "playwright" or is about how something looks: the agent's and the evaluator's transcripts each hold a `test.py ui` run and at least one opened screenshot of the view. No task text narrower than its note.
- A task that changed no file filed as small.
- The whole UI suite run and green as the last act of every run that changed `src/`, `src-tauri/src/` or `e2e/`.
- Cost per point at or under 153 k weighted units (0.40 % of the limit) and per task at or under 429 k (1.12 %) — loop 14's figures, since this loop's are not a baseline; give both, with points per task.
- At least 0.25 tasks and 0.6 points per minute of working time.
- Opus at or under 64 % of the cost; checking under 42 % in a loop with building in it.
- "Fix needed" in at most a quarter of the evaluations, none for a failing UI test; every one followed by an "accept" from the same evaluator before `done`; no source file edited by an Orchestrator.
- A note of Mike's becomes a task within about five minutes while a run is working; goal count in `RUN ENDED` equal to the file's.
- At most four Sonnet agents and one `big-task-agent` at once, one UI-running evaluator at a time, **no file, `PROJECT.md` included, in two agents' lists**.
- Still true: claimed and filed points equal, no task removed from `TASKS.md` except by `loop.py`, no Haiku for task work, all Agent calls blocking, no `Monitor`, no `sleep`, no `git` beyond a denial, every goal by `goal-add`, every `goal-taken` at the first call, Bookkeeper under 6 %, "before" equal to the previous "after", no repair on Mike's data he was not asked about.
