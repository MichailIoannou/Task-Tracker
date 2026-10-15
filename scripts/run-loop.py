#!/usr/bin/env python3
"""The Scheduler of the development loop (see "Project Overview/SCHEDULER.md"): a plain script, not an agent.

  scripts/run-loop.py                                          asks which loop to run (the presets below, or custom),
                                                               which Bookkeeper, and shows / takes Mike's notes for
                                                               the Orchestrator (LOOP-NOTES.md, see NOTES below)
  scripts/run-loop.py <hours> [<max usage %>] [agent|script]   starts at once

Costs no tokens itself. Per run it starts one Orchestrator as its own `claude -p` process (a fresh
context; the process ending is the end of the run, nothing is reported back), then writes the token
table and asks `loop.py next-run` whether another run may start. A run that left GOALS.md and TASKS.md as it
found them is a stalled one (an entry no Orchestrator will start): no further run starts until one of the two
files changes, so the same empty run is not repeated until the usage limit. While the loop lasts it also plays
the Bookkeeper's watcher: when lines were added to LIVE-NOTES.md (or Mike replied in PENDING-VERIFICATION.md) and
both files have been still for GRACE seconds it starts a short-lived Haiku `claude -p` that processes the inbox
and exits, so no Bookkeeper context grows and nothing can go idle. There are two Bookkeepers (BOOKKEEPERS below;
chosen in the menu, as the last argument, or by LOOP_BOOKKEEPER): `agent` reads and edits the files itself with
Bash / Read / Edit (BOOKKEEPER.md); `script` is one Haiku call without tools that only says which lines form which
entry, and scripts/bookkeeper.py does the reading and writing. The same watcher keeps pasted images in order
(scripts/images.py): moved to "Project Overview/Images/" under a unique name with every link rewritten, and
deleted once no Markdown file links to them.

Stop it early with Ctrl-C (or `scripts/loop.py wrap-up` from another terminal): no further run starts and
the Orchestrator is told to wrap up (LOOP.md "Wrap-up": no new work, no long-term evaluation / UI tests, those
become a goal); it is killed WRAPUP_GRACE after that anyway. A second Ctrl-C kills it at once.
`scripts/loop.py loop-stop` only prevents the next run. Logs: logs/loop/; the console (the log lines and the last
status block) is saved as "Project Overview/Loop Overview/Console-<loop>.txt" (Board.save). Environment: LOOP_PERMISSION_MODE
(default auto), LOOP_RUN_LIMIT_MIN (hard kill of one run, default 75), LOOP_WRAPUP_GRACE_MIN (default 10).
Runs on Linux and on Windows; what differs is under WINDOWS (the lock, the process group of a run, killing it).
"""
import hashlib
import json
import os
import signal
import subprocess
import sys
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path

WINDOWS = os.name == "nt"
if WINDOWS:
    import msvcrt
else:
    import fcntl
    import termios

import bookkeeper
import images
from loop import DIR, MAX_USAGE, STATE, USAGE, WRAPUP, over, read, retried, save_state, used, write
from loop_status import GREY, RED, WHITE, WIDTH, Board, paint

ROOT = DIR.parent
LOGS = ROOT / "logs" / "loop"
LOCK = ROOT / ".claude" / "loop.lock"
MODE = os.environ.get("LOOP_PERMISSION_MODE", "auto")
RUN_LIMIT = float(os.environ.get("LOOP_RUN_LIMIT_MIN", "75")) * 60
WRAPUP_GRACE = float(os.environ.get("LOOP_WRAPUP_GRACE_MIN", "10")) * 60  # a run still going this long after a wrap-up request is killed
GRACE = 5  # seconds the inbox must be unchanged before the Bookkeeper starts; every further change starts them again
BOOKKEEPERS = {  # name -> what the menu says
    "agent": "Haiku with Bash / Read / Edit: reads and edits the files itself",
    "script": "one Haiku call without tools: it groups and titles the notes, the script edits the files",
}
# The agent Bookkeeper keeps the tools its earlier passes used (Bash 98, Read 54, Edit 25 calls in 41 passes) and
# loses the rest, the MCP servers and the skills: about 8,000 tokens of fixed context per call instead of 21,800.
SWEEP_EVERY = 5  # seconds between two looks for pasted images (scripts/images.py); one is also made before each pass
AGENT_ARGS = ("--tools", "Bash,Read,Edit", "--strict-mcp-config", "--disable-slash-commands")
PRESETS = (  # the choices of the menu: (name, hours, max usage %)
    ("Short", 1, 85),
    ("Long", 2, 85),
)
# Mike's reviews of past loops: no loop process (nor the agents it starts) may read or write them, so that a
# review cannot steer the loop it will later be compared with. Passed to every `claude -p` as extra settings.
# This script itself writes one file there, the console of the loop (Board.save), which no agent reads either.
# No loop process runs git either: all of a day's work may be uncommitted, and in loop 10 an agent ran
# `git stash` / `git stash pop` on it to compare a test, while Mike's app and another agent were using the tree.
# A rule names an absolute path with `//`, and a Windows drive in the POSIX form the rules are matched against
# (C:\Users\mike -> //c/Users/mike).
REVIEWS = (DIR / "Loop Overview").as_posix()
if WINDOWS:
    REVIEWS = f"/{REVIEWS[0].lower()}{REVIEWS[2:]}"
OFF_LIMITS = json.dumps({"permissions": {"deny": [
    *(f"{tool}(/{REVIEWS}/**)" for tool in ("Read", "Edit")),
    "Bash(git:*)", "Bash(git *)"]}})
# Every `claude -p` gets a process group of its own: Ctrl-C then reaches this script only (which asks for a wrap-up),
# and `kill` ends the process together with everything it started.
OWN_GROUP = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if WINDOWS else {"start_new_session": True}
IDLE_CHECK = 10  # seconds between looks at GOALS.md / TASKS.md while waiting for work
IDLE = "waiting for goals or tasks"  # shown in the status block while nothing is left to work on
STALLED = "stalled - waiting for a change in GOALS.md / TASKS.md"  # ... and after a run that changed neither
STALLED_LOG = ("run {n} changed nothing in GOALS.md / TASKS.md - stalled: no further run until one of them changes "
               "(an entry nobody will start? mark it `Status: blocked` or remove it)")
USAGE_EVERY = 300  # seconds between real usage readings; the status block estimates in between

ORCHESTRATOR_MODEL, ORCHESTRATOR_EFFORT = "sonnet", "medium"
ORCHESTRATOR = (
    "You are the Orchestrator of one run of the development loop in `{root}`. Read `Project Overview/LOOP.md` "
    "and do one run as it describes, starting at \"Start (each run)\". This is run {n}. You run as a "
    "top-level process: your last message ends the run. Pass `run_in_background: false` on every Agent call, "
    "so that each call returns the agent's report, and never start a watcher or a wait. "
    "Your last message is one line: `RUN ENDED: …`."
)
# Mike's notes for the Orchestrator ("for this loop do not block on questions, write your assumptions to …"): the
# text under the `---` line of LOOP-NOTES.md, read before every run (so an edit counts from the next run on) and
# put at the end of the Orchestrator's prompt. They stay until he clears them; the menu shows them at every start.
NOTES = "LOOP-NOTES.md"
NOTES_HEAD = (
    "# LOOP NOTES\n\n"
    "Mike's notes for the Orchestrator. Everything under the line below is added to the Orchestrator's prompt of "
    "every run and outranks `LOOP.md` where the two differ. Edited here or in the menu of `scripts/run-loop.py`; "
    "an edit made while a loop runs counts from the next run on. The notes stay until they are cleared.\n\n---\n"
)
ORCHESTRATOR_NOTES = (
    "\n\nMike's notes for this loop (`Project Overview/" + NOTES + "`). They apply to the whole run and outrank "
    "`LOOP.md` where the two differ; pass on to an agent what concerns its work:\n"
)
BOOKKEEPER = (
    "You are the Bookkeeper of the development loop in `{root}`. Read `Project Overview/BOOKKEEPER.md` and "
    "process the inbox once as it describes. It is {now}. Lines were added to: {files}. Reply with one line."
)

children, children_lock = set(), threading.Lock()
bookkeeper_sessions = []


board = Board(ROOT, console=DIR / "Loop Overview")
refresh_lock = threading.Lock()


def log(message):
    board.log(message)


def claude(prompt, model, effort, name, session, logfile, timeout, role, extra=()):
    command = ["claude", "-p", prompt, "--model", model, "--effort", effort, "--permission-mode", MODE,
               "--name", name, "--session-id", session, "--settings", OFF_LIMITS, *extra]
    with open(logfile, "w", encoding="utf-8") as out:
        process = subprocess.Popen(command, cwd=ROOT, stdout=out, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                   env={**os.environ, "CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS": "0"}, **OWN_GROUP)
        board.start(role, session, process)
        with children_lock:
            children.add(process)
        try:
            wait(process, name, timeout, role == "Orchestrator")
        except BaseException:  # Ctrl-C: the process must die before it leaves `children`, or nothing kills it
            kill(process)
            raise
        finally:
            with children_lock:
                children.discard(process)


def wait(process, name, timeout, wrappable):
    """Wait for the process; kill it after `timeout`, or WRAPUP_GRACE after a wrap-up was requested."""
    start, asked = time.time(), None
    while True:
        try:
            return process.wait(timeout=1)
        except subprocess.TimeoutExpired:
            pass
        if wrappable and asked is None and WRAPUP.exists():
            asked = time.time()
        if time.time() - start > timeout:
            log(f"{name} ran over {timeout / 60:.0f} min; killing it")
        elif asked is not None and time.time() - asked > WRAPUP_GRACE:
            log(f"{name} did not wrap up in {WRAPUP_GRACE / 60:.0f} min; killing it")
        else:
            continue
        return kill(process)


def hide_ctrl_echo():
    """Stop the terminal from echoing `^C`; returns what restores the old setting."""
    if WINDOWS:  # no termios there
        return lambda: None
    try:
        old = termios.tcgetattr(sys.stdin)
        new = termios.tcgetattr(sys.stdin)
        new[3] &= ~termios.ECHOCTL
        termios.tcsetattr(sys.stdin, termios.TCSANOW, new)
        return lambda: termios.tcsetattr(sys.stdin, termios.TCSANOW, old)
    except (termios.error, ValueError, OSError):  # not a terminal
        return lambda: None


def interrupt(signum, frame):
    """First Ctrl-C: no further run, the one in progress wraps up. Second: kill everything."""
    if WRAPUP.exists():
        raise KeyboardInterrupt
    script("loop.py", "wrap-up")
    log(f"Exit signal given - wrapping up: no further run, the current one is told to finish early (Ctrl-C again to kill it; killed after {WRAPUP_GRACE / 60:.0f} min anyway)")


def kill(process):
    """SIGTERM to the process and every agent it started (its own process group), SIGKILL if it is still there after 5 s.
    Windows has neither signal: `taskkill` ends the process and everything it started at once."""
    if WINDOWS:
        if process.poll() is None:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True)
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                pass
        return
    for sig in (signal.SIGTERM, signal.SIGKILL):
        try:
            os.killpg(process.pid, sig)
        except ProcessLookupError:
            return
        try:
            process.wait(timeout=5)
            return
        except subprocess.TimeoutExpired:
            pass


def files_hash(*names):
    h = hashlib.md5()
    for name in names:
        h.update(retried((DIR / name).read_bytes))
    return h.hexdigest()


def inbox_hash():
    return files_hash(bookkeeper.LIVE, bookkeeper.PENDING)


def guarded(what, step):
    """A step of a background thread: an error is logged (once per message) and the thread lives on. A thread that
    dies does so silently behind the status block - loop 9 waited its whole hour for a Bookkeeper that was gone."""
    try:
        return step()
    except Exception as error:  # noqa: any error at all
        message = f"{what} could not run: {error!r}"
        if guarded.last != message:
            guarded.last = message
            log(message)


guarded.last = None


def watch_inbox(stop, mode):
    """Run a fresh Haiku Bookkeeper when lines were added to the inbox and it has been still for GRACE seconds.
    Deleted lines, and what the Orchestrator adds for Mike to read, wake nobody (bookkeeper.triggers)."""
    state = {"handled": None, "seen": None, "since": time.time(), "swept": 0}

    def tidy(hits):
        """Move pasted images to Images/ and rewrite their links (scripts/images.py). A link rewritten in the inbox
        is not a note of Mike's: it neither starts the grace period again nor wakes the Bookkeeper by itself."""
        state["swept"], before = time.time(), inbox_hash()
        for line in images.sweep():
            log(line)
        after = inbox_hash()
        if after != before:
            if state["seen"] == before:
                state["seen"] = after
            if not hits:
                state["handled"] = bookkeeper.snapshot()

    def look():
        now = inbox_hash()
        if now != state["seen"]:
            state["seen"], state["since"] = now, time.time()
        hits = bookkeeper.triggers(state["handled"])
        if (hits and time.time() - state["since"] >= GRACE) or time.time() - state["swept"] >= SWEEP_EVERY:
            tidy(hits)
            hits = bookkeeper.triggers(state["handled"])
        if not hits:
            state["handled"] = bookkeeper.snapshot()
        elif time.time() - state["since"] >= GRACE:
            again = False
            try:
                again = not bookkeep(mode, hits)
            finally:  # also after an error: the same lines must not start a pass every second
                if not again:
                    state["handled"], state["seen"] = bookkeeper.snapshot(), inbox_hash()  # nor its own edits
                    state["since"] = time.time()

    while not stop.wait(1):
        guarded("the Bookkeeper's watcher", look)


def bookkeep(mode, hits):
    """One pass of the chosen Bookkeeper. False when the inbox changed while the script one worked: nothing was
    written, and the same lines start another pass after the next grace period."""
    session = str(uuid.uuid4())
    bookkeeper_sessions.append(session)
    files = sorted({name for name, _ in hits})
    logfile = LOGS / f"bookkeeper-{mode}-{datetime.now():%H%M%S}.log"
    log(f"{len(hits)} new line(s) in {', '.join(files)}; Bookkeeper ({mode}) starts")
    if mode == "agent":
        prompt = BOOKKEEPER.format(root=ROOT, now=f"{datetime.now():%Y-%m-%d %H:%M}", files=", ".join(files))
        claude(prompt, "haiku", "low", "Bookkeeper", session, logfile, 600, "Bookkeeper", AGENT_ARGS)
        return True
    prompt, texts = bookkeeper.request(hits)
    claude(prompt, "haiku", "low", "Bookkeeper", session, logfile, 300, "Bookkeeper", bookkeeper.ARGS)
    try:
        report = bookkeeper.apply(logfile.read_text(encoding="utf-8"), texts)
    except ValueError as error:  # an unusable reply: do not ask again until Mike changes the inbox
        report = str(error)
    with open(logfile, "a", encoding="utf-8") as out:
        out.write(f"\n{report or 'the inbox changed meanwhile; nothing written'}\n")
    log(f"Bookkeeper: {report}" if report else "Bookkeeper: the inbox changed meanwhile; again after the grace period")
    return report is not None


def refresh_usage():
    """A one-word Haiku call whose stream carries the plan's limits: the figure `loop.py next-run` decides by.
    (The status line writes the same file, but only while an interactive session is open, and with the figure
    that session last saw: "by" keeps it from replacing a fresh reading of ours with an old one, see statusline.py.)"""
    with refresh_lock:
        read_usage()


def read_usage():
    result = subprocess.run(["claude", "-p", "ok", "--model", "haiku", "--effort", "low", "--output-format",
                             "stream-json", "--verbose", "--no-session-persistence"], cwd=ROOT,
                            capture_output=True, text=True, encoding="utf-8", stdin=subprocess.DEVNULL)
    for line in result.stdout.splitlines():
        if '"rate_limit_event"' not in line:
            continue
        windows = json.loads(line)["rate_limit_info"].get("unifiedWindows") or {}
        limits = {k: {"used_percentage": w["utilization"] * 100, "resets_at": w["resetsAt"]}
                  for k, w in windows.items() if k in ("five_hour", "seven_day")}
        if limits:
            USAGE.write_text(json.dumps({"read_at": int(time.time()), "by": "loop", **limits}))
            return
    log("could not read the usage figure; next-run goes by the last one")


def usage_reading():
    """(five-hour %, weekly %) from usage.json, or None. The change across a run is shown in the token table; it also
    counts anything else Mike runs on the plan meanwhile."""
    try:
        data = json.loads(USAGE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    reading = used(data, "five_hour"), used(data, "seven_day")
    return None if None in reading else reading


def poll_usage(stop):
    """The real figure every USAGE_EVERY seconds; the status block extrapolates in between. Not while the loop
    waits for work: nothing of ours uses tokens then."""
    while not stop.wait(USAGE_EVERY):
        if not board.waiting:
            guarded("the usage reading", refresh_usage)


def work_hash():
    return files_hash("GOALS.md", "TASKS.md")


def next_line(stalled=None):
    """Wait (no tokens: only file checks) until a goal or task exists, then ask `next-run`. `stalled` is the number
    of a run that changed neither GOALS.md nor TASKS.md: the next one would find the same and do the same, so
    first wait until one of them changes (the Bookkeeper adds a goal, Mike edits) or the loop is over."""
    waited = False
    if stalled is not None and not over():
        seen, board.waiting, waited = work_hash(), STALLED, True
        log(STALLED_LOG.format(n=stalled))
        while work_hash() == seen and not over():
            time.sleep(IDLE_CHECK)
    if script("loop.py", "idle") == "WAIT":
        board.waiting, waited = IDLE, True
        log("nothing to do; waiting for goals or tasks (the Bookkeeper still works the inbox)")
        while script("loop.py", "idle") == "WAIT":
            time.sleep(IDLE_CHECK)
    board.waiting = False
    if waited:
        refresh_usage()  # the figure is old after a wait
    return script("loop.py", "next-run")


def script(*args):
    return subprocess.run([sys.executable, ROOT / "scripts" / args[0], *args[1:]], cwd=ROOT,
                          capture_output=True, text=True).stdout.strip()


def ask(prompt, default, low, high):
    """A number between `low` and `high` typed by Mike; Enter takes `default`."""
    while True:
        answer = input(paint(f"  {prompt} ", WHITE) + paint(f"[{default}]", GREY) + paint(": ", WHITE))
        answer = answer.strip().rstrip("%h").replace(",", ".") or str(default)
        try:
            value = float(answer)
        except ValueError:
            value = None
        if value is not None and low <= value <= high:
            return f"{value:g}"
        print(paint(f"  a number from {low:g} to {high:g}", RED))


def pick(question, count, default=1, names=(), quit=False):
    """Asks for a number from 1 to `count` (a word of `names` or, with `quit`, q also answers). Returns the number."""
    while True:
        answer = input(paint(f"  {question} ", WHITE) + paint(f"[{default}]", GREY) + paint(": ", WHITE)).strip().lower() or str(default)
        if quit and answer in ("q", "quit"):
            sys.exit(0)
        if answer in names:
            answer = str(names.index(answer) + 1)
        if answer.isdigit() and 1 <= int(answer) <= count:
            return int(answer)
        print(paint(f"  1 to {count}" + (", or q" if quit else ""), RED))


def choose():
    """The menu shown when no arguments are given: a preset or custom figures. Returns [hours, max usage %]."""
    describe = lambda hours, usage: paint(f"{hours:g} h", WHITE) + paint(f" · stops at {usage:g}% of the 5-hour limit", GREY)
    print(paint(f"\n{'━' * WIDTH}\nDEVELOPMENT LOOP\n", WHITE))
    for i, (name, hours, usage) in enumerate(PRESETS, 1):
        print(paint(f"  {i}  {name:<8}", WHITE) + describe(hours, usage))
    custom = len(PRESETS) + 1
    print(paint(f"  {custom}  {'Custom':<8}", WHITE) + paint("choose the hours and the usage limit", GREY))
    print(paint("  q  Quit\n", WHITE))
    answer = pick("Which loop", custom, quit=True)
    if answer == custom:
        figures = [ask("Hours", 1, 0.05, 24), ask("Stop at usage %", MAX_USAGE, 1, 100)]
    else:
        figures = [f"{x:g}" for x in PRESETS[answer - 1][1:]]
    print(f"\n  {paint('▶', WHITE)} {describe(*map(float, figures))}\n")
    return figures


def notes():
    """Mike's notes for the Orchestrator: what LOOP-NOTES.md holds under its `---` line ("" when nothing)."""
    return read(NOTES).partition("\n---\n")[2].strip() if (DIR / NOTES).exists() else ""


def set_notes(text):
    head = read(NOTES).partition("\n---\n")[0] + "\n---\n" if (DIR / NOTES).exists() else NOTES_HEAD
    write(NOTES, head + (text.strip() + "\n" if text.strip() else ""))


def choose_notes():
    """The last question of the menu: the notes the Orchestrator of every run gets. They are shown because they
    are kept from the loop before: a forgotten "do not block on questions" would otherwise go on unseen."""
    print(paint("  Notes for the Orchestrator ", WHITE) + paint(f"({NOTES}; they outrank LOOP.md)", GREY))
    for line in notes().splitlines() or ["none"]:
        print(paint(f"    {line}", GREY))
    answer = input(paint("\n  Enter keeps them, a line of text replaces them, - clears them", WHITE) + paint(": ", WHITE)).strip()
    if answer:
        set_notes("" if answer == "-" else answer)
    print(f"\n  {paint('▶', WHITE)} {paint(notes() or 'no notes', WHITE)}\n")


def choose_bookkeeper(default):
    """The second question of the menu: which Bookkeeper works the inbox in this loop."""
    names = list(BOOKKEEPERS)
    for i, name in enumerate(names, 1):
        print(paint(f"  {i}  {name.capitalize():<8}", WHITE) + paint(BOOKKEEPERS[name], GREY))
    print()
    chosen = names[pick("Which Bookkeeper", len(names), names.index(default) + 1, names) - 1]
    print(f"\n  {paint('▶', WHITE)} {paint(chosen, WHITE)}\n")
    return chosen


def main():
    args = sys.argv[1:]
    mode = os.environ.get("LOOP_BOOKKEEPER", "agent")
    if args and args[-1] in BOOKKEEPERS:
        mode = args.pop()
    elif not args and sys.stdin.isatty():
        try:
            args = choose()
            mode = choose_bookkeeper(mode if mode in BOOKKEEPERS else "agent")
            choose_notes()
        except (KeyboardInterrupt, EOFError):
            sys.exit("")
    if len(args) not in (1, 2) or mode not in BOOKKEEPERS:
        sys.exit(__doc__)
    LOCK.parent.mkdir(exist_ok=True)
    lock = open(LOCK, "w")
    try:
        if WINDOWS:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        sys.exit("run-loop: another loop is already running on this folder")
    LOGS.mkdir(parents=True, exist_ok=True)

    board.declare("Orchestrator", ORCHESTRATOR_MODEL, ORCHESTRATOR_EFFORT)
    board.declare("Bookkeeper", "haiku", "low")
    board.hours = float(args[0])
    restore_terminal = hide_ctrl_echo()
    board.begin()
    signal.signal(signal.SIGINT, interrupt)
    refresh_usage()
    script("archive-completed.py", "--all")  # COMPLETED-TASKS.md then holds this loop's work only
    script("loop.py", "loop-init", *args)
    save_state({**json.loads(STATE.read_text(encoding="utf-8")), "bookkeeper": mode})  # for the review of the loop
    board.set_run(None)  # reads the loop number
    stop = threading.Event()
    threading.Thread(target=poll_usage, args=(stop,), daemon=True).start()
    threading.Thread(target=watch_inbox, args=(stop, mode), daemon=True).start()
    stamp, told = f"{datetime.now():%m%d-%H%M}", ""
    try:
        line = next_line()
        while line.startswith("START"):
            n = int(line.split()[2])
            board.set_run(n)
            log(line)
            session = str(uuid.uuid4())
            before, work = usage_reading(), work_hash()
            note = notes()
            if note != told:
                told = note
                log(f"notes for the Orchestrator: {' / '.join(note.splitlines())}" if note else "notes for the Orchestrator cleared")
            claude(ORCHESTRATOR.format(root=ROOT, n=n) + (ORCHESTRATOR_NOTES + note if note else ""), ORCHESTRATOR_MODEL,
                   ORCHESTRATOR_EFFORT, f"Orchestrator run {n}", session,
                   LOGS / f"{stamp}-run-{n}.log", RUN_LIMIT, "Orchestrator")
            refresh_usage()
            after = usage_reading()
            figures = [str(x) for x in (before[0], after[0], before[1], after[1])] if before and after else []
            script("token-usage.py", "--loop", str(board.loop), "--run", str(n),
                   *(["--usage", *figures] if figures else []), session)
            line = next_line(n if work_hash() == work else None)
        log(line or "STOP - next-run printed nothing")
    except KeyboardInterrupt:
        log("Exit signal given again - killing the run in progress")
        script("loop.py", "loop-stop")
    finally:
        stop.set()
        board.end()
        restore_terminal()
        with children_lock:
            for process in list(children):
                kill(process)
        if bookkeeper_sessions:
            script("token-usage.py", "--loop", str(board.loop), "--bookkeeper", *bookkeeper_sessions)


if __name__ == "__main__":
    main()
