# Development loop

How a development loop on this folder works; the instructions of the **Orchestrator** of a run. A loop is started from `SCHEDULER.md` ("read SCHEDULER.md and run the loop for N hours"), not from this file — the Scheduler does not read this file.

## Files

| File | What it is | Who reads it | Who writes it |
| --- | --- | --- | --- |
| `LIVE-NOTES.md` | Mike's inbox: bugs, observations, answers; plus agent questions and log reviews | **Bookkeeper only** (and Mike) | Mike; the Bookkeeper (clearing); anyone may append an Agent Question or a Log review |
| `PENDING-VERIFICATION.md` | Fixes that could not be checked and are doubted, each with what to try | Bookkeeper (and Mike) | Orchestrator adds; Mike deletes a confirmed one or replies under it; the Bookkeeper removes a rejected one once it is a goal |
| `WRITING-NOTES.md` | Mike's draft pad (Bugs, Observations); moved into `LIVE-NOTES.md` when he runs "Submit notes" | nobody | Mike; `scripts/loop.py submit-notes` empties it |
| `GOALS.md` | What Mike wants, one entry per bug report / observation / answer that needs work, in his words | Orchestrator | Bookkeeper adds; Orchestrator marks and removes |
| `TASKS.md` | The work queue: tasks small enough for one sub-agent, each pointing at its goal | Orchestrator | Orchestrator |
| `COMPLETED-TASKS.md` | Finished tasks and reached goals, with outcome and what to try | Mike (never read by agents, only appended to) | Orchestrator |
| `ANSWERS.md` | Every answered question as one line (never read whole, only `grep`ped) | whoever is about to ask a question | Bookkeeper |
| `PROJECT.md` | How the app is built; read the Section index, then only the sections a task touches | everyone, by section | task agents and the Orchestrator |

## Agents

Only one session runs this loop on the folder at a time. The session itself is the Scheduler. Each run has three constant, unique agents — Orchestrator, Bookkeeper, Quick agent — plus task agents and Evaluators that are started fresh for one piece of work each.

### 0. Scheduler (the session Mike starts)
Starts one Orchestrator per run and nothing else, so that every run begins with an empty context (an agent cannot clear its own; added 2026-10-10 because the Orchestrator's ever-growing context was close to half of all tokens). Its whole job is in `SCHEDULER.md`: when an Orchestrator reports its run ended, it runs `python3 scripts/loop.py next-run`, which looks at the time budget and at how much of the plan's token limit is used, and starts a fresh Orchestrator or stops. It reads none of the files below and hears from nobody but the Orchestrator, once per run.

### 1. Orchestrator (one per run, started by the Scheduler)
Manages; it does not write code, read the inbox, or review code itself.
- **Loop and agent management:** starts the Bookkeeper (see below for how it is kept running) and the Quick agent, spawns task agents and Evaluators, keeps agents that run at the same time on disjoint files, and ends the run (see Runs).
- **Goals → tasks:** reads `GOALS.md` and writes tasks for every open goal in `TASKS.md` — **every goal gets at least one task**, so each note Mike wrote can be followed from goal to task to completed. A small goal is one task as it is; a big goal is broken into several (data model first, then UI, …), each sized as below and each with a `Goal: G-…` line. The tasks are written first, then the goal is marked `Status: in tasks (N)`.
- **After a task agent reports:** hands the result to an Evaluator (below) with the context it needs; acts on the verdict — sends fixes back to the agent that did the work, or files the task with `python3 scripts/loop.py done "<title start>" "<outcome>"` (and `goal-done` when it was the goal's last task). A fix the Evaluator could not check and doubts gets a note in `PENDING-VERIFICATION.md` — only those, not everything done.
- **Does not read `LIVE-NOTES.md`.** It learns of new input from the Bookkeeper's short report and from `GOALS.md`; it may append questions and log reviews there.

### 2. Bookkeeper (Haiku)
The only agent that reads `LIVE-NOTES.md` (and `PENDING-VERIFICATION.md`). Watching the inbox is the Bookkeeper's job and nobody else's. How it is kept running (changed 2026-10-10 12:52 at Mike's request — it used to be started anew by the Orchestrator for every change, so no Bookkeeper was visible in between): **one Bookkeeper agent is started at the beginning of a run and stays running for the whole run.** It waits on the inbox itself by running a small shell script (`md5sum` of `LIVE-NOTES.md` + `PENDING-VERIFICATION.md`, returns when they have changed and been still for 20 seconds; waiting costs no tokens), processes what changed, sends the Orchestrator a short message only when there is something to act on (a new or reopened goal, an answer, a reply under a pending note), and goes back to waiting — after its own edits, so they do not wake it. The Orchestrator's part: start it once per run with two or three lines on what is running, and message it when that changes materially; it is stopped by the Orchestrator at the end of the run and a fresh one is started by the next run (its history grows). Each time the inbox changes:
- **Bugs and observations:** for each note, add a goal to `GOALS.md` (format at the top of that file, the note quoted in Mike's words) and only then delete the note from `LIVE-NOTES.md` — one note, one goal, written before the note is removed, so a crash can leave a note in both files but never in neither. Several notes about one thing become one goal. A note that only repeats an open goal is added to that goal as a line instead of a new one.
- **Answers:** for each answered Agent Question (an `a:` / `A:` line, or text after the question), append one line to `ANSWERS.md` (format at the top of that file), add a goal if the answer asks for work, then delete the question. A question Mike deleted himself needs nothing.
- **`PENDING-VERIFICATION.md`:** a note Mike deleted is confirmed; a note he replied under ("still happens", what he saw) becomes a goal of kind bug and the note is deleted; a note without a reply is left alone.
- **Never:** edits code, `TASKS.md`, `PROJECT.md` or `COMPLETED-TASKS.md`; decides how something is built; rewrites `LIVE-NOTES.md` from a stale copy (it re-reads the file right before each edit and removes only the lines it has dealt with — Mike types into it during a loop).
- **Reports back** in a few lines: goals added (id and title), answers recorded, anything it could not classify (left in place, flagged).

### 3. Quick agent (Haiku)
One Haiku agent that does the **small tasks**, reused from task to task instead of a new agent being spawned for each. The Orchestrator starts it with the first small task of a loop and sends it every later one as a message, so it keeps what it has already learned about the code (file layout, the checks to run, the conventions).
- Gets one small task at a time (or a few related ones together) and the `PROJECT.md` sections it touches, nothing about the loop. Reports back after each: what changed, check results, assumptions.
- Runs alongside a Sonnet task agent only on disjoint files, and follows the Playwright rule below.
- **Replaced by a fresh one** when its history stops helping and only costs: after a long-term evaluation, after about eight tasks, or when it has to be corrected for carrying over something stale. (Every message re-sends its whole history, so an old Quick agent is dearer per task than a new one.)
- A task that turns out not to be small is handed back, not finished by it.

### Evaluator (Sonnet, medium effort) — a fresh one for each evaluation
Judges work; never the agent that did it, and never reused.
- **Task completion evaluation:** after a task agent (or the Quick agent, for up to about four small tasks together) reports. Checks that the result does what the task asked, runs the checks itself (tests, type-check, lint, the relevant Playwright project), reads the changed code for mistakes and needless complexity, and for a **big** task goes through every place that reads or writes what changed and the loading of an older `data.json`.
- **Long-term evaluation:** maintainability of the files changed since the last one (the whole codebase only if a task was big): what to simplify, what is duplicated, what `PROJECT.md` should say differently.
- **Context comes from the Orchestrator only:** the task text, the agent's report, the list of changed files, what is running. It does **not** open anything in `Project Overview/` (no `LIVE-NOTES`, `GOALS`, `TASKS`, `PROJECT.md` …) and writes nothing there.
- **Reports back, changes nothing:** a verdict (accept / fix needed / cannot check), the findings with file and line, what it could not verify and what Mike should try, and for a long-term evaluation a list of proposed refactorings. The Orchestrator turns findings into fixes, goals or tasks.

### Task agents
- For **medium and big tasks**: one Sonnet agent per task, **at most one at a time**. Small tasks go to the Quick agent, never to a new agent.
- Given their task and the `PROJECT.md` sections it touches, nothing about the loop. They do not read `LIVE-NOTES.md`, `GOALS.md` or `TASKS.md`. An assumption or open question goes back to the Orchestrator in their report; the Orchestrator writes it as an Agent Question if `ANSWERS.md` does not already answer it.
- Only one agent runs Playwright at a time, and none while another is saving files under `src/`.

## Task sizes
By what a task can break: **small** = one or two files, nothing saved changes shape (1 point); **medium** = a feature inside one view or one backend module, 3-6 files (3 points); **big** = a refactoring across modules, or a change to the data model / saved fields / events both windows listen to (6 points).

## Evaluations
Done by an Evaluator, never by the Orchestrator.
- **Task completion:** every finished task before it is filed.
- **Big task:** straight away, before the next task starts.
- **Long term:** once per run, as its last step. A run ends when 24 points have been filed in it (4 big / 8 medium / 24 small, or any mix) — see Runs.

## Runs
A loop is a chain of **runs**. A run is one Orchestrator with a fresh context, started by the Scheduler; it ends with a long-term evaluation, after which the Scheduler starts the next Orchestrator. Everything a run needs is in the files, so nothing is carried over in an agent's memory.
- **When a run ends:** when **24 points** of tasks have been filed in it, or after about **30 minutes** if that comes first (`date`; a cap so that a run of many small tasks does not grow a large context either), or when no goal or task is left.
- **Ending a run:** stop handing out work, let running agents finish and have their results evaluated and filed, run the long-term evaluation, write its findings as goals / tasks, **stop the Bookkeeper** (and its watcher script), then reply to the Scheduler with one line and nothing else: `RUN ENDED: <tasks filed>, <points>, <goals still open>`. The Scheduler is only told a run is over once no agent of the run is left running, and it reads nothing but that line — anything Mike should see goes into the files.
- **The Orchestrator does not start the next run** and does not look at the time or token budget of the loop; that is the Scheduler's.
- **Agents do not survive a run.** The Bookkeeper, the Quick agent and any task agent belong to the Orchestrator that started them; the next run starts its own. This is why a run only ends once its agents are done.
- **If a run dies midway:** the next run finds notes still in `LIVE-NOTES.md`, goals without tasks in `GOALS.md` and unfinished tasks in `TASKS.md`, and continues from there; work an agent had half done is checked on disk before the task is given out again.

## While Mike's app is running
Mike tests in `tauri dev` during a loop (`pgrep -af "tauri dev"`). While it is up, and told to every agent it concerns:
- Type-check with `bunx svelte-check --tsconfig ./tsconfig.json`, not `bun run check` (its `svelte-kit sync` reloads his running app and fills `logs/errors.log`).
- A change to a struct saved in `data.json` is made backward-compatible (`#[serde(alias)]` / `#[serde(default)]`) in the **same** edit as the rename or new field, because every saved Rust edit rebuilds and restarts his app on his real data.

## Questions
Before writing an Agent Question, `grep` `ANSWERS.md` and the archived answers for its keywords (`grep -r -i -E '<words>' "Project Overview/ANSWERS.md" "Project Overview/Archive/Answers"`) and act on a matching line instead of asking. Questions are for ambiguous solutions and assumptions made without asking, not for tracking what was done.

## Scripts, logs and token usage
- **`scripts/loop.py`:** `done` / `goal-done` move a finished task or a reached goal to `COMPLETED-TASKS.md` (the destination is written before the source is cleared); `submit-notes` moves Mike's `WRITING-NOTES.md` into `LIVE-NOTES.md` (he runs it, not the agents); `loop-start` / `next-run` / `loop-stop` are the Scheduler's (see `SCHEDULER.md`).
- **Archiving (Mike runs these, not the agents; WebStorm run configurations in `.run/Archive/`):** `scripts/archive-completed.py` moves the entries of `COMPLETED-TASKS.md` completed before today to `Archive/Completed/<day>.md`; `scripts/archive-answers.py` moves the lines of `ANSWERS.md` dated before today to `Archive/Answers/<day>.md` (both take `--keep-days N` and `--dry-run`; one file per day; the archive is written before the source is trimmed). Archived answers still count — see Questions.
- **Log review:** read `logs/errors.log` once at the end of the day (LIVE-NOTES "Log review"), and whenever it helps with a task — not every half hour.
- **Token usage:** the Scheduler runs `python3 scripts/token-usage.py` after every run (writes the loop's per-agent token table, with a subtotal per run, to `Project Overview/Token Usage/<day>.md` from Claude Code's own transcripts; costs nothing to produce). The Orchestrator does not.
- **Token budget:** `scripts/statusline.py` (the status line of this project, `.claude/settings.json`) keeps the used share of the plan's 5-hour and weekly limits in `.claude/usage.json`; `next-run` starts no run from 80 % of the 5-hour limit (or the figure Mike named), so a run is not cut off half way.

## Start (each run)
You are the Orchestrator of one run. Read this file, `GOALS.md`, `TASKS.md` and the Section index at the top of `PROJECT.md`. Note the time (`date`). Start the Bookkeeper (one agent that stays running for the whole run and watches the inbox itself). Work the goals and tasks until the run ends as described under Runs, then reply `RUN ENDED: …`. Findings go to `GOALS.md` / `TASKS.md`, questions to `LIVE-NOTES.md`, doubted fixes to `PENDING-VERIFICATION.md`.
