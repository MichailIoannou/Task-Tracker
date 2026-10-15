# Loop 22 — review (with loop 21)

Written 2026-10-15 (about 00:08–00:40 EEST) by Claude (interactive session with Mike, started with `/loop-analysis`, model Opus 5.5). **Loop 22** ran 2026-10-14 21:05:10 – 2026-10-15 00:05:19 (EEST) on the Windows machine. Preset: 3 h, stop at **50 %** of the 5-hour limit, **agent** Bookkeeper, and Mike's notes for the Orchestrator empty (`LOOP-NOTES.md` was cleared at 09:35, so the loop-20 rule "never block" no longer applied). It ended on its time budget ("STOP - time budget reached after 5 run(s) - 3:00 of 3 h"). The last run ended at 23:20; **the loop then waited 45 minutes with nothing to do**. **Loop 21** (2026-10-14 09:35, 2 h preset, cap 85 %) has no review of its own and is covered here: Windows restarted the machine at 10:07:23, 32 minutes in. No loop was running when the data was read (`ps -ef | grep run-loop`: only the grep's own shell).

Sources: `.claude/loop-state.json` (`{"loop": 22, "started": 1792001110, "hours": 3.0, "max_usage": 50.0, "runs": 5, "bookkeeper": "agent"}`), `.claude/usage.json` (read at 00:05:19 "by loop", 24 %, matching the last run's "after"), `Console-21.txt` (frozen at 09:35:18, "the loop had not ended") and `Console-22.txt` ("the loop ended"), `Token Usage/2026-10-14.md` lines 144–257 (loop 22; loop 21 has no table), the five `logs/loop/1014-2105-run-*.log`, the empty `1014-0935-run-1.log`, `bookkeeper-agent-093518.log` and `-210516.log`, the Orchestrator transcripts of loop 21 (`c781c1b5…`, 5 sub-agents) and loop 22 (`fb4c8c93…`, `11c647b9…`, `62f214ea…`, `a4dea098…`, `2c6d1a44…`, 24 sub-agents, each `SubagentHandback` read), both Bookkeeper transcripts (`c1f42aea…`, `243bb06c…`), Mike's sessions of the day (`b9879a3a…` at 16:14, investigating the restart; `37edc34e…` at 16:25, a Weekly-tab fix of his own; `cd52f2d4…` and `dae5e894…` at 23:35–23:37, only `/context` and `/model`), `COMPLETED-TASKS.md`, `Archive/Completed/2026-10-14.md`, `TASKS.md`, `GOALS.md`, `LIVE-NOTES.md`, `ANSWERS.md`, `PENDING-VERIFICATION.md`, `LOOP.md`, the agent files, file modification times. There was no `Notes.txt`. Only read-only commands were run for this review.

Words are those of `Loop-20.md`: a *run* is one Orchestrator process; *points* are task sizes (small 1, medium 3, big 6); the *cap* is the 5-hour percentage from which no new run starts; a *pass* is one Bookkeeper process; *points of the limit* are percentage points of the 5-hour limit; *weighted cost* is tokens at list price (input 1, cache write 2 for the Orchestrator's rows and 1.25 for every other row, cache read 0.1, output 5; Opus × 5/3, Haiku × 1/3). A *follow-up* is a task with `Goal: evaluation`. The *whole suite* is `test.py ui` without spec names. The *UI Kit* is the second project `../Task-Tracker-UI-Kit`, re-added in full by the loop-20 review as goal `G-1014-0839`.

---

## Analysis

### Loop 21 (no review of its own)

| | |
| --- | --- |
| Time | 09:35:12 – 10:07:23 (32 min), 1 run, ended by a Windows restart (found by Mike's session `b9879a3a…` at 16:15: "Windows restarted at 10:07:23") |
| Work | Run 1 wrote all six UI Kit tasks A–F with the **whole 34-line note in A and B**, `goal-taken` accepted it at the first call. Filed **UI Kit A** (big) and **UI Kit B** (big): **2 tasks, 12 points**. Both `big-task-agent` + `deep-evaluator`; A came back "incomplete" (13 elements not copied), B "fix needed" (a colour-scope bug); both fixed and accepted by the same evaluator. |
| Cost | No token table (`token-usage.py` runs when a run ends) and no `RUN ENDED`. Summed from the transcripts: **at least 3,113 k weighted units** (output counts in transcripts are low, so a floor), 2,738 k of it Opus. About 8 points of the limit at ~400 k per point; not measured. |
| Lost | The long-term evaluation started at 10:07:10 (64 k) died with the machine. `eval-due` still said "DUE - 25 points since 03:46" at the next loop's start, and loop 22's run 1 ran it again. The four remaining UI Kit tasks and the two low-priority goals waited 11 hours. |
| Bookkeeper | One pass at 09:35 (17 k): Mike's two answers "fix" became goals `G-1014-0935` and `-0935a`, both quoted with their `>` lines. |

### Loop 22 summary

Five runs back to back from 21:05 to 23:20 (2 h 15 min), then 45 minutes of waiting. **12 tasks and 41 points filed for 24 points of the 5-hour limit.** The UI Kit's last four parts (15 points), Mike's drag bug (6) and his two "fix" answers (9) were all filed; two long-term evaluations queued six follow-ups, five filed (11 points) and one left blocked. The whole UI suite passed at the end of every run that changed this app (runs 2–5). Every run log ends with one `RUN ENDED`. **No file under `scripts/` was modified** (first loop since 18 where that holds).

What matters, in order of weight:

1. **A documentation task was filed on an "incomplete" verdict, because the evaluator is not allowed to read `PROJECT.md`** (Finding 1). The next run's evaluator broke that rule, read it, and found another doc task's merge had garbled a line and dropped a bullet.
2. **Both long-term evaluations were due only because of UI Kit points** (Finding 2): 36 % of the loop's cost went on evaluations and their follow-ups.
3. **A task was left blocked "Mike should confirm" with no question to Mike** (Finding 3), and the loop then waited 45 minutes with it and 48 pending notes.
4. **9 of the 41 points were Mike's "fix" answers to two lines that described work already done** (Finding 4): the 6-point big one was "Could not reproduce … no code change", only cases added.
5. **The UI Kit's second pass extended the first, quoted whole, and was seen in a browser in five of six parts** (Finding 5); save, export and import were still never clicked in one.
6. Cheaper than loop 20 per point (235 k against 333 k) and per task (804 k against 1,089 k); Opus 71.5 % (80 %).

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–5) | 21:05:10–23:20:08 | 5 | 578 | 30.71 M | 0 % → 24 % |
| Empty runs | – | 0 | – | – | – |
| Waiting for work | 23:20:15–00:05:19 (45.1 min) | – | – | – | – |
| Bookkeeper, 1 pass (Haiku, agent kind) | 21:05:16 | – | 4 | 0.04 M | inside run 1's figure |
| **Loop 22** | 3 h 00 min of 3 h | 5 | 582 | 30.75 M | **+24 % measured** (week 19 % → 21 %) |

- **Points: 41 by title size, 41 claimed** (6 + 15 + 10 + 7 + 3). 2 small, 7 medium, 3 big. **3.4 points per task** (loop 20: 3.3).
- **0.59 % of the 5-hour limit per point, 2.0 % per task** (loop 20: 0.84 % and 2.73 %; loop 19: 0.64 % and 1.42 %).
- **Weighted cost: 9,652 k units; 235 k per point, 804 k per task** (loop 20: 333 k and 1,089 k; loop 19: 201 k and 445 k).
- **One point of the limit held about 402 k weighted units** (loop 20: 398 k, loop 19: 313 k). Per run 296 k–477 k.
- **Tokens per point 750 k** (loop 20: 1.06 M).
- **Speed while working: 0.30 points and 0.089 tasks per minute** over 135.0 working minutes (loop 20: 0.29 and 0.087). Over the whole 180 minutes: 0.23 points per minute.
- **Idle: 45.1 minutes, 25 % of the loop**, all after run 5 (Finding 3). Gaps between runs were 7–11 s.
- **Cap:** never near (highest start 22 % under 50 %). "before" of every run equals the previous "after" (0 → 5 → 11 → 18 → 22 → 24). The window had reset before the loop (0 % at 21:05); `resets_at` is 02:00, outside the loop.
- **Mike's other use of the plan in the loop's hours:** two sessions at 23:35–23:37 that only ran `/context` and `/model` (no work). His Weekly-tab fix (`37edc34e…`, 16:25–16:36) was between the loops.

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Weighted | Orchestrator's share of tokens | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 21:05–21:32 | 27 m 09 s | 2 | 6 | +5 % (0 → 5) | 6.72 M | 1,915 k | 0.77 M (11 %) | UI Kit C, D (Sonnet, both seen in Edge); the long-term evaluation loop 21 lost (1,144 k, 3 follow-ups); read `GOALS.md` 5 s before Mike's drag note arrived |
| 2 | 21:32–22:06 | 33 m 27 s | 3 | 15 | +6 % (5 → 11) | 9.57 M | 2,859 k | 0.87 M (9 %) | Mike's drag bug (big) and his two "fix" answers, one `big-task-agent` resumed twice (2,156 k); one big task evaluated by `task-evaluator`; whole suite |
| 3 | 22:06–22:39 | 33 m 13 s | 3 | 10 | +7 % (11 → 18) | 8.47 M | 2,909 k | 1.57 M (19 %) | UI Kit E ("fix needed", then accept) and F; doc drift **filed on "incomplete"**; two bare `test.py ui`; second long-term evaluation (597 k, 2 follow-ups) |
| 4 | 22:39–23:09 | 29 m 41 s | 3 | 7 | +4 % (18 → 22) | 4.18 M | 1,371 k | 0.83 M (20 %) | only follow-ups; two "fix needed" (a garbled `PROJECT.md` line, the e2e fake); whole suite |
| 5 | 23:09–23:20 | 10 m 50 s | 1 | 3 | +2 % (22 → 24) | 1.78 M | 591 k | 0.25 M (14 %) | one follow-up; the blocked task left; whole suite |
| **1–5** | | 134 m 20 s | **12** | **41** | **+24 %** | 30.71 M | 9,645 k | 4.29 M (14 %) | |

No run passed the "about 30 minutes" of `LOOP.md` by more than 3½ minutes (loop 20: 14 and 11).

Agents: **24 Agent calls (5, 4, 7, 6, 2), all with `run_in_background: false`, no `model`.** 6 `task-agent`, 2 `quick`, 6 `task-evaluator` (all Sonnet); 2 `big-task-agent`, 6 `deep-evaluator`, 2 `longterm-evaluator` (all Opus). **10 of 24 ran on Opus** (loop 20: 17 of 31). 10 `SendMessage` (1, 2, 3, 4, 0); after each the Orchestrator wrote one line and ended its turn. No `Monitor`, no `sleep`, no shell wait, no `next-run`, no `quick` hand-back. The Orchestrators' only Bash calls over 60 s were the four whole-suite runs (162–169 s).

Where the 41 points came from:

| Source | Tasks | Points | Weighted (build + evaluation) |
| --- | ---: | ---: | ---: |
| UI Kit, parts C–F (re-added note `G-1014-0839`) | 4 | 15 | 2,315 k |
| Mike's drag note of 21:05 (`G-1014-2105`) | 1 | 6 | 2,636 k for the three timeline tasks together (one agent did all three) |
| Mike's two "fix" answers of 09:35 (`G-1014-0935`, `-0935a`) | 2 | 9 | (in the line above) |
| Follow-ups of the two long-term evaluations | 5 | 11 | 1,828 k, plus 1,741 k for the two evaluations |
| Orchestrators, Bookkeeper | | | 1,132 k |

Weighted cost by who (scaled to the measured 24 points of the limit):

| Who | Model | Calls | Weighted | Points of the limit | Share | Loop 20 share |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `big-task-agent` | Opus | 2 | 3,269 k | 8.1 | 33.9 % | 39.1 % |
| `deep-evaluator` | Opus | 6 | 1,893 k | 4.7 | 19.6 % | 24.8 % |
| `longterm-evaluator` | Opus | 2 | 1,741 k | 4.3 | 18.0 % | 16.2 % |
| Orchestrators | Sonnet | 5 | 1,125 k | 2.8 | 11.7 % | 8.9 % |
| `task-agent` | Sonnet | 6 | 970 k | 2.4 | 10.1 % | 7.5 % |
| `task-evaluator` | Sonnet | 6 | 405 k | 1.0 | 4.2 % | 1.3 % |
| `quick` | Sonnet | 2 | 242 k | 0.6 | 2.5 % | 2.1 % |
| Bookkeeper (1 pass) | Haiku | 1 | 7 k | 0.0 | 0.1 % | 0.2 % |

**Opus 71.5 %** (loop 20: 80 %, loop 19: 66 %). Checking (three kinds of evaluator) 42 %, building 47 %, managing 12 %.

Dearest agents: "Timeline drag fix" (2,156 k, three tasks in one agent), the first long-term evaluation (1,144 k), "UI Kit E" (1,113 k), the second long-term evaluation (597 k), "Evaluate UI Kit E" (553 k).

### Finding 1 — a documentation task filed on "incomplete", because its evaluator may not read `PROJECT.md` (verified in run 3's and run 4's transcripts and `.claude/agents/`)

- **The rule.** `task-evaluator.md` and `deep-evaluator.md`: "Open nothing in `Project Overview/` and write nothing there." `LOOP.md` sends "documentation tasks" to `task-evaluator`. So a follow-up that edits only `PROJECT.md` cannot be checked by the rules.
- **Run 3** ("Evaluation: PROJECT.md and doc drift", small, `quick`): the evaluator ran 3 tool calls in 1 m 33 s and answered **"Verdict: incomplete. I could not check the PROJECT.md edits … My instructions bar me from opening anything in `Project Overview/`"**. The Orchestrator then asked the `quick` agent for "a checklist report by grep of PROJECT.md" and **filed on the agent's own checklist** at 22:16:17, outcome "PROJECT.md lines quoted by the agent (evaluator may not read Project Overview)". `LOOP.md`: "Verdict 'incomplete' … the task is not filed"; "Nothing is filed without an 'accept'."
- **Run 4** ("PROJECT.md timeline section says what the code no longer does", small, `quick`): this evaluator **read `PROJECT.md` lines 164–185 despite the same rule**, and found the `quick` agent's merge (item 8 of the task) had left "…see Rules shared between Rust and TypeScript.rops `day`, `focusTaskIds`): see Task Detail Page." and dropped the Focus-mode bullet. Fixed and accepted in 40 s. So the check is worth having, and the evaluator that followed the rule could not have made it.
- Nobody re-checked run 3's `PROJECT.md` edits. Whether they did similar damage was not checked in this review either.
- Cost: small (doc tasks 352 k of the loop); the risk is `PROJECT.md`, which every agent reads.

### Finding 2 — both long-term evaluations were due only because of UI Kit points (verified from `eval-due` output in the transcripts and `COMPLETED-TASKS.md`)

- **Run 1, 21:05:** `DUE - 25 points since 2026-10-14 03:46`: 13 points of loop 20's runs 5–6 plus **12 of UI Kit A and B** (the evaluation loop 21 had started at 10:07 and lost). Run 1 ran it after C and D (3 m 32 s, 1,144 k): 3 follow-ups, 7 points.
- **Run 3, 22:32:** `DUE - 25 points since 21:32`: run 2's 15 + run 3's 10, of which **9 were UI Kit E and F**. Repository points: 16, under 18. It ran (2 m 04 s, 597 k): 2 follow-ups, 4 points. (Run 3's "1 Agent Question for Mike" in its `RUN ENDED` came from UI Kit E, not from this evaluation.)
- With only this repository's points counted (`Loop-20.md` recommendation 5, not done), the first evaluation would have moved to the end of run 2 (13 + 15 = 28) and **the second would not have been due** (1 + 7 + 3 = 11 by the loop's end). About 600 k for the evaluation and 675 k for its two follow-ups, **about 13 % of the loop**, would not have been spent here.
- **The whole cycle:** evaluations 1,741 k + follow-ups 1,828 k = **3,569 k, 37 % of the loop, about 9 points of the limit**, for 11 filed points (27 %). Loop 20: 45 % and 41 %.
- **Scripts:** the first evaluation's item 5 was "`scripts/loop.py`: `load_state()` and a tolerant `load_usage()` (also used by run-loop.py)". The run-4 `task-agent` skipped it ("loop.py (no such helpers)"). So `scripts/` stayed untouched by luck, not by a rule.

### Finding 3 — a task blocked for Mike with no question to him, then 45 minutes of waiting (verified in `TASKS.md`, `LIVE-NOTES.md` and run 2's transcript)

- Run 2's `big-task-agent` reported a real bug beside its task: a running block does not merge with its task's earlier saved stretch when a later planned stretch exists (`blocks.rs` merges with the *last* stretch only). The Orchestrator wrote it to `TASKS.md` at 22:03:04 as a medium follow-up with **`Status: blocked - touches timer-stop on real data; Mike should confirm he wants it (add a note to LIVE-NOTES or say so)`**.
- **No line in `LIVE-NOTES.md`** asks him (Agent Questions holds only the UI Kit import question). `LOOP.md` asks for exactly that: "Something Mike has to decide whether to build at all (… an evaluator's idea beyond the task) goes … as one line under `## Future Enhancements and Suggestions`". Mike reads `LIVE-NOTES.md`, not `TASKS.md`; as it stands he learns of the bug only from this review.
- Run 5 ended at 23:20 with that task as the only entry; the Scheduler waited 45 minutes ("nothing to do; waiting for goals or tasks"). `PENDING-VERIFICATION.md` held **48 notes** (44 → 48). Mike was at the machine at 23:35–23:37 (two sessions, `/context` and `/model`), so a question in his inbox could have been answered inside the loop.
- `Loop-20.md` predicted the waiting ("the loop waiting once the queue is empty, with 44 pending notes untouched"); this loop had no standing wish to use up, so the cause here is only that nothing feeds an empty queue.

### Finding 4 — 9 points for two answers about work already done (verified in `COMPLETED-TASKS.md`, `ANSWERS.md` and the sub-agents' reports)

- `Loop-20.md` reported that loop 20's run 6 had already aligned both "to decide" lines of 13 Oct 17:22 ("a fully planned block may move into the future"), and asked Mike "Was that the bug you meant to decide?". The lines stayed in `LIVE-NOTES.md`; Mike answered both "**fix**" before 09:35, and the Bookkeeper made them goals.
- **"Planned block in the future cannot be moved later" (big, 6 points):** the resumed `big-task-agent` worked 3 minutes; outcome "**Could not reproduce; fixed by the move_over rewrite. 6 shared cases added**"; the pending note says "Cases show it works; **no code change**". The same pattern as loop 19's Finding 6 (a note answered "it already is", filed at full size with tests only). It was also a **big task checked by `task-evaluator`** (Sonnet, 1 m 30 s, 7 tool calls); `LOOP.md` wants `deep-evaluator` "after every big task". The size was set before the agent looked.
- **"Preview differs from backend" (medium, 3 points):** "Rules already matched"; the drag preview did change (it now redraws the earlier block's planned width). A real, smaller change; evaluated by `deep-evaluator`.
- How the answer could be read: Mike's "fix" may mean "make sure it is fixed", which the cases now do. Whether 6 points was the right size is the question, not whether the work was useless.

### Finding 5 — the UI Kit's second pass (the loop-20 review's Change 2; verified in the transcripts and `Archive/Completed/2026-10-14.md`)

- **Quoted whole:** all 34 `>` lines in UI Kit A and B; C–F say "see the first task 'UI Kit A' for Mike's full note (the briefing … carries all of it)". `goal-taken` passed at the first call.
- **Extended, not redone:** A audited the kit and copied 18 missing elements and the font weights (93 elements, `KIT.md`); C changed one file; F changed none ("already met every point of the note").
- **Seen in a browser:** A no (left to F, said so); **B** yes (agent 9 screenshots, evaluator 10, and the evaluator checked the colour fix itself in Edge); **C** yes (2 + 5); **D** yes (3 + 5); **E** agent 1 screenshot, **evaluator none** (it ran tests and `cargo check`); **F** yes (agent all five tabs, evaluator two). F's evaluator: "save, export, import and the safe switch were not exercised in a browser". Loop 20's pending note "UI Kit import and export in browser" still stands.
- **One Agent Question** (22:30): import writes to `kits/<name>/` and never replaces `kit/`; Mike's note says "in its place". Correctly asked rather than assumed.
- **Cost of the second pass:** 30 points (A–F), about 5.0 M weighted units (A, B ≥ 2.7 M from transcripts, C–F 2,315 k). Both passes together: 54 points, about 10.5 M units, against the 35–50 hours Mike's session estimated in loop 20.
- C, D and F (medium) went to Sonnet `task-agent` + `task-evaluator`, as `LOOP.md` allows for a task outside the timeline. They were among the cheapest of the loop (138 k, 384 k, 127 k).

### Smaller observations

- **Verdicts:** 12 evaluator calls for 12 tasks. "Fix needed" 3 (UI Kit E, the run-4 `PROJECT.md` merge, the e2e fake), "incomplete" 1 (doc drift, filed anyway: Finding 1), "accept" with a fix asked 1 (UI Kit D's TrackingDot strip), "accept" 7. Every "fix needed" got its "accept" from the same evaluator. 4 of 12 (33 %; loop 20: 29 %).
- **The ten-minute ceiling** was not reached, but twice came within 2 minutes: run 1 waited 8 m 18 s (21:20:10–21:28:28) and run 3 8 m 26 s (22:16:19–22:24:45) after a last turn with only a resumed agent at work.
- **Bare `test.py ui`:** 4 calls (loop 20: 9): run 3's Orchestrator twice (22:32:59, 22:33:34, about a minute; it then read the memory note and used Edge), and run 2's drag evaluator twice. No "cannot check" for this reason.
- **Refusals:** 3 `git` denials in sub-agents (`git diff --stat`, `git status --short`, twice in one evaluator), 1 in loop 21's Orchestrator (`git log` in the kit folder). No classifier refusal. Nothing done instead that mattered.
- **A note's wait:** Mike's drag note became a goal at 21:05:27, 5 s after run 1 read `GOALS.md` (21:05:22). Taken at 21:33:04 (27.6 min), filed at 21:48:45 (43 min). The two "fix" goals waited from 09:35 to 21:33 because loop 21 died.
- **Parallel agents:** at most two at once (run 3: UI Kit E `big-task-agent` with the `quick` doc agent, then their two evaluators; run 4: `quick` + `task-agent`). Never two `big-task-agent`s. The UI evaluations of this repo (runs 2, 4, 5) ran with no other agent at work.
- **Agent types:** right everywhere except the big task checked by `task-evaluator` (Finding 4). Behaviour-unchanged refactorings of `timelineDrag.svelte.ts` / `Timeline.svelte` went to Sonnet `task-agent`s and `deep-evaluator`s, as `LOOP.md` says.
- **Skipped items not re-queued:** the run-4 tidy-up skipped four of seven items (Nord special case, `loop.py`, `Timeline.svelte` tidy-ups, `tracking.rs` clock reads) and was filed at full medium size; run 5's duplicates task skipped three. The run log says so.
- **`[now]` stamps:** the follow-ups written with `cat >>` after `eval-done` kept `[now]` until the next run's start (21:32:31, 22:39:29), as in loop 20. Harmless.
- **`LIVE-NOTES.md`:** run 3's Orchestrator appended the Agent Question with `Edit` (allowed: "anyone may append an Agent Question"). Still left from loop 20: the 03:00 "Assumed:" line inside the instructions block, and "Remove the now unused swap code" under Suggestions, which describes work done in loop 20 (the 21:05 Bookkeeper pass left it: "Claude's own suggestions with no reply from Mike").
- **Pending notes:** 4 new, all with `loop.py verify`, titles of six to seven words. 44 → 48.
- **Bookkeeper:** one pass (15 s, 7 k units). It combined Mike's two Bugs notes into one goal with both `>` lines.
- **No dev server left running** (nothing listening on 1430 at 00:10).
- **Model labels:** the console now prints "sonnet 5.5/medium", "haiku 5.5/low"; the token tables show `claude-sonnet-5-5` / `claude-opus-5-5` as in loop 20. Nothing changed but the label.

---

## What Changed

`Loop-20.md` made two changes (and edited `Loop-Analysis.md`); `LOOP.md` and `scripts/loop.py` were modified at 08:39, after its analysis and before loop 21. Nothing else under `scripts/`, `.claude/agents/` or `LOOP.md` changed since. `LOOP-NOTES.md` was cleared at 09:35:03 (Mike, before loop 21).

**1. Notes are quoted whole, and `goal-taken` checks it.**
- *Expected:* every goal's `>` lines found word for word in its first task; no "(The note above is condensed …)".
- *Observed:* four goals in the two loops (`G-1014-0839`, `-0935`, `-0935a`, `-2105`). Each first task holds all the goal's `>` lines (34, 2, 2, 2), compared with the Bookkeeper's `goal-add` text (`c1f42aea…`, `243bb06c…`) and the re-added goal. No "goal … kept" refusal in any transcript; every `goal-taken` passed at the first call. No condensed note. Run 2 passed Mike's lines "word for word" in its `SendMessage` briefings too.
- *Verdict:* **held.** The side effect foreseen (a heredoc failing on quotes) did not occur; loop 21's run 1 copied the 34 lines with a Python snippet.

**2. The UI Kit note re-added in full.**
- *Expected:* tasks with all 34 lines in the first; they extend the kit rather than start again; each part's evaluator opens the showcase in a browser.
- *Observed:* Finding 5. Lines whole in A and B; extended (audit, 18 elements added, F changed nothing); browser seen in B, C, D, F, not by A (deferred) or E's evaluator. 30 points, about 5.0 M units against the first pass's 24 points and 5,559 k.
- *Verdict:* **held, partly on the last point**: save, export and import were not clicked in a browser by anyone.

`Loop-20.md`'s list "Not changed — expect these again":

- **A standing wish turned into one task, then waiting with pending notes untouched:** *partly recurred.* There was no standing wish; the loop still waited 45 min (25 %) with 48 pending notes (Finding 3).
- **Loop scripts edited by follow-ups:** *did not recur*, by the agent's choice: a follow-up named `scripts/loop.py`, and the `task-agent` skipped it (Finding 2).
- **A long-term evaluation of 3–4 points of the limit every 18 points, follow-ups near half the cost, runs only of them:** *recurred, smaller*: 2.8 and 1.5 points of the limit; 37 % of the cost; runs 4 and 5 only follow-ups.
- **Follow-ups carrying out suggestions that wait for Mike:** *did not recur.* The one new decision went to `Status: blocked` instead, but without a question (Finding 3).
- **A bare `test.py ui` failing first, several times per loop:** *recurred*, 4 calls.
- **A run ending without `RUN ENDED` after a fix of more than ten minutes:** *did not recur*; two waits of 8.3 and 8.4 minutes.
- **`PROJECT.md` edited by two agents of one batch:** *did not recur.* **Orchestrators above 0.8 M tokens with several send-backs:** *recurred*: runs 2 (0.87 M), 3 (1.57 M), 4 (0.83 M).

Against "what a good next loop looks like" in `Loop-20.md`:

| Mark | Result |
| --- | --- |
| Work for the whole budget while `PENDING-VERIFICATION.md` has notes; waiting under a quarter | no: 25 % waiting with 48 notes (just over) |
| Every goal's quote found whole in its first task | yes, 4 of 4 |
| Every visual task seen before `done` | partly: UI Kit E's evaluator saw nothing; the drag fix's evaluator opened two screenshots, its agent none |
| No suggestion or "to decide" line built without Mike's `a:` | yes (both built lines had "a: fix") |
| No file under `scripts/` modified during the loop's hours | yes |
| Every run log ends with one `RUN ENDED` | loop 22 yes, 5 of 5; loop 21 no (machine restart) |
| Per task ≤ 445 k (1.42 %), per point ≤ 201 k (0.64 %) | per task no (804 k, 2.0 %); per point no by units (235 k) but yes by the limit (0.59 %) |
| Opus ≤ 66 %; long-term evaluations < 15 %; follow-ups < a third of the points | no (71.5 %); no (18 %); yes (27 %) |
| "Fix needed" in at most a quarter, each followed by "accept" from the same evaluator | no: 4 of 12 counting "incomplete"; and one filed on "incomplete" |
| Still true: claimed = filed, no task removed except by `loop.py`, all Agent calls blocking, no `Monitor` / `sleep`, no `git` beyond a denial, goals by `goal-add`, `goal-taken` at the first call, Bookkeeper < 6 %, "before" = previous "after" | all yes |

Not predicted by anyone:

- A machine restart ending a loop (21) with no token table, no `RUN ENDED` and a long-term evaluation half-started, which the next loop then ran in full.
- An evaluator rule (`Project Overview/` off limits) that makes documentation follow-ups unverifiable, and an Orchestrator that filed one anyway.
- A follow-up blocked for Mike with no line in his inbox.
- Mike answering "fix" to lines the previous review had said were already done, worth 9 points.

---

## User Concerns

Mike started this session with `/loop-analysis` and had said nothing more when this file was written. There was no `Notes.txt`.

What he said or did between the reviews that bears on the loop:

1. **"Last loop was forcefully shutdown can you check LOOP.md and investigate from there what happened?"** (16:14, session `b9879a3a…`). Answered there: a Windows restart at 10:07:23; nothing in the loop was changed. Its cost here: loop 21's figures are missing from the token tables, and one long-term evaluation was paid twice (64 k lost; the full one ran in loop 22).
2. **His two "a: fix" answers** (before 09:35) on the 13 Oct "to decide" lines: done as tasks (Finding 4), one of them proving the behaviour already right.
3. **The UI Kit**: the second pass is filed; one question waits for him (import "in its place"), and save / export / import still wait for a hand check.
4. He cleared `LOOP-NOTES.md` before loop 21, so loop 22 was allowed to block: it did once, without telling him (Finding 3).

Open from earlier files: "should we bump the Orchestrator model as well or not needed?" (`Loop-13.md`). This loop's Orchestrator mistakes: filing on "incomplete" (Finding 1), a block with no question (Finding 3), a big task sized before the agent looked and checked by the wrong evaluator (Finding 4). The Orchestrators cost 11.7 % of the loop.

Standing preferences that showed: he expects his answers to be acted on in his words; he investigates an odd loop end himself the same day.

---

## Changes

Nothing in the loop was changed in this session.

Changed outside the loop:

- `Loop-Analysis.md`: three things to look for added (a loop ended by the machine and its missing figures; documentation tasks whose evaluator may not open `PROJECT.md`; a task blocked for Mike with no line in `LIVE-NOTES.md`).

Recommended, for Mike to decide (the first four are new):

1. **Let an evaluator read the `PROJECT.md` lines a task changed** (as `longterm-evaluator` may read the sections it is given): one sentence in `task-evaluator.md` / `deep-evaluator.md` and in `LOOP.md`'s evaluator line. *Expected if done:* no "cannot read Project Overview" verdict; no doc task filed on the agent's own checklist.
2. **A blocked task always has a line for Mike:** `LOOP.md` "Blocked:" to say "and one line under Agent Questions or Suggestions in `LIVE-NOTES.md` saying what to decide"; or `loop.py idle` / `RUN ENDED` printing the blocked entries so the console shows them. *Expected:* every `Status: blocked` has a matching line in `LIVE-NOTES.md`.
3. **Size after looking:** a task whose agent finds the behaviour already right and adds only tests is filed as small (or the Orchestrator re-titles it before `done`). *Expected:* no big or medium task with "no code change" in its outcome.
4. **Windows restarts:** set active hours / pause updates for the loop's hours; and let `run-loop.py` (or `token-usage.py`) write the token table of a run that has a transcript but no table at the next start. *Expected:* no loop without figures.
5. Carried from `Loop-20.md`, still open: **count only this repository's points in `eval-due`** (it would have saved about 13 % of this loop); keep the standing wish standing / feed an empty queue from `PENDING-VERIFICATION.md`; a visual task in a project without UI specs is seen before it is filed; follow-ups never decide what Mike was asked to decide. And from `Loop-19.md`: lift the ten-minute ceiling (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`, two near misses this loop); make `test.py ui` choose Edge by itself; keep `scripts/` out of the loop's hands; `PROJECT.md` to one agent of a batch.

For Mike to try or answer now:

- **The blocked task** in `TASKS.md`: "Running block does not merge with its task's saved stretch when a later planned stretch exists" — do you want it fixed (touches the timer-stop path)? Delete its `Status:` line, or write a note.
- **UI Kit import "in its place"** (Agent Question 22:30): keep `kits/<name>/` with `kit/` never replaced, or replace `kit/`?
- **UI Kit save / export / import** in the browser: nobody has clicked them (`bun run dev` in `../Task-Tracker-UI-Kit`, port 1430).
- **Drag** (your 21:05 note): planned blocks over and past the running block, and a task card held at the strip's edge (pending notes of 21:48).
- `LIVE-NOTES.md`: the swap-code suggestion is done and can be deleted; the 03:00 "Assumed:" line sits inside the instructions block.

### Not changed — expect these again in the next loop

- Waiting once the queue is empty, with pending notes untouched (45 min here).
- A long-term evaluation brought on by UI Kit points; evaluations and follow-ups about a third of the cost.
- A documentation follow-up its evaluator refuses to read.
- A task blocked for Mike with no line in his inbox.
- A task sized before the agent looked, filed at full size for tests only.
- A bare `test.py ui` failing first, a few times per loop.
- A resumed agent taking 8–10 minutes while the Orchestrator has nothing else running (the ten-minute ceiling).
- Orchestrators above 0.8 M tokens in runs with several send-backs.

### What a good next loop looks like, in figures

- Every run log ends with one `RUN ENDED`; every run has a token table.
- Nothing filed on "incomplete" or "cannot check"; every doc task's evaluator has read the lines changed.
- Every `Status: blocked` in `TASKS.md` / `GOALS.md` has a line in `LIVE-NOTES.md`.
- No task with "no code change" in its outcome filed above small.
- Waiting under a quarter while `PENDING-VERIFICATION.md` has notes.
- Every goal's quote whole in its first task (held twice now).
- No file under `scripts/` modified during the loop's hours.
- On this machine: per point at or under 235 k units (0.59 % of the limit) and per task at or under 804 k (2.0 %), at about 3.4 points per task; loop 22's figures are the ones not to exceed. Opus at or under 72 %, long-term evaluations under 15 %, follow-ups under a third of the points.
- "Fix needed" in at most a quarter, each followed by "accept" from the same evaluator.
- Still true: claimed and filed points equal, no task removed except by `loop.py`, all Agent calls blocking, no `Monitor` / `sleep`, no `git` beyond a denial, every goal by `goal-add`, `goal-taken` at the first call, Bookkeeper under 6 %, "before" equal to the previous "after".
