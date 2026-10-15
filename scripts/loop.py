#!/usr/bin/env python3
"""Bookkeeping moves for the development loop (see "Project Overview/LOOP.md").

  scripts/loop.py done "<start of a task title>" "<outcome>"       TASKS.md -> COMPLETED-TASKS.md
  scripts/loop.py goal-taken "<goal id or start of its title>"      the goal has its tasks: delete it from GOALS.md
  scripts/loop.py goal-add <bug|observation|answer> "<title>"       a new goal at the end of GOALS.md, its lines read from stdin
  scripts/loop.py verify "<what to check, a few words>" "<what changed>" "<what to try>"   a note in PENDING-VERIFICATION.md
  scripts/loop.py submit-notes                                       WRITING-NOTES.md -> LIVE-NOTES.md
  scripts/loop.py loop-start <hours> [<max usage %>]                 the Scheduler: begin a loop
  scripts/loop.py loop-init <hours> [<max usage %>]                  like loop-start, but prints nothing (run-loop.py)
  scripts/loop.py idle                                               WAIT when nothing is left for an Orchestrator, else GO
  scripts/loop.py next-run                                           the Scheduler: START or STOP
  scripts/loop.py loop-stop                                          no run is started after this one
  scripts/loop.py wrap-up                                            loop-stop, and the run in progress wraps up early
  scripts/loop.py eval-due                                           DUE (with tasks and changed files) or NOT DUE: the long-term evaluation
  scripts/loop.py eval-done                                          a long-term evaluation was made; count from zero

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
WRAPUP = DIR.parent / ".claude" / "loop-wrapup"  # exists = the Orchestrator should wrap up (LOOP.md)
COUNTER = DIR.parent / ".claude" / "loop-counter"  # the number of the last loop started; never reset
USAGE = DIR.parent / ".claude" / "usage.json"  # written by scripts/statusline.py
MAX_USAGE = 80  # % of the 5-hour limit above which no new run starts, unless loop-start names another
MAX_WEEKLY = 95
NOTE_SECTIONS = ("Bugs", "Observations")
EVAL = DIR.parent / ".claude" / "longterm-eval.json"  # points and tasks filed since the last long-term evaluation
EVAL_POINTS = 18  # points filed after which a long-term evaluation is due (LOOP.md "Task sizes")
SIZE_POINTS = {"small": 1, "medium": 3, "big": 6}
VERIFY_WORDS = 8  # longest title of a pending-verification note
CODE_DIRS = ("src", "src-tauri/src", "src-tauri/gen/android/app/src/main", "e2e")  # not scripts/: the loop does not maintain its own scripts


def retried(action):
    """`action()`, tried again for a second while Windows refuses it: there a file cannot be replaced while another
    process has it open (the status block reads GOALS.md and TASKS.md five times a second), nor opened in the
    moment it is replaced. Linux refuses neither."""
    for _ in range(20):
        try:
            return action()
        except PermissionError:
            time.sleep(0.05)
    return action()


def read(name):
    return retried(lambda: (DIR / name).read_text(encoding="utf-8"))


def write(name, text):
    path = DIR / name
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    retried(lambda: os.replace(tmp, path))


def take_entry(name, key):
    """The `### […] …` entry whose first word (a goal id) is `key`, else the one whose title starts with `key`, and the
    file without it. The id comes first: `G-1012-0335` is also the start of `G-1012-0335a`."""
    text = read(name)
    entries = list(re.finditer(r"^### \[[^\]]+\] (.*)\n(?:.*\n?)*?(?=^### |\Z)", text, re.M))
    hits = [m for m in entries if m.group(1).split(" ", 1)[0] == key.strip()] or [m for m in entries if m.group(1).startswith(key)]
    if len(hits) != 1:
        titles = "\n  ".join(m.group(1) for m in (hits or entries))
        sys.exit(f"loop: {len(hits)} entries in {name} match {key!r}:\n  {titles}")
    m = hits[0]
    return m.group(0).strip("\n"), (text[: m.start()] + text[m.end():]).rstrip("\n") + "\n"


def stamp_tasks():
    """Give the tasks in TASKS.md their real time: the Orchestrator writes `### [now] Title`, and this puts the
    time in. A time in the future is an invented one (loop 10: tasks stamped 22:40 at 22:22) and becomes now too."""
    now = datetime.now()

    def real(m):
        try:
            invented = m[1].strip().lower() == "now" or datetime.strptime(m[1].strip()[:16], "%Y-%m-%d %H:%M") > now
        except ValueError:
            return m[0]
        return f"### [{now:%Y-%m-%d %H:%M:%S}] " if invented else m[0]

    text = read("TASKS.md")
    stamped = re.sub(r"(?m)^### \[([^\]]+)\] ", real, text)
    if stamped != text:
        write("TASKS.md", stamped)


def append_completed(entry):
    write("COMPLETED-TASKS.md", read("COMPLETED-TASKS.md").rstrip("\n") + "\n\n" + entry + "\n")


def done(key, outcome):
    stamp_tasks()
    entry, rest = take_entry("TASKS.md", key)
    head, _, body = entry.partition("\n")
    stamp = f"Completed {datetime.now():%Y-%m-%d %H:%M}."
    append_completed(f"{head}\n{stamp}\n{body.rstrip()}\n- **Outcome:** {outcome}")
    write("TASKS.md", rest)
    count_for_eval(head[4:])
    goal = re.search(r"^Goal: (G-\S+)", body, re.M)
    left = len(re.findall(rf"^Goal: {re.escape(goal.group(1))}\b", rest, re.M)) if goal else 0
    print(f"loop: filed {head[4:]!r}" + (f"; {left} task(s) left for {goal.group(1)}" if goal else ""))


def eval_state():
    try:
        return json.loads(EVAL.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"points": 0, "since": int(time.time()), "tasks": []}


def save_eval(state):
    tmp = EVAL.with_name(EVAL.name + ".tmp")
    tmp.write_text(json.dumps(state), encoding="utf-8")
    retried(lambda: os.replace(tmp, EVAL))


def count_for_eval(title):
    """A filed task counts towards the next long-term evaluation by its size (a title without one counts as small)."""
    if title.startswith("UI Kit"):  # work in ../UI-Kit: no code of this repository changed
        return
    state = eval_state()
    size = re.search(r"\((small|medium|big)\b[^)]*\)\s*$", title)
    state["points"] += SIZE_POINTS[size.group(1)] if size else 1
    state["tasks"].append(title)
    save_eval(state)


def eval_due():
    state = eval_state()
    if state["points"] < EVAL_POINTS:
        print(f"NOT DUE - {state['points']} of {EVAL_POINTS} points since the last long-term evaluation")
        return
    root = DIR.parent
    changed = sorted(f.relative_to(root).as_posix() for d in CODE_DIRS for f in (root / d).rglob("*")
                     if f.is_file() and not {"__pycache__", ".output", "screenshots"} & set(f.parts)
                     and f.stat().st_mtime > state["since"])
    print(f"DUE - {state['points']} points since {datetime.fromtimestamp(state['since']):%Y-%m-%d %H:%M}"
          f"{' (a big task: the whole codebase)' if any(re.search(r'[(]big', t) for t in state['tasks']) else ''}")
    print("Tasks:\n  " + "\n  ".join(state["tasks"]))
    print("Changed files:\n  " + "\n  ".join(changed))


def eval_done():
    save_eval({"points": 0, "since": int(time.time()), "tasks": []})
    print("loop: long-term evaluation recorded")


def goal_taken(key):
    """A goal that was turned into tasks leaves GOALS.md, so nothing is listed (and counted) as a goal and as tasks.
    Mike's note lives on in the first task; refused while no task in TASKS.md names the goal, and while a `>` line
    of the note is not in TASKS.md word for word (loop 20: a 33-line note condensed to 12, the rest lost)."""
    stamp_tasks()
    entry, rest = take_entry("GOALS.md", key)
    head = entry.partition("\n")[0]
    goal = head[4:].split("] ", 1)[1].split(" ", 1)[0]
    tasks_text = read("TASKS.md")
    tasks = len(re.findall(rf"^Goal: .*{re.escape(goal)}\b", tasks_text, re.M))
    if not tasks:
        sys.exit(f"loop: no task in TASKS.md has a `Goal: {goal}` line; write the tasks first")
    words = lambda line: " ".join(line.lstrip("> ").split())
    copied = {words(line) for line in tasks_text.splitlines() if line.lstrip().startswith(">")}
    missing = [line for line in entry.splitlines()[1:] if line.startswith(">") and words(line) and words(line) not in copied]
    if missing:
        shown = "\n  ".join(line[:100] for line in missing[:5])
        sys.exit(f"loop: goal {goal} kept - {len(missing)} line(s) of Mike's note are not in TASKS.md word for word. "
                 f"Copy every `>` line of the goal into its first task, unchanged and unshortened, then run this "
                 f"again. Missing:\n  {shown}")
    write("GOALS.md", rest)
    print(f"loop: goal {goal} removed from GOALS.md ({tasks} task(s) carry it)")


def goal_add(kind, title, lines):
    """A new goal at the end of GOALS.md: the id is this minute's (with a letter when it is taken), the lines are
    written as given. Appending here, and not with an edit of the file's last line, cannot cut that line."""
    quote = [line.rstrip() for line in lines.strip("\n").split("\n")]
    if kind not in ("bug", "observation", "answer") or not title.strip() or not any(q.startswith(">") for q in quote):
        sys.exit("loop: nothing written - goal-add <bug|observation|answer> \"<title>\", and on stdin the note,"
                 " every line of Mike's starting with `> `")
    text = read("GOALS.md")
    taken = set(re.findall(r"G-\d{4}-\d{4}[a-z]?", text + read("TASKS.md") + read("COMPLETED-TASKS.md")))
    now = datetime.now()
    goal = next(g for g in (f"G-{now:%m%d-%H%M}{s}" for s in ("", *"abcdefghijklmnopqrstuvwxyz")) if g not in taken)
    entry = f"### [{now:%Y-%m-%d %H:%M}] {goal} {title.strip()}\nKind: {kind}\nStatus: open\n" + "\n".join(quote)
    write("GOALS.md", text.rstrip("\n") + "\n\n" + entry + "\n")
    print(f"loop: goal {goal} added to GOALS.md")


def verify(title, changed, to_try):
    """A doubted fix for Mike to try: a title he can take in at a glance, the details on their own lines.
    One note per thing to check, so that he can delete or answer each by itself."""
    if len(title.split()) > VERIFY_WORDS or re.search(r"[,;/]", title):
        sys.exit(f"loop: nothing written - a pending note is one thing to check, its title at most {VERIFY_WORDS} "
                 f"words without , ; / (got {title!r}). Call `verify` once per thing.")
    note = f"- **{title.rstrip('.')}** ({datetime.now():%Y-%m-%d %H:%M})\n  Changed: {changed}\n  Try: {to_try}"
    write("PENDING-VERIFICATION.md", read("PENDING-VERIFICATION.md").rstrip("\n") + "\n\n" + note + "\n")
    print(f"loop: pending verification {title!r}")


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
    retried(lambda: os.replace(tmp, STATE))


def loop_init(hours, max_usage):
    WRAPUP.unlink(missing_ok=True)
    loop = int(COUNTER.read_text()) + 1 if COUNTER.exists() else 1
    COUNTER.write_text(str(loop))
    save_state({"loop": loop, "started": int(time.time()), "hours": hours, "max_usage": max_usage, "runs": 0})


def loop_start(hours, max_usage):
    loop_init(hours, max_usage)
    next_run()


def entries(name):
    """(open, blocked) entries of GOALS.md / TASKS.md; an entry is blocked when it has a `Status: blocked …` line."""
    parts = re.split(r"(?m)^(?=### \[)", read(name))[1:]
    blocked = sum(1 for p in parts if re.search(r"(?mi)^Status:\s*blocked", p))
    return len(parts) - blocked, blocked


def over():
    """True when no loop is on: none was started, it was stopped, or its time is up."""
    state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else None
    return not state or bool(state.get("stopped")) or time.time() - state["started"] >= state["hours"] * 3600


def idle():
    """WAIT while a loop is on and no goal or task is left to work on (blocked ones do not count; the Bookkeeper
    may still turn notes into goals); GO otherwise, also when the loop is stopped or out of time, so that `next-run` can say STOP."""
    stamp_tasks()  # the tasks a run wrote last (evaluation findings) are stamped before the next run reads them
    if over():
        print("GO")
        return
    print("GO" if sum(entries(name)[0] for name in ("GOALS.md", "TASKS.md")) else "WAIT")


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


def wrap_up():
    loop_stop()
    WRAPUP.parent.mkdir(exist_ok=True)
    WRAPUP.write_text(datetime.now().isoformat(timespec="seconds"), encoding="utf-8")
    print("loop: the run in progress is asked to wrap up")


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
    elif len(args) == 2 and args[0] == "goal-taken":
        goal_taken(args[1])
    elif len(args) == 3 and args[0] == "goal-add":
        goal_add(args[1], args[2], sys.stdin.read())
    elif len(args) == 4 and args[0] == "verify":
        verify(*args[1:])
    elif args == ["submit-notes"]:
        submit_notes()
    elif len(args) in (2, 3) and args[0] == "loop-start":
        loop_start(float(args[1]), float(args[2]) if len(args) == 3 else MAX_USAGE)
    elif len(args) in (2, 3) and args[0] == "loop-init":
        loop_init(float(args[1]), float(args[2]) if len(args) == 3 else MAX_USAGE)
    elif args == ["idle"]:
        idle()
    elif args == ["next-run"]:
        next_run()
    elif args == ["loop-stop"]:
        loop_stop()
    elif args == ["wrap-up"]:
        wrap_up()
    elif args == ["eval-due"]:
        eval_due()
    elif args == ["eval-done"]:
        eval_done()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
