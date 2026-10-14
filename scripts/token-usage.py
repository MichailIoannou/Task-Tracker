#!/usr/bin/env python3
"""Write the token usage of a Claude Code session ("run") to "Project Overview/Token Usage/<YYYY-MM-DD>.md".

Usage: scripts/token-usage.py [--usage 5h-before 5h-after 7d-before 7d-after] [session-id [label]]   (default: the most recently used session; the label
replaces "Orchestrator" in the table)
       scripts/token-usage.py --loop L --run N <session-id>          one run of loop L (run-loop.py)
       scripts/token-usage.py --loop L --bookkeeper <session-id>...  all Bookkeeper passes of loop L, one section
With --loop the day's file groups the sections under "Loop L" and ends them with a "Loop L total" table
(a row per run and one for the Bookkeeper), rebuilt after every call.

Claude Code already records the usage of every API call in its transcripts
(~/.claude/projects/<project>/<session>.jsonl for the orchestrator, <session>/subagents/ for each
sub-agent), so nothing has to be emitted by the agents themselves: this only adds it up.
Running it again for the same session replaces that session's section.

A loop started by the Scheduler is one session: the Scheduler is the session itself, every run is an
Orchestrator it spawned, and the agents of a run are that Orchestrator's own sub-agents (the
transcript's meta file names the parent). Each run gets a subtotal row.
"""
import json
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRANSCRIPTS = Path.home() / ".claude" / "projects" / re.sub(r"[^A-Za-z0-9]", "-", str(ROOT))  # as loop_status.py
OUT_DIR = ROOT / "Project Overview" / "Token Usage"
FIELDS = ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")


def read(path):
    """One agent's totals. A streamed API call is written several times; the last copy counts."""
    calls, times, effort = {}, [], ""
    written = {}  # per call: characters of content, and whether a final usage record was seen
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            entry = json.loads(line)
        except json.JSONDecodeError:
            continue
        if entry.get("timestamp"):
            times.append(entry["timestamp"])
        message = entry.get("message")
        if entry.get("type") == "assistant" and isinstance(message, dict) and message.get("usage"):
            call = message.get("id")
            calls[call] = message
            effort = entry.get("effort") or effort
            chars, final = written.get(call, (0, False))
            content = json.dumps(message.get("content", ""), ensure_ascii=False)
            written[call] = (chars + len(content), final or bool(message.get("stop_reason")))
    usage = {f: sum(m["usage"].get(f) or 0 for m in calls.values()) for f in FIELDS}
    # Some transcripts keep only the usage sent when a reply STARTS, where the output count is a
    # few tokens. Such a call's output is estimated from what it wrote (about 4 characters a token).
    estimated = False
    for call, (chars, final) in written.items():
        recorded = calls[call]["usage"].get("output_tokens") or 0
        if not final and chars // 4 > recorded:
            usage["output_tokens"] += chars // 4 - recorded
            estimated = True
    models = sorted({m.get("model", "?") for m in calls.values()})
    local = [datetime.fromisoformat(t.replace("Z", "+00:00")).astimezone() for t in (min(times), max(times))] if times else []
    return {"calls": len(calls), "model": ", ".join(models), "effort": effort, "times": local,
            "estimated": estimated, **usage}


def duration(times):
    """"1h02m03s", or "2m03s" under an hour; blank without times."""
    if not times:
        return ""
    seconds = round((times[1] - times[0]).total_seconds())
    hours, rest = divmod(seconds, 3600)
    minutes, seconds = divmod(rest, 60)
    return f"{hours}h{minutes:02}m{seconds:02}s" if hours else f"{minutes}m{seconds:02}s"


def usage_text(u):
    """"5h +2.0% · 7d +0.4%" from (five_hour before, after, seven_day before, after); blank when unknown or the window reset."""
    if not u:
        return ""
    parts = [f"{label} {after - before:+.1f}%" for label, before, after in (("5h", u[0], u[1]), ("7d", u[2], u[3]))
             if after >= before]
    return " · ".join(parts)


def row(name, a, usage=None):
    total = sum(a[f] for f in FIELDS)
    span = f"{a['times'][0]:%H:%M}-{a['times'][1]:%H:%M}" if a["times"] else ""
    numbers = [f"{a[f]:,}" for f in FIELDS]
    if a["estimated"]:
        numbers[-1] = "~" + numbers[-1]
    cells = [name, f"{a['model']} / {a['effort']}", span, duration(a["times"]), a["calls"], *numbers, f"{total:,}", usage_text(usage or a.get("usage"))]
    return "| " + " | ".join(str(c) for c in cells) + " |"


HEADER = [
    "| Agent | Model / effort | Time | Duration | API calls | Input | Cache write | Cache read | Output | Total | Usage |",
    "| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
]
EXPLAIN = ("Tokens are summed over the agent's API calls; \"cache read\" is the context re-sent on each call (billed at "
           "a fraction of the input price), \"cache write\" is context stored for later calls. An output marked `~` is "
           "estimated from the text written, because the transcript did not keep the final count.")


def add_usage(everyone):
    """Summed change of the members' (before, after) readings, as a (0, delta, 0, delta) pair; None if none has one."""
    known = [a["usage"] for a in everyone if a.get("usage")]
    if not known:
        return None
    five = sum(max(u[1] - u[0], 0) for u in known)
    seven = sum(max(u[3] - u[2], 0) for u in known)
    return [0.0, five, 0.0, seven]


def add(everyone):
    return {"usage": add_usage(everyone), **{f: sum(a[f] for a in everyone) for f in FIELDS}, "calls": sum(a["calls"] for a in everyone),
            "model": "", "effort": "", "estimated": any(a["estimated"] for a in everyone),
            "times": [min(a["times"][0] for a in everyone), max(a["times"][1] for a in everyone)] if everyone and all(a["times"] for a in everyone) else []}


def analyse(session_id, label):
    """One `claude -p` session and its sub-agents: the table rows, the total and the time span; None if it made no call."""
    orchestrator = read(TRANSCRIPTS / f"{session_id}.jsonl")
    if not orchestrator["times"]:
        return None
    agents, children = [], {}  # children: parent agent id (None = the session itself) -> its agents
    for path in sorted((TRANSCRIPTS / session_id / "subagents").glob("agent-*.jsonl")):
        meta_path = path.with_name(path.stem + ".meta.json")
        meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
        agent = read(path)
        if agent["calls"]:
            agent["id"], agent["name"] = path.stem[len("agent-"):], meta.get("description", path.stem)
            agents.append(agent)
            children.setdefault(meta.get("parentAgentId"), []).append(agent)
    for group in children.values():
        group.sort(key=lambda a: a["times"][0])

    def tree(agent, depth):
        below = [a for child in children.get(agent["id"], []) for a in tree(child, depth + 1)]
        return [(depth, agent), *below]

    nested = any(a["id"] in children for a in agents)
    rows = []
    for top in children.get(None, []):
        branch = tree(top, 1)
        rows += [row("&nbsp;&nbsp;" * (depth - 1) + f"└ {a['name']}", a) for depth, a in branch]
        if len(branch) > 1:  # an Orchestrator with its agents: one run
            rows.append(row(f"**= {top['name']}**", add([a for _, a in branch])).replace("|  /  |", "|  |"))
    total = add([orchestrator] + agents)
    return {"first": row("Scheduler" if nested else label, orchestrator), "rows": rows, "total": total, "nested": nested,
            "times": orchestrator["times"], "agents": len(agents)}


def put(text, opening, closing, lines):
    """Replace the section between the markers, or append it."""
    if opening in text:
        text = text[: text.index(opening)].rstrip("\n") + "\n" + text[text.index(closing) + len(closing):]
    return text.rstrip("\n") + "\n\n" + "\n".join(lines) + "\n"


def usage_comment(a):
    return " " + " ".join(map(str, a["usage"])) if a.get("usage") else ""


def totals_comment(loop, key, a):
    return f"<!-- tot {loop} {key} {a['calls']} {' '.join(str(a[f]) for f in FIELDS)} {int(a['estimated'])}{usage_comment(a)} -->"


def loop_total(text, loop):
    """The "Loop N total" block: one row per run (and the Bookkeeper), summed from the sections already written."""
    found = {}
    for m in re.finditer(rf"<!-- tot {loop} (\S+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d)((?: [\d.]+){{4}})? -->", text):
        found[m[1]] = m
    if not found:
        return None
    rows, parts = [], []
    for key in sorted(found, key=lambda k: (k == "bookkeeper", int(k[4:]) if k.startswith("run-") else 0)):
        m = found[key]
        part = {"calls": int(m[2]), **dict(zip(FIELDS, map(int, m.groups()[2:6]))), "estimated": bool(int(m[7])),
                "usage": [float(x) for x in m[8].split()] if m[8] else None,
                "model": "", "effort": "", "times": []}
        parts.append(part)
        rows.append(row("Run " + key[4:] if key.startswith("run-") else "Bookkeeper (all passes)", part).replace("|  /  |", "|  |"))
    open_, close = f"<!-- loop-total {loop} -->", f"<!-- /loop-total {loop} -->"
    lines = [open_, f"### Loop {loop} total", "", "| | | | | API calls | Input | Cache write | Cache read | Output | Total | Usage |",
             "| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |", *rows,
             row(f"**Loop {loop}**", add(parts)).replace("|  /  |", "|  |"), close]
    return lines


def main():
    args = sys.argv[1:]
    loop = None
    if "--loop" in args:
        i = args.index("--loop")
        loop = args[i + 1]
        del args[i : i + 2]
    run = None
    if "--run" in args:
        i = args.index("--run")
        run = args[i + 1]
        del args[i : i + 2]
    usage = None  # --usage FIVE_BEFORE FIVE_AFTER SEVEN_BEFORE SEVEN_AFTER: the plan's used % around the run
    if "--usage" in args:
        i = args.index("--usage")
        usage = [float(x) for x in args[i + 1 : i + 5]]
        del args[i : i + 5]
    bookkeeper = "--bookkeeper" in args
    args = [a for a in args if a != "--bookkeeper"]
    if not args:
        args = [max(TRANSCRIPTS.glob("*.jsonl"), key=lambda p: p.stat().st_mtime).stem]

    if bookkeeper:  # every pass of the loop's Bookkeeper in one section
        passes = [(a, analyse(a, "Bookkeeper")) for a in args]
        passes = [(a, x) for a, x in passes if x]
        if not passes:
            sys.exit("token-usage: no API calls found for the Bookkeeper")
        start = min(x["times"][0] for _, x in passes)
        total = add([x["total"] for _, x in passes])
        run_id, key, title = f"bookkeeper-{loop}", "bookkeeper", f"### Bookkeeper · {len(passes)} passes"
        body = [row(f"Pass {x['times'][0]:%H:%M}", x["total"]).replace("|  /  |", "|  |") for _, x in sorted(passes, key=lambda p: p[1]["times"][0])]
        table = [*HEADER, *body, row("**Bookkeeper total**", total).replace("|  /  |", "|  |")]
        intro = ""
    else:
        result = analyse(args[0], f"Orchestrator run {run}" if run else "Orchestrator")
        if not result:
            sys.exit(f"token-usage: no API calls found in {args[0]}")
        start, end = result["times"]
        total = result["total"]
        total["usage"] = usage
        run_id, key = args[0], f"run-{run}"
        label = ("LOOP" if result["nested"] else "RUN") + f" {start:%H:%M} - {end:%H:%M}"
        title = f"### Run {run} · {start:%H:%M} - {end:%H:%M}" if loop else f"## {label}"
        table = [*HEADER, result["first"], *result["rows"],
                 row("**Loop total**" if result["nested"] else "**Run total**", total).replace("|  /  |", "|  |")]
        intro = f"Session `{args[0]}`. {EXPLAIN}"

    lines = [f"<!-- run {run_id} -->", title, "", *([intro, ""] if intro else []), *table]
    if loop:
        lines.append(totals_comment(loop, key, total))
    lines.append(f"<!-- /run {run_id} -->")

    OUT_DIR.mkdir(exist_ok=True)
    out = OUT_DIR / f"{start:%Y-%m-%d}.md"
    text = out.read_text(encoding="utf-8") if out.exists() else f"# Token usage {start:%Y-%m-%d}\n"
    if loop and f"<!-- loop {loop} -->" not in text:
        text = text.rstrip("\n") + f"\n\n<!-- loop {loop} -->\n## Loop {loop}\n"
    text = put(text, lines[0], lines[-1], lines)
    if loop:
        block = loop_total(text, loop)
        if block:
            text = put(text, block[0], block[-1], block)
    out.write_text(text, encoding="utf-8")
    print(f"token-usage: wrote {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
