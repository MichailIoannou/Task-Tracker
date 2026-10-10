#!/usr/bin/env python3
"""Write the token usage of a Claude Code session ("run") to "Project Overview/Token Usage/<YYYY-MM-DD>.md".

Usage: scripts/token-usage.py [session-id]      (default: the most recently used session)

Claude Code already records the usage of every API call in its transcripts
(~/.claude/projects/<project>/<session>.jsonl for the orchestrator, <session>/subagents/ for each
sub-agent), so nothing has to be emitted by the agents themselves: this only adds it up.
Running it again for the same session replaces that session's section.

A loop started by the Scheduler is one session: the Scheduler is the session itself, every run is an
Orchestrator it spawned, and the agents of a run are that Orchestrator's own sub-agents (the
transcript's meta file names the parent). Each run gets a subtotal row.
"""
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRANSCRIPTS = Path.home() / ".claude" / "projects" / str(ROOT).replace("/", "-")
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


def row(name, a):
    total = sum(a[f] for f in FIELDS)
    span = f"{a['times'][0]:%H:%M}-{a['times'][1]:%H:%M}" if a["times"] else ""
    numbers = [f"{a[f]:,}" for f in FIELDS]
    if a["estimated"]:
        numbers[-1] = "~" + numbers[-1]
    cells = [name, f"{a['model']} / {a['effort']}", span, a["calls"], *numbers, f"{total:,}"]
    return "| " + " | ".join(str(c) for c in cells) + " |"


def main():
    if len(sys.argv) > 1:
        session = TRANSCRIPTS / f"{sys.argv[1]}.jsonl"
    else:
        session = max(TRANSCRIPTS.glob("*.jsonl"), key=lambda p: p.stat().st_mtime)
    run_id = session.stem
    orchestrator = read(session)
    if not orchestrator["times"]:
        sys.exit(f"token-usage: no API calls found in {session}")

    agents, children = [], {}  # children: parent agent id (None = the session itself) -> its agents
    for path in sorted((TRANSCRIPTS / run_id / "subagents").glob("agent-*.jsonl")):
        meta_path = path.with_name(path.stem + ".meta.json")
        meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
        agent = read(path)
        if agent["calls"]:
            agent["id"], agent["name"] = path.stem[len("agent-"):], meta.get("description", path.stem)
            agents.append(agent)
            children.setdefault(meta.get("parentAgentId"), []).append(agent)
    for group in children.values():
        group.sort(key=lambda a: a["times"][0])

    def add(everyone):
        return {**{f: sum(a[f] for a in everyone) for f in FIELDS}, "calls": sum(a["calls"] for a in everyone),
                "model": "", "effort": "", "times": [], "estimated": any(a["estimated"] for a in everyone)}

    def tree(agent, depth):
        below = [a for child in children.get(agent["id"], []) for a in tree(child, depth + 1)]
        return [(depth, agent), *below]

    rows = []
    for top in children.get(None, []):
        branch = tree(top, 1)
        rows += [row("&nbsp;&nbsp;" * (depth - 1) + f"└ {a['name']}", a) for depth, a in branch]
        if len(branch) > 1:  # an Orchestrator with its agents: one run
            rows.append(row(f"**= {top['name']}**", add([a for _, a in branch])).replace("| / |", "| |"))
    nested = any(a["id"] in children for a in agents)

    start, end = orchestrator["times"]
    total = add([orchestrator] + agents)
    lines = [
        f"<!-- run {run_id} -->",
        f"## {'LOOP' if nested else 'RUN'} {start:%H:%M} - {end:%H:%M}",
        "",
        f"Session `{run_id}`. Tokens are summed over the agent's API calls; \"cache read\" is the context re-sent on each call (billed at a fraction of the input price), \"cache write\" is context stored for later calls. An output marked `~` is estimated from the text written, because the transcript did not keep the final count.",
        "",
        "| Agent | Model / effort | Time | API calls | Input | Cache write | Cache read | Output | Total |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
        row("Scheduler" if nested else "Orchestrator", orchestrator),
        *rows,
        row("**Loop total**" if nested else "**Run total**", total).replace("| / |", "| |"),
        f"<!-- /run {run_id} -->",
    ]

    OUT_DIR.mkdir(exist_ok=True)
    out = OUT_DIR / f"{start:%Y-%m-%d}.md"
    text = out.read_text(encoding="utf-8") if out.exists() else f"# Token usage {start:%Y-%m-%d}\n"
    opening, closing = lines[0], lines[-1]
    if opening in text:
        text = text[: text.index(opening)].rstrip("\n") + "\n" + text[text.index(closing) + len(closing):]
    out.write_text(text.rstrip("\n") + "\n\n" + "\n".join(lines) + "\n", encoding="utf-8")
    print(f"token-usage: wrote {out.relative_to(ROOT)} ({len(agents)} sub-agents)")


if __name__ == "__main__":
    main()
