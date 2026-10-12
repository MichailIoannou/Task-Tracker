# Loop 12 — review

Written 2026-10-12 (about 02:45–03:10) by Claude (interactive session with Mike, started with `/loop-analysis`, model Opus 5.5). Loop 12 ran 2026-10-12 02:00:18 – 02:39:13 (EEST): the "Short" figures (1 h, stop at 85 % of the 5-hour limit), **agent** Bookkeeper. Mike ended it himself after 38 min 55 s (first Ctrl-C at 02:35:43, "wrapping up"). No loop was running when the data was read (`pgrep` checked). Mike's `tauri dev` was running during the loop.

Sources: `.claude/loop-state.json` (`{"loop": 12, "started": 1791759618, "hours": 1.0, "max_usage": 85.0, "runs": 4, "bookkeeper": "agent", "stopped": true}`), `.claude/usage.json` (read by the loop at 02:39:13: 41 %, `resets_at` 06:40), `Console-12.txt` (ends with "the loop ended"), `Token Usage/2026-10-12.md` lines 72–178, the four `logs/loop/1012-0200-run-*.log`, the nine `logs/loop/bookkeeper-agent-02*.log`, the four Orchestrator transcripts (`314e55c3…`, `d92bbe53…`, `4bafadb2…`, `9ad0862d…`) with their 23 sub-agent transcripts, the nine Bookkeeper transcripts, `COMPLETED-TASKS.md`, `GOALS.md`, `TASKS.md`, `LIVE-NOTES.md`, `PENDING-VERIFICATION.md`, `ANSWERS.md`, the app's logs `logs/2026-10-12.log` and `logs/errors.log`, the app's data folder, `scripts/loop_status.py` and `scripts/run-loop.py`. There was no `Notes.txt` in this folder.

**Nothing in the loop was changed between loop 11 and loop 12** (`scripts/*.py` last saved 00:51, `LOOP.md` and `quick.md` 00:58, all before loop 11; Mike declined every recommendation of `Loop-11.md`). So this review tests that file's "Not changed — expect these again" and its "good next loop" figures, not new changes.

Words used below: a *run* is one Orchestrator process; *points* are task sizes (small 1, medium 3, big 6); the *cap* is the 5-hour percentage from which no new run starts; a *pass* is one Bookkeeper process; *points of the limit* are percentage points of the 5-hour limit.

---

## Analysis

### Summary

Four runs, 18 tasks and 28 points in 39 minutes, the 5-hour limit from 7 % to 41 %. The first three runs were short and cheap (16 points for 12 points of the limit); the fourth took 21½ minutes and 22 points of the limit for 12 points of work. Mike was testing in the app throughout and wrote notes in six batches; five things he saw were fixed inside the loop, two of them corrections of work filed half an hour earlier.

| Part | Time | Runs | API calls | Tokens (all kinds) | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs (1–4) | 02:00:18–02:39:10 | 4 | 309 | 10.91 M | 7 % → 41 % |
| Empty runs | – | 0 | – | – | – |
| Waiting for work | 02:14:53–02:17:37 | – | – | – | – |
| Bookkeeper, 9 passes (Haiku, agent kind) | 02:00–02:33 | – | 42 | 0.55 M | inside the runs' figures |
| **Loop 12** | 38 min 55 s of 1 h | 4 | 351 | 11.45 M | +34 % (week 69 % → 72 %) |

- **Points: 28 by title size, 34 claimed** (4 + 8 + 4 + 18; run 4 claimed "9 tasks, 18 points" and filed 8 tasks, 12 points). 13 small tasks, 5 medium, no big. 1.56 points per task (loop 11: 3.57, loop 10: 1.31).
- **1.21 % of the 5-hour limit per point** (loop 11: 1.00 %, loop 10: 0.98 %, loop 7: 0.72 %). Runs 1–3: 0.75 % per point (12 for 16); run 4: 1.83 % (22 for 12). Per task 1.89 %.
- Tokens per point 409 k (loop 11: 234 k); cache write 33 k per point (22.7 k), output 7.5 k (4.9 k). 0.337 M tokens per point of the limit (loop 11: 0.234 M): this loop's tokens were more cache reads than loop 11's, so token totals of the two loops do not compare; the percentage does.
- **0.72 points per minute** of the loop's 38.9 minutes (loop 11: 1.20, loop 10: 0.70).
- **Idle: about 3 minutes of 38 min 55 s (8 %)**: 2 min 44 s waiting for Mike's answer after run 3, 4 s between runs, 3 s at the end. No waits inside runs beyond 20 s and 60 s for two resumed agents that were working.
- UI tests ran five times (50 s, 49 s, 50 s, 60 s, 58 s): 4½ minutes, 12 % of the wall clock.
- **Cap:** never near (highest start 19 %, end 41 %). The window resets at 06:40.
- **Mike's own sessions during the loop:** none made an API call (the loop 11 review session's last call was at 01:59:19; verified in its transcript). Before the loop that session took the fresh window from 0 % (01:42) to 7 %.
- "before" of every run equals the previous "after" (7 → 9 → 17 → 19 → 19 → 41).

### Per run

| Run | Time | Duration | Tasks filed | Points | 5-hour | Tokens | Orchestrator's share | Note |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 02:00–02:04 | 3 m 42 s | 4 | 4 | +2 % (7 → 9) | 0.98 M | 0.41 M (42 %) | only follow-ups of loop 11's evaluations; blocked the planned-editing task and asked the lock-gesture question; printed 5 lines of `LIVE-NOTES.md` and wrote to it; never re-read `GOALS.md` (ended "1 goal open", 7 in the file); UI tests ok |
| 2 | 02:04–02:11 | 7 m 09 s | 4 | 8 | +8 % (9 → 17) | 2.00 M | 0.84 M (42 %) | `goal-taken G-1012-0200` matched six goals, goal cut out of `GOALS.md` by hand; UI tests ok; long-term evaluation (2 tasks queued) |
| 3 | 02:11–02:14 | 3 m 30 s | 2 | 4 | +2 % (17 → 19) | 0.79 M | 0.23 M (29 %) | only follow-ups of run 2's evaluation; UI tests ok; then the loop waited 2 m 44 s |
| 4 | 02:17–02:39 | 21 m 32 s | 8 | 12 (18 claimed) | +22 % (19 → 41) | 7.14 M | 1.55 M (22 %) | one agent 2.46 M tokens for a medium task; an evaluator sent back for not reading the code; another found a real defect; UI test failure fixed without a task; long-term evaluation mid-run (3 tasks queued); re-read `GOALS.md` once and took six goals; wrap-up not followed as written; ended with 2 UI tests failing |
| **1–4** | | 35 m 53 s | **18** | **28** | **34 %** | 10.91 M | 3.03 M (28 %) | |

Orchestrator API calls: 12, 17, 7, 32. Tokens: 0.41 M, 0.84 M, 0.23 M, 1.55 M (context at the end: 40 k, 66 k, 37 k, 70 k).

Agents: 23 Agent calls (3, 7, 3, 10), **all with `run_in_background: false` and no `name`**. 7 `quick` (Haiku), 6 `task-agent` (Sonnet), 8 `task-evaluator`, 2 `longterm-evaluator`. Two `SendMessage` calls (run 4), both to resume an agent with a correction. No `quick` agent was reused for a second batch, none handed a batch back; the shortest ran 24 s with 5 tool calls and did its work.

Small tasks by model: **12 by Haiku, 1 by Sonnet** (the header-buttons correction, given to a `task-agent`). All 5 medium tasks by Sonnet.

Where the 28 points came from:

| Source | Points |
| --- | ---: |
| Mike's notes, first-time requests (popup stays closed 3, phantom drag 1, paging buttons at the top 1, recording-indicator layout 3, planned edge resize 3, segment lock 3) | 14 |
| Follow-ups of long-term evaluations (run 1: four small tasks queued by loop 11; run 3: small + medium queued by run 2) | 8 |
| Adjustments after seeing this loop's new layout in the app (progress bar width, remove −15/+15, popup second line, Done button) | 4 |
| Corrections of work filed earlier in this loop and reported wrong (header buttons, popup not hiding) | 2 |

Price-weighted shares (each API call's tokens at list price — input 1, 5-minute cache write 1.25, 1-hour cache write 2, cache read 0.1, output 5, Haiku a third of Sonnet — scaled to the loop's 34 points; a reconstruction, not a measurement):

| Who | Points of the limit |
| --- | ---: |
| Orchestrators (1.9, 3.7, 1.4, 5.2) | 12.2 (36 %) |
| `task-agent`s (6) | 10.7 — the planned-edge-resize agent alone 6.0, the segment-lock agent 2.4 |
| Evaluators: task (8) 3.2, long-term (2) 2.6 | 5.8 |
| `quick` agents (7) | 3.6 |
| Bookkeeper (9 passes) | 1.7 (5 %) |

By this weighting the Orchestrator is the largest single consumer, more than by token count (28 %): its context is written to the 1-hour cache at twice the input price and re-sent on every call.

### Finding 1 — run 4 cost 1.83 % of the limit per point; two agents and the Orchestrator account for it (verified in the token table, shares reconstructed)

- **What:** run 4 used 22 points of the limit for 12 points of work; runs 1–3 used 12 for 16.
- **Where it went:** the `task-agent` for "Planned time: edge resize" (medium, 3 points) ran 6 m 07 s, 30 API calls, 32 tool uses, 2.46 M tokens: about 6 points of the limit, twice what the task was worth in the loop's usual exchange rate. `task-agent.md` asks it to stop "after about 15 tool rounds if the task is not nearly finished"; it went on and finished (tests green, e2e written but not run). The Orchestrator of run 4 cost about 5.2 points (32 calls, 1.55 M tokens) because the run held ten agents and eight filed tasks in one context. The segment-lock agent (4 m 50 s including a one-minute fix, 0.91 M) and its evaluator (0.25 M) were ordinary.
- **Background:** both medium tasks are the halves of loop 11's big task "Planned time: editing" (6 points), split by the Orchestrator at 02:17:56. The sizes add up; the first half was simply the hard one. Loop 11's dearest agent was the same feature's backend (1.62 M for 6 points).
- **Recommendation:** none new. The timeline rules (`timelineRules.ts`, `timelineDrag.svelte.ts`) are where agents get expensive two loops running; the long-term evaluation of run 4 queued a simplification of exactly these files (medium, low priority). Worth doing before the next timeline feature.

### Finding 2 — two fixes came back within the loop, and four more notes adjusted work he had just seen (verified against his notes)

- "Show Days / Show Calendar at the top of the page" (small, `quick` agent, Haiku, filed 02:07): at 02:21 Mike wrote "Show statistics and show month summary was also moved to the top, that is wrong they need to be at the bottom like before". The agent had moved every paging button in `PagedTab.svelte`. Fixed in run 4 by a Sonnet `task-agent` (filed 02:38).
- "Force-closing a break / untracked popup must stay closed" (medium, Sonnet, filed 02:07) and run 3's cleanup of it (small, Haiku, filed 02:13): at 02:32 Mike answered the pending note with a bug (the popup no longer hides by itself while a task has time left; goal `G-1012-0232`), and at 02:33 wrote "ah this is what broke it I assume" under the note "Desktop popup dismiss and show". Run 4 found a cause in `TimerPopup.svelte` (an effect restarted every tick) and filed the fix at 02:38; nobody has seen it work.
- The recording-indicator layout (medium, Sonnet, 55 s, filed 02:09) drew three notes at 02:28 (progress bar width, remove −15/+15 from the main window, the popup's second line) and one reply at 02:29 (no "Done" button). These are his next wishes after seeing it, not reports of a mistake; the task had been told to "decide sensibly" where −15/+15 go.
- **Count:** 2 of 28 points were second attempts at something filed in this loop (loop 11: 1 of 25), 4 more were adjustments. All six were filed at 02:38, after the wrap-up signal, so none has been looked at.
- **Cause, unchanged since loop 6:** nobody looks at the app; visual tasks are accepted from reading the code. What worked this time: the turnaround. From his note to the fix on disk: 17 min (header), 10 min (the three layout notes), 6 min (popup bug).

### Finding 3 — `goal-taken` cannot single out a goal whose id is the start of other ids; `GOALS.md` cut by hand again (verified)

- The first Bookkeeper pass made six goals of one minute and this time put the letters where the head of `GOALS.md` asks: `### [2026-10-12 02:00] G-1012-0200`, `…0200a` … `…0200e`. Loop 11's `]a` headings did not recur.
- `loop.py goal-taken G-1012-0200` then answered "6 entries in GOALS.md match" (02:04:29 and again 02:07:43): the id without a letter is the beginning of the five with one. Run 2's Orchestrator removed the goal itself with a Python regex over the whole file ("Its task is filed, so I'll delete the goal entry by hand", 02:07:45). Nothing was lost.
- Run 4 met the same with `G-1012-0228` (three matches) and got round it by passing id and first word of the title (`goal-taken "G-1012-0228 Progress"`), which worked.
- **Also in run 1 (as in loop 11):** the Orchestrator printed lines 24–28 of `LIVE-NOTES.md` (two of Mike's notes, both cut off mid-sentence) and at 02:00:36 added its Agent Question by reading the whole file, replacing a string and writing it back, in the same command as a rewrite of `GOALS.md`. The Bookkeeper's first pass was editing both files at that moment (02:00:25–02:00:45; its `GOALS.md` edit is stamped 02:00:40). No write was lost; the window was four seconds. The question was stamped `[2026-10-12 02:02]` at 02:00:36.
- **Recommendation (as in `Loop-11.md`, now with a second cause):** `take_entry` in `loop.py` should match the id as a whole word; `loop.py ask "<question>"` so that no Orchestrator opens `LIVE-NOTES.md`.

### Finding 4 — the wrap-up was not followed as `LOOP.md` describes, and that turned out well (verified in run 4's transcript)

- Mike pressed Ctrl-C at 02:35:43. `LOOP.md` says: hand out nothing new, skip every evaluation and the UI tests, do not file unevaluated work, add one goal for the next run.
- The Orchestrator was inside two blocking Agent calls (the header `task-agent` had returned at 02:35:41, the `quick` agent with three popup tasks ran until 02:37:06). It then started a task evaluator without checking for `.claude/loop-wrapup` (02:37:10–02:38:00), filed six tasks, wrote two pending notes and ran the UI tests (58 s). The check was the second-to-last part of that same shell command; it printed `WRAP` at 02:39:02, after everything. It then wrote goal `G-1012-0240` and ended at 02:39:10.
- **Result:** 3 min 27 s from the signal to the end (the kill would have come at 02:45:43); six evaluated tasks filed instead of six left open in `TASKS.md`; about 1 m 50 s and half a point of the limit more than the rule intends. It checked for the file four times in the run (02:24:09, 02:25:09, 02:30:06, 02:39:02) but not before the one agent it started after the signal.
- **For Mike to decide:** whether the rule should be what happened ("finish and evaluate what is running, file it, skip only the UI tests and the long-term evaluation"). For small batches that is the better trade: unevaluated, unfiled work costs a whole evaluation pass at the start of the next loop.

### Finding 5 — what the loop left behind that the next one will not pick up by itself

- **Three tasks blocked on work that is done.** Run 1 gave three of loop 11's evaluation tasks (`Stretch::set_plan` helpers, the `_with` wrappers, the fake backend's planned commands: 7 points) the line `Status: blocked - waits for …`; run 4 reworded it to "waits for the two planned-editing tasks above (do after them)" and filed both of those tasks at 02:25 and 02:30. The three lines are still there. `loop.py idle` does not count blocked entries, so no run will start for them and an Orchestrator will not touch them.
- **Two UI tests fail** (`e2e/.output/results/.last-run.json`: 2 failed tests at 02:39). The Orchestrator's guess, from the test output: the fake backend has no handler for `auto_show_popup`, in the `popup.spec.ts` that the last `quick` agent added. Carried as goal `G-1012-0240`, which also asks for an evaluation of the last batch.
- **Mike's reply "a: ah this is what broke it I assume"** is still under "Desktop popup dismiss and show" in `PENDING-VERIFICATION.md`. The Bookkeeper could not classify it (pass 02:33) and said so in its log, which Mike does not read; nothing in the files tells him to say more. The bug it refers to was probably fixed four minutes later (Finding 2).
- **`G-1012-0200e`** ("In weekly", a note cut off mid-sentence, blocked) is gone from `GOALS.md` and no transcript of the loop removed it; `G-1012-0200d` now ends "…to pad the calendar" where the Bookkeeper had quoted "…to pad the". Inferred: Mike edited the file himself. `0200d` still says `Status: blocked - note is cut off mid-sentence`.
- **Six evaluation tasks are queued** (the three blocked ones, 7 points, and three from run 4's evaluation, 7 points).

### Finding 6 — an evaluator that accepted without opening the code, caught by the Orchestrator (verified)

- Run 4's evaluator for the edge-resize task reported after 28 s: "Verdict: cannot fully check (leaning accept) … I did not read the changed code." The Orchestrator answered with `SendMessage` ("Your review was incomplete: you didn't read the changed code …"), ended its turn with the line "The evaluator hasn't reported back yet, so I'm waiting for its message", and was woken 20 s later by a real review (accept, with file and line for each acceptance point).
- The next evaluator (segment lock, 62 s, 10 tool calls) found a defect by itself: the end handle of a fully planned, locked block did nothing. The fix went back to the agent that did the work, by `SendMessage`, and took one minute.
- A resumed agent runs in the background: the Orchestrator has nothing to block on, so it writes a line and ends its turn, and the agent's report wakes it. That is why `1012-0200-run-4.log` holds two lines before `RUN ENDED` (one `RUN ENDED`, so the process did not outlive its work). One `sleep 1; date` (2 s) is the only `sleep` in the loop.
- Run 1's evaluator took 2 tool calls and 29 s for four small tasks; its report shows it read the three new components. Every evaluator still writes that it could not compare with the old code "because git is denied".

### Smaller observations

- **Evaluation follow-ups were 8 of 28 points (29 %)** and runs 1 and 3 did nothing else (4 of the 34 points of the limit). The two long-term evaluations cost about 2.6 points and queued 5 tasks. The second ran in the middle of run 4 (02:31), not as its last step; six tasks were filed after it.
- **A UI-test failure fixed without a task:** at 02:31 run 4 gave a `quick` agent the failing `timeline-menu.spec.ts` (the menu had gained a "Lock" entry). One test file, 24 s; no entry in `TASKS.md`, no evaluation. `LOOP.md` says "a failure becomes a task".
- **Goal counts in `RUN ENDED`:** run 1 said 1 (the Bookkeeper had added six at 02:00:44 and the run never re-read the file); run 4 said 3, the status block of the same minute 2. Run 4 did re-read `GOALS.md`, once (02:32:43), and turned the six goals added since 02:21 into tasks: the first mid-run pick-up seen in these reviews.
- **The lock gesture:** asked 02:00:36, answered by Mike 02:17 ("no double-click; find a different solution"), recorded in `ANSWERS.md` and the goal reopened by the Bookkeeper within 16 s, the loop woke 24 s later and run 4 built "Lock / Unlock" in the right-click menu. The 2 m 44 s wait was this.
- **Bookkeeper:** 9 passes, 0.55 M tokens, **4.8 % of the loop** (5 % by price). Each pass 5–20 s. Three changed nothing (98 k tokens): 02:01 (woken by the Orchestrator's own Agent Question), 02:29:14 (left a reply unclassified that the pass 24 s later made a goal of) and 02:33 (the reply in Finding 5). No `sed -i`; pending notes were removed only when they had become goals.
- **Image paste:** `Console-12.txt` 02:00:19 `image img.png -> Images/img-1012-015028.png, 1 file(s) updated`, one second into the loop. The file's time is 01:50:28: Mike pasted it ten minutes before the loop started and it lay in `Project Overview/` until a loop was running. It is in `Images/` and linked from `COMPLETED-TASKS.md` line 47.
- **Mike's running app** restarted five times (02:05:22, 02:08:24, 02:12:12, 02:12:47, 02:18:42). **No repair or migration line** in `logs/2026-10-12.log`, no `data.pre-merge-*` copy. `logs/errors.log`: six `popup: Command auto_show_popup not found` at 02:05:14 (the frontend was saved before the backend that has the command was rebuilt), and twelve errors from `weekly/+page.svelte:140` and `calendar/+page.svelte:237` at 02:18:20–32 (not traced).
- **The status block's 5-hour figure,** replayed as in `Loop-11.md` (poll times assumed from the code): it showed 7 % until run 1 ended at 02:04 (true about 9), then stayed within about 2 points for the rest of the loop. The flat start was shorter and smaller than loop 11's because run 1 was cheap.
- **Pending notes:** nine written with `loop.py verify`, all titles of 4–6 words; none refused.
- **Briefings with line numbers:** 3 of 23 ("~440", "~234", "line 619", "line 303"), copied from evaluation tasks whose text names lines. `LOOP.md` forbids line numbers only for `PROJECT.md` sections; these were source lines.
- **`task-agent`s edit with `sed -i` and Python string replacement** (five `sed -i`, one of them by line number on `tauri.conf.json`); the `Edit` tool was used only by Haiku agents. It worked.
- **`loop.py eval-due`** lists about 45 `e2e/screenshots/*.png` and `e2e/.output/results/.last-run.json` among the changed files (6.4 k characters into the Orchestrator's context at 02:31).
- **By list price** the 7 points before the loop (the Opus review session, 01:42–02:00) cost three times as much per point as the loop's 34. Either Opus counts for more against the limit than its list price suggests, or the window did not start at 0. Not pursued.
- **No `git` command and no denial** in any of the 36 transcripts. No `Monitor`, no `until` / `while pgrep`. No `Read` of `PROJECT.md` without a range. No agent opened `Loop Overview/`. No Orchestrator called `next-run`; run numbers 1–4 without a gap.

---

## What Changed

`Loop-11.md` changed nothing, so there are no "Expected" lines to test. Its "Not changed — expect these again", tested on loop 12 (the only loop since):

- **A run started close under the cap, the loop ending above it:** *did not recur*, as that file expected for a loop starting near 0–10 %. Started at 7 %, ended at 41 %.
- **The status block flat for the first five minutes, then a jump:** *recurred, small*: flat for 3 m 47 s, 2 points behind, then within about 2 points (replayed, not recorded).
- **A first run that meets the queued evaluation tasks, the planned-editing task beside Mike's correction `G-1012-0111`, and his new notes; "watch whether the Orchestrator rewrites it before starting it":** *held, better than feared*. Run 1 blocked the editing task, the goal and three dependent tasks, asked the question and did the four independent small tasks. Run 4 rewrote the task as two after his answer. Nothing was built against his correction. The side effect is Finding 5: the three dependent tasks are still blocked.
- **Several goals in one minute getting `]a` headings, `goal-taken` failing, a hand edit:** *recurred in another form*. The headings were right; the id without a letter matched all six (Finding 3). One hand edit of `GOALS.md`, one of `LIVE-NOTES.md`.
- **Small visual fixes done by Haiku and reported again:** *recurred* once (the paging buttons, Finding 2). The correction went to a Sonnet `task-agent`, which is what Mike asked for in loop 11, though no file tells the Orchestrator to.
- **The app restarting on his data during every Rust task; a new repair running there first:** restarts *recurred* (five); *no repair* was written in this loop.
- **Cost near 1 % per point:** *did not hold*: 1.21 % by filed points (1.00 % by claimed ones, which is a coincidence of run 4's overstated line). Runs 1–3 0.75 %, run 4 1.83 %.
- **Evaluators accepting big tasks after a short look and saying so:** no big task. One evaluator did exactly this on a medium task and was sent back (Finding 6).

Against "what a good next loop looks like" in `Loop-11.md`:

| Mark | Result |
| --- | --- |
| Never more than 2 points above the cap | yes: ended at 41 % of 85 % |
| Cost per point ≤ 1.00 %, claimed = filed | no: 1.21 %; 34 claimed, 28 filed |
| No "0 entries match", no direct write to `GOALS.md` / `LIVE-NOTES.md`, no read of `LIVE-NOTES.md` by an Orchestrator | no: "6 entries match" and a regex cut of `GOALS.md` (run 2); `LIVE-NOTES.md` printed and rewritten (run 1), grepped (run 4) |
| Every agent that edited a source file covered by a filed task and an evaluation | yes for `src/`; one test file fixed without a task |
| Goal count in `RUN ENDED` = the status block's | no: run 1 (1 against 7), run 4 (3 against 2) |
| No repair line Mike was not asked about | yes: none |
| Nothing filed in the loop reported wrong inside it | no: two (header buttons, popup hiding) |
| No `git`, all Agent calls blocking, one `RUN ENDED` per log | yes (23 of 23 blocking) |
| No `sleep` / `Monitor` | one `sleep 1` |
| Bookkeeper ≤ 6 %, no idle pass, no `sed -i` | 4.8 %, no `sed -i`; three passes changed nothing |
| No `[now]` or future time in `COMPLETED-TASKS.md` | yes there; an Agent Question stamped 1½ min ahead and goal `G-1012-0240` stamped 02:40 at 02:39 |
| "before" = previous "after" | yes |
| No Orchestrator above 0.8 M tokens | no: run 2 0.84 M (17 calls), run 4 1.55 M (32 calls) |
| A pasted image: console line within about 10 s, file in `Images/` | yes once a loop ran; the image had waited ten minutes for one |

Predictions of `Loop-10.md` that loop 11 could not test:

- **Change 2, an image stays while a Markdown file names it:** *held* (one image: moved, link rewritten, still there, quoted into the task and then into `COMPLETED-TASKS.md`).
- **Change 5, second part ("it works" acted on):** still *not exercised*; Mike's replies in `PENDING-VERIFICATION.md` were all bug reports or unclear.

Not predicted by anyone:

- A run of 21 minutes at 1.83 % per point (Finding 1).
- The wrap-up rule not being followed, harmlessly (Finding 4): the first loop Mike ended with Ctrl-C since the rule exists.
- Tasks left blocked on work that has been done (Finding 5).
- The Orchestrator catching a hollow evaluation and resuming the evaluator, and what a resumed agent does to the run log (Finding 6).
- The Orchestrator reading `GOALS.md` again mid-run and taking six new goals (run 4), after two loops in which no run did.

---

## User Concerns

Mike started this session with `/loop-analysis`; there was no `Notes.txt`. After reading the review he wrote (about 02:55):

1. **Why he stopped the loop:** "I stopped the loop early for 1 reason, I see we are failing to fix and are actually returning back again and again to the same issues." This is Finding 2 as he lived it; the review had counted 2 of 28 points as returned fixes, which understates it, because the two timeline tasks of run 4 (6 points) were also wrong and he had not yet written that down (point 3).
2. **Models:** "I upgraded the plan and now we have way more budget (from pro to max x5). I am thinking we need to stop using haiku for solving tasks, minimum sonnet and medium effort (except bookeeper can stay haiku), long term evaluations might benefit from opus medium, big tasks might also be done by opus or would that be overkill?" The first part was done in this session (change 1 below). On Opus he was answered that the checking, more than the implementer, lets these through, with three proposals (stronger task evaluation that looks at screenshots, long-term evaluation on Opus, Opus for big and timeline tasks). His reply: **"do all 3, let's try this and we can refine usage later if we overplayed the budget increase"** (changes 3–5 below).
3. **Unfinished and broken work, in his words:** "the new placements of the record button pulsing next to the task that is currently tracked has not been added, the timeline has been broken (I mentioned locking the segment makes it not resizable and allows to edit tracked time) locking allows resizing, unlocked can no longer resize, unplanned time is not visible at all (I believe the task is supposedly finished), the timeline has to extend further from the current time (to show the planned time) it is not." Written into `GOALS.md` as four bug goals (change 2). What it means for this review: the recording-indicator task (run 2, Sonnet, 55 s, accepted by an evaluator in 42 s) left out a part of his note, and both timeline tasks of run 4 were accepted (one evaluator had to be sent back to read the code, Finding 6) while the feature does not do what he asked. Of the 14 points of first-time requests, 9 are reported wrong or incomplete. All four reports are about work done by Sonnet `task-agent`s (in this loop or, for the planned-time rendering, in loop 11), and the timeline tasks were worded by the Orchestrator, so a stronger implementer alone would not have prevented them.
4. **"Can you fix up the markdowns, the blocked tasks, etc to set up for loop 12?"** (the next loop, 13). Done, change 2.

The plan change matters for every comparison from here on: the same work will move the 5-hour percentage about a fifth as far (Max 5x against Pro), so "% of the limit per point" in loop 13 cannot be set against loops 6–12. Compare tokens per point (loop 12: 409 k) and price-weighted cost instead, and take loop 13 as the new baseline.

Open from `Loop-11.md`, with what loop 12 adds:

1. **"in loop 11 I noticed the 5h use was way off"** — still his to say what he compared the block with. In loop 12 the replayed figure was never more than about 2 points from the rebuilt one, and the cap was not approached, so neither of loop 11's two explanations had a chance to show.
2. **"did something happen to pasting images"** — loop 12 has a paste that worked, and it suggests what he saw: the image pasted at 01:50 stayed as `img.png` in `Project Overview/` with its link unchanged until the loop started at 02:00, because only a running loop's watcher moves images. Between loops a paste looks as if nothing happened to it. Not confirmed by him.

From his notes during the loop, because they are about how the loop works rather than the app: none.

Standing preferences that showed: **a fix that comes back is worse than a slow or dear one** (he ended a loop over it and bought budget to spend on it); he tests in the app while the loop runs and writes as he goes (six batches in 39 minutes), so the minutes from a note to a fix matter more to him than points per run; he ended the loop with 21 minutes and more than half the limit left, once his notes were worked off.

---

## Changes

Five changes were made in this session, all at Mike's word. `Loop-Analysis.md` was also given the new things to look for (a goal id that is the start of other ids, tasks left blocked on finished work, the wrap-up, evaluators that report without opening the code, the extra lines a resumed agent leaves in a run log).

### 1. No Haiku for task work: the `quick` agent is Sonnet, medium

- **Files:** `.claude/agents/quick.md` (`model: haiku` → `model: sonnet`), `LOOP.md` (the `quick` line now says "Sonnet, medium"; a line "No Haiku for task work … never pass `model` on an Agent call"). The Bookkeeper and the one-word usage reading stay Haiku. The Orchestrator is unchanged (Sonnet, medium).
- **Expected:** no small task filed in a loop is reported wrong inside it for a reason the task text already covered (loop 12: the paging buttons; loop 11: the icon colours). Small tasks cost about three times as much each as on Haiku: loop 12's seven `quick` agents were about 3.6 of 34 points of the limit, so on the old plan roughly 7 more points per loop of this shape.
- **To check:** every agent row in the token tables except the Bookkeeper's is `claude-sonnet-…` or higher; count the small tasks reported wrong inside the loop (0 expected) and the share of the `quick` rows in price-weighted cost (expected near 25–30 % of a loop, from 11 %).
- **Known side effect:** `quick` and `task-agent` now differ only in their briefing and in "at most one `task-agent` at a time". The Orchestrator may still give "still wrong" reports to a `task-agent`; that is harmless now.
- **Not addressed by this change:** all four things Mike reported broken after the loop were Sonnet work.

### 2. The files set up for loop 13 (no loop logic changed)

- **`TASKS.md`:** the three stale `Status: blocked` lines removed (Finding 5). The four evaluation tasks that touch the timeline say "do after the timeline bugs G-1012-0257 / 0258 / 0259 are fixed"; the `PROJECT.md` wording task says to describe locking as it is after that fix. Six tasks, all low priority, 14 points.
- **`GOALS.md`:** `G-1012-0200d` set to `Status: open` (the note is complete now). Four bug goals added in Mike's words, with one line of context each: `G-1012-0256` (pulsing icon next to the tracked task missing), `G-1012-0257` (locking and resizing the wrong way round), `G-1012-0258` (unplanned time not visible), `G-1012-0259` (timeline does not extend past now). They have ids of different minutes on purpose (Finding 3). `G-1012-0240` (two failing UI tests) unchanged. Seven goals, all open.
- **`PENDING-VERIFICATION.md`:** the notes "Planned edge resize and planned drop" and "Lock segment via right-click" removed (they are goals now), and his unclassifiable reply under "Desktop popup dismiss and show" removed, the note kept. Seven notes left.
- **Expected:** the first run of loop 13 turns the five app goals and the UI-test goal into tasks and starts with the timeline bugs; no run starts on a low-priority timeline refactor while a timeline bug is open. `loop.py idle` says `GO` (checked).
- **To check:** the order of the first tasks handed out; `goal-taken` succeeding first time for all seven goals; whether `G-1012-0258` is asked about ("unplanned time" may mean time that is planned but not yet tracked; the goal quotes him unchanged).

Recommended, for Mike to decide (in the order of what they would save):

1. *(Evaluation and Opus: done, changes 3–5.)*
2. **`goal-taken` matches the whole id** (`loop.py take_entry`), and **`loop.py ask`** for Agent Questions (Finding 3; second loop in a row with a hand edit). *Expected if done:* no "N entries match" for an exact id, no write to `GOALS.md` or `LIVE-NOTES.md` from an Orchestrator's shell.
3. **A blocked task names what it waits for, and filing that work unblocks it** — either `loop.py done` clears `Status: blocked - waits for <title>` lines, or `LOOP.md` tells the Orchestrator to re-read its own blocks before `RUN ENDED` (Finding 5).
4. **The wrap-up rule rewritten to what works** (Finding 4): evaluate and file what the running agents finish, skip the UI tests and the long-term evaluation; the Orchestrator checks for the file before every Agent call.
5. **Runs end at 12 points or after the second medium task of the timeline kind**, so that no Orchestrator carries ten agents (run 4: 1.55 M tokens). Simpler: do the queued `timelineDrag.svelte.ts` simplification first.
6. Carried from `Loop-11.md`, still open: repairs of saved data asked about before they are built; "still wrong" goes to a `task-agent` (the Orchestrator did this once unprompted); one evaluation finding, one task; re-read `GOALS.md` before `RUN ENDED`; a visual fix is not closed on a code-reading verdict alone; the cap leaves room for a run and waits for the reset; commit before a loop.

### 3. Task evaluation: against Mike's note, with the view's UI spec and its screenshots

- **Files:** `.claude/agents/task-evaluator.md` (effort low → medium; rewritten), new `.claude/agents/deep-evaluator.md` (Opus, medium, the same text), `LOOP.md` ("Evaluators"), `scripts/test.py` (`test.py ui <spec files>` runs only those specs; tried on `e2e/desktop/timeline-menu.spec.ts`: ok in 10 s).
- **What is new:** the evaluator gets Mike's quoted note and answers it point by point (*done / not done / done differently / cannot tell*, with file and line); the note wins over the Orchestrator's task text. A verdict without having read the code is "not a verdict". For a change to what a view shows or how it reacts, the Orchestrator names the spec files, starts the evaluator alone (no other agent at work), and the evaluator runs those specs and opens the screenshots in `e2e/screenshots/`. A new verdict "incomplete"; one point "not done" means the task is not filed. `deep-evaluator` replaces `task-evaluator` after every big task and every task that touches the timeline.
- **Expected:** a part of a note left out (loop 12: the pulsing icon next to the tracked task) or built the wrong way round (lock and resize) is named by the evaluator before the task is filed. Evaluations take 1–3 minutes instead of 30–60 s, and work no longer runs in parallel with a UI evaluation.
- **To check:** every evaluator report has a "note, point by point" part and no report says the code was not read; for each visual task the evaluator's transcript holds a `test.py ui <spec>` call and a `Read` of a `.png`; no other agent's transcript overlaps such an evaluator in time; count the verdicts "fix needed" / "incomplete" (loop 12: 1 of 8 evaluations found anything); count what Mike reports wrong afterwards and whether the evaluator had marked that point "done".
- **Known side effects and limits:** the screenshots come from the tests' fake backend and from the moments the specs take them, so a behaviour no spec exercises is still unseen (the evaluator is told to report the missing test as a finding). A UI evaluation started while a `quick` agent is still saving under `src/` fails with "Execution context was destroyed"; watch for it. `e2e/.output` is shared: two UI runs at once break each other.

### 4. Long-term evaluation on Opus

- **Files:** `.claude/agents/longterm-evaluator.md` (`model: sonnet` → `model: opus`), `LOOP.md`.
- **Expected:** fewer, better-founded follow-up tasks: one finding per task, sized correctly (loop 11: two "small" tasks that needed 3 and 4 files). Cost per evaluation about 1.7 times Sonnet's by list price (loop 12: 0.11 M and 0.35 M tokens).
- **To check:** the follow-up tasks it queues per evaluation and their points (loop 12: 2 and 3 tasks, 4 and 7 points), how many are handed back or re-split, and the evaluations' share of price-weighted cost (loop 12: 2.6 of 34 points).

### 5. Opus for big tasks and for everything on the timeline

- **Files:** new `.claude/agents/big-task-agent.md` (Opus, medium; the body of `task-agent.md`), `task-agent.md` (description: medium tasks only), `LOOP.md` ("at most one `task-agent` or `big-task-agent` at a time").
- **Expected:** the timeline bugs `G-1012-0257` / `0258` / `0259` fixed in one attempt each and not reported again; no timeline agent above 30 API calls. Per task, Opus costs about 1.7 times Sonnet at the same token count.
- **To check:** which agent type did each timeline and big task (none by `quick` or `task-agent`); tokens and calls of each `big-task-agent` against loop 12's edge-resize agent (2.46 M, 30 calls) and loop 11's backend agent (1.62 M, 25 calls); whether it stops at about 15 tool rounds as its file asks; Mike's reports on the timeline after the loop.
- **Known side effect:** the Orchestrator has to judge "touches the timeline"; a small timeline task given to `quick` is the mistake to look for.

**Budget, for all five:** nobody knows yet what a loop costs on Max 5x. By list price a loop shaped like loop 12 would cost roughly twice as much with these changes (small tasks 3× on Sonnet, timeline work and long-term evaluations 1.7× on Opus, task evaluations 2–4× longer). Mike: "we can refine usage later if we overplayed the budget increase". Loop 13 is the baseline.

### Not changed — expect these again in the next loop

- The Orchestrator is still Sonnet and still words the tasks: a note misread at that step (loop 12: which of locking and resizing does what) reaches the agent wrong; only the evaluator's point-by-point check stands against it now.
- Behaviour no UI spec exercises stays unseen.
- The 5-hour percentage moving about a fifth as far per point as before (new plan), so the cap of 85 % is far away and a loop ends on its time.
- `goal-taken` answering "N entries match" whenever several goals share a minute, followed by a hand edit of `GOALS.md` or a title-word workaround.
- An Orchestrator printing or rewriting `LIVE-NOTES.md` to ask a question, possibly while the Bookkeeper is in it.
- `RUN ENDED` lines that overstate points and miscount goals.
- Visual work reported wrong within half an hour, at one or two points per loop, and three or four adjustment notes after every layout change he sees.
- Any timeline task costing twice its points; an Orchestrator above 0.8 M tokens in any run of more than six agents.
- Evaluation follow-ups at a quarter to a third of the points.
- A wrap-up that still evaluates, files and runs the UI tests.
- Images pasted between loops waiting for the next loop to start.
- The status block a few points behind for the first minutes; the cap problem of loop 11 once a loop starts above about 60 %.

### What a good next loop looks like, in figures

- Nothing filed in the loop reported wrong or incomplete by Mike, inside it or in the review after it; the four bug goals of this session filed and not reported again.
- No Haiku row in a token table except the Bookkeeper's; every timeline and big task done by `big-task-agent` and checked by `deep-evaluator`; every visual task's evaluator ran a spec and opened a screenshot.
- Tokens per point will rise above loop 12's 409 k (longer evaluations, UI runs); what matters is that the price-weighted cost per point stays under about twice loop 12's. Claimed and filed points equal in every `RUN ENDED` line. (The 5-hour percentage per point starts a new series on the new plan.)
- No agent above 1.5 M tokens for a medium task; no Orchestrator above 0.8 M tokens or 20 calls.
- No "entries in GOALS.md match" refusal for an id that exists, and no write to `GOALS.md` or `LIVE-NOTES.md` from an Orchestrator's Python, `sed` or `cat`; no read of `LIVE-NOTES.md` by one.
- No task left `Status: blocked` on a task that is in `COMPLETED-TASKS.md`.
- The UI tests green at the end of the last run; the two failures of loop 12 fixed in the first.
- Evaluation follow-ups under 29 % of the points.
- If Mike ends the loop with Ctrl-C: the end within 4 minutes of the signal, and the review says what ran after it.
- Still true: no `git`, no `Monitor`, no wait longer than a resumed agent's work, all Agent calls blocking, one `RUN ENDED` per log; Bookkeeper at or under 6 % with no `sed -i`; "before" equal to the previous "after"; no repair line in the app's log that Mike was not asked about; a note becomes a goal within 20 s of its console line.
