# Loop 9 — review

Written 2026-10-11 (20:45) by Claude (interactive session with Mike). Loop 9 ran 2026-10-11 13:33:37 – 14:33:44, custom figures: 1 h with a stop at 95 % of the 5-hour limit. No loop was running when the data was read (`pgrep` checked). Loop 8 (12:47 – 13:04, 2 runs) was not reviewed at Mike's request ("a brief 30 minute run"); a few of its figures are used below where they are the only evidence for a loop 7 prediction, and each is marked as loop 8's.

Sources: `.claude/loop-state.json`, `.claude/usage.json`, `Token Usage/2026-10-11.md` (it has no "Loop 9" section: no run, no table), `logs/loop/` (no file from loop 9), `GOALS.md`, `TASKS.md`, `COMPLETED-TASKS.md`, `Archive/Completed/2026-10-11.md`, `LIVE-NOTES.md`, `PENDING-VERIFICATION.md`, `WRITING-NOTES.md`, file modification times, `scripts/run-loop.py`, `scripts/loop.py`, `scripts/loop_status.py`, the two Orchestrator transcripts of loop 8, and the console text Mike pasted:

```
LOOP 9 · RUN - · waiting for goals or tasks ⠼
  Time    █░░░░░░░░░░░░░░░░░░░░░░░  58m41s left · 0:01 elapsed
  5h use  ███████████████████░░░░░  81.00% · stops at 95%
  7d use  ██████████████░░░░░░░░░░  60.00% · stops at 95%

  ○ Orchestrator  sonnet/medium      idle
  ○ Bookkeeper    haiku/low          idle
14:33:44 STOP - time budget reached after 0 run(s) - 1:00 of 1 h; 5-hour limit 81% used (no new run from 95%), week 60%
LOOP 9 ENDED · 0 run(s) · 1:00 elapsed · 5h 81% · 7d 60%
  Tasks   0 total · 0 done · 0 blocked
  Goals   0 open · 0 blocked
  Inbox   5 bugs · 6 observations · 0 agent questions · 5 suggestions
  Verify  6 fixes pending verification
```

---

## Analysis

### Summary

The loop did nothing for its whole hour. It started with `GOALS.md` and `TASKS.md` empty and work waiting in the inbox; the Bookkeeper, the only thing that turns inbox notes into goals, never started, so the Scheduler waited for goals until the time budget ran out.

| Part | Time | Runs | API calls | Tokens | 5-hour limit |
| --- | --- | ---: | ---: | ---: | ---: |
| Working runs | – | 0 | – | – | – |
| Empty runs | – | 0 | – | – | – |
| Bookkeeper passes | – | 0 | – | – | – |
| **Loop 9** | 1 h 00 min | 0 | 2 usage readings (Haiku, one word each, not recorded) | not recorded | 81 % → 81 % (week 60 % → 60 %) |

Points 0, tasks filed 0, idle 60 of 60 minutes (100 %). Nothing was spent, and nothing was done. No per-run table: there was no run.

What was waiting the whole time, and still is:

- `LIVE-NOTES.md`: 5 bugs, 6 observations (one of them Mike's 12:11 note on the progress bar, written right after loop 7), 5 unanswered suggestions.
- `PENDING-VERIFICATION.md`: 6 notes, **each with a reply of Mike's under it** (all six say the fix did not work or is wrong in part). The file was last saved at 13:33:19, 18 seconds before the loop started.

### Finding 1 — the Bookkeeper's watcher crashes two seconds into every loop (verified)

- Cause: `scripts/run-loop.py` line 165, in `inbox_hash()`, calls `re.match(...)`, and the file does not import `re` (imports are on lines 22–37). The line was added in the session after loop 7 (change 4 of `Loop-7.md`: only Mike's reply lines of `PENDING-VERIFICATION.md` count towards the inbox hash). The script was last saved at 12:45:16, so loops 8 and 9 both ran with it.
- Reproduced in this session by loading the script and running `watch_inbox` in a thread, without starting a loop:
  ```
  Exception in thread Thread-1 (watch_inbox):
    File ".../scripts/run-loop.py", line 174, in watch_inbox
      now = inbox_hash()
    File ".../scripts/run-loop.py", line 165, in inbox_hash
      if line.strip() and not re.match(r"- \*\*|\s+(Changed|Try):", line):
  NameError: name 're' is not defined. Did you forget to import 're'?
  ```
  The thread is dead afterwards. It dies on its first look at the inbox, 2 seconds after it starts, whenever the "Pending" part of `PENDING-VERIFICATION.md` holds at least one non-blank line (it held six notes).
- Evidence from the files that it also happened in the real loops: the newest `logs/loop/bookkeeper-*.log` is `bookkeeper-120916.log` (loop 7). Loops 8 and 9 produced none, and loop 8's total in the token-usage file has no "Bookkeeper (all passes)" row. A working watcher always makes one pass 60 s into a loop (its "handled" state starts empty). Mike's 12:11 observation sat in the inbox through loop 8 and loop 9 without becoming a goal.
- Why loop 8 still worked and loop 9 did not: loop 8 began with a goal and five tasks left over from loop 7 and ran until they were done (10 tasks, 10 points, 67 % → 81 %). Loop 9 began with both files empty, and the only way to fill them was dead.
- Why it was invisible: the watcher is a background thread. Python prints the traceback (14 lines) to the terminal once and the script goes on. The status block redraws five times a second by moving the cursor up and erasing, so the traceback was wiped within 0.2 s. After that the screen shows "waiting for goals or tasks" and "Bookkeeper idle", which is exactly what a healthy loop with an empty inbox shows. This is very likely the "some kind of error" Mike saw.
- Cost: one hour of loop time and Mike's hour of testing and note writing with no response (he submitted notes around 13:53 and edited the inbox until 14:24, going by the files' times). No plan usage.
- Loop 7's review says of this change "Tried by hand: adding a note does not change the hash, a reply does". That trial cannot have gone through `run-loop.py` as saved; the function works anywhere `re` happens to be imported. Inferred, not verified.

### Finding 2 — nothing tells Mike that the loop cannot make progress

- The Scheduler distinguishes "nothing to do" from "stalled", but not "nothing to do while the inbox is full and no Bookkeeper has run". The closing summary printed `Inbox 5 bugs · 6 observations` next to `0 run(s)`; those two figures together are the symptom.
- A dead watcher thread, a Bookkeeper that fails every time, or a Bookkeeper that classifies nothing would all look the same on the board.

### Smaller observations

- **The pasted console text** shows the top 8 lines of the status block repeated five times within about a second (58m42s → 58m41s left, about 78 s into the loop) before the STOP line. The block is 14 lines; a repeat like this appears when something else writes lines to the terminal between two redraws, or the terminal's size changes. The traceback of Finding 1 would do that, but once and at about 2 s, not five times at 78 s. Not explained from the files; it is cosmetic and separate from the loop doing nothing. If it comes back with the fix in, the console text around it is needed.
- **Correction:** an earlier version of this review said `WRITING-NOTES.md` held ten answer lines under "Observations". It does not; the file is empty under both headings. The reviewer had printed it and the end of `ANSWERS.md` in one command without a separator and read the second as part of the first. Mike caught it.
- **Reply placement in `PENDING-VERIFICATION.md`:** the reply to "Check the dragged circle overlapping other elements again" is on the same line as `Try:` (`… which view and phase. a: it still does …`). A line starting with `Try:` is left out of the inbox hash by design, so this reply alone would not wake the Bookkeeper. The other five replies are on their own lines and will wake it, and it reads the whole file then, so nothing is lost this time.
- Two replies are about a regression, not a failed fix: dropping a task on its own status "freezes the ball then it expands on the spot (wrong spot)", after loop 8's `dragBall` tidy. Loop 8 filed that tidy as a small, low-priority refactor.
- The 5-hour window that held the 81 % has since reset (0 % at 20:42); the week stands at 60 %.

---

## What Changed

Loop 9 had no run, so most predictions of `Loop-7.md` could not be tested by it. Where loop 8's files answer one, that is said.

1. **`COMPLETED-TASKS.md` holds one loop.** *Held* (loop 9's start): the file is empty, `Archive/Completed/2026-10-11.md` was written at 13:33:37 and ends with loop 8's ten tasks. The board's "0 done" matches.
2. **Pending-verification notes readable at a glance.** *Held* (loop 8 and the closing summary of loop 9): 6 notes in the file, "Verify 6" in the summary. Loop 8's two notes have the `loop.py verify` form and real times (12:49, 12:52). Their titles are short but do not say what to check ("Popup after timer runs out", "Tracking dot look and ball drag"); the first one confused Mike ("see above for the answer") and the second he had to guess at ("if you mean the dragging of a task").
3. **Quick agent at medium effort, bugs briefed in Mike's words.** *Could not tell.* Loop 8 held one bug fix (popup tag pills when over time); Mike's reply says the over-time case is right and the rest of the popup is still wrong, which is the older fix from loop 7.
4. **Bookkeeper wakes less often.** *Did not hold, and broke the loop:* expected "no pass with nothing to do"; observed no pass at all in loops 8 and 9 (Finding 1). The intended effect has never been measured.
5. **A goal is deleted once it is tasks.** *Held* as far as the files show: `GOALS.md` is empty, no `Status: in tasks` anywhere. Not checked in loop 8's transcripts.
6. **Agent calls always block.** *Held in loop 8* (verified in both transcripts): 13 of 13 Agent calls passed `run_in_background: false`; no `Monitor`, no `sleep` or shell wait; one `RUN ENDED` line per run log. Run 1's Orchestrator used 1.43 M tokens and 31 API calls, above the "0.6 M / 20 calls" mark, without any wait; run 2's 0.31 M and 9 calls.

"Not changed — expect these again": none could show in a loop without runs. The six replies in `PENDING-VERIFICATION.md` are the "no visual review" item again: every doubted fix of loops 7 and 8 was answered "still does" or "wrong".

Against "what a good loop 8 looks like": not applicable to loop 9. Not predicted by anyone: a loop that spends an hour and 0 % on nothing.

---

## User Concerns

1. **"Something went wrong, read Loop_Analysis.md and analyse loop 9 (I skipped 8 because it was a brief 30 minute run). The script also got some kind of error"**, with the console text above. Result: Findings 1 and 2. The error is the missing `import re`; it killed the Bookkeeper's watcher in loops 8 and 9, and loop 9 had no other source of work.
2. **"Can you evaluate how feasible writing a script version of the Bookkeeper would be? How helpful is the Haiku's interpretation … does that benefit the Orchestrator?"** Checked on loop 7's 17 passes: a goal is Mike's note quoted, a kind that follows from the heading, and a title; the title is the only interpretation and the Orchestrator writes its own task titles from the quote. A pure script was judged feasible.
3. **Mike did not want a pure script:** two things Haiku does are "really nice to have": coping with "me messing up the bulleting and formatting", and telling what a yes or no means ("create tasks for a yes answer on a question that asks for an action or no-change if I was asked if an already made change was ok"). His question instead: "can we reduce the Bookkeeper's token usage, I would really like it if we used less than 5 % of session tokens on it. What would we need to sacrifice?" Measured: the cost is the fixed context of each call (about 21,800 tokens, re-sent about 5 times per pass), not his notes. Loop 7: 2.42 M of 15.49 M tokens, 16 %.
4. **"How many of the tools, MCP servers and skills can you close and still have a fully operational agent-only Bookkeeper?"** and **"will it never attempt to search for anything?"** Measured per call: all on 21,800; MCP and skills off 14,000; Bash + Read + Edit 8,000; Read + Edit 6,600; Read + Edit with an own system prompt 2,500; no tools with an own system prompt 1,100. The first answer ("it only needs Read and Edit") was wrong and was corrected from the transcripts: in 41 past passes the Bookkeeper made 98 Bash calls (`cat` / `head`, `date`, `grep` in `GOALS.md`, appending with `cat >>`), 54 Read and 25 Edit.
5. **Mike's decision: build both and choose per loop**, after the loop's figures in the menu. (1) the agent Bookkeeper "optimized without compromise": keep what it has shown it uses, drop the rest. (2) a "script-heavy" one: Haiku gets only the supplied notes, the time and the output format, reads no file, and "the orchestrator can easily pull the slack of the goals being more unintuitive". Wake-ups for both: only added lines ("sometimes I delete pending verification tasks if they are working, only handle `a:` changes or new lines added"), and "always give me a grace period": 5 seconds after a change, started again by every further change. Done, changes 1 to 4. Two things he had not listed were added to option 2 and told to him: answers to questions and suggestions, and replies under pending-verification notes, go through the same call. One caution was given: WebStorm saves by itself when typing pauses, so a half-written note typed straight into `LIVE-NOTES.md` can be picked up after 5 s; drafting in `WRITING-NOTES.md` avoids it.
6. **"I copy paste images in the markdowns, can you automatically detect any images during a loop, and move them to a folder named Images in Project Overview, rename the images to avoid conflicts (since they will all start with img_1.png when no other image is present) and also update their reference in the markdowns (be careful … not introduce mistakes), also delete images in Project Overview that are no longer referenced inside the Project Overview."** Done, change 4.
7. **"I will use the optimized agent version, we will see the usage. Did you also figure out how to measure the usage of the script-heavy version as well?"** Yes, see change 3 "Measuring it". The next loop is therefore expected to run with the **agent** Bookkeeper.

Standing preferences that showed: Mike tests and writes notes while the loop runs and expects them picked up within seconds, not minutes; an hour of silence is the failure he notices. He wants the Bookkeeper under 5 % of a loop's tokens but keeps a model in it for judgment; he would rather run two variants side by side and compare than decide on an estimate.

---

## Changes

Changed on 2026-10-11 (evening) at Mike's request. None of it has been through a loop. What was tried by hand is said per change; everything touching his files was tried on a copy in a temporary folder.

### 1. The watcher bug of loops 8 and 9, and errors that stay visible (`scripts/run-loop.py`)

- The inbox logic left `run-loop.py` for the new `scripts/bookkeeper.py`, which imports `re`. Every step of the two background threads (inbox watcher, usage reading) now runs inside `guarded`: an error is written to the log in red, once per distinct message, and the thread goes on. After a failed pass the same lines do not start another one (tried: a Bookkeeper that raises is logged once and not started again).
- **Expected:** a `bookkeeper-…log` within about 10 s of a loop's start whenever the inbox holds notes; no loop with notes in the inbox and no pass.
- **To check:** time of the first Bookkeeper log against the loop's start; any "could not run" line Mike saw.
- **Not done:** the header does not yet say "inbox has notes no pass handled" (recommendation 2 of the analysis, second half), and no linter is installed (`pyflakes` and `ruff` are both missing on this machine).

### 2. Wake-ups: added lines only, 5 s grace (`scripts/bookkeeper.py` `triggers` / `snapshot`, `scripts/run-loop.py` `watch_inbox`, `GRACE`)

- The watcher keeps the inbox's lines as of the last pass and looks every second for lines that are new: any new line under Bugs or Observations; under Agent Questions and Suggestions a known question that grew (an answer after it), a line with `a:`, or a new line under a known question; under "Pending" any new line of a note already known (this includes a reply typed on its `Try:` line, which loop 7's hash missed), or a reply line under a new note. Not a trigger: deleted lines, a pending note the Orchestrator adds, a question or suggestion an agent adds with its indented details.
- A pass starts when there is a trigger and neither file has changed for 5 s (loop 7: 20 s, loops 8–9: 60 s); every further change starts the 5 s again.
- Tried on a copy: 12 cases (note deleted, pending note deleted, agent question added, answer at the end of a line, `a:` line, inline suggestion answer, Orchestrator's pending note, reply on a `Try:` line, …) all as intended; three edits 3 s apart gave one pass 5 s after the last.
- **Expected:** no pass with nothing to do (loop 7: 3 of 17); notes typed one after another within 5 s of each other share a pass, otherwise one pass per note; a goal within about 15–20 s of Mike saving a note.
- **To check:** passes per note; passes whose log says nothing was processed; whether a half-typed note became a goal (the 5 s grace is short; WebStorm saves by itself when typing pauses).
- **Side effects:** at a loop's start there is no earlier state, so an answer typed after a question on the same line without `a:` is only noticed if something else in the inbox triggers. More passes than with 60 s if Mike types notes directly, one by one.

### 3. Two Bookkeepers, chosen per loop (`scripts/run-loop.py`, `scripts/bookkeeper.py`, `BOOKKEEPER.md`, `SCHEDULER.md`)

- The menu asks "Which Bookkeeper" after the loop's figures; on the command line it is a last word, `scripts/run-loop.py 1 85 script`; `LOOP_BOOKKEEPER` sets the default (`agent`). The choice is stored as `"bookkeeper"` in `.claude/loop-state.json` and is in every pass's log name: `logs/loop/bookkeeper-agent-<time>.log` / `bookkeeper-script-<time>.log`.
- **Agent** (`AGENT_ARGS`): as before, but started with `--tools Bash,Read,Edit --strict-mcp-config --disable-slash-commands`, and its prompt names the file that gained lines and the time. Fixed context per call about 8,000 tokens instead of 21,800 (measured with a one-word prompt). Tried: one call using Bash and Read with these flags works. **A full agent pass with these flags has not been run.**
- **Script** (`bookkeeper.ARGS`, `request`, `apply`): one Haiku call with no tools, no MCP, no skills, no settings and its own system prompt (`SYSTEM` in `bookkeeper.py`). It gets the changed file's sections with numbered lines, the open goals' ids and titles and the time, and answers with JSON: which lines are one entry, `goal` / `answer` / `drop`, a title, for an answer the `ANSWERS.md` line and whether it asks for work, and an open goal to join. The script decides the kind (from the heading) and "(low priority)" (suggestions), copies Mike's lines by number into `GOALS.md` / `ANSWERS.md` and only then removes them. If the inbox changed during the call nothing is written and the pass repeats after the next grace period; a reply that is not usable JSON leaves the inbox alone and is logged in red.
- Tried once for real on a copy of the present inbox (11 notes, 6 replied pending notes): one call, 10 s, 5,894 tokens as `token-usage.py` counts them (4,108 cache write, 1,784 output; a first hand count of 11,800 had added the transcript's two lines of the same call). 16 goals written with Mike's words; the 24-line pasted compiler output and the 4-line popup note each became one goal; one pending note was dropped as confirmed ("specifically expired tasks is correct"). The same inbox would have cost an agent pass an estimated 150 k or more.
- **Measuring it:** both Bookkeepers run with a session id and leave a transcript, so `token-usage.py --bookkeeper` writes the same "Bookkeeper · N passes" table and "Bookkeeper (all passes)" row for either; checked by reading the test call's session with its `analyse`. Which Bookkeeper a loop used is in the log names and in `loop-state.json`, not in the table.
- **Expected:** script: 3–8 k tokens per pass, under 1 % of a loop's tokens. Agent: about 40–50 % of loop 7's cost per pass (50–90 k for a working pass), so roughly 6–8 % of a loop at loop 7's number of passes: **above Mike's 5 % target**, which only the script reaches.
- **To check:** the "Bookkeeper (all passes)" row as a share of the loop total, per mode; for the script: goals that split one note in two or merged two, notes "left in place", pending notes dropped that Mike did not mean as confirmed, answers filed with the wrong "work" verdict, any "could not read the Bookkeeper's reply"; for the agent: Bash commands that fail because a tool is gone, whole-file reads.
- **Side effects (script):** goal quotes lose indentation; a goal from a pending note quotes the whole note (title, `Changed:`, `Try:`, reply); no search in the answer archive; goal titles come from one low-effort call and the Orchestrator has to make more of them itself.

### 4. Pasted images kept in `Project Overview/Images/` (`scripts/images.py`, `scripts/run-loop.py`)

- The inbox watcher runs `images.sweep()` every 5 s and right before each Bookkeeper pass. An image anywhere under `Project Overview/` that a Markdown file links to (`![…](…)` or `<img src>`) is copied to `Images/img-<MMDD>-<HHMMSS of the paste>.png`, every link to it in every Markdown file of the folder is rewritten relative to that file (an alt text equal to the old file name follows), and the old file is removed last. A link is resolved from the file's own folder, then from `Project Overview/`, because entries carry their links unchanged into `Archive/`. An image no Markdown file links to is deleted once it is 10 minutes old (a fresh paste's link may not be saved yet). Files saved in the last 5 s are left for the next sweep. `scripts/images.py --dry-run` shows what a sweep would do.
- Tried on copies of the folder: the 8 present images (7 moved with their bytes unchanged, `img_6.png` deleted as unlinked: it is byte-for-byte `img_5.png`), 12 links rewritten including 4 in `Archive/Completed/` (now `../../Images/…`), 0 broken links; a reused `img_4.png` got its own name and the older link was not touched; `<img src>`, a link with a title, a web link and a link to a missing file behaved; a 1-second-old paste waited; inside the watcher a pasted image was moved and the Bookkeeper started in the same second with the new link.
- **Expected:** after the first sweep of the next loop no image outside `Images/`; every image link in `GOALS.md` / `TASKS.md` / `COMPLETED-TASKS.md` points into `Images/` and opens.
- **To check:** `find "Project Overview" -name '*.png' -not -path '*/Images/*'` is empty after a loop; `python3 scripts/images.py --dry-run` says "nothing to do"; no image Mike still needed was deleted (an image is only kept while some Markdown file links to it: if the Orchestrator rewrites a note without its image link and the note leaves the inbox, the image goes).
- **Side effects:** entries archived after this change keep `Images/…` links, which do not open from inside `Archive/` (they still count as links, so the image is kept). The sweep rewrites `LIVE-NOTES.md` while WebStorm may have it open; it only does so 5 s after the last save. Images are only tidied while a loop runs.

### 5. Notes for the reviewer (`Loop-Analysis.md`)

- The "worth looking for" list gained the missing-Bookkeeper check; the data table names the two log forms and the `bookkeeper` field.

Still recommended, not done:

1. Show in the board's header when the inbox holds notes that no pass has handled.
2. Install a linter for `scripts/` (undefined names) and run it after every edit to the loop scripts.
3. From `Loop-7.md`: a visual bug is not closed on a code-reading verdict alone.

### Not changed — expect these again in the next loop

- A large first pass (11 notes, 6 replies → about 16 goals) and a first run full of second and third attempts at the same visual bugs (popup tags, dragged ball, pulsing dot, progress bar shifting the title). These have failed two or three times each without anyone seeing the app.
- The items listed in `Loop-7.md` under "Not changed": invented task times, evaluation follow-ups as about a fifth of the points, Orchestrator's share around 40 %.
- The repeated status-block fragments in the console (see "Smaller observations"), if they were not caused by the traceback.

### What a good next loop looks like, in figures

- First Bookkeeper pass within 15 s of the start; first run started within 2 minutes.
- No pass with nothing to do; no "could not run" line.
- Bookkeeper's share of the loop's tokens: script under 1 %, agent under 8 % (loop 7: 16 %).
- A goal in `GOALS.md` within 20 s of Mike saving a note.
- Idle under 5 % of wall clock (loop 7: 19 %, loop 9: 100 %).
- Cost per point at or below 0.72 % of the 5-hour limit by title size (loop 7's figure).
- Of the fixes for the replied pending notes, fewer than half reported again by Mike.
