#!/usr/bin/env python3
"""Archive old entries of "Project Overview/COMPLETED-TASKS.md".

  scripts/archive-completed.py [--keep-days N] [--all] [--dry-run]

Moves every finished task / reached goal completed more than N days ago (default 0: everything
completed before today) to "Project Overview/Archive/Completed/<completion day>.md", one file per
day, in the order they were completed. The archive is written before the source is trimmed, so a
crash can at worst leave an entry in both places, never in neither. `--all` also moves today's
entries: `scripts/run-loop.py` does that when a loop starts, so the file shows one loop's work.
"""
import re
import sys
from datetime import date, timedelta

from loop import DIR, read, write

SOURCE = "COMPLETED-TASKS.md"
ENTRY = re.compile(r"^### \[(\d{4}-\d{2}-\d{2})[^\]]*\] .*\n(?:.*\n?)*?(?=^### \[|\Z)", re.M)
DONE = re.compile(r"^(?:Completed|Goal reached) (\d{4}-\d{2}-\d{2})", re.M)


def main():
    args = sys.argv[1:]
    dry = "--dry-run" in args
    keep = int(args[args.index("--keep-days") + 1]) if "--keep-days" in args else 0
    cutoff = (date.today() - timedelta(days=keep)).isoformat()  # entries of this day and later stay
    if "--all" in args:
        cutoff = "9999"

    text = read(SOURCE)
    entries = list(ENTRY.finditer(text))
    if not entries:
        print("archive: no entries in", SOURCE)
        return
    head = text[: entries[0].start()]
    by_day, kept = {}, []
    for m in entries:
        done = DONE.search(m.group(0))
        day = done.group(1) if done else m.group(1)  # no completion line: the creation day
        (by_day.setdefault(day, []) if day < cutoff else kept).append(m.group(0).strip("\n"))
    moved = sum(len(v) for v in by_day.values())
    if not moved:
        print("archive: nothing to move" if "--all" in args else f"archive: nothing completed before {cutoff}")
        return
    for day, items in sorted(by_day.items()):
        print(f"archive: {len(items):3} entr{'y' if len(items) == 1 else 'ies'} -> Archive/Completed/{day}.md")
    if dry:
        print(f"archive: dry run, {moved} would move, {len(kept)} would stay")
        return
    (DIR / "Archive" / "Completed").mkdir(parents=True, exist_ok=True)
    for day, items in sorted(by_day.items()):
        name = f"Archive/Completed/{day}.md"
        old = read(name).rstrip("\n") if (DIR / name).exists() else f"# Task Tracker - Completed Tasks, {day}"
        write(name, old + "\n\n" + "\n\n".join(items) + "\n")
    write(SOURCE, head.rstrip("\n") + "\n\n" + "\n\n".join(kept) + ("\n" if kept else ""))
    print(f"archive: {moved} moved, {len(kept)} left in {SOURCE}")


if __name__ == "__main__":
    main()
