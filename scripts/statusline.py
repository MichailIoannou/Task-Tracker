#!/usr/bin/env python3
"""Claude Code status line for this project (set in ".claude/settings.json").

Claude Code pipes the session's state to this script as JSON, including how much of the plan's
5-hour and weekly limits is used. That is the only place the figure is handed out, so it is kept
in ".claude/usage.json" for `scripts/loop.py next-run`, which decides whether another run may start.
What is printed becomes the status line.
"""
import json
import os
import sys
import time
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / ".claude" / "usage.json"
LOOP_FRESH = 600  # seconds a reading taken by a running loop (run-loop.py, every 5 min) is left alone


def loop_reading():
    """True while usage.json holds a recent reading of a running loop. The figure piped to this script is the one
    this session got with its last reply, which may be an hour old, and it would be stamped as read now."""
    try:
        last = json.loads(OUT.read_text(encoding="utf-8"))
        return last.get("by") == "loop" and time.time() - last["read_at"] < LOOP_FRESH
    except (OSError, ValueError, KeyError, TypeError):
        return False


def main():
    try:
        state = json.load(sys.stdin)
    except json.JSONDecodeError:
        return
    limits = state.get("rate_limits") or {}
    parts = [(state.get("model") or {}).get("display_name") or ""]
    for key, label in (("five_hour", "5h"), ("seven_day", "week")):
        used = (limits.get(key) or {}).get("used_percentage")
        if used is not None:
            parts.append(f"{label} {used:.0f}%")
    if len(parts) > 1 and not loop_reading():  # never replace a known figure with nothing
        tmp = OUT.with_name(OUT.name + ".tmp")
        tmp.write_text(json.dumps({"read_at": int(time.time()), **limits}), encoding="utf-8")
        os.replace(tmp, OUT)
    print(" · ".join(p for p in parts if p))


if __name__ == "__main__":
    main()
