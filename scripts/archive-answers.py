#!/usr/bin/env python3
"""Archive old lines of "Project Overview/ANSWERS.md" (answered questions).

  scripts/archive-answers.py [--keep-days N] [--dry-run]

Moves every answer line dated more than N days ago (default 0: everything before today) to
"Project Overview/Archive/Answers/<day>.md", one file per day. Archived answers still count:
search them together with the live file, `grep -r -i -E '<words>' "Project Overview/ANSWERS.md"
"Project Overview/Archive/Answers"`. The archive is written before the source is trimmed.
"""
import re
import sys
from datetime import date, timedelta

from loop import DIR, read, write

SOURCE = "ANSWERS.md"
LINE = re.compile(r"^- (\d{4}-\d{2}-\d{2}) \|")


def main():
    args = sys.argv[1:]
    dry = "--dry-run" in args
    keep = int(args[args.index("--keep-days") + 1]) if "--keep-days" in args else 0
    cutoff = (date.today() - timedelta(days=keep)).isoformat()  # lines of this day and later stay

    by_day, kept = {}, []
    for line in read(SOURCE).splitlines():
        m = LINE.match(line)
        if m and m.group(1) < cutoff:
            by_day.setdefault(m.group(1), []).append(line)
        else:
            kept.append(line)  # the header, and the answers that stay
    moved = sum(len(v) for v in by_day.values())
    if not moved:
        print(f"archive: no answers dated before {cutoff}")
        return
    for day, lines in sorted(by_day.items()):
        print(f"archive: {len(lines):3} answer(s) -> Archive/Answers/{day}.md")
    if dry:
        print(f"archive: dry run, {moved} would move")
        return
    (DIR / "Archive" / "Answers").mkdir(parents=True, exist_ok=True)
    for day, lines in sorted(by_day.items()):
        name = f"Archive/Answers/{day}.md"
        old = read(name).rstrip("\n") if (DIR / name).exists() else f"# Task Tracker - Answered Questions, {day}\n"
        write(name, old + "\n" + "\n".join(lines) + "\n")
    write(SOURCE, "\n".join(kept).rstrip("\n") + "\n")
    print(f"archive: {moved} moved to Archive/Answers/")


if __name__ == "__main__":
    main()
