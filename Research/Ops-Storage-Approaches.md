# Operations Files: Storage & Versioning Approaches

> Context: the **operations directory** holds user-defined files (mostly rich-text bullet lists, plus occasional configs/CSVs/images) that orchestrator agents read and modify live. To **replay and test** sessions we must know, for every agent, **what it read** and **what it wrote**, and **who changed what, when**.
>
> Reproducibility for an agent instance = agent version + input prompt + target-repo base commit (worktree) + **the exact ops content it read, in order**.

---

## 1. Two separate decisions

The choice is not one fork but two independent axes:

1. **Where the truth lives:** database/log, or the filesystem.
2. **What agents see:** files and file-shaped tools, or block/id tools.

|                        | Agents see files / file-shaped tools | Agents see block/id tools |
|---|---|---|
| **Database/log is truth** | **C: Hybrid (recommended)** | A: Database-first |
| **Files are truth**       | B: Files + history         | (not useful) |

Most of A's downsides (worse agent ergonomics, no grep, no scripts on real paths) come from its **interface**, not its storage. C keeps A's storage guarantees and gives agents B's interface.

---

## 2. Requirements every approach must meet

These came out of review and apply regardless of choice:

- **Record reads, not just writes.** Every read through the ops tools logs the content hash (and the content is stored by hash) of what the agent saw. Replay then serves recorded read results, which is deterministic even if the watcher merged steps or another agent wrote at the same instant. This also covers multi-agent replay: replaying agent X alone still shows agent Y's writes at the right moments, because X's reads already contain them.
- **Optimistic concurrency.** Every write carries the expected `base_hash` and is rejected if the file is stale (like native Edit refusing writes until you've read the file). "Last write wins" is not an option.
- **Content-addressed snapshots, not per-type change tables (v1).** Store a full snapshot per write, deduplicated by hash. The files are small. Diffs (line-level or semantic) and per-item views are **derived on demand**, so parsers are optional add-ons and a buggy parser can never lose data.
- **Cheap forking for tests.** Tests like "what if the task list had looked like this?" need branching from any snapshot. Content-addressed snapshots or git/jj make this trivial; a pure change log does not.
- **Watcher/tool dedup.** The watcher ignores filesystem events whose resulting hash matches a write the tools just logged, otherwise every tool write is duplicated as "unknown".
- **Stable item ids without losing plain files.** Embed hidden ids in the file (`<!-- id:a1b2 -->` or Obsidian-style `^a1b2`). `ops_read` strips them; the service re-attaches them on write. Edits via `ops_edit(path, old_str, new_str)` map exactly to item ids at write time. Ids only become a guess for whole-file rewrites and watcher-detected changes.

---

## 3. Approach A: Database-first, block/id interface

Ops content lives only in a database as a tree of blocks. Agents use `ops_read(doc)` (returns markdown with item ids), `ops_add`, `ops_update(item)`, `ops_delete(item)`.

**Pros**
- Exact attribution and deterministic history: every write goes through the API.
- Native stable item ids; per-item concurrency.
- Easy to query for the UI, analytics and replay.

**Cons**
- **Interface cost:** models are much better with markdown/files/grep than custom block tools, so more tool calls, more tokens and more mistakes.
- **No real paths:** scripts/CLIs (`python process.py tasks.csv`) and `grep` don't work without an export step; we must build `ops_search`.
- **Content must fit the block model:** configs/CSVs become opaque blocks.
- **Per-harness wiring** of the tools (MCP mitigates this).

---

## 4. Approach B: Files are truth, database is history

Ops content lives as normal files outside the target repo. Changes are captured by:

| Option | How | Attribution | Coverage | Cost |
|---|---|---|---|---|
| **B1. File-shaped MCP tools** | `ops_read/write/edit/search/replace_all/move/delete`, carrying the caller's id issued by `spawn_agent` | Exact | Calls through the tools | Low |
| **B2. File watcher** | Detects changes by hash | "user" / "unknown" (or inferred from traces) | Everything | Low |
| **B3. Virtual filesystem per agent** | FUSE / WinFsp / ProjFS mount that knows the instance identity | Exact | Everything, including bash | High |

**Pros**
- Agents and scripts use real files; any harness can read them.
- Any file type; the user can use any editor.

**Cons**
- The filesystem is the truth, so the history is only as good as the capture. Bypass writes (bash, `sed -i`, native Write) are visible only to the watcher, with weak attribution and possibly merged steps.
- The write path still has to be steered to `ops_*` tools (see section 6), so skills still change.
- Concurrency control only works for writes through B1; bypasses can still clobber.

---

## 5. Approach C (recommended): Hybrid, log is truth and files are a projection

- **Store:** an append-only log of content-addressed snapshots, one per write, with author, instance id, timestamp and `base_hash`. Optional derived tables hold per-item ids and diffs.
- **Agent reads:** the service writes out a real `ops/` directory from the latest state. Agents and scripts can `cat`, `grep` and `python process.py tasks.csv` directly. Reads through `ops_read` are logged with their hash, so they're replayable. Direct filesystem reads aren't logged, so skills should prefer `ops_read` for reads that matter to replay.
- **Agent writes:** only through file-shaped MCP tools: `ops_edit(path, old_str, new_str, base_hash)`, `ops_write`, `ops_move`, `ops_replace_all`, `ops_delete`. The service commits to the log first, then updates the projection. Edits map to item ids exactly.
- **User and bypass writes:** the watcher sees a file whose hash doesn't match the last snapshot and records it as a snapshot by `user` or `unknown` (flagged). Writes the service just logged are deduplicated.
- **Replay and tests:**
  - *Single agent:* serve its recorded read results in order.
  - *Whole session:* write out the snapshot at session start into a scratch directory and run from there.
  - *What-if tests:* fork from any snapshot and edit it before running.
- **Implementation shortcut:** a separate git repo for `ops/` (or **jj**, which snapshots the working copy automatically) provides content-addressed snapshots, diff, blame and forking almost for free. The "git history pollution" concern only applied to the target repo.

**Pros**
- Agents keep file ergonomics (reads, grep, scripts).
- The log gives A's guarantees: exact attribution, ordered history, optimistic concurrency, and stable ids via hidden markers.
- Replay is deterministic thanks to recorded reads.
- Forking for tests is cheap.
- No per-type parsers needed on the critical path.

**Cons**
- Two representations (log + projection) must stay consistent; the watcher reconciles drift.
- Direct filesystem reads aren't logged; only `ops_read` reads are deterministic for replay.
- Agents still need steering to use `ops_*` for writes.
- Hidden id markers are visible in raw files and in the user's editor.

---

## 6. Enforcement is a soft guard

- **Read-only file permissions are weak.** Agents run as the same OS user, so `attrib -r` / `chmod` undoes them, and the user's editor needs write access anyway.
- **Real enforcement** needs a separate OS user/ACL, a sandbox/container, or **harness deny rules** (e.g. Claude Code `permissions.deny` on `Edit(ops/**)` and `Write(ops/**)`). Deny rules are configured separately for each harness, which partly undercuts the "model-agnostic" benefit.
- **Conclusion:** treat prevention as best-effort. The **real backstop is the watcher plus hash reconciliation**: nothing goes unrecorded, it's just attributed to `unknown`.
- **Skill changes are needed in A, B1 and C alike.** Agents habitually reach for native Edit/Write, so every approach needs "use `ops_*` for `ops/`". The real difference between approaches is **reads, grep and scripts**, where B and C win.

---

## 7. Side-by-side

| Concern | A: DB + block tools | B: Files + history (B1+B2) | C: Log + file projection |
|---|---|---|---|
| Agent read ergonomics (grep, scripts) | Poor | Best | Best |
| Write-path skill changes | Yes | Yes | Yes |
| Attribution | Exact | Exact via B1; weak for bypasses | Exact via tools; bypasses flagged |
| Replay determinism | Needs read logging | Needs read logging | Read logging built in |
| Concurrency | Per item | Only via B1 `base_hash` | `base_hash` on every write |
| Stable item ids | Native | Hidden markers | Hidden markers |
| Forking for tests | Custom | git/jj on ops | Built in (snapshots / git / jj) |
| File types | Block model only | Anything | Anything (snapshots are opaque) |
| Parsers on critical path | Block model | Per-type (if change tables) | None (derived views only) |
| Implementation effort | Medium | Medium | Medium (git/jj lowers it) |

---

## 8. Open question that can change the recommendation

**Where does the user edit ops files?**
- **In the tool's UI** (rich-text editor): A's "no normal editor" con mostly disappears, and A becomes competitive if exact per-item structure matters more than grep and scripts. C remains the safer default.
- **In their own editor / IDE:** C (or B) is clearly better; the watcher records the user's edits as `user` snapshots.

## 9. Leaning

**Approach C**, built on a separate git or jj repo for `ops/`. It uses content-addressed snapshots per write, file-shaped `ops_*` MCP tools with `base_hash`, logged reads for deterministic replay, hidden stable ids, and the watcher as reconciliation backstop. Per-type parsers and semantic diffs come later as derived views.
