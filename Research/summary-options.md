# Operations Files: Access & Capture Options

> Goal: agents read and write the operations files (LIVE-NOTES, GOALS, TASKS, ANSWERS, …) while the app captures their inputs and changes, so that sessions can be **replayed** to test where prose rules break and whether a change to the agent recipe fixes it.

---

## 1. Native files, passive capture

**How it works:** agents keep their native tools on real files. The app only records: transcripts (what each agent saw), watcher snapshots (the state of the ops folder at any moment) and a before/after hash around each tool call (who changed what).

**Assessment:** cheapest to build, and replays test exactly what runs in production. But it measures the access rules without enforcing them, so all the "don't read LIVE-NOTES, never `Edit` GOALS" prose stays in the recipes and keeps using context and attention. A good first step, because the next two options still need the same capture layer.

## 2. Native files, access enforced by the app

**How it works:** the same files, tools and capture as option 1, plus an access policy for each role that the app keeps (e.g. "Orchestrator: read GOALS and TASKS, no LIVE-NOTES; Bookkeeper: write only through `loop.py`"). The app turns it into each harness's deny rules and hooks, so a blocked call fails with a short reason.

**Assessment:** probably the best balance. You can delete the access prose from the recipes and spend those tokens on shaping behaviour, while agents still use the tools they're best at. It's medium effort: a policy format, plus translating it for each harness (Claude Code permissions and hooks are easy, other harnesses vary). Bash is the weak spot: `cat`, `sed` or a script can read or write around path rules unless the hooks inspect commands, so treat it as strong guidance rather than a sandbox.

## 3. File access as an app tool

**How it works:** the ops folder is reachable only through the app's file tools (`ops_read`, `ops_edit`, `ops_search`, …). The orchestration config decides which roles get which tools and paths, and the tools themselves log each change and handle concurrency. Mike edits through projected files or the app's UI.

**Assessment:** the strongest version: access is enforced by construction, attribution and history come exactly from the tools, and you can add concurrency checks and item ids later. It's also the most development work, and it adds tool definitions to every agent that needs ops access. Agents still reach for native Edit and Bash out of habit, so you need option 2's deny rules anyway. Worth it once the app is a product with a policy model, not while you're still learning which rules matter.

---

## Recommendation

Build **option 1** now, add **option 2** as the first orchestration feature, and keep **option 3** as a later option if Bash bypasses or concurrent writes turn out to be real problems in the replays.
