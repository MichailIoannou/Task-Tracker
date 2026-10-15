# Research Notes

> **Directive for agents:** This file is a running Q&A log. For every new question the user asks:
> 1. Append a new `## Q: <question>` section at the bottom (don't rewrite old ones unless correcting an error).
> 2. Keep answers **simplified and condensed**: short bullets, tables when comparing, no fluff.
> 3. If a new answer corrects or extends an older one, edit the older section and add a short `_Updated YYYY-MM-DD_` note.
> 4. Mark time-sensitive claims (rankings, "newest", benchmarks) with the date they were written.

---

## Q: What's the difference between MCP tools and Skills?

| | **MCP tools** | **Skills** |
|---|---|---|
| What | Functions the model can **call** (e.g. `navigate`, `query_db`) | **Instructions/knowledge** packs (a folder with `SKILL.md`, plus optional scripts and reference files) |
| Provided by | An external **MCP server** (a separate process or remote URL) using the Model Context Protocol | Files on disk or synced from claude.ai, read by the model |
| Gives the model | New **capabilities** (actions, data access) | New **know-how** (how to do a task well, using tools it already has) |
| Context cost | Tool name + schema (can be deferred and loaded on demand) | Only a one-line description until it's used, then the full instructions load |
| Analogy | A new tool in the toolbox | A manual for how to use the toolbox |

**In short:** MCP gives Claude *hands*. Skills give it *recipes*. A skill can tell Claude how to use MCP tools.

---

## Q: Which MCP tools and Skills does Claude come with by default?

**MCP tools: none by default.** Every MCP server is added by the user or org (in `.mcp.json`, settings, or claude.ai connectors). In this session the ones present (Claude in Chrome, Claude Docs) come from the user's extension and connectors.

**Built-in tools (these are not MCP, they're part of the harness):** `Bash`/`PowerShell`, `Read`, `Write`, `Edit`, `Glob`, `Grep`, `WebFetch`, `WebSearch`, `Agent` (subagents), `NotebookEdit`, `TodoWrite`/tasks, plan mode, `AskUserQuestion`, and others.

**Built-in skills (bundled with Claude Code, as of 2026-10):** `code-review`, `security-review`, `simplify`, `init`, `loop`, `schedule`, `update-config`, `keybindings-help`, `fewer-permission-prompts`, `claude-api`, `run`, `plugin-authoring`, `dataviz`, `artifact-*`, `claude-in-chrome`.
**Synced from claude.ai (depends on the account):** `docx`, `xlsx`, `pptx`, `pdf`, `docs`, `deep-research`, `skill-creator`, and others.

Check yours with `/context`, `/mcp`, and `/skills`.

---

## Q: Claude API vs Claude Code. Without MCP tools and Skills, is Claude Code the same as the API?

- **Claude API** = the raw model. You send messages and get text or tool-call requests back. It has no memory, no file access, and no execution. *You* write the loop, the tools, and the prompts.
- **Claude Code** = a **harness** built on the API. It adds:
  - A large system prompt (behavior rules, environment info)
  - Built-in tools that actually run (shell, file read/edit, search, web)
  - The **agent loop** (call model → run tool → feed result back → repeat)
  - Permissions/sandbox, hooks, `CLAUDE.md`/memory, context compaction, subagents, slash commands, a UI
- **Remove MCP and Skills → still NOT the same as the API.** You'd still have the system prompt, built-in tools, the loop, and context management. MCP and skills are add-ons. The harness is the core.
- The closest "API + harness without the UI" option is the **Claude Agent SDK**, which is Claude Code's engine exposed as a library.

---

## Q: What is a harness? What other harnesses exist?

**Harness** = the software wrapped around an LLM that turns it into an agent. It covers the system prompt, tool definitions and execution, the agent loop, context/memory management, permissions, and the UI. Same model + different harness = noticeably different results.

Examples _(as of 2026-10; rankings shift fast)_:

| Angle | Harness | Why |
|---|---|---|
| **Popularity** | **Cursor** (IDE) / **GitHub Copilot** agent mode | Largest user bases, IDE-integrated |
| **FOSS** | **OpenCode** / **Aider** / **Cline** | Open source and model-agnostic. Aider is git-native, Cline is a VS Code agent |
| **FOSS (vendor)** | **OpenAI Codex CLI** / **Gemini CLI** | Open-source terminal agents from the model labs |
| **New / promising** | **Factory Droid**, **Amp** (Sourcegraph), **Goose** (Block, FOSS) | Newer agent-first designs, multi-model |
| **Performance** | Claude Code, Codex CLI, Factory Droid, Warp | Usually near the top of agentic benchmarks like Terminal-Bench / SWE-bench; check current leaderboards |

Also worth knowing: **Windsurf**, **Roo Code** (a Cline fork), **Kilo Code**, **OpenHands** (FOSS, research-oriented), **Devin** (fully autonomous cloud agent).

---

## Q: I wrote a script that does something and returns text. Is it an MCP tool or a Skill?

**Either one. It depends on how you hook it up:**

| Option | How | When to pick it |
|---|---|---|
| **Skill** | Put the script in a skill folder. `SKILL.md` says what it does and how to run it (e.g. `python scripts/foo.py <args>`). Claude runs it with its own Bash tool. | Simplest. No server needed. Good for Claude Code, where Claude can already run shell commands. |
| **MCP tool** | Wrap the script in an MCP server (a few lines with the Python/TS MCP SDK) that exposes it as a typed tool, e.g. `foo(arg)`. Register it in `.mcp.json` or with `claude mcp add`. | When you want it in harnesses or clients **without shell access** (Claude Desktop, claude.ai, other agents), want typed and validated inputs, or want to share it across tools. |
| **Neither (plain script)** | Just mention it in `CLAUDE.md`: "run `scripts/foo.py` to get X". | Quick, project-local use. |

**Rule of thumb:** the script itself is just code. It becomes a **tool** if it's exposed through a protocol (MCP), and **skill content** if it's bundled with instructions Claude reads and then runs.

---

## Q: How does man-in-the-middle work for agents built on the Claude Agent SDK?

**The SDK runs the same agent loop as Claude Code, but inside *your* program (Python/TS) instead of a CLI.** So every intervention point is a function in your code, not an external shell script.

**Where we can step in:**

| Point | SDK feature | What we can do |
|---|---|---|
| Every message the agent produces | The **message stream** from `query()` | Log or display everything live. Sub-agent messages are tagged with the parent tool call (`parent_tool_use_id`), so we can rebuild who-talked-to-whom. |
| Before any tool runs (including sub-agent spawns) | **Hooks as callbacks** (`PreToolUse`) or the **`canUseTool`** permission callback | Read the input, **block** it, **edit** it, or **pause** by simply `await`-ing until a human decides. |
| After a tool/sub-agent finishes | `PostToolUse` / `SubagentStop` hooks | Read the result, add context, or flag it |
| Sub-agent definitions | The `agents` option | We define each sub-agent's prompt, tools, and model in code, which maps directly to our "agent type + version" |
| Fully custom spawning | **In-process MCP tools** (custom tools that live inside our program) | Replace the built-in spawn with our own tool. Then we own both directions: the task going down and the result coming back, and we can edit either. |

**Why it's easier than with the Claude Code CLI:**
- **Hooks are just functions in our process**, not shell commands with a timeout, so pausing for a human is a simple `await`.
- **No config files to inject.** The prompt, tools, skills, and agents are passed as code options, so versioning an agent means versioning a config object.
- **We receive the whole stream**, so observing needs no log scraping.

**Even more control:** the raw **Messages API** plus our own loop. This means we write the loop ourselves, so every request and response passes through our code. It's the most control and the most work, because we'd rebuild the tools, context management, and so on.

**Caveat:** the CLI's terminal UI isn't part of the SDK, and some details (exact hook names and options) change between versions. Check the current SDK docs before building.
