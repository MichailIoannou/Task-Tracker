# How to write a loop analysis

You are asked to review the most recent development loop of this project and write `Loop-<n>.md` in this folder. Mike uses these files to see whether changes made to the loop had the effect they were meant to have. You are in an interactive session with him, usually started with `/loop-analysis [loop number]` (`.claude/skills/loop-analysis/SKILL.md`, which only points here); the loop's own agents cannot read this folder.

The review has two jobs, in this order of importance:

1. **Check the previous review's predictions.** The newest `Loop-<m>.md` here ends with a "Changes" section in which every change has an "Expected" (and often a "To check") line. Find out, from the data, what actually happened for each one.
2. **Analyse the new loop on its own terms**: where the usage and the time went, what was wasted, what went wrong.

Do not change the loop (scripts, `LOOP.md`, agent files) as part of the analysis. Recommend; Mike decides. If he then asks for changes in the same session, record them under "Changes".

## Before you start

- Read `../SCHEDULER.md` and `../LOOP.md` (short) to know the moving parts: the Scheduler is the script `scripts/run-loop.py`; it starts one Orchestrator (`claude -p`, Sonnet) per run and a Haiku Bookkeeper when lines are added to the inbox (two kinds, chosen per loop: `agent` edits the files itself, `script` only classifies and `scripts/bookkeeper.py` edits); the Orchestrator starts `quick` (small tasks), `task-agent` (medium), `big-task-agent` (big and everything on the timeline) and the evaluators `task-evaluator`, `deep-evaluator` (big and timeline) and `longterm-evaluator` (`.claude/agents/`). Since 2026-10-12 (after loop 12, plan changed from Pro to Max 5x) only the Bookkeeper is Haiku, the `big` / `deep` / long-term agents are Opus, and from loop 14 on up to four Sonnet agents (`quick`, `task-agent`, `task-evaluator`) may work at once on different files the long-term evaluation is due every 18 points (6 before), only changes to the timeline's behaviour or looks (and big tasks) go to the Opus `big-task-agent` while tests, `e2e/`, documentation and behaviour-unchanged refactoring go to Sonnet agents, and new goals are appended with `loop.py goal-add`, and the 5-hour percentage of loops 13 on is not comparable with loops 6–12: compare tokens and price-weighted cost per point across that line (loop 13 measured the ratio: one point of the limit on Max 5x held 4.9 times the price-weighted tokens of one on Pro; `Loop-13.md` gives the weights).
- Read the newest `Loop-<m>.md` in this folder completely. Its "Analysis" holds the baseline figures, its "Changes" the predictions, and "Not changed" the problems expected to recur.
- Which loop to review: the last `## Loop <n>` section of the newest file in `../Token Usage/`; `.claude/loop-state.json` has its number, start time (epoch), hours, usage cap and run count. If Mike names a loop, take that one. A loop can cross midnight and so span two token-usage files.
- Check that no loop is running before you conclude anything from the files: `pgrep -af run-loop.py` (the command matches its own shell; look for a `python3` line).

## Where the data is

| What | Where | Notes |
| --- | --- | --- |
| Tokens per run and per agent | `Project Overview/Token Usage/<day>.md` | One table per run; do not read the file whole (loop 6's was 1,250 lines). Each run ends with a machine line: `<!-- tot <loop> run-<n> <api calls> <input> <cache write> <cache read> <output> <1 if agents ran> <5h before> <5h after> <7d before> <7d after> -->`, and the Bookkeeper with `<!-- tot <loop> bookkeeper … -->`. The loop total is under `### Loop <n> total`. |
| What each run said it did | `logs/loop/<MMDD-HHMM>-run-<n>.log` | The Orchestrator's last message, `RUN ENDED: <tasks>, <points>, <goals open>`. The stamp is the loop's start. `bookkeeper-<agent or script>-<HHMMSS>.log` likewise (the name says which Bookkeeper the loop used, as does `"bookkeeper"` in `.claude/loop-state.json`; before loop 10 the name is `bookkeeper-<HHMMSS>.log`). A script pass's log holds Haiku's JSON reply and then the script's one-line report. |
| The Scheduler's console | `Console-<n>.txt` in this folder, from loop 11 on | Written by `run-loop.py` itself (`Board.save` in `scripts/loop_status.py`), so Mike no longer pastes it. First every log line with its time (START / STOP / stalled / waiting, Bookkeeper passes, image moves); a loop that crosses midnight shows it only by the times starting again. Then the status block as it stood at the time in its heading: time left and elapsed, the estimated 5-hour and 7-day % with their caps, the agents, and the counts of tasks (total / done / blocked), goals, inbox and fixes pending verification. The heading says "the loop ended" when it is the final one; otherwise the script was killed and the block is from the last log line. Up to loop 10 none of this was saved: ask Mike to paste it if you need it; most of it can be rebuilt from the run tables and logs. |
| What really happened inside a run | `~/.claude/projects/-home-mike-Programming-Web-Task-Tracker/<session>.jsonl` | The session id is in the run's table (`Session …`). Sub-agents: `<session>/subagents/agent-*.jsonl`. Timestamps are UTC; Mike's clock is UTC+3 (EEST) or UTC+2 (EET). |
| Work done | `Project Overview/COMPLETED-TASKS.md` (and `Archive/Completed/`), `GOALS.md`, `TASKS.md` | Tasks carry a size: small 1, medium 3, big 6 points. |
| What came back to Mike | `LIVE-NOTES.md` (Agent Questions, Future Enhancements and Suggestions), `ANSWERS.md`, `PENDING-VERIFICATION.md` | |
| Pasted images | `Project Overview/Images/` | `scripts/images.py`, run by the inbox watcher: linked images are moved here under unique names and their links rewritten; unlinked ones are deleted after 10 minutes. The console lines (`image … -> Images/…`, `deleted …`) are in `Console-<n>.txt`. |
| Scheduler logic | `scripts/run-loop.py`, `scripts/loop.py` (`idle`, `next_run`, `over`), `scripts/bookkeeper.py` (what wakes the Bookkeeper; the script Bookkeeper), `scripts/loop_status.py` | Read these when a behaviour of the loop itself needs explaining. |

Useful one-liners (run from the repository root):

```
grep -n -E '<!-- tot <n> |loop-total <n>|\*\*Loop <n>' "Project Overview/Token Usage/<day>.md"
for f in logs/loop/<stamp>-run-*.log; do echo "== $f"; cat "$f"; echo; done
```

For a run that looks odd (long for few points, expensive for a small task), print a timeline of its transcript: for every line of the `.jsonl`, the timestamp, each `tool_use` (name, command or file) and the length of each `tool_result`. Gaps between a call and its result are the idle time; `usage` on assistant lines shows how the context grew. This is how the stalled waits and the whole-file `PROJECT.md` read of loop 6 were found — the token table alone shows neither.

## What to work out

**Figures (keep them comparable with the previous file's tables):**
- Points: count them from the size in each filed task's title in `COMPLETED-TASKS.md`; the `RUN ENDED` lines overstate them (loop 7: 75 claimed, 68 filed). Loop 6's figures are the claimed ones, so give both.
- Per run: time, duration, tasks filed, points, 5-hour % added, tokens, the Orchestrator's share, anything odd.
- For the loop: runs, working vs. empty runs, 5-hour % and how it ended (time budget, usage cap, stopped, stalled / waiting), Bookkeeper passes and tokens.
- Ratios: % of the 5-hour limit per point, points per minute of wall clock, share of idle minutes.
- Compare by the **5-hour percentage**, not by token totals: totals are mostly cache reads, which are cheap. Mike watches the percentage. It moves in whole points, so a single run's "+0 %" or "+1 %" means little; use spans of several runs.

**Things that went wrong before and are worth looking for every time:**
- Runs that filed nothing, and whether another run followed one (it must not).
- Long gaps inside a run: improvised shell waits (`sleep`, `until`, `while pgrep`) that ran to the 10-minute Bash timeout, and processes that stayed alive after `RUN ENDED`.
- Agent calls without `run_in_background: false`: in loop 7 every such call was launched in the background and led to a wait; every call with it returned the report directly. Count both kinds per run.
- `Monitor` watchers started by an Orchestrator (`while pgrep -f "<agent id>"` matches its own shell and runs to its 10-minute expiry), and repeated `RUN ENDED` lines in a run log, which mean the process outlived its work.
- Fixes Mike reported again in the same loop (compare the goals' quoted notes with earlier filed tasks), and how many points were second attempts.
- Notes in `PENDING-VERIFICATION.md` not written with `loop.py verify` (a title of a few words, then `Changed:` / `Try:` lines), or with a long title.
- Agents that are expensive for what they did; a `Read` of `PROJECT.md` without `offset` / `limit`; briefings that name line numbers.
- A loop with notes in the inbox (or replies in `PENDING-VERIFICATION.md`) and no `logs/loop/bookkeeper-*.log` from its hours, or no "Bookkeeper (all passes)" row in its total: the watcher in `run-loop.py` is a background thread, and when it dies the board still shows "Bookkeeper idle" (loops 8 and 9: a missing `import re`; loop 9 waited its whole hour with 0 runs). A working watcher always makes one pass about 60 s into a loop.
- Bookkeeper passes with nothing to do, or many within a few minutes; suggestions or questions it handled wrongly.
- Goals closed without Mike learning of a decision he has to make.
- Missing run numbers (an Orchestrator calling `loop.py next-run`), killed runs, runs over the limit, UI-test failures carried from run to run.
- Git commands that change the working tree (`git stash`, `checkout`, `restore`, `reset`, `clean`) in any agent's transcript: loop 10's run 8 stashed and restored all uncommitted work (114 files) while the app and another agent were using it. The trace on disk is dozens of source files sharing one modification time, and `.git/AUTO_MERGE` with the same time. From loop 11 on every `git` command is denied to the loop's processes (`OFF_LIMITS` in `run-loop.py`): count the denials ("has been denied") and look at what the agent did next.
- `quick` agents that ran under 15 seconds with two tool calls: a hand-back of the whole batch ("more than 2 files"), after which Sonnet `task-agent`s do the small tasks (loop 10: runs 2, 3 and 8, 12 of 27 small tasks). Count the small tasks done by each model.
- Images named in `TASKS.md` / `COMPLETED-TASKS.md` that are missing from `Images/`: a quote reworded to a bare file name is no link, and `images.py` deletes the image after 10 minutes (loop 10).
- `.claude/usage.json` against the last run's "after" figure: the status line of an open interactive session rewrites the file with that session's last-known limits and the current time (after loop 10 it said 31 % where the loop had measured 53 %). Check that each run's "before" equals the previous run's "after".
- Runs made only of long-term-evaluation follow-ups, and their share of the 5-hour percentage (loop 10: 3 of 8 runs, 12 of 41 points of the limit).
- The cap and the reset: the 5-hour figure at which each run **started** against the cap (`next-run` only checks between runs; loop 11 started run 2 at 76 % under a cap of 85 % and ended at 90 %), and whether the window's reset (`resets_at` in `.claude/usage.json`) fell inside the loop's remaining time when it stopped on the cap (loop 11: 18 minutes later, 39 minutes unused).
- The status block's 5-hour estimate: the console does not record it. Rebuild the true curve from the transcripts' `usage` (tokens weighted by price, scaled to the loop's measured rise) and replay `estimate` of `loop_status.py` on the reading times; in loop 11 it stood still for the first five minutes (7 points behind).
- "0 entries in GOALS.md match" after `loop.py goal-taken` (loop 11: the Bookkeeper wrote `### [date time]a G-…a`, a letter after the bracket), and what the Orchestrator did next: any direct write to `GOALS.md` or `LIVE-NOTES.md` (Python, `sed`, `cat >`) or read of `LIVE-NOTES.md`.
- `goal-taken` answering "N entries in GOALS.md match" for an id that exists: an id without a letter is the start of the lettered ones of the same minute (loop 12: `G-1012-0200` matched six; one hand cut of `GOALS.md`, one workaround with a word of the title).
- Tasks left `Status: blocked - waits for <another task>` after that task was filed (loop 12: three, 7 points): `loop.py idle` does not count them, so no run starts for them. Compare the blocked lines in `TASKS.md` with `COMPLETED-TASKS.md`.
- A loop Mike ended with Ctrl-C ("Exit signal given" in the console): the time from the signal to the end, and what the Orchestrator started after it. `LOOP.md` says to skip evaluations and the UI tests and not to file; loop 12's run 4 evaluated, filed six tasks and ran the UI tests, and saw the file only afterwards.
- Evaluators that report without opening the changed code ("I did not read the changed code", or two tool calls for a medium task), and whether the Orchestrator sent them back. An agent resumed with `SendMessage` runs in the background: the Orchestrator ends its turn with a line of text and is woken by the report, so the run log holds extra lines before its one `RUN ENDED` (loop 12, run 4: two). That is not a process outliving its work.
- Evaluations since loop 13: a report without the "note, point by point" part; a visual task whose evaluator ran no `test.py ui <spec>` or opened no screenshot; another agent at work while a UI evaluation ran ("Execution context was destroyed", `ENOENT` in `e2e/.output`); a timeline or big task done by `quick` / `task-agent` or checked by `task-evaluator`; a `model` passed on an Agent call. And the one that counts: what Mike reported wrong after the loop, and whether the evaluator had marked that point "done".
- What the Orchestrator does in the turn after a `SendMessage`: ending the turn with one line is right (the report wakes it); a shell wait is not. `while pgrep -f "<pattern>"` and `until pgrep …` match their own shell and run to the Bash limit or their `timeout` (loop 13: 10 minutes in run 1, 7 in run 4, 12.7 % of the loop; the first also kept the process alive 3½ minutes after `RUN ENDED`). List every Orchestrator Bash call over 60 s, and compare its end with the resumed agent's last transcript line.
- Tasks filed after a verdict "fix needed" without a second evaluation, tasks filed with no evaluation at all, and visual tasks filed "not seen rendered" (loop 13: three, one, one). Count the verdicts: loop 13 had 5 "fix needed" in 21.
- A task text that states a specification the quoted note does not hold (loop 13, run 1: "outline only, no fill" where the original request said "muted fill"): the evaluator checks against note and task text and confirms it. When Mike reports "not as the specification", look for where the wording entered.
- The follow-up queue: tasks and points with `Goal: evaluation` in `TASKS.md` before and after the loop, how many each long-term evaluation queued, and the share of filed points that were follow-ups (loop 13: 14 → 41 points in the queue, 22 tasks queued by six evaluations, 48 % of the filed points). Goals blocked "only if out of tasks" behind that queue.
- The Bookkeeper's appends to `GOALS.md`: an `Edit` whose `old_string` is the last line as seen through `cut -c1-200` matches only the start of a longer line and leaves the rest behind the new goals (loop 13: the end of one note was lost). Compare each goal's quote with the note as the pass first read it.
- Parallel Sonnet agents (from loop 14): how many ran at once per run (never more than four, never two `big-task-agent`s), whether two of them edited the same file (compare the files in their reports and the briefings' file lists), checks that failed in another agent's files, and any agent at work during a UI evaluation or the UI suite.
- Agents briefed with work that is no entry in `TASKS.md`, typically after a `quick` hand-back: source files changed with no filed task and no evaluation (loop 11, run 2). Compare each agent's report with the `loop.py done` calls.
- Goals the Bookkeeper added during a run (console times) that the Orchestrator never read: the goal count in `RUN ENDED` against the status block's "Goals".
- The app's own log (`logs/<day>.log`, `logs/errors.log`) in the loop's hours: Mike's `tauri dev` restarts on every saved Rust file, so a repair or migration runs on his real data before its evaluation (loop 11: `set the tracked time of … (-N s)`, with `data.pre-merge-*.json` copies in `~/.local/share/com.mike.task-tracker/`).
- The 5-hour window resetting inside a run (`resets_at` in `.claude/usage.json` against the run's times): that run's "after" is lower than its "before", its row has no 5-hour figure and the loop total leaves it out (loop 14, run 8: 66 → 1). Estimate the run from its weighted cost and say so.
- Points per task: give cost and speed **per task as well as per point** (loop 14: 2.8 points per task against 1.8, so cost per point fell 23 % while cost per task rose 19 % and tasks per minute stayed at 0.25). Follow-ups are bundles of several findings sized by whoever queues them; a "medium" done in under a minute or a "small" that takes five and changes more than two source files is worth naming.
- Tasks that left `TASKS.md` without `loop.py done`: an Orchestrator cutting queued tasks out as "absorbed" by another (loop 14, run 5: four tasks, 12 points, by a Python snippet). Compare the queue at each run's start (its first command prints `TASKS.md`) with what was filed.
- An Orchestrator editing a source file itself (`sed -i`, Python, `Edit` under `src/`, `src-tauri/`, `e2e/`) to settle an evaluator's finding, and then filing (loop 14, run 6). Also tasks filed on a verdict "incomplete" or "cannot check": `LOOP.md` holds one sentence that allows the second and one that forbids both.
- "Fix needed" verdicts by cause and by who built the task: in loop 14 four of nine were a UI test the implementer's refactoring had broken (agents do not run UI specs), and a change to a component used by several views (`TaskCard`) passed an evaluator that ran three specs and failed another view's spec in the end-of-run suite. Check that the whole suite passed as the loop's last act, and run it yourself if it did not.
- How long each of Mike's notes waited: from the Bookkeeper's `goal-add` (console time) to `goal-taken` and to `loop.py done`. No Orchestrator of loops 13 and 14 re-read `GOALS.md` after its first command, so a note waits for the run in progress to end (loop 14: 6–15 minutes).
- A `Notes.txt` in this folder: Mike's own notes for the review. Answer each under "User Concerns"; delete the file only when he says so.
- Anything Mike did during the loop that shows up in the figures (his own sessions use the same plan; an accidental start; notes typed mid-run).

State what you verified and what you inferred. If a claim rests on one transcript, say so.

## The file to write

`Project Overview/Loop Overview/Loop-<n>.md`, with a short header (when written, the loop's date, time, preset and sources) and these four sections in this order:

1. **Analysis** — the loop as it was: the summary table, the per-run baseline table, then numbered findings (cause, evidence, cost), then smaller observations. Write it so that the next reviewer can take figures from it without opening the raw data.
2. **What Changed** — one entry per change listed under "Changes" in the previous `Loop-<m>.md`: what was expected, what was observed, and a plain verdict (held / partly / did not hold / could not tell, and why). Include the items under "Not changed": did they recur as predicted? Add effects nobody predicted. If several loops ran since the previous review, say which ones the observation comes from.
3. **User Concerns** — what Mike asked or said in this session about the loop, its cost and its behaviour, in order, each with what came of it. Close with any standing preference that showed. This is the record of *why* things were changed; keep his meaning, quote him where the wording matters.
4. **Changes** — what was changed in this session, grouped by change, each with the files touched, an **Expected** line and a **To check** line that the next review can test against figures, and known side effects. End with "Not changed — expect these again" and a short "what a good next loop looks like, in figures". If nothing was changed, say so and keep the two closing lists.

Be as long as the content needs: this file is read by an agent starting cold, weeks later, with none of this session's context. Prefer figures, file names and times to adjectives. Plain language; no loop-internal shorthand without saying what it means.

## Rules for this folder

- Only Mike and an interactive session he starts for a review read or write here; the one exception is `Console-<n>.txt`, which the script `run-loop.py` writes (no agent does, and none reads it during a loop). The loop's processes are denied `Read` / `Edit` on it (`OFF_LIMITS` in `scripts/run-loop.py`); never point a loop agent at these files, and never copy a review's conclusions into `LOOP.md` or an agent file beyond the instruction change itself.
- Do not rewrite an earlier `Loop-<m>.md`. If it turns out to be wrong, say so in the new file's "What Changed".
- Keep this file current: when the data moves, a section is added, or a new recurring problem deserves a place in the list above, edit it in the same session.
