#!/usr/bin/env python3
"""The Bookkeeper's part that needs no model (see "Project Overview/BOOKKEEPER.md"), used by scripts/run-loop.py.

  scripts/bookkeeper.py [--dry-run]   one pass of the script Bookkeeper by hand (--dry-run: show, write nothing)

Two things live here:
- `triggers`: which lines of the inbox (LIVE-NOTES.md, and "## Pending" of PENDING-VERIFICATION.md) are new since
  the last pass and need a Bookkeeper. Only added or edited lines count: a note Mike deleted, a pending note the
  Orchestrator added and a question an agent wrote wake nobody.
- the script Bookkeeper: `request` builds one prompt holding the changed file with numbered lines, the open goals
  and the time; a Haiku without tools (ARGS) answers with JSON saying which lines form an entry and what it is;
  `apply` copies Mike's words by line number into GOALS.md / ANSWERS.md and only then removes them from the inbox.
  The agent Bookkeeper (the other choice of run-loop.py) does all of this itself with Bash / Read / Edit.
"""
import json
import re
import subprocess
import sys
from datetime import datetime

from loop import DIR, read, write

LIVE, PENDING = "LIVE-NOTES.md", "PENDING-VERIFICATION.md"
NOTES = {"Bugs": "bug", "Observations": "observation"}  # heading -> kind of the goal
ASKED = ("Agent Questions", "Future Enhancements and Suggestions")
SUGGESTIONS = ASKED[1]
HEADINGS = {LIVE: (*NOTES, *ASKED), PENDING: ("Pending",)}
PREFIX = {LIVE: "L", PENDING: "P"}
QUESTION = re.compile(r"(- )?\[\d{4}-\d\d-\d\d")  # an agent's question or suggestion
NOTE = re.compile(r"- \*\*")  # the title of a pending-verification note (`loop.py verify`)
DETAIL = re.compile(r"\s+(Changed|Try):")
ANSWER = re.compile(r"(?i)(^|\s)a:")
GOAL_ID = re.compile(r"G-\d{4}-\d{4}[a-z]?")

# The script Bookkeeper's `claude -p` flags: no tools, no MCP servers, no skills, no settings, its own system
# prompt. About 1,100 tokens of fixed context per call instead of about 21,800.
SYSTEM = """You are the Bookkeeper of a software project's development loop. You are given the inbox of the developer, Mike, with numbered lines. You cannot read or change files: a script applies your reply and copies Mike's words itself by line number, so never retype his text. Reply with one JSON object and nothing else:

{"entries": [{"lines": "L12-L15", "do": "goal", "title": "...", "join": null}], "left": "one sentence, or empty"}

Group the lines into entries; "lines" is a range or several ("L12-L15,L20"). Mike's bulleting and formatting are unreliable: one note often spans several lines (pasted compiler output, images, sub-bullets, text that goes on without a bullet), so decide by meaning, not by the dashes.

- Under "Bugs" and "Observations": every note is one entry with "do": "goal" and a "title" of a few words saying what is wanted or what is wrong. If a note only repeats or adds to one of the open goals listed, put that goal's id in "join", else null. A note that asks for nothing and only says that something works now ("the animation is perfect now") is "do": "drop".
- Under "Agent Questions" and "Future Enhancements and Suggestions": only entries Mike has answered (an `a:` line, or his text after or under the question). "do": "answer", "title" as above, "answers": "keywords | Q: the question in a few words | A: the decision" (keywords: the words someone would search for later - feature, view, platform, synonyms), and "work": true when the answer asks for something to be built or changed, false when it only confirms, declines or informs. Read the question to tell: "yes" to "should this be built?" is work; "yes" to "is the change I made OK?" is not. Leave unanswered ones out.
- Under "Pending" (fixes Mike was asked to try): only notes Mike replied to. Cover the whole note with its reply: "do": "goal" with a title saying what still fails, or "do": "drop" when the reply only says it works or is correct as it is.
- Anything you cannot classify: leave it out and say so in "left"."""
ARGS = ("--tools", "", "--strict-mcp-config", "--disable-slash-commands", "--setting-sources", "", "--system-prompt", SYSTEM)


def body(name, text=None):
    """[(line index, heading, line)] of the lines under the headings the Bookkeeper handles in that file."""
    out, heading = [], None
    for i, line in enumerate((read(name) if text is None else text).splitlines()):
        if line.startswith("## "):
            heading = line[3:].strip()
        elif heading in HEADINGS[name]:
            out.append((i, heading, line))
    return out


def snapshot():
    """The lines of the inbox as they are now: what a later `triggers` compares with."""
    return {name: frozenset(line for _, _, line in body(name)) for name in (LIVE, PENDING)}


def triggers(old):
    """[(file, line index)] of the lines added or edited since the snapshot `old` (None: since nothing) that a
    Bookkeeper has to look at."""
    old = old or {LIVE: frozenset(), PENDING: frozenset()}
    hits, own = [], False  # own: inside an entry an agent just wrote
    questions = [line for line in old[LIVE] if QUESTION.match(line)]
    for i, heading, line in body(LIVE):
        if not line.strip():
            continue
        new = line not in old[LIVE]
        if heading in NOTES:
            if new:
                hits.append((LIVE, i))
        elif QUESTION.match(line):
            # a new line that goes on from a known question is that question with Mike's answer after it
            answered = new and (ANSWER.search(line) or any(line.startswith(q) for q in questions))
            own = new and not answered
            if answered:
                hits.append((LIVE, i))
        elif new and not (own and line[:1].isspace() and not ANSWER.search(line)):
            hits.append((LIVE, i))
    own = False
    for i, _, line in body(PENDING):
        if not line.strip():
            continue
        new = line not in old[PENDING]
        if NOTE.match(line):
            own = new
        elif new and not (own and DETAIL.match(line) and not ANSWER.search(line)):
            hits.append((PENDING, i))
    return hits


def request(hits):
    """(prompt, the files' texts as sent) for the script Bookkeeper: every file with a trigger, whole."""
    texts, blocks = {}, []
    for name in sorted({name for name, _ in hits}):
        texts[name] = read(name)
        shown, last = [], None
        for i, heading, line in body(name, texts[name]):
            if heading != last:
                shown.append(f"## {heading}")
                last = heading
            shown.append(f"{PREFIX[name]}{i + 1}| {line}")
        blocks.append(f"{name}:\n" + "\n".join(shown))
    goals = re.findall(r"(?m)^### \[[^\]]+\] (G-\S+) (.*)$", read("GOALS.md"))
    listed = "\n".join(f"- {g} {title}" for g, title in goals) or "(none)"
    return f"It is {datetime.now():%Y-%m-%d %H:%M}.\n\nOpen goals:\n{listed}\n\n" + "\n\n".join(blocks), texts


def indexes(spec):
    """("LIVE-NOTES.md", [11, 12, 13]) for "L12-L14"; ValueError when it names two files or is not a range."""
    files, found = set(), []
    for part in str(spec).replace(" ", "").split(","):
        m = re.fullmatch(r"([LP])(\d+)(?:-[LP]?(\d+))?", part)
        if not m:
            raise ValueError(spec)
        files.add(LIVE if m[1] == "L" else PENDING)
        found += range(int(m[2]) - 1, int(m[3] or m[2]))
    if len(files) != 1 or not found:
        raise ValueError(spec)
    return files.pop(), sorted(set(found))


def quoted(lines, strip_bullet):
    lines = [line.strip() for line in lines if line.strip()]
    if strip_bullet and lines and lines[0].startswith("- "):
        lines[0] = lines[0][2:]
    return [f"> {line}" for line in lines]


def apply(reply, texts, dry=False):
    """Carry out the Bookkeeper's JSON reply; returns the one-line report, or None when the inbox changed while it
    worked (nothing is written then; the same lines trigger again). Goals and answers are written before the notes
    are removed, so a crash can leave a note in both places but never in neither."""
    if any(read(name) != text for name, text in texts.items()):
        return None
    try:
        data = json.loads(reply[reply.index("{"): reply.rindex("}") + 1])
        entries = data["entries"]
    except (ValueError, KeyError, TypeError):
        raise ValueError("could not read the Bookkeeper's reply as JSON; the inbox is left as it is")
    lines = {name: text.splitlines() for name, text in texts.items()}
    place = {name: {i: heading for i, heading, _ in body(name, text)} for name, text in texts.items()}
    now = datetime.now()
    goals_text = read("GOALS.md")
    taken = set(GOAL_ID.findall(goals_text + read("TASKS.md") + read("COMPLETED-TASKS.md")))
    used = {name: set() for name in texts}
    added, joined, answers, dropped, praised, bad = [], [], [], 0, 0, 0
    for entry in entries:
        try:
            name, idx = indexes(entry["lines"])
            headings = {place[name][i] for i in idx}  # KeyError: a line outside the sections, or a file not sent
            do, title = entry["do"], " ".join(str(entry.get("title") or "").split())
            if len(headings) != 1 or used[name] & set(idx):
                raise ValueError
            heading = headings.pop()
            right = {"goal": heading in NOTES or name == PENDING, "answer": heading in ASKED, "drop": name == PENDING or heading in NOTES}
            if not right[do] or (do != "drop" and not title):
                raise ValueError
            if do == "answer" and "Q:" not in str(entry.get("answers", "")):
                raise ValueError
        except (KeyError, ValueError, TypeError):
            bad += 1
            continue
        used[name].update(idx)
        if do == "drop":
            dropped, praised = dropped + (name == PENDING), praised + (name != PENDING)
            continue
        if do == "answer":
            answers.append(f"- {now:%Y-%m-%d} | " + " ".join(str(entry["answers"]).split()))
            if not entry.get("work"):
                continue
            title += " (low priority)" if heading == SUGGESTIONS else ""
        quote = quoted([lines[name][i] for i in idx], True)
        join = entry.get("join") if do == "goal" and isinstance(entry.get("join"), str) else None
        block = re.search(rf"(?m)^### \[[^\]]+\] {re.escape(join)} .*\n(?:.*\n?)*?(?=^### |\Z)", goals_text) if join else None
        if block:
            quote[0] = f"> [{now:%H:%M}] {quote[0][2:]}"
            goals_text = goals_text[: block.end()].rstrip("\n") + "\n" + "\n".join(quote) + "\n\n" + goals_text[block.end():]
            joined.append(join)
            continue
        goal = next(g for g in (f"G-{now:%m%d-%H%M}{s}" for s in ("", *"abcdefghijklmnopqrstuvwxyz")) if g not in taken)
        taken.add(goal)
        kind = "answer" if do == "answer" else NOTES.get(heading, "bug")
        goals_text = (goals_text.rstrip("\n") + f"\n\n### [{now:%Y-%m-%d %H:%M}] {goal} {title}\nKind: {kind}\nStatus: open\n"
                      + "\n".join(quote) + "\n")
        added.append(goal)
    missed = sum(1 for name in texts for i, heading, line in body(name, texts[name])
                 if heading in NOTES and line.strip() and i not in used[name])
    if not dry:
        if added or joined:
            write("GOALS.md", goals_text.rstrip("\n") + "\n")
        if answers:
            write("ANSWERS.md", read("ANSWERS.md").rstrip("\n") + "\n" + "\n".join(answers) + "\n")
        for name, gone in used.items():  # only now the source
            if gone:
                kept = "\n".join(line for i, line in enumerate(lines[name]) if i not in gone)
                write(name, re.sub(r"\n{3,}", "\n\n", kept).rstrip("\n") + "\n")
    report = [f"goals added: {', '.join(added) or 'none'}"]
    report += [f"added to {', '.join(joined)}"] if joined else []
    report += [f"answers recorded: {len(answers)}"]
    report += [f"pending notes confirmed: {dropped}"] if dropped else []
    report += [f"notes that ask for nothing removed: {praised}"] if praised else []
    report += [f"{missed} note line(s) left in place"] if missed else []
    report += [f"{bad} entry(ies) of the reply not usable"] if bad else []
    report += [f"left: {' '.join(str(data['left']).split())}"] if data.get("left") else []
    return "; ".join(report)


def main():
    dry = "--dry-run" in sys.argv[1:]
    hits = triggers(None)
    if not hits:
        sys.exit("bookkeeper: nothing in the inbox to process")
    prompt, texts = request(hits)
    result = subprocess.run(["claude", "-p", prompt, "--model", "haiku", "--effort", "low", "--no-session-persistence",
                             *ARGS], cwd=DIR.parent, capture_output=True, text=True, stdin=subprocess.DEVNULL)
    if dry:
        print(prompt, result.stdout, sep="\n\n")
    try:
        print("bookkeeper:", apply(result.stdout, texts, dry) or "the inbox changed meanwhile; nothing written")
    except ValueError as error:
        sys.exit(f"bookkeeper: {error}")


if __name__ == "__main__":
    main()
