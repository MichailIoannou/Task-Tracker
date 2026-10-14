"""Live status block of scripts/run-loop.py: which agents run (confirmed from their transcripts) and the usage.

Costs no tokens. Everything shown is read from files Claude Code already writes:
  ~/.claude/projects/<project>/<session>.jsonl                      a `claude -p` process (model + effort of its last turn)
  ~/.claude/projects/<project>/<session>/subagents/agent-*.jsonl    the sub-agents that process spawned
Detection is best effort: if the layout changes, the rows fall back to the configured values / "none".
"""
import json
import os
import re
import shutil
import sys
import threading
import time
from collections import Counter
from datetime import datetime
from pathlib import Path

from loop import DIR, MAX_USAGE, MAX_WEEKLY, STATE, USAGE, WRAPUP, entries, used  # the figure `loop.py next-run` decides by

SPINNER = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏"
ACTIVE = 20  # seconds without a transcript write after which a sub-agent counts as stopped
TAIL = 65536
HISTORY = 1200  # seconds of readings the per-second rate is averaged over: the last 20 minutes (about four readings)
MIN_SPAN = 120  # a rate needs two readings at least this far apart: the figure moves in whole-percent steps, so
                # one step over a few seconds would read as a huge rate (130 % within the first 5 minutes)
MAX_AGE = 330  # seconds a reading may be extrapolated: a little over the poll interval, so a stale one cannot run away


COLOR = sys.stdout.isatty() and not os.environ.get("NO_COLOR")
if COLOR and os.name == "nt":  # the Windows console obeys ANSI codes only when asked to (flag 4 of its mode)
    import ctypes
    import msvcrt
    _console, _mode = msvcrt.get_osfhandle(sys.stdout.fileno()), ctypes.c_ulong()
    if ctypes.windll.kernel32.GetConsoleMode(_console, ctypes.byref(_mode)):
        ctypes.windll.kernel32.SetConsoleMode(_console, _mode.value | 4)
RED, GREEN, YELLOW, MAGENTA, CYAN, GREY, WHITE = "31", "32", "33", "35", "36", "38;5;250", "97"
WARN = 15  # points below a usage limit from which its bar is yellow
ANSI = re.compile(r"\033\[[0-9;]*m")
WIDTH = 64  # of the rule above the block
FLASH = 0.8  # seconds a count keeps its colour after it changed
BAR = 24


def paint(text, *codes):
    """`text` in the given ANSI styles; plain when the output is not a terminal or NO_COLOR is set."""
    return f"\033[{';'.join(codes)}m{text}\033[0m" if COLOR and codes else str(text)


def fit(line, columns):
    """`line` cut to `columns` visible characters: a wrapped line would break the redraw, which counts lines."""
    if len(ANSI.sub("", line)) <= columns:
        return line
    out, seen, at = [], 0, 0
    while at < len(line) and seen < columns - 1:
        m = ANSI.match(line, at)
        if m:
            out.append(m[0])
            at = m.end()
        else:
            out.append(line[at])
            seen, at = seen + 1, at + 1
    return "".join(out) + "…" + ("\033[0m" if COLOR else "")


def bar(fraction, color=WHITE):
    filled = max(0, min(BAR, round(BAR * fraction)))
    return paint("█" * filled + "░" * (BAR - filled), color)


def level(pct, limit):
    """White, yellow from WARN points below the limit, red from the limit."""
    return RED if pct >= limit else YELLOW if pct >= limit - WARN else WHITE


def label(text):
    return paint(f"{text:<8}", WHITE)


def paint_log(message):
    """A log line: white, but red for a stop or a kill and yellow for a wrap-up."""
    for words, color in ((("STOP", "kill", "ran over", "could not"), RED), (("Exit signal", "wrap", "stalled"), YELLOW)):
        if any(w in message for w in words):
            return paint(message, color)
    return paint(message, WHITE)


def short_model(model):
    """claude-opus-5-5 -> opus 5.5; `opus` stays `opus`."""
    m = re.match(r"claude-([a-z]+)-(\d+)(?:-(\d+))?", model or "")
    return f"{m[1]} {m[2]}.{m[3]}" if m and m[3] else (f"{m[1]} {m[2]}" if m else model or "?")


def last_turn(path):
    """(model, effort) of the last assistant line of a transcript, read from its tail; (None, None) if unknown."""
    try:
        with open(path, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - TAIL))
            lines = f.read().decode("utf-8", "replace").splitlines()
    except OSError:
        return None, None
    for line in reversed(lines):
        if '"type":"assistant"' not in line:
            continue
        try:
            d = json.loads(line)
        except ValueError:
            continue
        return (d.get("message") or {}).get("model") or d.get("requestedModel"), d.get("effort")
    return None, None


def section(text, heading):
    """The lines under `## heading`, up to the next `## `."""
    m = re.search(rf"^## {re.escape(heading)}[ \t]*$(.*?)(?=^## |\Z)", text, re.M | re.S)
    return m[1].splitlines() if m else []


def count(lines, pattern):
    return sum(1 for line in lines if re.match(pattern, line))


ENTRY = r"### \["  # an entry of TASKS.md / COMPLETED-TASKS.md
QUESTION = r"(- )?\[\d{4}-\d\d-\d\d"  # an Agent Question of LIVE-NOTES.md
BULLET = r"- \S"


class Board:
    def __init__(self, root, interactive=None, console=None):
        self.root = root
        self.projects = Path.home() / ".claude" / "projects" / re.sub(r"[^A-Za-z0-9]", "-", str(root))
        self.tty = sys.stdout.isatty() if interactive is None else interactive
        self.lock = threading.RLock()
        self.agents = {}  # role -> {configured, session, process, started}
        self.run = None
        self.loop = None
        self.waiting = False  # or the reason no run is started, shown in the header (yellow when it starts with "stalled")
        self.hours = None
        self.max_usage = None
        self.started = time.time()
        self.readings = []  # (time, {window: pct}) of real figures
        self.last_read = None
        self.baseline = None  # entries of COMPLETED-TASKS.md when the loop started
        self.files = {}  # file name -> (mtime, text)
        self.drawn = 0
        self.stop = threading.Event()
        self.cache = {}
        self.shown = {}  # count name -> (value, when it last changed)
        self.console = console  # the folder `save` writes the console to; None (the demo) saves nothing
        self.said = []  # every log line so far, for that file

    # --- registry -----------------------------------------------------------------------------------------
    def declare(self, role, model, effort):
        """An always-visible agent: shown as idle until a process is registered for it."""
        with self.lock:
            self.agents[role] = {"configured": (model, effort), "session": None, "process": None, "seen": None}

    def start(self, role, session, process):
        with self.lock:
            self.agents[role].update(session=session, process=process, seen=None)

    def set_run(self, n, hours=None):
        with self.lock:
            try:
                state = json.loads(STATE.read_text(encoding="utf-8"))
                self.loop, self.started = state.get("loop"), state.get("started", self.started)
                self.hours = state.get("hours", self.hours)
                self.max_usage = state.get("max_usage", self.max_usage)
            except (OSError, ValueError):
                pass
            if self.baseline is None:
                self.baseline = count(self.text("COMPLETED-TASKS.md").splitlines(), ENTRY)
            self.run = n
            if hours is not None:
                self.hours = hours

    # --- files --------------------------------------------------------------------------------------------
    def text(self, name):
        """A file of `Project Overview/`, re-read only when it changed."""
        path = DIR / name
        try:
            mtime = path.stat().st_mtime
            if self.files.get(name, (None,))[0] != mtime:
                self.files[name] = (mtime, path.read_text(encoding="utf-8"))
            return self.files[name][1]
        except OSError:
            return ""

    def counts(self):
        tasks, blocked_tasks = entries("TASKS.md")
        goals, blocked_goals = entries("GOALS.md")
        done = max(0, count(self.text("COMPLETED-TASKS.md").splitlines(), ENTRY) - (self.baseline or 0))
        notes = self.text("LIVE-NOTES.md")
        return {
            "tasks": done + tasks + blocked_tasks, "done": done, "blocked_tasks": blocked_tasks,
            "goals": goals + blocked_goals, "blocked_goals": blocked_goals,
            "bugs": count(section(notes, "Bugs"), BULLET), "observations": count(section(notes, "Observations"), BULLET),
            "questions": count(section(notes, "Agent Questions"), QUESTION),
            "suggestions": count(section(notes, "Future Enhancements and Suggestions"), QUESTION),
            "unverified": count(section(self.text("PENDING-VERIFICATION.md"), "Pending"), BULLET),
        }

    def figure(self, name, value, color):
        """A count in white; in `color` for FLASH seconds after it changed."""
        now = time.time()
        old = self.shown.get(name)
        if old is None or old[0] != value:
            old = self.shown[name] = (value, now if old else 0)
        return paint(value, color if now - old[1] < FLASH else WHITE)

    def metrics(self):
        c = self.counts()
        n = lambda name, color: self.figure(name, c[name], color)
        w = lambda text: paint(text, WHITE)
        return [
            f"  {label('Tasks')}{n('tasks', CYAN)}{w(' total · ')}{n('done', GREEN)}{w(' done · ')}{n('blocked_tasks', RED)}{w(' blocked')}",
            f"  {label('Goals')}{n('goals', CYAN)}{w(' open · ')}{n('blocked_goals', RED)}{w(' blocked')}",
            f"  {label('Inbox')}{n('bugs', YELLOW)}{w(' bugs · ')}{n('observations', YELLOW)}{w(' observations · ')}"
            f"{n('questions', MAGENTA)}{w(' agent questions · ')}{n('suggestions', MAGENTA)}{w(' suggestions')}",
            f"  {label('Verify')}{n('unverified', YELLOW)}{w(' fixes pending verification')}",
        ]

    # --- usage --------------------------------------------------------------------------------------------
    def read_usage(self):
        """Take a new reading from usage.json (the file `loop.py next-run` reads), if it holds one we have not seen."""
        path = USAGE
        try:
            usage = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return
        stamp = usage.get("read_at")
        if stamp == self.last_read:
            return
        self.last_read = stamp
        now = time.time()
        reading = {w: used(usage, w) for w in ("five_hour", "seven_day")}
        self.readings = [(t, r) for t, r in self.readings if now - t < HISTORY]
        self.readings.append((now, {w: p for w, p in reading.items() if p is not None}))

    def estimate(self, window):
        """Estimated % of a limit: the last reading plus the average rate per second since the oldest reading in
        the last 20 minutes that is at least MIN_SPAN older (no rate, so the plain reading, before that)."""
        with self.lock:
            self.read_usage()
            same = [(t, r[window]) for t, r in self.readings if window in r]
            if not same:
                return None
            t1, p1 = same[-1]
            t0, p0 = next(((t, p) for t, p in same if t1 - t >= MIN_SPAN), (t1, p1))
            rate = max(0.0, (p1 - p0) / (t1 - t0)) if t1 > t0 else 0.0
            age = min(time.time() - t1, MAX_AGE)
            return p1 + rate * age

    # --- detection ----------------------------------------------------------------------------------------
    def transcript(self, session):
        return self.projects / f"{session}.jsonl"

    def confirmed(self, path):
        """Cached last_turn: re-read only when the file changed."""
        try:
            st = path.stat()
        except OSError:
            return None, None, None
        key = (st.st_mtime, st.st_size)
        hit = self.cache.get(path)
        if not hit or hit[0] != key:
            hit = self.cache[path] = (key, last_turn(path))
        return (*hit[1], st.st_mtime)

    def describe(self, agent):
        """('model/effort', confirmed?) from the transcript, else the configured values."""
        model, effort, _ = self.confirmed(self.transcript(agent["session"])) if agent["session"] else (None,) * 3
        if model:
            agent["seen"] = (model, effort)
        if agent["seen"]:
            return f"{short_model(agent['seen'][0])}/{agent['seen'][1] or '?'}", True
        return f"{agent['configured'][0]}/{agent['configured'][1]}", False

    def task_agents(self, orchestrator):
        """(running labels, finished count) of the sub-agents of the Orchestrator's session."""
        if not orchestrator["session"]:
            return [], 0
        running, finished = [], 0
        alive = orchestrator["process"] is not None and orchestrator["process"].poll() is None
        for jsonl in (self.projects / orchestrator["session"] / "subagents").glob("agent-*.jsonl"):
            model, effort, mtime = self.confirmed(jsonl)
            if mtime is None:
                continue
            if alive and time.time() - mtime < ACTIVE:
                if not model:
                    try:
                        meta = json.loads(jsonl.with_suffix(".meta.json").read_text(encoding="utf-8"))
                        model, effort = meta.get("model"), meta.get("effort")
                    except (OSError, ValueError):
                        pass
                running.append(f"{short_model(model)}/{effort or '?'}")
            else:
                finished += 1
        return running, finished

    # --- drawing ------------------------------------------------------------------------------------------
    def lines(self, tick):
        columns = shutil.get_terminal_size((WIDTH + 16, 24)).columns
        return [fit(line, columns) for line in self.block(tick)]

    def block(self, tick):
        """The status block, uncut."""
        spin = SPINNER[tick % len(SPINNER)]
        w = lambda text: paint(text, WHITE)
        out = []
        with self.lock:
            elapsed = int(time.time() - self.started)
            total = (self.hours or 0) * 3600
            left = max(0, int(total - elapsed))
            clock = f"{left // 3600}h{left % 3600 // 60:02d}m{left % 60:02d}s" if left >= 3600 else f"{left // 60:02d}m{left % 60:02d}s"
            state = (paint(" · wrapping up", YELLOW) if WRAPUP.exists()
                     else paint(f" · {self.waiting} {spin}", YELLOW if self.waiting.startswith("stalled") else WHITE)
                     if self.waiting else "")
            out.append(w("━" * WIDTH))
            out.append(w(f"LOOP {self.loop or '-'} · RUN {self.run if self.run is not None else '-'}") + state)
            out.append(f"  {label('Time')}{bar(elapsed / total if total else 0)}"
                       + w(f"  {clock} left · {elapsed // 3600}:{elapsed % 3600 // 60:02d} elapsed"))
            for window, name in (("five_hour", "5h use"), ("seven_day", "7d use")):
                est = self.estimate(window)
                limit = (self.max_usage or MAX_USAGE) if window == "five_hour" else MAX_WEEKLY
                if est is None:
                    out.append(f"  {label(name)}{bar(0)}  {paint('reading…', GREY)}")
                else:
                    color = level(est, limit)
                    out.append(f"  {label(name)}{bar(est / 100, color)}  {paint(f'{est:.2f}%', color)}"
                               + paint(f" · stops at {limit:.0f}%", GREY))
            out.append("")
            for role, agent in self.agents.items():
                proc = agent["process"]
                running = proc is not None and proc.poll() is None
                model, _ = self.describe(agent)
                out.append(w(f"  {'●' if running else '○'} {role:<13} {model:<18} {f'running {spin}' if running else 'idle'}"))
            orchestrator = self.agents.get("Orchestrator")
            running, finished = self.task_agents(orchestrator) if orchestrator else ([], 0)
            if running:
                counts = ", ".join(f"{n}× {k}" if n > 1 else k for k, n in Counter(running).items())
                what = f"{len(running)} running {spin} {counts}"
            else:
                what = "none running"
            out.append(w(f"  {'●' if running else '○'} {'Task agents':<13} {what} · ")
                       + self.figure("agents_done", finished, GREEN) + w(" done"))
            out.append("")
            out += self.metrics()
        return out

    def clear(self):
        if self.drawn:
            sys.stdout.write(f"\033[{self.drawn}F\033[J")
            self.drawn = 0

    def draw(self, tick):
        with self.lock:
            self.clear()
            block = self.lines(tick)
            sys.stdout.write("\n".join(block) + "\n")
            sys.stdout.flush()
            self.drawn = len(block)

    def log(self, message):
        with self.lock:
            self.clear()
            stamp = f"{datetime.now():%H:%M:%S}"
            print(f"{paint(stamp, GREY)} {paint_log(message)}", flush=True)
            self.said.append(f"{stamp} {message}")
            self.save()

    def save(self, ended=False):
        """Write `Console-<loop>.txt`: every log line so far and the status block as it is now, for the review of
        the loop (Loop-Analysis.md). Rewritten at every log line, so a loop that is killed leaves its last one."""
        if not self.console or not self.loop:
            return
        state = "the loop ended" if ended else "the loop had not ended: the file is rewritten at every log line"
        text = [f"Loop {self.loop}, started {datetime.fromtimestamp(self.started):%Y-%m-%d %H:%M}: the console of"
                " scripts/run-loop.py, written by the script.", "", *self.said, "",
                f"Status at {datetime.now():%H:%M:%S} ({state}):", *(ANSI.sub("", line) for line in self.block(0))]
        try:
            (self.console / f"Console-{self.loop}.txt").write_text("\n".join(text) + "\n", encoding="utf-8")
        except OSError:
            pass

    def redraw(self):
        tick = 0
        while not self.stop.wait(0.2):
            tick += 1
            self.draw(tick)

    def summary(self):
        """What stays on the screen when the loop is over: a rule, one line on the loop, and the counts."""
        w = lambda text: paint(text, WHITE)
        elapsed = int(time.time() - self.started)
        usage = [f"{name} {est:.0f}%" for name, est in (("5h", self.estimate("five_hour")), ("7d", self.estimate("seven_day")))
                 if est is not None]
        head = [f"LOOP {self.loop or '-'} ENDED", f"{self.run or 0} run(s)",
                f"{elapsed // 3600}:{elapsed % 3600 // 60:02d} elapsed", *usage]
        self.shown.clear()  # no flash colours: every count in white
        return [w("━" * WIDTH), w(" · ".join(head)), *self.metrics()]

    def begin(self):
        """A rule between what was chosen and the log lines, then the live block."""
        print(paint("━" * WIDTH, WHITE), flush=True)
        if self.tty:
            threading.Thread(target=self.redraw, daemon=True).start()

    def end(self):
        self.stop.set()
        with self.lock:
            self.clear()
            print("\n".join(self.summary()), flush=True)
            self.save(ended=True)
