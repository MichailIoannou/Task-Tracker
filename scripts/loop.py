#!/usr/bin/env python3
"""Bookkeeping moves for the development loop (see "Project Overview/LOOP.md").

  scripts/loop.py done "<start of a task title>" "<outcome>"       TASKS.md -> COMPLETED-TASKS.md
  scripts/loop.py goal-done "<goal id or start of its title>" ["<note>"]   GOALS.md -> COMPLETED-TASKS.md
  scripts/loop.py submit-notes                                       WRITING-NOTES.md -> LIVE-NOTES.md
  scripts/loop.py loop-start <hours> [<max usage %>]                 the Scheduler: begin a loop
  scripts/loop.py next-run                                           the Scheduler: START or STOP
  scripts/loop.py loop-stop                                          no run is started after this one

Every file is written to a temporary file and renamed over the original, so a crash cannot cut one
off; the destination is always written before the source is cleared, so a crash can at worst leave
an entry in both places, never in neither.
"""
import json
import os
import re
import sys
import time
from datetime import datetime
from pathlib import Path

DIR = Path(__file__).resolve().parent.parent / "Project Overview"
STATE = DIR.parent / ".claude" / "loop-state.json"
USAGE = DIR.parent / ".claude" / "usage.json"  # written by scripts/statusline.py
MAX_USAGE = 80  # % of the 5-hour limit above which no new run starts, unless loop-start names another
MAX_WEEKLY = 95
NOTE_SECTIONS = ("Bugs", "Observations")


def read(name):
    return (DIR / name).read_text(encoding="utf-8")


def write(name, text):
    path = DIR / name
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def take_entry(name, key):
    """The `### […] …` entry whose title (or goal id) starts with `key`, and the file without it."""
    text = read(name)
    entries = list(re.finditer(r"^### \[[^\]]+\] (.*)\n(?:.*\n?)*?(?=^### |\Z)", text, re.M))
    hits = [m for m in entries if m.group(1).startswith(key) or m.group(1).split(" ", 1)[0] == key]
    if len(hits) != 1:
        titles = "\n  ".join(m.group(1) for m in (hits or entries))
        sys.exit(f"loop: {len(hits)} entries in {name} match {key!r}:\n  {titles}")
    m = hits[0]
    return m.group(0).strip("\n"), (text[: m.start()] + text[m.end():]).rstrip("\n") + "\n"


def append_completed(entry):
    write("COMPLETED-TASKS.md", read("COMPLETED-TASKS.md").rstrip("\n") + "\n\n" + entry + "\n")


def done(key, outcome):
    entry, rest = take_entry("TASKS.md", key)
    head, _, body = entry.partition("\n")
    stamp = f"Completed {datetime.now():%Y-%m-%d %H:%M}."
    append_completed(f"{head}\n{stamp}\n{body.rstrip()}\n- **Outcome:** {outcome}")
    write("TASKS.md", rest)
    goal = re.search(r"^Goal: (G-\S+)", body, re.M)
    left = len(re.findall(rf"^Goal: {re.escape(goal.group(1))}\b", rest, re.M)) if goal else 0
    print(f"loop: filed {head[4:]!r}" + (f"; {left} task(s) left for {goal.group(1)}" if goal else ""))


def goal_done(key, note):
    entry, rest = take_entry("GOALS.md", key)
    head, _, body = entry.partition("\n")
    stamp = f"Goal reached {datetime.now():%Y-%m-%d %H:%M}." + (f" {note}" if note else "")
    append_completed(f"{head}\n{stamp}\n{body.rstrip()}")
    write("GOALS.md", rest)
    print(f"loop: goal {head[4:]!r} moved to COMPLETED-TASKS.md")


def sections(text):
    """{heading: (start, end)} of the body under each `## heading`."""
    marks = list(re.finditer(r"^## (.+)$", text, re.M))
    return {m.group(1).strip(): (m.end(), marks[i + 1].start() if i + 1 < len(marks) else len(text))
            for i, m in enumerate(marks)}


def submit_notes():
    writing, live = read("WRITING-NOTES.md"), read("LIVE-NOTES.md")
    moved = 0
    for name in NOTE_SECTIONS:
        w = sections(writing).get(name)
        if not w:
            continue
        notes = writing[w[0]:w[1]].strip("\n")
        if not notes.strip():
            continue
        l = sections(live).get(name)
        if not l:
            sys.exit(f"loop: LIVE-NOTES.md has no '## {name}' section; nothing was moved")
        kept = live[l[0]:l[1]].strip("\n")
        live = live[: l[0]] + "\n" + (kept + "\n" if kept else "") + notes + "\n" + live[l[1]:]
        moved += sum(1 for line in notes.splitlines() if line.startswith("- ")) or 1
    if not moved:
        print("loop: WRITING-NOTES.md has nothing to submit")
        return
    write("LIVE-NOTES.md", live)
    for name in NOTE_SECTIONS:  # only now empty the source
        w = sections(writing).get(name)
        if w:
            writing = writing[: w[0]] + "\n\n" + writing[w[1]:].lstrip("\n")
    write("WRITING-NOTES.md", writing.rstrip("\n") + "\n")
    print(f"loop: {moved} note(s) moved to LIVE-NOTES.md")


def save_state(state):
    STATE.parent.mkdir(exist_ok=True)
    tmp = STATE.with_name(STATE.name + ".tmp")
    tmp.write_text(json.dumps(state), encoding="utf-8")
    os.replace(tmp, STATE)


def loop_start(hours, max_usage):
    save_state({"started": int(time.time()), "hours": hours, "max_usage": max_usage, "runs": 0})
    next_run()


def loop_stop():
    if STATE.exists():
        save_state({**json.loads(STATE.read_text(encoding="utf-8")), "stopped": True})
    print("loop: no further run will be started")


def used(usage, window):
    """% used of a limit window, 0 once the window has reset, None when it is not known."""
    w = usage.get(window) or {}
    pct, resets = w.get("used_percentage"), w.get("resets_at")
    if isinstance(resets, str):
        resets = datetime.fromisoformat(resets.replace("Z", "+00:00")).timestamp()
    return 0 if pct is not None and resets and resets < time.time() else pct


def next_run():
    """One line for the Scheduler: `START run N …` or `STOP …`."""
    if not STATE.exists():
        sys.exit("STOP - no loop was started (scripts/loop.py loop-start <hours> [<max usage %>])")
    state = json.loads(STATE.read_text(encoding="utf-8"))
    elapsed = time.time() - state["started"]
    clock = f"{int(elapsed // 3600)}:{int(elapsed % 3600 // 60):02d} of {state['hours']:g} h"
    usage = json.loads(USAGE.read_text(encoding="utf-8")) if USAGE.exists() else {}
    five, week = used(usage, "five_hour"), used(usage, "seven_day")
    if five is None:
        budget = "usage not known (no status line figure yet)"
    else:
        age = int((time.time() - usage["read_at"]) // 60)
        budget = f"5-hour limit {five:.0f}% used (no new run from {state['max_usage']:g}%)"
        budget += f", week {week:.0f}%" if week is not None else ""
        budget += f", read {age} min ago" if age >= 5 else ""
    if state.get("stopped"):
        reason = "stopped by loop-stop"
    elif elapsed >= state["hours"] * 3600:
        reason = "time budget reached"
    elif five is not None and five >= state["max_usage"]:
        reason = "token budget reached"
    elif week is not None and week >= MAX_WEEKLY:
        reason = f"weekly limit at {week:.0f}%"
    else:
        state["runs"] += 1
        save_state(state)
        print(f"START run {state['runs']} at {datetime.now():%H:%M} - {clock}; {budget}")
        return
    print(f"STOP - {reason} after {state['runs']} run(s) - {clock}; {budget}")


def main():
    args = sys.argv[1:]
    if len(args) == 3 and args[0] == "done":
        done(args[1], args[2])
    elif len(args) in (2, 3) and args[0] == "goal-done":
        goal_done(args[1], args[2] if len(args) == 3 else "")
    elif args == ["submit-notes"]:
        submit_notes()
    elif len(args) in (2, 3) and args[0] == "loop-start":
        loop_start(float(args[1]), float(args[2]) if len(args) == 3 else MAX_USAGE)
    elif args == ["next-run"]:
        next_run()
    elif args == ["loop-stop"]:
        loop_stop()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
