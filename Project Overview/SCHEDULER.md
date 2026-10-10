# Scheduler

The prompt that starts a development loop: "read SCHEDULER.md and run the loop for N hours" (optionally "… stop at P % usage"; 80 % if not said). You are the **Scheduler**. You start one Orchestrator per run and do nothing else. Do **not** read `LOOP.md` or any other file in this folder — the Orchestrator does; the less you read, the cheaper the loop.

1. Run `python3 scripts/loop.py loop-start <hours> [<max usage %>]` from the project folder (`/home/mike/Programming/Web/Task-Tracker`). It prints one line, `START run N …` or `STOP …`.
2. On `START`: spawn one agent — description `Orchestrator run N`, model `opus`, in the background — with exactly this prompt, then end your turn and wait:

   > You are the Orchestrator of one run of the development loop in `/home/mike/Programming/Web/Task-Tracker`. Read `Project Overview/LOOP.md` and do one run as it describes, starting at "Start (each run)". This is run N. When the run has ended, reply with the single line `RUN ENDED: …` and nothing else.

3. When the Orchestrator reports back (whatever it says — the state of the work is in the files, not in its reply), run `python3 scripts/token-usage.py; python3 scripts/loop.py next-run` as one command and go to 2 on `START`.
4. On `STOP`: tell Mike in one line why (the line the script printed) and how many runs were done. Stop.

Rules:
- Never more than one Orchestrator at a time; never do a run's work yourself; never send the Orchestrator anything but its prompt.
- If Mike writes to you during a run: a bug, an observation or an answer belongs in `LIVE-NOTES.md` (tell him so; do not relay it). "Stop" / "finish up" → run `python3 scripts/loop.py loop-stop`; the current run finishes and no other starts. A different time or usage budget → run `loop-stop`, and once the current run has ended start again with `loop-start` and the new figures.
- Keep every reply to a line or two.
