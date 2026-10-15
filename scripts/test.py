#!/usr/bin/env python3
"""One command for the test suites; prints one line per suite and the tail of the output of a failing one.

  scripts/test.py [fast|ui|all] [--only name,name]     (default: fast)

  fast  check    svelte-check (no `svelte-kit sync`, which would reload a running `tauri dev`)
        vitest   bunx vitest run
        cargo    cargo test in src-tauri
        prettier  prettier --check src
        rustfmt   cargo fmt --check
  ui    ui       Playwright, desktop + phone projects (own dev servers on 4310/4311; one run at a time,
                 and nobody may save files under src/ meanwhile — see LOOP.md: the whole suite once per run, by
                 the Orchestrator). `scripts/test.py ui e2e/desktop/timeline.spec.ts …` runs only the named
                 spec files (an evaluator checking one view).

Exit status 1 when any suite failed.
"""
import os
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUITES = {
    "check": (["bunx", "svelte-check", "--tsconfig", "./tsconfig.json", "--output", "machine"], ROOT, "fast"),
    "vitest": (["bunx", "vitest", "run"], ROOT, "fast"),
    "cargo": (["cargo", "test", "--quiet"], ROOT / "src-tauri", "fast"),
    "prettier": (["bunx", "prettier", "--check", "src"], ROOT, "fast"),
    "rustfmt": (["cargo", "fmt", "--check"], ROOT / "src-tauri", "fast"),
    "ui": (["bunx", "playwright", "test", "--reporter=line"], ROOT, "ui"),
}


def main():
    args = sys.argv[1:]
    only = None
    if "--only" in args:
        i = args.index("--only")
        only = args[i + 1].split(",")
        del args[i : i + 2]
        unknown = [n for n in only if n not in SUITES]
        if unknown:
            sys.exit(f"unknown suite(s) for --only: {', '.join(unknown)} (known: {', '.join(SUITES)})")
    specs = [a for a in args if a.endswith(".ts")]
    args = [a for a in args if a not in specs]
    group = args[0] if args else ("ui" if specs else "fast")
    chosen = [n for n, (_, _, g) in SUITES.items() if (only and n in only) or (not only and group in (g, "all"))]
    failed = 0
    for name in chosen:
        command, cwd, _ = SUITES[name]
        if name == "ui":
            command = command + specs
        start = time.time()
        env = dict(os.environ)
        if name == "ui" and sys.platform == "win32":
            env.setdefault("PW_CHANNEL", "msedge")  # Playwright's own Chromium is not installed here
        result = subprocess.run(command, cwd=cwd, capture_output=True, text=True, stdin=subprocess.DEVNULL, env=env)
        ok = result.returncode == 0
        failed += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {name} ({time.time() - start:.0f}s)")
        if not ok:
            output = re.sub(r"\x1b\[[0-9;]*m|\x1b\(B", "", result.stdout + result.stderr).strip().splitlines()
            print("\n".join("     " + line for line in output[-40:]))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
