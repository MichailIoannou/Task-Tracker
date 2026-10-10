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
    if len(parts) > 1:  # never replace a known figure with nothing
        tmp = OUT.with_name(OUT.name + ".tmp")
        tmp.write_text(json.dumps({"read_at": int(time.time()), **limits}), encoding="utf-8")
        os.replace(tmp, OUT)
    print(" · ".join(p for p in parts if p))


if __name__ == "__main__":
    main()
