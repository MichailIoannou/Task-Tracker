#!/usr/bin/env python3
"""A fake loop for looking at the colours of scripts/run-loop.py: the menu, some log lines and the live
status block with made-up figures and the closing summary, including a stalled run (one that changed neither GOALS.md nor TASKS.md, after
which the loop waits) and the plain wait for work. Starts nothing and costs no tokens.

  scripts/loop-demo.py [seconds]     how long the block stays live (default 20); Ctrl-C ends it
"""
import importlib.util
import sys
import time
from pathlib import Path

import loop_status
from loop_status import Board

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("run_loop", ROOT / "scripts" / "run-loop.py")
run_loop = importlib.util.module_from_spec(spec)
spec.loader.exec_module(run_loop)


class Running:
    def poll(self):
        return None


class Demo(Board):
    """A Board whose figures are invented: the 5-hour usage climbs through white, yellow and red."""

    def set_run(self, n, hours=None):
        self.loop, self.run, self.hours, self.max_usage = 7, n, 1, 85
        self.started, self.baseline = time.time() - 1500, 0

    def estimate(self, window):
        return 62 + (time.time() - self.t0) * 1.5 if window == "five_hour" else 41.3

    def describe(self, agent):
        return {"sonnet": "sonnet 5.5/medium", "haiku": "haiku 5.5/low"}[agent["configured"][0]], True

    def task_agents(self, orchestrator):
        if self.waiting:
            return [], 5
        return ["sonnet 5.5/medium", "haiku 5.5/low", "haiku 5.5/low"], 5 + int((time.time() - self.t0) / 5)

    def counts(self):
        """Made-up counts; one of them changes every two seconds, so its number flashes."""
        step = int((time.time() - self.t0) / 2)
        return {"tasks": 12 + step // 5, "done": 7 + step // 2, "blocked_tasks": 1 + step // 6, "goals": 5,
                "blocked_goals": 0, "bugs": 2 + step // 3, "observations": step // 4, "questions": 1 + step // 7, "suggestions": 1 + step // 9,
                "unverified": 3 + step // 8}


def main():
    seconds = float(sys.argv[1]) if len(sys.argv) > 1 else 20
    try:
        run_loop.choose()
    except (KeyboardInterrupt, EOFError):
        return
    board = Demo(ROOT)
    board.t0 = time.time()
    board.declare("Orchestrator", "sonnet", "medium")
    board.declare("Bookkeeper", "haiku", "low")
    board.set_run(2)
    board.begin()
    steps = (  # (log line, run, what the loop waits for: False while an Orchestrator runs)
        ("START run 2 - 35 min left; usage 62 % of 85 %", 2, False),
        ("inbox changed; Bookkeeper starts", 2, False),
        (run_loop.STALLED_LOG.format(n=2), 2, run_loop.STALLED),
        ("START run 3 - 30 min left; usage 70 % of 85 %", 3, False),
        ("nothing to do; waiting for goals or tasks (the Bookkeeper still works the inbox)", 3, run_loop.IDLE),
        ("START run 4 - 25 min left; usage 75 % of 85 %", 4, False),
        ("Exit signal given - wrapping up: no further run, the current one is told to finish early", 4, False),
        ("Orchestrator run 4 ran over 75 min; killing it", 4, False),
        ("STOP - usage 85 % reached after 4 run(s)", 4, False),
    )
    try:
        for message, run, waiting in steps:
            with board.lock:
                board.run, board.waiting = run, waiting
                board.start("Orchestrator", None, None if waiting else Running())
            board.log(message)
            time.sleep(seconds / len(steps))
    except KeyboardInterrupt:
        pass
    board.end()  # the closing summary, as run-loop.py prints it


if __name__ == "__main__":
    main()
