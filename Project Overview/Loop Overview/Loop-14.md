# Loop 14 — review

Written 2026-10-12 (about 07:47–08:25) by Claude (interactive session with Mike, started with `/loop-analysis`, model Opus 5.5). Loop 14 ran 2026-10-12 05:41:55 – 07:45:35 (EEST): 2 h, stop at 85 % of the 5-hour limit, **agent** Bookkeeper. It ended on its time budget ("STOP - time budget reached after 8 run(s)"); Mike did not stop it. No loop was running when the data was read (`pgrep` checked). Mike's `tauri dev` was running during the loop and he was testing in it.

Sources: `.claude/loop-state.json` (`{"loop": 14, "started": 1791772915, "hours": 2.0, "max_usage": 85.0, "runs": 8, "bookkeeper": "agent"}`), `.claude/usage.json` (read by the loop at 07:45:35: 1 %, `resets_at` 12:40, week 6 %), `Console-14.txt` (ends with "the loop ended"), `Token Usage/2026-10-12.md` lines 367–561, the eight `logs/loop/1012-0541-run-*.log`, the five `logs/loop/bookkeeper-agent-05*.log` / `06*.log` / `07*.log`, the eight Orchestrator transcripts (`881a6702…`, `92889dd8…`, `d1664c7d…`, `0d39e157…`, `3b03e415…`, `21e4ce81…`, `f67225ca…`, `c1907da7…`) with their 58 sub-agent transcripts, the five Bookkeeper transcripts, `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `LIVE-NOTES.md`, `PENDING-VERIFICATION.md`, the app's logs `logs/2026-10-12.log` and `logs/errors.log`, the app's data folder. There was no `Notes.txt` in this folder. One thing was run for this review: `python3 scripts/test.py ui` at about 07:52 (passed, 54 s), because the loop's own last run of the suite had failed.

**This is the first loop with the eight changes of `Loop-13.md`** (what to do after `SendMessage`; long-term evaluation every 18 points; nothing filed without an "accept"; up to four Sonnet agents at once; `goal-add`; exact `goal-taken`; "timeline work" narrowed to changes of behaviour or looks). It is the second loop on the Max 5x plan, so its 5-hour percentage compares with loop 13's and not with loops 6–12.

Words used below: a *run* is one Orchestrator process; *points* are task sizes (small 1, medium 3, big 6); the *cap* is the 5-hour percentage from which no new run starts; a *pass* is one Bookkeeper process; *points of the limit* are percentage points of the 5-hour limit; *weighted cost* is tokens at list price (input 1, 5-minute cache write 1.25, 1-hour cache write 2, cache read 0.1, output 5; Opus 5/3 of Sonnet, Haiku 1/3), computed from the token tables (sub-agents' output is the tables' estimate) — a reconstruction, not a measurement. The same script gives loop 13's published figures exactly (10,764 k units, 199 k per point, 371 k per point of the limit), so the two loops are on one scale. A *follow-up* is a task with `Goal: evaluation`, written from a long-term evaluation's findings.

---

## Analysis

### Summary

Eight runs, 31 tasks and 87 points in 2 h 04 min, the 5-hour limit from 33 % to about 68 % (the window reset at 07:40, inside run 8, so the last run was not measured). The queue of evaluation follow-ups that stood at 15 tasks / 41 points before the loop is empty, `TASKS.md` holds nothing, and Mike's "only if out of tasks" goal for the UI design sweep was set back to open by the last run, as he asked. All seven notes he wrote during the loop were built and filed inside it (23 points). No minute was lost in a wait. The cost per point fell by 23 %, the cost per task rose by 19 %: the loop filed the same number of tasks as loop 13 in the same time, and they were larger ones.

Against it: 9 of 21 evaluations said "fix needed" (loop 13: 5 of 21), four of them because a Sonnet agent's refactoring had left a UI test failing; three tasks were filed without a final "accept"; the last run's UI suite failed and was not run again after the fix; no run re-read `GOALS.md` while it worked, so Mike's notes waited 6–15 minutes for the run in progress to end; and for one of his bugs (planned time 0:35 / 0:30) the evaluator's last word was "incomplete" — the reading he described still happens after a plain stop, and an Agent Question about it waits for him.

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–8) | 05:41:55–07:45:31 | 8 | 1,027 | 40.41 M | 33 % → 66 % at the start of run 8; then the window reset |
| Empty runs | – | 0 | – | – | – |
| Waiting for work | – | – | – | – | – |
| Bookkeeper, 5 passes (Haiku, agent kind) | 05:42–07:30 | – | 24 | 0.30 M | inside the runs' figures |
| **Loop 14** | 2 h 03 min 40 s of 2 h | 8 | 1,051 | 40.71 M | +33 % measured over runs 1–7, run 8 about +1.8 % by weighted cost: **about +35 %** (week 3 % → 6 %) |

- **Points: 87 by title size, 85 claimed** (run 8 claimed 3 and filed 5; the other seven lines were right). 6 small, 23 medium, 2 big. **2.8 points per task** (loop 13: 1.8): 24 of the 31 tasks were follow-ups, and those are written as bundles of three to five findings and sized medium.
- **0.40 % of the 5-hour limit per point** (loop 13: 0.54 %). **Per task 1.12 %** (loop 13: 0.97 %). Give both: the size mix changed.
- **Weighted cost per point: 153 k units** (loop 13: 199 k, −23 %); per task 429 k (359 k, +19 %). Total 13,284 k units (10,764 k).
- **Tokens per point 468 k** (521 k); cache write 30 k per point (38 k), output 5.9 k (7.7 k).
- **One point of the limit held 382 k weighted units** over runs 1–7 (loop 13: 371 k): the two loops agree within 3 %, so the weighting still describes how the limit counts.
- **0.70 points per minute** of the loop's 123.7 minutes (loop 13: 0.44). **0.25 tasks per minute, the same as loop 13** (31 in 123.7 min against 30 in 122).
- **Idle: none found.** No Orchestrator Bash call other than the UI suite ran over 15 s (the suite: 55–60 s, five times). After each of the 18 `SendMessage` calls the Orchestrator wrote one line and ended its turn; it acted 1–3 s after the report arrived. Gaps between runs: 4–6 s each (about 40 s in all, 0.5 %).
- UI tests: the whole suite ran 9 times in the loop (five by Orchestrators at the end of runs 2, 3, 4, 7, 8, four by evaluators in runs 1, 2, 5), about 8½ minutes; evaluators ran single specs about 25 times. **The last one (run 8, 07:44:09) failed** on `e2e/desktop/timeline.spec.ts:62`; the fix was reported at 07:45:15 with that one spec passing, and the run ended at 07:45:31 without the whole suite. It passed when run for this review (07:52, 54 s).
- **Cap:** never near (highest start 66 %, cap 85 %). The window's reset at 07:40 fell five minutes before the loop's end; nothing was lost or gained by it, but the loop total in the token file ("5h +33.0 %") leaves run 8 out, and its row has no 5-hour figure.
- **Mike's own sessions during the loop:** the loop 13 review session made no API call inside the loop's hours (its last was before 05:41; a context summary was written into its transcript at 06:34 with no assistant message after it). It is the 2 points between loop 13's end (31 %) and this loop's start (33 %).
- "before" of every run equals the previous "after" (33 → 35 → 41 → 48 → 54 → 58 → 61 → 66 → 1 after the reset). `.claude/usage.json` agrees with the last "after".

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Orchestrator's share | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 05:41–05:50 | 8 m 07 s | 5 | 13 | +2 % (33 → 35) | 1.51 M | 0.44 M (29 %) | only follow-ups; three Sonnet agents at once, then two; no Opus agent; said "2 goals" with 3 in the file since 05:42 |
| 2 | 05:50–06:12 | 22 m 45 s | 4 | 12 | +6 % (35 → 41) | 7.72 M | 1.00 M (13 %) | Mike's reply about planned time after resizing, filed after "incomplete" with an Agent Question; three follow-ups, two at once; long-term evaluation after 22 points (3 tasks queued); said "2 goals" with 5 in the file |
| 3 | 06:12–06:37 | 24 m 11 s | 2 | 12 | +7 % (41 → 48) | 10.15 M | 0.92 M (9 %) | his new placing rule and the lock removal, both big, one Opus agent after the other; both "fix needed" first, both accepted by the same evaluator afterwards; 7.3 M tokens in the two implementers |
| 4 | 06:37–06:57 | 20 m 46 s | 4 | 12 | +6 % (48 → 54) | 6.70 M | 1.30 M (19 %) | drag-ball bug and the planned segment's look, two follow-ups; two "fix needed" on Sonnet refactorings; long-term evaluation of the whole codebase after 27 points (5 tasks queued, 2.50 M tokens) |
| 5 | 06:58–07:08 | 10 m 21 s | 5 | 15 | +4 % (54 → 58) | 4.02 M | 0.50 M (12 %) | only follow-ups; two Sonnet agents at once, then three; two deep evaluations for five tasks; four queued tasks removed as "absorbed" by Python on `TASKS.md` |
| 6 | 07:08–07:14 | 6 m 27 s | 2 | 6 | +3 % (58 → 61) | 3.18 M | 0.37 M (12 %) | only follow-ups; two Sonnet agents at once, then two deep evaluators at once; one "fix needed" repaired by the Orchestrator itself with `sed -i` and filed; long-term evaluation after 21 points (4 tasks queued) |
| 7 | 07:15–07:36 | 21 m 51 s | 6 | 12 | +5 % (61 → 66) | 4.85 M | 1.50 M (31 %) | only follow-ups; twelve agents; three "fix needed", each a UI test the refactoring had broken; said "2 goals" with 4 in the file since 07:30 |
| 8 | 07:36–07:45 | 8 m 32 s | 3 | 5 (3 claimed) | not measured (reset at 07:40); about +1.8 % | 2.27 M | 0.72 M (32 %) | Mike's two notes of 07:30, filed 9 minutes after he wrote them; the last follow-up; UI suite failed, fixed, not re-run; set `G-1012-0307` back to open; started at 1:55 of 2 h |
| **1–8** | | 123 m 00 s | **31** | **87** | **about 35 %** | 40.41 M | 6.74 M (17 %) | |

Orchestrator API calls: 10, 21, 20, 25, 11, 9, 27, 17. Largest context: 55 k, 68 k, 60 k, 75 k, 59 k, 53 k, 81 k, 53 k.

Agents: **58 Agent calls (8, 8, 4, 9, 7, 5, 12, 5), all with `run_in_background: false`, no `name`, no `model`.** 22 `task-agent` (Sonnet), 15 `deep-evaluator` (Opus), 9 `task-evaluator` (Sonnet), 6 `big-task-agent` (Opus), 3 `quick` (Sonnet), 3 `longterm-evaluator` (Opus). 24 of 58 ran on Opus (loop 13: 36 of 47). 18 `SendMessage` calls: 9 fixes sent to the agent that did the work, 8 fix reports sent to the same evaluator for a new verdict, 1 for a failing UI test. No Haiku row except the Bookkeeper's. No `quick` hand-back.

Tasks by who did them: `task-agent` 22 (20 medium, 2 small; 62 points), `big-task-agent` 6 (2 big, 3 medium, 1 small; 22 points), `quick` 3 small. Of the 24 follow-ups, 23 were done by Sonnet agents and one (a comment and a `PROJECT.md` paragraph, small) by the Opus `big-task-agent`. Checked by: `deep-evaluator` 19 tasks in 15 evaluations, `task-evaluator` 12 tasks in 6 evaluations (three more `task-evaluator` rows are the second task of a pair).

Where the 87 points came from:

| Source | Points |
| --- | ---: |
| Mike's notes during the loop that change the rules (placing: past tracked / future planned 6; no lock needed 6) | 12 |
| Mike's notes during the loop about earlier loops' work (planned time after resizing 3, planned segment too faint 3, record button left and green 1, bar fills the free space 1) | 8 |
| Mike's note about a bug of unknown age (drag-ball stuck) | 3 |
| Follow-ups queued before the loop (11 of the 15; the other four were removed as absorbed, 12 points) | 29 |
| Follow-ups queued by this loop's three long-term evaluations (12 tasks, 32 points) and one remainder of a split task (3) | 35 |

No point was a correction of work filed earlier in this loop (loop 13: 6 of 54).

Weighted cost by who (scaled to about 34.8 points of the limit; the scale is runs 1–7's measured 33):

| Who | Model | Tokens | Points of the limit | Share | Loop 13 share |
| --- | --- | ---: | ---: | ---: | ---: |
| `big-task-agent` (6) | Opus | 10.26 M | 8.5 | 24.4 % | 35.5 % |
| `deep-evaluator` (15) | Opus | 7.20 M | 8.2 | 23.7 % | 22.3 % |
| `task-agent` (22) | Sonnet | 8.84 M | 6.5 | 18.6 % | 1.1 % |
| `longterm-evaluator` (3) | Opus | 6.42 M | 5.5 | 15.9 % | 20.2 % |
| Orchestrators (8) | Sonnet | 6.74 M | 4.8 | 13.8 % | 15.8 % |
| `task-evaluator` (9) | Sonnet | 0.67 M | 0.8 | 2.4 % | 1.9 % |
| `quick` (3) | Sonnet | 0.28 M | 0.3 | 0.9 % | 2.6 % |
| Bookkeeper (5 passes) | Haiku | 0.30 M | 0.1 | 0.3 % | 0.6 % |

**Opus agents were 64 % of the cost (loop 13: 78 %).** Checking (three kinds of evaluator) 42 % (44 %), building 44 % (39 %), managing 14 % (16 %). By run, in points of the limit: 1.5, 6.3, 8.1, 5.9, 3.7, 3.1, 4.3, 1.8, close to the measured 2, 6, 7, 6, 4, 3, 5.

What a point cost by who built it: `task-agent` 62 points for 6.5 points of the limit (0.10 % per point, before its evaluation); `big-task-agent` 22 points for 8.5 (0.39 %). Run 1, with no Opus agent at all, filed 13 points for 2 points of the limit; run 3, two big timeline tasks, 12 points for 7.

Dearest agents: "Placing-rule timeline task" (`big-task-agent`, run 3: 50 API calls, 4.06 M tokens, 3.1 points of the limit, one send-back), "Remove lock for past edits" (run 3: 43 calls, 3.23 M, 2.5 points, one send-back), the long-term evaluation of run 4 (whole codebase: 2.50 M, 2.2 points), "Fix planned time on resize" (run 2: 41 calls, 2.17 M, 1.8 points), the long-term evaluations of runs 6 and 2 (1.87 M and 2.05 M, 1.7 points each).

### Finding 1 — the wait after `SendMessage` is gone (verified in all eight Orchestrator transcripts)

- 18 `SendMessage` calls in five runs. Every one is followed by one line of text ("Waiting for the big-task agent's fix report.") and the end of the turn; the report arrives as a message 14 s – 2 m 46 s later and the Orchestrator's next call follows within 1–3 s.
- No `sleep`, `until`, `while pgrep` or `Monitor` in any Orchestrator transcript. `pgrep` appears twice (`pgrep -af "tauri dev"`, runs 3 and 7), as `LOOP.md` describes.
- Each run log has exactly one `RUN ENDED`, with one short line before it per `SendMessage` (0, 2, 4, 4, 0, 0, 6, 2).
- Two deep evaluators waited for their own background test run with `sleep` / `until grep` on a log file in `/tmp` (runs 4 and 5, under four minutes together); both loops ended when the test did.
- **Cost of the old behaviour in loop 13:** 15½ minutes, 12.7 % of the loop. Here: nothing.

### Finding 2 — parallel Sonnet agents did the queue; the points came from there (verified in the transcripts' times)

- **Ten batches of agents at work at once**, 22 agents: three Sonnet agents twice (runs 1 and 5), two Sonnet agents six times (runs 1, 2, 5, 6, 7, 8), a Sonnet agent beside the one `big-task-agent` twice (runs 4 and 7). By run: 1 (three, then two), 2 (two), 4 (`task-agent` + `big-task-agent`), 5 (two, then three), 6 (two), 7 (two; then `task-agent` + `big-task-agent`), 8 (two `quick`). Never four, never two `big-task-agent`s.
- **No file was edited by two agents of a batch** (compared by the `Edit` / `Write` paths and the files named in shell edits of each transcript; 46 of 58 briefings name the files the agent may edit or that another is editing).
- **Checks that failed in another agent's files: four reports** (runs 1, 2, 5, 7: `svelte-check` or `cargo test` seeing the neighbour's half-done work). Each agent named it as not its own and went on; none waited or "fixed" the other's file.
- **No agent was at work during a UI evaluation or the suite:** no "Execution context was destroyed", no `ENOENT` under `e2e/.output` in any transcript. Each UI evaluation started after the batch's last report.
- **Speed where it was used:** run 1 filed 13 points in 8 m 07 s (1.6 per minute), run 5 15 points in 10 m 21 s (1.45), run 6 6 points in 6 m 27 s (0.93). Loop 13's runs 5 and 6 did the same kind of task one after another: 16 points in 30 minutes (0.53). Runs 3 (two big timeline tasks, one Opus agent) and 2, 4, 7 stayed at 0.5–0.6.
- **Not in the rules:** run 6 started two `deep-evaluator`s (Opus) in one message, one of them with UI specs. `LOOP.md` limits the Sonnet agents and the `big-task-agent` and says a UI evaluation runs "with no other agent at work". The second evaluator only read and ran the fast suites, and nothing broke, but it is the case the rule was written for.
- **Side effect in Mike's running app:** `logs/errors.log` has 38 lines from the loop's hours, all between 06:59 and 07:09 (runs 5 and 6): Vite failing to reload `Timeline.svelte`, `PhoneToday.svelte`, `TrackedTimes.svelte` and `app.css` ("Importing binding name 'MINUTE' is not found") and an exception repeated every second for six seconds in `Timeline.svelte:124` at 07:05:12–17, while three agents were saving. Half-done imports reach his window; they cleared by themselves. No repair or migration line, no `data.pre-merge-*` copy from the loop's hours; 44 "resumed tracking … after restart" lines (one per saved Rust file, as before).

### Finding 3 — nine "fix needed" in 21, six of them on Sonnet work, four of those a UI test left failing (verified in the evaluators' reports)

21 task evaluations (15 deep, 6 by `task-evaluator`), 9 first verdicts "fix needed", 11 "accept", 1 "accept / cannot check". Loop 13: 5 in 21. Every report has the point-by-point part; none says the code was not read.

| Run | Task (who built it) | Evaluator | What "fix needed" was |
| ---: | --- | --- | --- |
| 2 | Planned time thrown off by resizing (`big-task-agent`) | deep | no UI test for the readings Mike named; and stopping a timer still rounds to 15 minutes, which gives exactly his 0:35 / 0:30 |
| 3 | Placing: past tracked, future planned (`big-task-agent`) | deep | only placing followed the new rule; every other timeline edit still reset the planned time, against "from now on that will be the rule" |
| 3 | Edit tracked time without locking (`big-task-agent`) | deep | the agent's own new UI test failed every time; a stale screenshot; a handle drawn over its neighbour |
| 4 | Rust: settle owns the refit (`task-agent`) | deep | a new test expectation pinned down a flaw in a test helper, not real behaviour |
| 4 | one `edit` helper, one `clock` (`task-agent`) | deep | an unused function left behind |
| 6 | Split timeline.rs placing code (`task-agent`) | deep | three comments pointing to the old file |
| 7 | Timeline.svelte planned snippet, e2e helpers (`task-agent`) | deep | `task-timeline.spec.ts:73` failed with a `ReferenceError` after the helper change |
| 7 | Shared DurationButtons (`task-agent`) | task | `popup.spec.ts:19` failed: the popup's "-15m" had become "−15m" (a visible text changed by a "behaviour unchanged" task) |
| 7 | Stale comments; api.ts epoch ms; placeDrop single path (`task-agent`) | deep | `place-task.spec.ts:148` still expected the removed command |

- **Run 3's first one is the catch of the loop.** Mike's note states a general rule in a long paragraph; the agent built the placing part; the evaluator read the note sentence by sentence and sent the rest back; the second verdict was "accept" after every edit kept the plan.
- **The four broken UI tests** (run 3's own test, three in run 7) share a cause: an implementer cannot run the UI specs while another agent works, and does not run them when it works alone either. The evaluator's spec run finds it, at the price of a round trip (fix, report, new verdict: 1½–3 minutes and two `SendMessage` calls each).
- **A fifth broken test got past its evaluator.** Run 8's "record button left of the title" moved the dot into the card's title row; its `task-evaluator` ran `breaks.spec.ts`, `routes.spec.ts` and `phone/today.spec.ts` as briefed and accepted; `timeline.spec.ts:62` (the test added in run 2 for Mike's planned-time bug, which finds the card through that row) then failed in the end-of-run suite. The agent that happened to be resumed (the Rust refactoring one) changed the test's locator from `'..'` to `'../..'`. A change to a component used by several views needs the whole suite, not the view's specs.
- **The same evaluator gave the second verdict in 8 of 9 cases** (the ninth is run 6, below). No fresh evaluator was started for a second look. Seven second verdicts were "accept", one "incomplete".

### Finding 4 — three tasks filed without a final "accept", and one repair by the Orchestrator's own hand (verified)

- **Run 2, "Planned time thrown off by resizing" (medium, Mike's bug).** Second verdict, 05:58:52: "**incomplete, waiting on Mike's answer about stop/switch.** … the note's '35 minutes tracked but somehow planned 30' still happens after a plain stop … Those are exactly the readings in Mike's note" (`day.rs:136` `credit_tracked`, `timer.rs:23`: rounding to the nearest 15 minutes on stop). The Orchestrator filed it at 05:59:01 with the outcome "stop/switch rounding left, asked Mike", wrote the Agent Question that is still in `LIVE-NOTES.md` ("… should stop round exactly too? Also: adding a planned block to a Todo task planned 2:00 with nothing drawn now makes it 0:00/0:30 - OK?") and a pending note "Planned time after resize and stop". `LOOP.md` says an "incomplete" task is not filed. What was done is real (resizing now gives 0:40 / 0:40), and the open part is a decision of Mike's, so nothing is hidden; but the bug as he described it may well be the stop, not the resize, and it counts as filed.
- **Run 6, "Split timeline.rs placing code" (medium).** "Fix needed" at 07:11:45 for three stale comments. At 07:12:02 the Orchestrator ran `sed -i` on `src/lib/timeline.cases.test.ts` and two other source files itself, ran `test.py fast --only prettier,vitest`, and filed at 07:12:20: "Deep-evaluator: fix needed for 3 stale comments only; fixed, fast suites pass." No second verdict, and the Orchestrator "writes no code". The same evaluator had also said it could not confirm the move was byte-for-byte equal: `git` is denied and no copy of the old file exists.
- **Run 8, "Timer bar fills the space beside the title" (small, Mike's note).** The evaluator: "cannot check, the code looks right … no screenshot shows a running desktop timer". Filed with the pending note "Timer bar width beside title". This is what the per-task rule in `LOOP.md` allows ("a fix the Evaluator could not check and doubts → `verify`"), and what the "nothing is filed without an accept" rule forbids: the two sentences disagree for a "cannot check".
- **No task was filed with no evaluation at all** (loop 13: one).
- **Tasks removed without being filed:** run 5 cut four queued follow-ups out of `TASKS.md` with a Python snippet ("timeline.rs: collapse the `_with` command wrappers", "Stretch::set_span, an `edit` helper …", "all block-addressing fns take &StretchRef", "timelineDrag.svelte.ts: simplify resize modes"; 12 points) because two tasks it had just filed covered them, and rewrote a fifth's title and text. The run's last line says so; `COMPLETED-TASKS.md` and the points do not. The judgement looks right (the later long-term evaluations did not raise them again), but there is no command for it and no record outside the run log.

### Finding 5 — no run looked at `GOALS.md` again after its start (verified: one read per run)

- `LOOP.md`: "Re-read it after every task — the Bookkeeper adds goals during the run." Each Orchestrator printed `GOALS.md` once, in its first command. All seven goals of the loop were added while a run was working and were taken by the next run, 4–10 s after it started.
- **What it cost Mike:** from his note becoming a goal to the task being filed: 17 min (planned time after resizing: 8 of them waiting for run 1), 27 and 35 min (the placing rule and the lock: 15 and 11 waiting for run 2), 52 min (the planned segment's look: 15 waiting, then behind the two big tasks, by the Orchestrator's order), 14 min (drag-ball: 10 waiting for run 3), 9 min (the two notes of 07:30: 6½ waiting for run 7).
- Run 7 is the clearest case: his two small notes arrived at 07:30:41; the run handed out one more follow-up at 07:32:50, ran the suite and ended at 07:36:54 saying "2 blocked goals open" with four in the file.
- **Goal counts in `RUN ENDED`:** wrong in runs 1 (2 said, 3 in the file), 2 (2, 5) and 7 (2, 4). Run 3's "3" was right by accident.
- **Recommendation:** make the script say it, since the instruction alone was not followed in 16 runs over two loops: `loop.py done` ends its output with a line such as "GOALS.md: 2 open goals not yet tasks (G-…, G-…)" when there are any. The Orchestrator reads that output after every task anyway.

### Finding 6 — the follow-up machinery after the change to 18 points (verified from `eval-due` outputs and `TASKS.md`)

- **Three long-term evaluations** (loop 13: six): run 2 after 22 points, run 4 after 27 (the whole codebase, because a big task had been filed), run 6 after 21. The counter stood at 17 of 18 when the loop ended.
- **They queued 12 tasks worth 32 points** (3 / 9, 5 / 13, 4 / 10): 4 tasks and 10.7 points per evaluation (loop 13: 3.7 and 8). One more task (3 points) was the unfinished half of a queued one.
- **The queue: 15 tasks / 41 points before the loop, 0 after.** At the start of each run: 41, 28, 28, 31, 35, 11, 15, 3 points.
- **Follow-ups were 64 of the 87 filed points (74 %)** and four runs (1, 5, 6, 7) did nothing else. That was the plan for this loop: Mike chose to have the queue done before his UI sweep. Points queued in the loop against points filed: 35 of 87 (40 %; loop 13: 48 of 54).
- **Cost:** 5.5 points of the limit for the three evaluations, 15.9 % of the loop (loop 13: 5.9 points, 20.2 %); 1.7, 2.2 and 1.7 points each (loop 13: about 1). Tokens 2.05 M, 2.50 M, 1.87 M.
- **What they found:** this time mostly real structure: the TS side had no mirror of two Rust rules and an untested third copy of one (`rangeEnd`); three ways of sending a resize; duration buttons written three times; a rename that skipped the same-day question (`CurrentTimer.saveTitle`). And the usual stale comments and `PROJECT.md` lines.
- **`G-1012-0307` (UI design sweep) was set to `Status: open` by run 8 at 07:45:18**, after its last `loop.py done` emptied `TASKS.md`, and not before; `G-1012-0307a` (complexity review) stays blocked, since his note makes it wait for the sweep. The edit was a Python `re.sub` on `GOALS.md`: `LOOP.md` asks for this step and gives no command for it.

### Finding 7 — who did what after "timeline work" was narrowed (verified against each briefing)

- **Every task from a note of Mike's about the strip went to `big-task-agent` and `deep-evaluator`:** planned time after resizing, the placing rule, the lock, the planned segment's look. The drag-ball bug (`dnd.ts`, dragging a task card) went to `big-task-agent` and then to the Sonnet `task-evaluator` (52 s, one spec, Mike's screenshot opened, verdict "accept … unproven on WebKitGTK").
- **One change of timeline behaviour was done by a Sonnet `task-agent`:** "Stale comments; api.ts takes epoch ms; placeDrop single path", sized small. Its third part: "check whether `placeDrop` calling `addPlannedSegment` for future drops was deliberate; if not always call `placeTaskAt` and drop `placePlan`". The agent decided it was not, removed `placePlan` and the Tauri command `add_planned_segment`, and changed every `api.ts` timeline signature (22 API calls, 5½ minutes, more than two source files: not a small task). The deep evaluator ran the specs, found the test that still expected the old command, and accepted after the fix. After run 3's new rule both paths should give the same block for a future drop; nobody tried it in the app.
- **"TS mirror for set_tracked_range / add_planned"** (`task-agent`, "behaviour unchanged") replaced the code that draws the preview while a tracked range is dragged (`rangeEnd` → `rangePreview`). Deep evaluator: accept, four specs, two screenshots.
- **The reverse slip:** run 7 gave "Label vs drawn plan for the running block; PROJECT.md header layout" (a comment and documentation, small) to the Opus `big-task-agent` (53 s, 0.15 M tokens). Cheap, but it is what `quick` is for.
- **`quick` did 3 of the 6 small tasks**; no hand-back.
- **Sizes:** "Split timeline.rs placing code" (medium) took its agent 52 s; "Stale comments; api.ts …" (small) 5½ minutes and a fix. The size is written by whoever queues the task (here the Orchestrator, from an evaluator's findings), and the points follow it.

### Smaller observations

- **What Mike wrote during the loop** (five batches, seven notes): a reply under a pending note at 05:41 ("a: yes, but I see that sometimes the planned time is thrown off by resizing …"); 05:57 the planned segment's colour, and "I changed my mind …": the new placing rule; 06:01 "we in fact don't need to be able to lock anymore"; 06:27 the drag-ball with a screenshot; 07:30 "you forgot to move this record button to be left of the title" and the progress bar's width, each with a screenshot. None is about work filed in this loop. The planned segment's look is the third note on that fill in two loops (loop 13: "no fainted fill colour", then filed at 20 %; now "shouldn't be this faint", filed at 40 % with a pending note asking him to judge it). The record button is a request from an earlier loop that he found undone.
- **The lock he asked for in loop 12 and got fixed in loop 13 is gone again** (run 3, 6 points, at his word). Loop 13's lock work (its run 1 task and run 7's overlap fix) is now partly removed code.
- **Pending notes:** 7 written in this loop with `loop.py verify`, titles of 4–7 words, none refused: "Android build after popup.rs stub change", "Planned time after resize and stop", "Planned time kept after timeline edits", "Edit past blocks without lock", "Dragging running task leaves no ball", "Planned segment fill and outline strength", "Timer bar width beside title". 12 before the loop, 16 after: three left the file, one of them through his reply at 05:41. One Agent Question waits (Finding 4).
- **Visual tasks and screenshots:** the four timeline tasks' evaluators ran the timeline specs and opened two screenshots each. Not seen rendered: the timer bar (no spec, no screenshot of a running desktop timer), the record dot while recording (asserted by a spec, not seen), the DurationButtons change (specs, no screenshot), the drag-ball (cannot be reproduced outside WebKitGTK).
- **Bookkeeper:** 5 passes, 0.30 M tokens, 0.7 % of the loop's tokens (0.3 % by weighted cost), 7–14 s each. Seven goals, seven `goal-add` calls, no `Edit` of `GOALS.md`; the 1,300-character placing note arrived whole. Goals appeared 9–11 s after the console line. In `G-1012-0730` the note's second and third lines went in without `>` (the command checks the first line only); the task quoted them all the same. The 07:30 pass `grep`ped `TASKS.md` and `COMPLETED-TASKS.md` for "record button" before adding the goals, which `BOOKKEEPER.md` does not allow and which did no harm. No pass had nothing to do: the loop's first pass at 05:42 found Mike's reply.
- **`goal-taken`:** seven ids, each removed at the first call. `G-1012-0730` was taken while `G-1012-0730a` was still listed: one exact match, no "entries match".
- **Images:** three pastes moved (`062703`, `072750`, `072936`), all three still in `Images/` and linked from `COMPLETED-TASKS.md`. Nothing deleted.
- **`git`:** two denied Bash calls, both `task-agent`s (run 2: `git diff --stat` at the end of a command; run 4: a Python heredoc, denied whole). Each went on without it. Evaluators say three times that they could not compare with the old code.
- **Agents sent to `Project Overview/`:** run 2's Orchestrator told a `task-agent` and a `task-evaluator` to "read it in `Project Overview/TASKS.md`" instead of putting the task text in the briefing; both `grep`ped and read that file. No agent read `LIVE-NOTES.md`, `GOALS.md` or `Loop Overview/`.
- **`LIVE-NOTES.md`:** run 2's Orchestrator added its Agent Question by reading the whole file in Python and writing it back (allowed: "anyone may append an Agent Question"; it did see the inbox).
- **Briefings with line numbers:** 36 of 58, all source lines copied from the evaluation tasks ("~272, 281"); `PROJECT.md` sections were named by heading. No `Read` of `PROJECT.md` without a range.
- **Agents edit with `sed -i` and Python string replacement** (35 `sed -i` in implementers' transcripts); it worked.
- **Run 6 wrote three tasks with `now` and said "I didn't check that `loop.py` replaced it"**: it was replaced at the start of run 7 (07:15:02 in the filed titles).
- **Orchestrators above the marks:** four above 0.8 M tokens (runs 2, 3, 4, 7: 1.00, 0.92, 1.30, 1.50 M), three above 20 API calls (21, 25, 27). Each `SendMessage` round trip is two more turns; run 7 had six.
- **No `Monitor`, no `next-run`, runs 1–8 without a gap, no killed run, no wrap-up file** (Mike did not press Ctrl-C).
- **The status block's 5-hour estimate** was not replayed: the cap was 19 points away at its closest.

---

## What Changed

From the "Changes" of `Loop-13.md`, tested on loop 14 (the only loop since):

**1. What the Orchestrator does after `SendMessage`.**
- *Expected:* no Bash call over 60 s in an Orchestrator's transcript; idle under 3 %; one `RUN ENDED` per log with one short line before it per `SendMessage`.
- *Observed:* the longest Orchestrator Bash calls are the UI suite itself (55–60 s); idle about 0.5 % (the gaps between runs); eight logs with one `RUN ENDED` each and 18 lines for 18 `SendMessage` calls; next action 1–3 s after each report; no goal written into `GOALS.md` for "the next run". The side effect feared (a resumed agent dying without a report) did not happen.
- *Verdict:* **held**, completely (Finding 1).

**2. Long-term evaluation every 18 points; low-priority tasks are still tasks.**
- *Expected:* two or three evaluations; their share near 8–10 %; follow-ups under a third of the filed points; the queue of 41 points shrinking; none above about 2.5 M tokens; `G-1012-0307` opened by the run that empties `TASKS.md`.
- *Observed:* three; 15.9 % (each cost 1.7–2.2 points of the limit, about twice loop 13's); follow-ups 74 % of the filed points because the queue was worked off (queued in the loop: 40 % of the filed points); queue 41 → 0; 2.05, 2.50 and 1.87 M tokens; the goal opened by run 8 after its last `done`.
- *Verdict:* **partly**. Count, queue and the goal **held**; the share of the cost **did not** (each evaluation covers three times the points and reads accordingly); "under a third" did not apply to a loop whose job was the queue.

**3. Nothing is filed without an "accept".**
- *Expected:* 0 tasks filed after "fix needed" without a later "accept" (loop 13: 3), 0 unevaluated (1); a few more `SendMessage` calls.
- *Observed:* 9 "fix needed"; 8 went back to the agent and then to the same evaluator (7 "accept", 1 "incomplete"); 1 was repaired by the Orchestrator itself and filed (run 6). 0 unevaluated. One task filed on "incomplete" with a question to Mike, one on "cannot check" with a pending note (Finding 4).
- *Verdict:* **mostly held**: 1 filed after "fix needed" instead of 3, none unevaluated; the two other cases are the rule meeting its own exception.

**4. The cut sentence of `G-1012-0307a` restored.** Still whole in `GOALS.md`. **Held.**

**5. Up to four Sonnet agents at once.**
- *Expected:* more points per minute on runs of independent tasks; no change in usage per point; at most four Sonnet agents and one `big-task-agent`; no file edited by two; no agent at work during a UI run.
- *Observed:* ten batches, at most three Sonnet agents, never two `big-task-agent`s; no shared file; four checks that failed in a neighbour's files, all recognised; no UI clash; runs 1 and 5 at 1.5 points per minute against 0.53 for the same kind of work in loop 13. Two Opus `deep-evaluator`s once ran together (not covered by the rule). 38 error lines in Mike's running app while agents saved side by side.
- *Verdict:* **held** (Finding 2).

**6. Goals are appended by a command.**
- *Expected:* no shortened quote; no `Edit` of `GOALS.md` by a pass except for an existing goal; no hand-written heading; no write to `GOALS.md` from an Orchestrator's shell.
- *Observed:* seven goals by seven `goal-add` calls, quotes whole, no `Edit` of `GOALS.md`. One Orchestrator write to `GOALS.md` (run 8, the status line of `G-1012-0307`), which `LOOP.md` asks for.
- *Verdict:* **held**.

**7. `goal-taken` takes the goal whose id is exactly the one given.**
- *Expected:* no "N entries match" for an id that exists; no workaround.
- *Observed:* seven of seven at the first call; the case with a lettered sibling still listed occurred once and worked.
- *Verdict:* **held**.

**8. "Timeline work" means a change to how the timeline behaves or looks.**
- *Expected:* Opus near 60 % of the weighted cost; the queued points done by Sonnet agents, several at once; no more "fix needed" per task than 5 in 21.
- *Observed:* Opus 64 % (78 %); 23 of 24 follow-ups by Sonnet agents; cost per point down 23 %. "Fix needed" 9 in 21, six on Sonnet refactorings (two real slips: a test pinning a helper's flaw, a visible button text changed; three stale or missed tests; one dead function). One behaviour change of the timeline done by a `task-agent` (Finding 7); nothing Mike reported on it yet.
- *Verdict:* **partly**. The cost prediction **held**; the "fix needed" rate **did not**. The deep evaluator caught every slip it was shown; the one it was not shown (run 8, a shared component) reached the end-of-run suite.

"Not changed — expect these again", tested:

- **Runs made only of follow-ups until the queued points are done; the two "only if out of tasks" goals blocked until then:** *as predicted*: runs 1, 5, 6, 7; the first goal opened at the very end.
- **A task text that says more than the note, confirmed by the evaluator:** *not seen*. The one misreading of the loop went the other way (the agent built less than the note; the evaluator caught it).
- **A release or drag error that only real data shows:** *recurred in kind*: the drag-ball happens only in WebKitGTK; the fix is a guess with a pending note.
- **`RUN ENDED` overstating points by a fifth and miscounting goals; goals added mid-run picked up only by the next run:** points *did not recur* (85 claimed, 87 filed); goal counts wrong in 3 of 8; mid-run goals *recurred* for all seven (Finding 5).
- **About 0.5 % of the limit per point; a 2-hour loop ending on its time near 30 %:** 0.40 % per point; about +35 %.

Against "what a good next loop looks like" in `Loop-13.md`:

| Mark | Result |
| --- | --- |
| Nothing filed in the loop reported wrong by Mike; of loop 13's nine pending notes none answered with a bug an evaluator had marked "done" | first: yes so far (no note about loop 14's work). Second: one reply, "a: yes, but … the planned time is thrown off by resizing" — a further symptom, not the point checked |
| Idle under 3 %; no Bash call over 60 s; one `RUN ENDED` per log | yes: about 0.5 %; the suite's 55–60 s only; one each |
| At least 0.6 points per minute | 0.70 (0.25 tasks per minute, as in loop 13) |
| Weighted cost per point ≤ 199 k; checking under 40 %; Opus near 60 % | 153 k; 42 %; 64 % |
| Follow-ups queued in the loop under a third of the points filed; at most three long-term evaluations; `TASKS.md` with fewer points at the end | 40 %; three; 41 → 0 |
| ≤ 4 Sonnet agents and 1 `big-task-agent`; no file edited by two; no agent at work during a UI run | yes (at most three); yes; yes |
| Every "fix needed" followed by an "accept" before `done`; none unevaluated; every visual task's evaluator ran a spec and opened a screenshot | 7 of 9; none unevaluated; four visual changes not seen rendered |
| Claimed = filed; goal count in `RUN ENDED` = the file's | 85 / 87; wrong in three runs |
| No "entries match"; no write to `GOALS.md` from an Orchestrator's shell | yes; one (the status line `LOOP.md` asks for) |
| No Orchestrator above 0.8 M tokens or 20 calls | no: four above 0.8 M, three above 20 calls |
| No Haiku for task work; timeline tasks by `big-task-agent` and `deep-evaluator`; all Agent calls blocking; no `Monitor`; no `git` beyond a denial; Bookkeeper under 6 %; "before" = previous "after"; no repair on Mike's data; UI tests green at the end | all yes except: one timeline behaviour change by a `task-agent`; two denials; the last suite run of the loop failed and the fix was not re-run in full (green at 07:52 when run for this review) |

Not predicted by anyone:

- Points per task rising from 1.8 to 2.8, so that points per minute and cost per point improved while tasks per minute stayed the same and cost per task rose.
- Sonnet refactorings breaking UI tests they could not run (four round trips), and a shared component's change passing its evaluator and failing another view's spec.
- An Orchestrator repairing an evaluator's finding itself (`sed -i` on source files).
- Queued tasks deleted as "absorbed" with no record in `COMPLETED-TASKS.md`.
- The 5-hour window resetting inside a run: the loop total misses that run.
- Vite errors in Mike's window from files saved half-done by parallel agents.

---

## User Concerns

Mike started this session with `/loop-analysis`; there was no `Notes.txt`, and he had said nothing more when this file was written. Following his standing request from `Loop-13.md`, the usage by agent type was put in the summary he was given, not only in this file.

Open from earlier files:

1. **"I see we are failing to fix and are actually returning back again and again to the same issues"** (`Loop-12.md`). Loop 14 in figures: no note about work filed in this loop; 8 of 87 points were second or third looks at earlier loops' work (planned time after resizing, the planned segment's fill for the third time, the record button, the bar's width). Two of his notes changed the rules themselves ("I changed my mind …"; no lock), which is new work, not a failed fix. Whether the planned-time bug is fixed depends on his answer to the Agent Question: the reading he reported still occurs on stop.
2. **"should we bump the Orchestrator model as well or not needed?"** (`Loop-13.md`: "look again after loop 14"). Looked: the three gaps that were instructions are closed (no waits, one `RUN ENDED`, verdicts mostly respected). This loop's Orchestrator mistakes: never re-reading `GOALS.md` (eight runs), one `sed` repair, one filing on "incomplete", two tasks sent to the wrong kind of agent, four tasks deleted by hand. The first is better solved by the script (Finding 5); the others are judgement, a few points each. The Orchestrators cost 4.8 points of the limit in two hours; on Opus about 8. Still not needed, in this reviewer's view; his call.
3. **"we can refine usage later if we overplayed the budget increase"** (`Loop-12.md`). Two hours cost about 35 % of a window and 3 % of the week, for 31 tasks.

Standing preferences that showed in the loop: he writes in small batches while testing (five in two hours), with screenshots; he changes a rule in plain words and expects it applied everywhere ("from now on that will be the rule"); he answers under pending notes.

---

## Changes

**Nothing in the loop was changed in this session** (no script, `LOOP.md` or agent file). `Loop-Analysis.md` was given six things to look for: the window resetting inside a run, cost and speed per task beside per point, tasks removed from `TASKS.md` without being filed, an Orchestrator editing source files or filing on "incomplete" / "cannot check", "fix needed" verdicts by cause (with a shared component's change evaluated on one view's specs), and how long each of Mike's notes waited.

Recommended, for Mike to decide:

1. **`loop.py done` reports goals that are not yet tasks** (Finding 5), so that a run sees his note after the task it is filing instead of the next run after it. *Expected if done:* a note waits for the current task, not the current run (3–5 minutes instead of 6–15); goal counts in `RUN ENDED` right.
2. **An implementer that works alone runs the UI specs of what it touched before it reports; a change to a component several views use (`TaskCard`, `TimerButton`, `helpers.ts`) is evaluated with the whole suite** (Finding 3). *Expected:* "fix needed" for a failing UI test near zero (this loop: four, plus one found by the end-of-run suite).
3. **After a failed end-of-run suite, the suite is run again after the fix before `RUN ENDED`** (run 8). One sentence in `LOOP.md` under "Ending".
4. **Say which rule wins for "incomplete" and "cannot check"** (Finding 4): for example, "cannot check" may be filed with a pending note; "incomplete because Mike must decide" is filed for the done part only when the open part becomes a blocked task or goal that names the question. And one sentence: the Orchestrator never edits a source file, however small the fix.
5. **A command for a task that another task made unnecessary** (`loop.py drop "<title>" "<why>"`, recorded in `COMPLETED-TASKS.md` with 0 points), and one for a goal's status (`loop.py goal-status <id> open|blocked "<why>"`), so that neither `TASKS.md` nor `GOALS.md` is rewritten by hand.
6. **Only one UI-running evaluator at a time, whatever its model** (run 6), and a small comment-or-documentation task goes to `quick`, not to `big-task-agent`.
7. Carried from `Loop-13.md`, still open: the task text may not add a specification without naming its source (he declined for now); the fake backend runs the same overlap check as Rust, with one fixture of sub-millisecond stamps; `RUN ENDED` counted by `loop.py`; the wrap-up rule; commit before a loop (evaluators said three times they could not compare with the old code, and a "byte-for-byte" file split could not be confirmed).

For Mike to try or answer now (nothing here was changed by this review):

- The Agent Question in `LIVE-NOTES.md` about rounding on stop: it decides whether his 0:35 / 0:30 is fixed.
- The seven new pending notes, above all "Edit past blocks without lock", "Planned time kept after timeline edits" and "Dragging running task leaves no ball".
- Dropping a task card after now: that path was changed by a Sonnet agent in a "small" follow-up (Finding 7).
- The record dot pulsing green on a running card, and the bar's width with a long title: neither was seen rendered.

### Not changed — expect these again in the next loop

- Goals added during a run picked up only by the next run; wrong goal counts in `RUN ENDED`.
- "Fix needed" for a UI test a refactoring broke, about one in five evaluations of Sonnet work.
- A task filed on "incomplete" or "cannot check" with a note for Mike.
- Orchestrators above 0.8 M tokens whenever a run has more than two send-backs.
- A long-term evaluation at about 2 points of the limit each, queuing about four tasks.
- Vite reload errors in Mike's window while agents save side by side.
- The next loop starts with `TASKS.md` empty and `G-1012-0307` (UI design sweep) open: its first run will turn one sentence of his into tasks, with no acceptance criteria beyond "find inconsistencies … use playwright to confirm". Expect many small visual tasks, each needing a screenshot, and the question of what counts as an inconsistency decided by the Orchestrator.

### What a good next loop looks like, in figures

- Nothing filed in the loop reported wrong by Mike for a reason the note covered; of this loop's seven pending notes, none answered with a bug an evaluator had marked "done".
- Still no idle: no Orchestrator Bash call over 60 s except the suite, one `RUN ENDED` per log.
- Cost per task at or under 429 k weighted units (1.12 % of the limit) and per point at or under 153 k (0.40 %); give both, with points per task (this loop 2.8).
- At least 0.25 tasks and 0.6 points per minute.
- Opus at or under 64 % of the cost; checking under 42 %.
- "Fix needed" in at most a quarter of the evaluations, none for a failing UI test; every "fix needed" followed by an "accept" from the same evaluator before `done`; no source file edited by an Orchestrator.
- The whole UI suite green as the last thing the loop did.
- Every visual task's evaluator opened a screenshot that shows the change (this loop: four did not).
- A note of Mike's becomes a task within about five minutes while a run is working (this loop: 6–15); goal count in `RUN ENDED` equal to the file's.
- No task removed from `TASKS.md` except by `loop.py`; claimed and filed points equal.
- At most four Sonnet agents and one `big-task-agent` at once, one UI-running evaluator at a time, no file edited by two agents.
- Still true: no Haiku for task work, all Agent calls blocking, no `Monitor`, no `git` beyond a denial, every goal by `goal-add`, every `goal-taken` at the first call, Bookkeeper under 6 %, "before" equal to the previous "after", no repair on Mike's data he was not asked about.
