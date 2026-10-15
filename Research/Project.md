# Project: LLM Agent Orchestration & Management Tool

> Working name: TBD
> Status: Concept / requirements (no implementation decisions yet)

## Vision

A single place to **run, watch, inspect, test, and version** a team of LLM agents. It combines orchestration (like LangGraph / Paperclip AI) with observability and evaluation (like LangSmith) and agent-fleet management (like Herdr).

**Inspiration**

| Tool | What we borrow |
|---|---|
| **LangGraph** | Agents and their hand-offs modeled as a graph; stateful, resumable runs |
| **Paperclip AI** | Agents as an "organization": roles, reporting lines, goals, budgets, one dashboard to manage the team |
| **LangSmith** | Tracing every run, datasets and evals, prompt versioning, comparing runs |
| **Herdr** | Managing many running agents at once and seeing their live state |

---

## Objectives / Features

### 1. Networking: live agent topology
- Visualize the **agents currently running** as nodes in a graph
- Show **connections** between agents (who spawned or calls whom)
- Show **communication channels** (direct messages, shared channels, queues, shared memory)
- Live status per agent: idle / thinking / calling a tool / waiting / errored / done

### 2. Metrics: usage & performance
- Claude usage (tokens in/out, cache hits, cost, number of requests)
- Broken down **by agent type**, agent version, session, and time window
- Graphs: usage over time, cost per agent type, latency, error/retry rates

### 3. Log viewing: agent "chat board"
- Read inter-agent communication as a **messaging board**: who said what to whom, and when
- Per-channel and per-agent views, threaded by session
- Expand any message to see the underlying detail: tool calls, tool results, the raw prompt

### 4. Agent registry (LangSmith-style)
- Catalog of **all agent types**
- Per agent: **init/system prompt, skills, MCP tools**, model and settings
- **History of use**: every session the agent took part in
- **Access to session logs** (jump straight to the chat board / trace)
- **Tests**: "for session/input X, the response should be Y" (exact match, contains, rubric, or LLM-as-judge)

### 5. Agent versioning (supports tests & metrics)
- Every change to an agent's **prompt / skills / MCP tools / model** creates a new **version**
- **Diff view** between versions (before → after)
- Every session is tagged with the agent **version** it ran on
- Compare metrics and test results **across versions** to catch regressions and confirm improvements

---

### 6. Replay & experimentation (from LangGraph / LangSmith)
- **Replay & time-travel:** re-run a past session from any step, optionally with a different agent version
- **Human-in-the-loop checkpoints:** pause an agent for approval before sensitive actions (see Decision 1)
- **Graph-defined workflows:** define fixed pipelines in addition to free-form agent chatter
- **Prompt playground:** edit an agent's prompt and try it against a past input before saving it as a new version

### 7. Evaluation (from LangSmith)
- **Datasets from real sessions:** turn any logged session into a test case in one click
- **Eval runs:** run a test suite against version A and version B side by side
- **Annotations/feedback:** let humans rate or tag messages; feed this into evals

### 8. Fleet control (from Herdr)
- **Fleet controls:** start / stop / restart / message any running agent from the dashboard
- **Attach to an agent:** jump into a live agent's session to watch or steer it

### 9. General
- **Alerts:** on cost spikes, loops (agents bouncing messages back and forth), stuck agents, failed tests
- **Search** across all sessions and messages
- **Export** traces and metrics (e.g. OpenTelemetry-compatible) so other tools can consume them
- **Model-agnostic design** so non-Claude models can be added later, even if Claude is first

### 10. Orchestration support (not orchestration itself)
The tool does **not** define orchestration logic. Orchestration lives in agents' init prompts/scripts and in user-defined files. The tool only provides the environment those agents work in.

**a. Target repository (the thing being built)**
- A git repository the agents work on
- **Git worktree support:** agents can each get their own worktree/branch so they work in parallel without stepping on each other
- Show which agent owns which worktree/branch, and its changes

**b. Operations directory**
- A user-defined directory of files that agents read and write as part of orchestration
- Free-form: e.g. a task list as a markdown bullet list; an orchestrator agent's init prompt says "read `tasks.md` and create a sub-agent per task"
- The tool makes these files visible (and editable) alongside sessions, but attaches no fixed meaning to them

> Not adopted: Paperclip-style org chart, budgets & limits, goals/tasks board.

---

## Decisions (answered open questions)

### 1. Observe, with "man-in-the-middle" orchestration
**Decision:** We mainly **observe**. Orchestration is limited to the edges around an agent: when an agent spawns or talks to a sub-agent, we sit in the middle and can **pause, read, alter, or block** that message.

**How it works (functionally):**
- **Checkpoints between agents:** every message between a parent agent and its sub-agents passes through the tool. The task goes down to the sub-agent, and the result comes back up to the parent.
- **At each checkpoint the user (or a rule) can:**
  - **Read:** see the message in the chat board as it happens
  - **Pause:** hold the message until someone decides what to do
  - **Alter:** edit the message before it's delivered
  - **Block:** stop it entirely (e.g. cancel the sub-agent)
- **Both directions are covered:** tasks sent down and results returned up.
- **Rules can run automatically**, e.g. "pause any sub-agent spawn that uses tool X" or "block messages over N tokens". Humans only step in when a rule asks them to.
- **The agents themselves run unchanged.** The tool only sits on the connections between them.

**Feasible?** Yes. Agent harnesses expose these interception points, and the more control we have over how an agent is built, the more complete the coverage is.

### 2. Users & hosting
**Decision:** Single user. Local vs. hosted is an implementation detail, decided later.

### 3. Agent type vs. agent instance
- **Agent type (recipe):** model + effort level, skills, tools (MCP), and the init prompt / init script. Each change to the recipe is a new **version**.
- **Agent instance (run):** one execution of a specific agent type version. Sessions, logs, and metrics belong to an instance.

### 4. Test assertion styles (in simple terms)
How we decide whether an agent's answer "passed" a test:
- **Exact match:** the answer must be word-for-word identical to the expected one. Strict, rarely right for LLMs because they rephrase things.
- **Contains / pattern:** the answer must include certain words or match a pattern (e.g. contains "refund approved"). Simple and cheap, but can be fooled.
- **Structured check:** the answer must have a certain shape (valid JSON, specific fields, a number within a range). Good for agents that return data.
- **LLM-as-judge:** another model reads the answer and grades it against a rubric ("Did it answer the question? Was it polite?"). Handles meaning, not just wording, but costs tokens and is not 100% consistent.
- **Human review:** a person marks the answer pass/fail. Most accurate, slowest. Useful for building the first test sets.

Suggested start: **contains + structured checks** (cheap, predictable), then add **LLM-as-judge** for open-ended answers.
