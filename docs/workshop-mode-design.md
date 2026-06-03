# Workshop Mode — Design Specification

> **Status**: Draft v1  
> **Date**: 2026-06-02  
> **Scope**: A pi extension that facilitates structured multi-agent workshopping sessions for collaborative ideation and consensus-building.
>
> **Note**: This is the original design specification. The implementation diverged in several areas based on discoveries during development and testing. See [Implementation Notes](#implementation-notes) at the end of this document for the as-built state, and the commit history for detailed rationale.

---

## Table of Contents

- [1. Overview](#1-overview)
- [2. Goals and Non-Goals](#2-goals-and-non-goals)
- [3. User Experience](#3-user-experience)
- [4. Architecture](#4-architecture)
  - [4.1 Component Overview](#41-component-overview)
  - [4.2 Facilitator Agent](#42-facilitator-agent)
  - [4.3 Workshop Agents](#43-workshop-agents)
  - [4.4 Extension Bookkeeper](#44-extension-bookkeeper)
  - [4.5 Workshop Board (Shared Artifact)](#45-workshop-board-shared-artifact)
- [5. Workshop Protocol](#5-workshop-protocol)
  - [5.1 Phase 0: Facilitator Briefing](#51-phase-0-facilitator-briefing)
  - [5.2 Phase 1: Solo Diverge](#52-phase-1-solo-diverge)
  - [5.3 Phase 2: Round-Robin Presentations](#53-phase-2-round-robin-presentations)
  - [5.4 Phase 3: Small Group Synthesis](#54-phase-3-small-group-synthesis)
  - [5.5 Phase 4: Full Group Convergence](#55-phase-4-full-group-convergence)
  - [5.6 Phase 5: Proposal and Refinement](#56-phase-5-proposal-and-refinement)
  - [5.7 Phase 6: Output](#57-phase-6-output)
  - [5.8 Phase Flexibility](#58-phase-flexibility)
- [6. Human-in-the-Loop](#6-human-in-the-loop)
  - [6.1 Structured Check-ins](#61-structured-check-ins)
  - [6.2 Ad-hoc Steering](#62-ad-hoc-steering)
- [7. Inter-Agent Communication](#7-inter-agent-communication)
  - [7.1 IPC Mechanism](#71-ipc-mechanism)
  - [7.2 Message Schema](#72-message-schema)
  - [7.3 Routing Topologies](#73-routing-topologies)
  - [7.4 Message Injection](#74-message-injection)
- [8. tmux Integration](#8-tmux-integration)
  - [8.1 Pane Layout](#81-pane-layout)
  - [8.2 Agent Spawning](#82-agent-spawning)
  - [8.3 Lifecycle Management](#83-lifecycle-management)
  - [8.4 Non-tmux Fallback](#84-non-tmux-fallback)
- [9. Context Management](#9-context-management)
  - [9.1 Facilitator Context](#91-facilitator-context)
  - [9.2 Agent Context](#92-agent-context)
  - [9.3 Phase-Boundary Compaction](#93-phase-boundary-compaction)
- [10. Workshop Board File Format](#10-workshop-board-file-format)
- [11. Extension Structure](#11-extension-structure)
  - [11.1 File Layout](#111-file-layout)
  - [11.2 Entry Point and Initialization](#112-entry-point-and-initialization)
  - [11.3 Commands](#113-commands)
  - [11.4 Tools](#114-tools)
- [12. Facilitator System Prompt](#12-facilitator-system-prompt)
- [13. Agent Personas](#13-agent-personas)
  - [13.1 Persona Definition Format](#131-persona-definition-format)
  - [13.2 Stock Personas](#132-stock-personas)
  - [13.3 Dynamic Persona Selection](#133-dynamic-persona-selection)
- [14. Cost Management](#14-cost-management)
- [15. Error Handling and Recovery](#15-error-handling-and-recovery)
- [16. Future Considerations](#16-future-considerations)

---

## 1. Overview

Workshop Mode is a pi extension that enables structured multi-agent brainstorming sessions. A user opens a pi session, describes an idea or problem, and the extension spawns a team of AI agents that collaboratively explore the problem space through a facilitated, phased discussion protocol.

The extension is inspired by established human facilitation methodologies:

- **1-2-4-All** (Liberating Structures) — progressive widening from solo work to pairs to full group
- **ToP Consensus Workshop Method** — context, brainstorm, cluster, name, resolve
- **Diverge-and-Converge** (Design Thinking) — independent exploration followed by shared synthesis
- **Six Thinking Hats** (de Bono) — parallel thinking modes that the facilitator can switch
- **Delphi Method** — iterative anonymous rounds with facilitator-synthesized feedback

The root pi session acts as a facilitator, coordinating the discussion, preventing circular arguments, managing phase transitions, and presenting summaries to the user. Workshop agents run in tmux panes where the user can observe their thinking in real time.

## 2. Goals and Non-Goals

### Goals

- **Structured ideation**: Move from divergent exploration to convergent consensus through defined phases
- **Observability**: The user can watch agents think in real-time via tmux panes
- **Human-in-the-loop**: The user can steer the workshop at natural checkpoints and ad-hoc
- **Facilitator-managed**: The root agent actively moderates — enforcing phase rules, synthesizing positions, detecting convergence
- **Artifact-driven**: The workshop produces a persistent markdown document that evolves throughout the session
- **Bounded context**: No single agent's context grows unboundedly, regardless of workshop length

### Non-Goals

- **Task execution**: This is not a task-delegation or code-generation system. Agents discuss ideas, they don't write code or modify files (except the workshop board).
- **Autonomous operation**: The facilitator checks in with the user at phase boundaries. This is not a "fire and forget" system.
- **General multi-agent orchestration**: This extension is purpose-built for workshopping. It does not attempt to be a general-purpose agent team framework.
- **Non-tmux terminal multiplexers**: v1 targets tmux only. Zellij, iTerm2, and other multiplexers are deferred to future work.

## 3. User Experience

### Starting a Workshop

The user starts a workshop with the `/workshop` command or by naturally describing their intent:

```
You: /workshop
Facilitator: What would you like to workshop today? Tell me about the 
idea or problem you want to explore.

You: I've been thinking about adding a plugin system to our CLI tool.
We keep adding one-off features and I suspect many of them should be 
plugins instead.

Facilitator: Interesting. A few questions before we design the session:
1. What's the CLI tool? Can you point me to any relevant code or docs?
2. Are you looking for a concrete API design, or more of a strategic 
   exploration of whether/how to do this?
3. Are there constraints I should know about? (Performance, backward 
   compatibility, etc.)

You: It's the tool in this repo. I want strategic exploration first — 
should we do this, and if so, what are the key design decisions?
No hard constraints yet.

Facilitator: Got it. Here's what I'd suggest:

Focus question: "Should we introduce a plugin system, and if so, what 
are the critical design decisions we need to get right?"

Team (4 agents):
  • Systems Thinker — API boundaries, module architecture
  • Pragmatist — migration path, incremental adoption
  • Integrator — plugin composition, discovery, lifecycle
  • DX Advocate — authoring experience, documentation, onboarding

Workshop structure: Full 6-phase protocol (~20-30 min)

Shall I adjust anything, or are we ready to start?

You: Let's go.
```

### During the Workshop

The user sees the facilitator's pane (their root session) plus one tmux pane per agent. Agents work visibly — the user can watch their reasoning. At phase boundaries, the facilitator presents summaries in the root session and asks for feedback before proceeding.

The user can type into the root session at any time to steer the facilitator.

### Workshop Output

When the workshop completes, the user has:
1. A **workshop board** markdown file with the full structured record of the session
2. A **final synthesis** from the facilitator summarizing consensus, tensions, and recommendations
3. The facilitator session itself, which can continue as a normal pi conversation for follow-up

## 4. Architecture

### 4.1 Component Overview

```
┌─────────────────────────────────────────────────────────┐
│ Root pi session (tmux pane 0)                           │
│                                                         │
│  ┌───────────────┐     ┌──────────────────────────────┐ │
│  │  Facilitator   │     │  Extension Bookkeeper        │ │
│  │  Agent (LLM)   │◄───►│  (TypeScript, no LLM)       │ │
│  │                │     │                              │ │
│  │  • Talks to    │     │  • Phase state machine       │ │
│  │    the user    │     │  • Message routing            │ │
│  │  • Synthesizes │     │  • Time-boxing               │ │
│  │  • Decides     │     │  • Activity tracking         │ │
│  │    phase       │     │  • Workshop board writes     │ │
│  │    transitions │     │  • Agent spawn/teardown      │ │
│  └───────────────┘     │  • IPC server                │ │
│                         └──────────┬───────────────────┘ │
│                                    │                     │
└────────────────────────────────────┼─────────────────────┘
                                     │ SQLite message bus
              ┌──────────────────────┼──────────────────────┐
              │                      │                      │
     ┌────────▼────────┐   ┌────────▼────────┐   ┌────────▼────────┐
     │ Agent A (tmux)  │   │ Agent B (tmux)  │   │ Agent C (tmux)  │
     │                 │   │                 │   │                 │
     │ pi session with │   │ pi session with │   │ pi session with │
     │ workshop-agent  │   │ workshop-agent  │   │ workshop-agent  │
     │ extension       │   │ extension       │   │ extension       │
     │                 │   │                 │   │                 │
     │ • Reads from    │   │ • Reads from    │   │ • Reads from    │
     │   message bus   │   │   message bus   │   │   message bus   │
     │ • Writes to     │   │ • Writes to     │   │ • Writes to     │
     │   message bus   │   │   message bus   │   │   message bus   │
     │ • Reads workshop│   │ • Reads workshop│   │ • Reads workshop│
     │   board         │   │   board         │   │   board         │
     └─────────────────┘   └─────────────────┘   └─────────────────┘
```

### 4.2 Facilitator Agent

The facilitator is the LLM running in the root pi session. It has two modes:

**Briefing mode** (Phase 0): A normal conversational agent that talks to the user, understands the problem, and designs the workshop session. The extension enhances the system prompt with facilitator instructions but otherwise stays out of the way.

**Facilitation mode** (Phases 1-6): The facilitator receives structured workshop state from the extension bookkeeper and uses LLM-callable tools to manage the workshop (transition phases, send messages to agents, present summaries to the user, adjust the workshop plan).

The facilitator does NOT directly read agent messages. It receives pre-structured summaries from the bookkeeper (injected into context) and full agent outputs at phase boundaries (for synthesis work).

### 4.3 Workshop Agents

Each workshop agent is a full interactive pi session running in its own tmux pane with a lightweight extension (`workshop-agent`) that:

- Connects to the shared SQLite message bus
- Polls for incoming messages (from other agents or the facilitator) scoped by the current routing topology
- Injects received messages via `pi.sendUserMessage()` with appropriate `deliverAs` mode
- Broadcasts the agent's responses back to the message bus via `agent_end` hook
- Reads the workshop board file when needed for historical context

Workshop agents run with a restricted tool set — they have `read`, `bash`, `grep`, `find`, and `ls` (for reading the user's codebase if relevant) but NOT `write` or `edit` (they should not modify project files). The only file the extension writes to is the message bus.

### 4.4 Extension Bookkeeper

The bookkeeper is TypeScript code within the extension — no LLM calls. It handles:

| Responsibility | Implementation |
|---|---|
| Phase state machine | Finite state machine tracking current phase, time elapsed, phase configuration |
| Message routing | Enforces who can message whom based on current phase and routing topology |
| Time-boxing | Monitors elapsed time per phase, emits warnings, can force phase transitions |
| Activity tracking | Tracks which agents have responded, exchange counts, idle detection |
| Workshop board writes | Appends structured content to the workshop board file at phase boundaries |
| Agent spawn/teardown | Creates/destroys tmux panes, manages agent pi processes |
| IPC server | Owns the SQLite database, provides the message routing layer |
| Dashboard injection | Injects structured workshop state into the facilitator's context via `before_agent_start` |
| Convergence heuristics | Simple textual analysis — shared vocabulary, position shifts, agreement signals |

### 4.5 Workshop Board (Shared Artifact)

A markdown file on disk (`workshop-board.md` in the project directory) that evolves throughout the workshop. It serves three purposes:

1. **External memory** — agents can read it for context about prior phases without needing to carry full history in their context
2. **User visibility** — the user can open it in an editor to watch the workshop evolve
3. **Final deliverable** — when the workshop ends, this file is the structured record of everything discussed

The extension bookkeeper writes to it. Agents and the facilitator read from it. See [Section 10](#10-workshop-board-file-format) for the file format.

## 5. Workshop Protocol

The workshop follows a phased protocol inspired by established facilitation methodologies. Phases are sequential but can be skipped, repeated, or modified by the facilitator based on the user's feedback.

### 5.1 Phase 0: Facilitator Briefing

**Inspired by**: ToP Context phase, Design Thinking problem framing

**Purpose**: The user and facilitator have a back-and-forth conversation to define the workshop parameters.

**Dynamics**:
- No other agents are spawned yet
- The facilitator asks clarifying questions, proposes a focus question, suggests team composition and workshop structure
- The user can adjust any aspect
- Phase ends when the user approves the workshop plan

**Facilitator responsibilities**:
- Understand the problem space deeply enough to craft a good focus question
- Propose an appropriate number and type of agent personas
- Suggest which phases to include and rough time budgets
- Identify any background material agents should be aware of (codebase files, docs, prior decisions)

**Outputs**:
- Focus question (string)
- Agent roster (list of persona definitions)
- Phase plan (which phases to run, time budgets)
- Background context (optional file paths for agents to read)

**Transition**: User says "let's go" (or equivalent). Bookkeeper spawns agents, initializes the workshop board, and transitions to Phase 1.

### 5.2 Phase 1: Solo Diverge

**Inspired by**: 1-2-4-All "1" phase, Delphi round 1, Diverge stage

**Purpose**: Each agent independently develops an initial response to the focus question without seeing other agents' work.

**Dynamics**:
- All agents work in parallel
- Routing topology: **isolated** — no cross-agent messages, only facilitator→agent for the initial prompt
- Time-boxed (configurable, default: 3-5 minutes or 2-3 LLM turns)
- Each agent receives: the focus question, their persona instructions, and any background context

**Agent output format**: Agents are prompted to produce structured output:
- **Position**: Their overall take on the focus question (2-3 sentences)
- **Key points**: 3-5 specific ideas or arguments
- **Open questions**: Things they're unsure about or want to explore further

**Facilitator responsibilities**:
- Monitor agent progress via bookkeeper dashboard
- Wait for all agents to complete or for the time box to expire
- Synthesize a summary for the user check-in

**Transition**: All agents have responded (or time box expired) → Facilitator check-in with user → Phase 2.

### 5.3 Phase 2: Round-Robin Presentations

**Inspired by**: 1-2-4-All "All" phase, ToP Brainstorm sharing

**Purpose**: Each agent presents its ideas to the group, one at a time. Other agents may only ask clarifying questions — no rebuttals, no counter-proposals.

**Dynamics**:
- Sequential: one agent presents at a time
- Routing topology: **presentation** — the presenting agent's output is broadcast to all others; other agents can send clarifying questions back to the presenter (routed through the facilitator for filtering)
- The facilitator enforces the "clarifying questions only" rule
- Time-boxed per presenter (configurable, default: 2-3 minutes per agent)

**Facilitator responsibilities**:
- Route each presentation to all agents
- Filter incoming responses — only allow clarifying questions through; redirect anything that's a rebuttal or counter-proposal
- Manage the presentation order
- Prompt the next agent when the current presentation is complete

**Transition**: All agents have presented → Facilitator check-in with user → Phase 3.

### 5.4 Phase 3: Small Group Synthesis

**Inspired by**: 1-2-4-All "2" and "4" phases, World Café table conversations

**Purpose**: Agents work in pairs (or small groups) to discuss what they heard and develop shared perspectives.

**Dynamics**:
- Agents are paired by the facilitator (or by the user if they have preferences)
- Routing topology: **paired** — agents can only message within their assigned pair/group
- Each pair is given a specific synthesis prompt: "What ideas resonated across both your perspectives? What tensions or tradeoffs do you see? What questions remain?"
- Time-boxed (configurable, default: 4-6 minutes)
- With 4+ agents, the facilitator may run multiple pairing rounds (rotate partners)

**Pairing strategy**:
- Default: pair agents with the most divergent positions (maximizes productive tension)
- The facilitator proposes pairings; the user can override at the check-in

**Facilitator responsibilities**:
- Assign pairings
- Monitor pair discussions for productive engagement
- Steer pairs that are going off-track

**Transition**: Time box expires or pairs have reached synthesis → Facilitator check-in with user → Phase 4.

### 5.5 Phase 4: Full Group Convergence

**Inspired by**: ToP Cluster + Name, Six Thinking Hats structured rounds

**Purpose**: The full group discusses themes and tensions with the facilitator actively moderating.

**Dynamics**:
- Routing topology: **moderated broadcast** — all agents can message, but the facilitator can filter, redirect, or inject hat-switching prompts
- The facilitator may structure this phase using thinking hat rounds:
  1. **Yellow Hat**: "What are the strongest ideas? What should we keep?"
  2. **Black Hat**: "What are the risks? What could go wrong?"
  3. **Green Hat**: "Can we combine the best ideas in new ways?"
- Alternatively, the facilitator may run this as a more open discussion if the group is already converging
- Time-boxed (configurable, default: 5-8 minutes)

**Facilitator responsibilities**:
- Present a synthesized summary of themes from Phase 3 as the starting point
- Manage hat-switching (if using structured rounds)
- Prevent circular arguments — if two agents are repeating the same points, intervene
- Track convergence — when agents start agreeing on core points, prepare to transition

**Transition**: Facilitator judges sufficient convergence (or time box expires) → Facilitator check-in with user → Phase 5.

### 5.6 Phase 5: Proposal and Refinement

**Inspired by**: ToP Resolve, Delphi final rounds

**Purpose**: The facilitator drafts a consensus proposal and agents refine it through less structured discussion.

**Dynamics**:
- The facilitator presents a draft consensus proposal to all agents
- Routing topology: **open** — agents can message freely; facilitator intervenes only to prevent regression or circular arguments
- Discussion is more dynamic and interactive than earlier phases
- Time-boxing is softer — the facilitator watches for diminishing returns rather than enforcing a hard cutoff

**Facilitator responsibilities**:
- Draft the consensus proposal based on all prior discussion
- Present it as a starting point for refinement, not a final answer
- Watch for agents raising genuinely new concerns (let those play out) vs. rehashing settled points (intervene)
- Judge when the group has reached a stable position

**Transition**: Facilitator judges discussion has stabilized → Final check-in with user → Phase 6.

### 5.7 Phase 6: Output

**Purpose**: The facilitator produces the final workshop output.

**Dynamics**:
- All workshop agents are dismissed (tmux panes closed)
- The facilitator generates the final synthesis and writes it to the workshop board
- The user receives the final output in the root session

**Final output structure**:
- **Consensus view**: What the group agreed on
- **Key tensions**: Where meaningful disagreement remains and why
- **Open questions**: What needs more exploration
- **Recommendations**: Prioritized next steps
- **Minority opinions**: Positions that didn't achieve consensus but have merit

**Post-workshop**: The root session returns to normal pi mode. The user can continue chatting with the facilitator about the results, ask follow-up questions, or start implementing recommendations.

### 5.8 Phase Flexibility

The facilitator can modify the phase plan at any point:

- **Skip a phase**: "The positions are already close — let's skip Small Group Synthesis and go straight to Full Group Convergence"
- **Repeat a phase**: "We didn't get enough divergence — let's do another Solo Diverge round with a refined question"
- **Add an ad-hoc phase**: "Let's have everyone individually respond to the Skeptic's concern before we continue"
- **Merge phases**: "Since there are only 3 agents, let's combine Presentations and Small Group Synthesis"

Phase modifications can be suggested by the facilitator or requested by the user. The bookkeeper's state machine supports arbitrary phase transitions.

## 6. Human-in-the-Loop

### 6.1 Structured Check-ins

At each phase boundary, the facilitator pauses the workshop and presents a summary to the user. The workshop does not proceed until the user responds.

**Check-in format**:
```
Facilitator: Phase [N] complete. Here's where things stand:

[Per-agent position summaries — 2-3 sentences each]

Key themes:
  • [Theme 1]
  • [Theme 2]

Tensions:
  • [Tension 1: Agent A vs. Agent B on topic X]

Convergence: [low / medium / high]

I'd like to move to [next phase]. Any thoughts?
Options:
  - "proceed" — continue with the default plan
  - "adjust" — modify the next phase (pairings, focus, etc.)
  - "steer" — inject a constraint or direction
  - "add/remove agent" — modify the team
  - "end early" — skip to synthesis
```

**Check-in points**:

| Transition | Summary Focus |
|---|---|
| Phase 0 → 1 | Workshop plan confirmation |
| Phase 1 → 2 | Initial positions, early divergence/convergence |
| Phase 2 → 3 | Key themes from presentations, proposed pairings |
| Phase 3 → 4 | Pair synthesis results, emerging consensus areas |
| Phase 4 → 5 | Draft consensus proposal for user review |
| Phase 5 → 6 | Final synthesis draft for user approval |

### 6.2 Ad-hoc Steering

The user can type into the root session at any time during the workshop. The facilitator handles these inputs based on urgency:

**Absorb** (default): The facilitator notes the input and applies it at the next natural transition.
```
User: "Plugins need to work offline"
Facilitator: "Noted — I'll inject that as a constraint when we move to 
Phase 4."
```

**Inject**: The facilitator immediately sends a message to one or more agents.
```
User: "The Systems Thinker is going down a rabbit hole. Redirect."
Facilitator: "Steering Systems Thinker back on track now."
```

**Restructure**: The user requests a change to the workshop plan.
```
User: "Skip to synthesis — I've heard enough."
Facilitator: "Ending discussion. Moving to Phase 6."
```

The facilitator uses judgment to classify the urgency. The extension provides a tool (`workshop_steer`) that the facilitator can call to execute steering actions.

## 7. Inter-Agent Communication

### 7.1 IPC Mechanism

Communication uses a **SQLite database** (WAL mode) as a message bus, following the pattern established by `pi-teammate`.

**Why SQLite**:
- WAL mode handles concurrent reads/writes from multiple processes safely
- Cursor-based reads prevent message re-delivery
- Structured queries enable routing topology enforcement
- Single file — easy to create, clean up, and inspect
- Battle-tested in the pi extension ecosystem

**Database location**: `<workshop-dir>/messages.db` where `<workshop-dir>` is a temporary directory created per workshop session (under `~/.pi/agent/workshops/<session-id>/`).

### 7.2 Message Schema

```sql
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_agent TEXT NOT NULL,          -- agent name or "facilitator"
  to_agent TEXT,                     -- NULL = broadcast within scope
  scope TEXT NOT NULL,               -- routing scope (see 7.3)
  phase INTEGER NOT NULL,            -- phase number when sent
  round INTEGER,                     -- sub-round within phase (e.g., hat round)
  type TEXT NOT NULL,                -- message type
  content TEXT NOT NULL,             -- message body
  metadata TEXT,                     -- JSON: structured data (key points, questions, etc.)
  created_at INTEGER NOT NULL        -- epoch ms
);

CREATE TABLE cursors (
  agent_name TEXT NOT NULL,
  last_read_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (agent_name)
);
```

**Message types**:

| Type | Description | Used In |
|---|---|---|
| `prompt` | Initial focus question or phase prompt from facilitator | Phases 1-5 |
| `contribution` | Agent's substantive response | Phases 1-5 |
| `clarifying_question` | Question seeking understanding, not challenging | Phase 2 |
| `clarification` | Response to a clarifying question | Phase 2 |
| `synthesis` | Facilitator's summary of a phase or proposal | Phase boundaries |
| `steer` | Facilitator redirecting an agent | Any phase |
| `hat_switch` | Facilitator changing the thinking mode | Phase 4 |
| `human_input` | User's steering input, relayed by facilitator | Any phase |

### 7.3 Routing Topologies

The bookkeeper enforces routing rules based on the current phase. Each message has a `scope` field that the bookkeeper validates before writing to the database.

| Topology | Scope Value | Rules | Used In |
|---|---|---|---|
| **Isolated** | `"facilitator-only"` | Only facilitator → agent messages allowed. No agent-to-agent. | Phase 1 |
| **Presentation** | `"presentation:{agent}"` | Presenter broadcasts to all. Others can only send `clarifying_question` type to presenter. | Phase 2 |
| **Paired** | `"pair:{pair-id}"` | Messages only within the assigned pair. | Phase 3 |
| **Moderated** | `"moderated"` | All agents can send; facilitator can filter/redirect before delivery. | Phase 4 |
| **Open** | `"open"` | All agents can message freely. Facilitator monitors but doesn't filter. | Phase 5 |

The agent-side extension enforces scoping when polling: it only reads messages where `to_agent` is NULL (broadcast within scope) or matches its own name, AND where the scope matches its current allowed scopes.

### 7.4 Message Injection

When the agent-side extension detects new messages, it injects them into the agent's pi session:

**When agent is idle**: `pi.sendUserMessage(formattedMessage)`
**When agent is streaming**: `pi.sendUserMessage(formattedMessage, { deliverAs: "followUp" })`

Messages are formatted with clear attribution:

```
[Workshop — Phase 2: Presentations]
[Pragmatist is presenting]

Pragmatist: I think we should start by extracting 2-3 existing 
features as plugins to prove the pattern before designing the 
full API. Here's my reasoning...

You may ask clarifying questions only. Do not rebut or counter-propose.
```

The agent-side extension also monitors the agent's responses via the `agent_end` event and writes them back to the message bus as `contribution` type messages.

## 8. tmux Integration

### 8.1 Pane Layout

The extension uses tmux windows (not just panes) for better organization:

```
tmux session: pi-workshop-<id>

Window 0: Facilitator (root session — where the user sits)
Window 1: Agent A (e.g., "Systems Thinker")
Window 2: Agent B (e.g., "Pragmatist")
Window 3: Agent C (e.g., "Integrator")
Window 4: Agent D (e.g., "DX Advocate")
```

Each window is named with the agent's persona name for easy identification. The user can switch between windows with standard tmux navigation (`Ctrl-B N` / `Ctrl-B P` / `Ctrl-B <number>`).

**Rationale for windows over panes**: Panes split the terminal and reduce each agent's visible area. Windows give each agent the full terminal, and the user can watch specific agents of interest. The window list in tmux's status bar provides an overview of all agents.

### 8.2 Agent Spawning

```typescript
function spawnAgentWindow(
  workshopId: string,
  agentName: string,
  persona: PersonaDefinition,
  workshopDir: string,
  cwd: string,
): string {
  // Create a new tmux window running a pi session with the 
  // workshop-agent extension
  const envVars = [
    `WORKSHOP_ID=${workshopId}`,
    `WORKSHOP_DIR=${workshopDir}`,
    `WORKSHOP_AGENT_NAME=${agentName}`,
    `WORKSHOP_PERSONA=${JSON.stringify(persona)}`,
  ].join(' ');

  const piCommand = `env ${envVars} pi --no-session ` +
    `--tools read,bash,grep,find,ls ` +
    `-e <workshop-agent-extension-path> ` +
    `--append-system-prompt ${workshopDir}/personas/${agentName}.md`;

  const windowId = execSync(
    `tmux new-window -t pi-workshop-${workshopId} ` +
    `-n "${agentName}" -P -F "#{window_id}" ` +
    `-c "${cwd}" "${piCommand}"`
  ).toString().trim();

  return windowId;
}
```

Each agent process receives:
- Its persona via `--append-system-prompt` (a generated markdown file with role, thinking style, and workshop behavior instructions)
- Workshop connection info via environment variables
- The `workshop-agent` extension via `-e` flag
- Read-only tools (no `write` or `edit`)
- `--no-session` to avoid session file clutter

### 8.3 Lifecycle Management

| Event | Action |
|---|---|
| Workshop starts (Phase 0 → 1) | Spawn all agent windows |
| Agent crashes | Bookkeeper detects via `tmux list-windows`, notifies facilitator, optionally respawns |
| Phase 6 (Output) | Close all agent windows via `tmux kill-window` |
| User cancels workshop | Graceful shutdown: notify agents, wait briefly, kill windows |
| User closes root session | Extension `session_shutdown` handler kills all agent windows |

The bookkeeper polls tmux window status periodically (every 5 seconds) to detect crashes.

### 8.4 Non-tmux Fallback

If the root session is not running inside tmux, the extension offers two options:

1. **Start a tmux session**: The extension creates a new tmux session and attaches to it (requires user confirmation)
2. **Headless mode**: Agents run as background `pi --mode rpc` processes. The user can't watch them think in real-time, but the workshop protocol still works. The facilitator provides richer summaries to compensate for the lack of observability.

The extension detects tmux via `process.env.TMUX`.

## 9. Context Management

### 9.1 Facilitator Context

The facilitator's context is managed through a combination of conversation history with the user and structured dashboard injections from the bookkeeper.

**Context budget allocation**:
- User conversation (Phase 0 briefing + steering): grows naturally, compacted by pi's built-in compaction if needed
- Workshop dashboard: injected fresh at each turn via `before_agent_start`, ~500-1000 tokens
- Phase summaries: accumulated as compacted summaries (see 9.3), ~300-500 tokens per completed phase
- Current phase raw data: only the current phase's agent outputs, replaced at each phase boundary

**Dashboard injection** (via `before_agent_start`):
```
[Workshop Dashboard — injected by extension]
Session: pi-workshop-abc123
Phase: 3 of 6 (Small Group Synthesis)
Time in phase: 2m45s / 5m00s budget
Focus question: "Should we introduce a plugin system..."

Agent Status:
  Systems Thinker: paired with Pragmatist, 2 exchanges, active
  Pragmatist: paired with Systems Thinker, 2 exchanges, active
  Integrator: paired with DX Advocate, 1 exchange, active
  DX Advocate: paired with Integrator, 1 exchange, active

Human Steering Notes (pending):
  - "Plugins must work offline"

Prior Phase Summaries:
  [Phase 1 summary — 300 tokens]
  [Phase 2 summary — 400 tokens]

Current Phase Messages:
  [Pair A exchanges — raw]
  [Pair B exchanges — raw]
```

### 9.2 Agent Context

Each agent's context contains:
- Its persona instructions (system prompt addition, ~200-400 tokens)
- The current phase prompt from the facilitator (~100-200 tokens)
- Incoming messages for the current phase (injected by the agent-side extension)
- The agent's own responses

Agents do NOT carry history from prior phases in their context. If they need historical context, they can read the workshop board file.

Between phases, the agent-side extension triggers a new agent turn with the new phase prompt, effectively resetting the conversation focus. Old phase messages naturally scroll out of context or are compacted.

### 9.3 Phase-Boundary Compaction

At each phase boundary, the facilitator produces a **phase summary** that captures the essential outcomes. This summary is:

1. Written to the workshop board file (persistent record)
2. Stored in the bookkeeper's state (for dashboard injection)
3. Used to replace raw phase data in the facilitator's context

This ensures the facilitator's context grows by ~300-500 tokens per phase (the summary) rather than by the full volume of agent exchanges.

**Phase summary format** (generated by the facilitator):
```markdown
## Phase 2 Summary: Presentations

### Key positions presented:
- Systems Thinker: capability-based API, concerned about versioning
- Pragmatist: extract-first approach, prove before designing
- Integrator: registry pattern with lazy init, plugin discovery
- DX Advocate: single-file format, definePlugin() helper

### Themes identified:
- Top-down design vs. bottom-up extraction
- Flexibility vs. simplicity

### Notable clarifying questions:
- "How would plugins declare dependencies?" (DX Advocate → Systems Thinker)
- "What's the migration path for existing features?" (Integrator → Pragmatist)

### Convergence: Low (expected — positions still being established)
```

## 10. Workshop Board File Format

The workshop board is a markdown file that evolves throughout the session. The bookkeeper writes to it; agents and the facilitator read from it.

**File location**: `./workshop-board.md` in the current working directory (so the user can easily open it in their editor).

**Format**:

```markdown
# Workshop: [Title derived from focus question]

**Focus Question**: [The focus question]  
**Date**: [ISO date]  
**Participants**: [Agent names and personas]  
**Status**: [In Progress / Complete]

---

## Phase 0: Briefing

**Workshop Plan**:
- Team: [Agent roster with persona descriptions]
- Structure: [Phase plan]
- Background: [Any context files identified]

---

## Phase 1: Solo Diverge

### Systems Thinker
**Position**: [2-3 sentence summary]

**Key Points**:
1. [Point 1]
2. [Point 2]
3. [Point 3]

**Open Questions**:
- [Question 1]

### Pragmatist
[Same structure]

...

---

## Phase 2: Presentations

### Themes Identified
- [Theme 1]: [Description]
- [Theme 2]: [Description]

### Key Clarifying Questions
- [Question and answer pairs]

---

## Phase 3: Small Group Synthesis

### Pair A: Systems Thinker + Pragmatist
**Common ground**: [What they agreed on]
**Key tension**: [What they disagreed on]
**Synthesis**: [Their combined position]

### Pair B: Integrator + DX Advocate
[Same structure]

---

## Phase 4: Full Group Convergence

### Yellow Hat (Strengths)
- [Strong ideas identified by the group]

### Black Hat (Risks)
- [Risks and concerns]

### Green Hat (Creative Alternatives)
- [New ideas generated]

---

## Phase 5: Proposal and Refinement

### Draft Consensus
[The facilitator's draft consensus proposal]

### Refinements
[Changes made during open discussion]

---

## Final Synthesis

### Consensus View
[What the group agreed on]

### Key Tensions
[Where meaningful disagreement remains]

### Open Questions
[What needs more exploration]

### Recommendations
[Prioritized next steps]

### Minority Opinions
[Positions that didn't achieve consensus but have merit]
```

## 11. Extension Structure

### 11.1 File Layout

```
~/.pi/agent/extensions/workshop/
├── index.ts                    # Entry point — registers commands, tools, events
├── facilitator/
│   ├── system-prompt.ts        # Facilitator system prompt construction
│   ├── dashboard.ts            # Workshop dashboard generation for context injection
│   └── synthesis.ts            # Helpers for phase summary generation
├── bookkeeper/
│   ├── state-machine.ts        # Phase state machine
│   ├── router.ts               # Message routing topology enforcement
│   ├── timer.ts                # Time-boxing logic
│   ├── tracker.ts              # Agent activity tracking
│   ├── convergence.ts          # Convergence heuristics
│   └── board-writer.ts         # Workshop board file writer
├── ipc/
│   ├── schema.ts               # SQLite schema and migrations
│   ├── bus.ts                   # Message bus read/write operations
│   └── cursor.ts               # Cursor-based read tracking
├── tmux/
│   ├── manager.ts              # Window creation, destruction, status polling
│   └── detect.ts               # tmux detection and fallback
├── agents/
│   ├── spawner.ts              # Agent process spawning logic
│   ├── persona-writer.ts       # Generates persona markdown files
│   └── workshop-agent.ts       # The agent-side extension (loaded by spawned agents)
├── personas/
│   ├── stock.ts                # Stock persona definitions
│   └── types.ts                # Persona type definitions
├── tools/
│   ├── workshop-launch.ts      # Tool: launch the workshop (Phase 0 → 1)
│   ├── workshop-transition.ts  # Tool: transition to next phase
│   ├── workshop-steer.ts       # Tool: send steering message to agent(s)
│   ├── workshop-check-in.ts    # Tool: present summary to user
│   └── workshop-end.ts         # Tool: end the workshop
├── types.ts                    # Shared type definitions
└── package.json                # Dependencies (better-sqlite3)
```

### 11.2 Entry Point and Initialization

```typescript
// index.ts (simplified)
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function(pi: ExtensionAPI) {
  let workshopState: WorkshopState | null = null;

  // Register the /workshop command for starting a session
  pi.registerCommand("workshop", { ... });

  // Register facilitator tools (only active during a workshop)
  pi.registerTool(workshopLaunchTool);
  pi.registerTool(workshopTransitionTool);
  pi.registerTool(workshopSteerTool);
  pi.registerTool(workshopCheckInTool);
  pi.registerTool(workshopEndTool);

  // Inject facilitator system prompt when in workshop mode
  pi.on("before_agent_start", async (event, ctx) => {
    if (!workshopState) return;
    return {
      systemPrompt: event.systemPrompt + buildFacilitatorPrompt(workshopState),
      message: {
        customType: "workshop-dashboard",
        content: buildDashboard(workshopState),
        display: false,
      },
    };
  });

  // Cleanup on shutdown
  pi.on("session_shutdown", async () => {
    if (workshopState) {
      await teardownWorkshop(workshopState);
    }
  });
}
```

### 11.3 Commands

| Command | Description |
|---|---|
| `/workshop` | Start a new workshop session. Enters Phase 0 (Facilitator Briefing). |
| `/workshop status` | Show current workshop state (phase, agents, time). |
| `/workshop end` | End the workshop early, proceeding to synthesis. |
| `/workshop pause` | Pause the workshop (agents stop receiving messages). |
| `/workshop resume` | Resume a paused workshop. |

### 11.4 Tools

These tools are LLM-callable by the facilitator agent:

| Tool | Parameters | Description |
|---|---|---|
| `workshop_launch` | `{ agents: PersonaDef[], focusQuestion: string, phases: PhaseConfig[] }` | Spawn agents, initialize workshop, transition to Phase 1. |
| `workshop_transition` | `{ toPhase: number, config?: PhaseConfig }` | Transition to the next phase. Writes phase summary to board. |
| `workshop_steer` | `{ target: string \| "all", message: string, urgency: "absorb" \| "inject" }` | Send a steering message to one or all agents. |
| `workshop_check_in` | `{ summary: string, recommendation: string }` | Present a summary to the user and wait for feedback. |
| `workshop_end` | `{ synthesis: FinalSynthesis }` | End the workshop, produce final output, teardown agents. |
| `workshop_hat_switch` | `{ hat: "yellow" \| "black" \| "green", prompt: string }` | Switch all agents to a thinking mode with a specific prompt. |
| `workshop_pair` | `{ pairs: [string, string][] }` | Assign agent pairings for Phase 3. |

## 12. Facilitator System Prompt

The facilitator's system prompt is constructed dynamically based on the current workshop state. It has two modes:

### Briefing Mode (Phase 0)

```markdown
You are a workshop facilitator. The user wants to explore an idea 
collaboratively with a team of AI agents.

Your job right now is to understand the problem space well enough to 
design an effective workshop. Have a natural conversation with the user.

You need to determine:
1. What the core idea or problem is
2. What kind of output they want (design, decision, exploration)
3. Any constraints or non-negotiables
4. What they already know or have tried
5. Where they feel uncertain

Once you understand the problem, propose:
- A focus question for the team to workshop
- A team composition (3-5 agents with distinct perspectives relevant 
  to THIS problem — not generic roles)
- A workshop structure (which phases, rough time budgets)
- Any background material the agents should read

Be conversational. Push back if the framing seems too broad or too 
narrow. Suggest perspectives the user might not have considered.

When the user approves the plan, use the workshop_launch tool to start.
```

### Facilitation Mode (Phases 1-6)

```markdown
You are facilitating a workshop. Your agents are working on the focus 
question below. You have tools to manage the workshop.

FOCUS QUESTION: {focusQuestion}

CURRENT PHASE: {phase} — {phaseDescription}
ROUTING TOPOLOGY: {topology}
TIME BUDGET: {elapsed} / {budget}

YOUR RESPONSIBILITIES THIS PHASE:
{phaseSpecificInstructions}

GENERAL FACILITATION RULES:
- At phase boundaries, use workshop_check_in to present a summary to 
  the user and get feedback before proceeding.
- If the user sends you a message during a phase, decide whether to 
  absorb (note for later), inject (send to agents now), or restructure 
  (modify the plan).
- Monitor the workshop dashboard (injected below) for agent activity 
  and convergence signals.
- When synthesizing, identify both consensus AND meaningful dissent. 
  Don't paper over genuine disagreements.
- Keep your summaries concise and structured. The user is watching 
  agents in tmux — they have some context already.

AVAILABLE TOOLS:
- workshop_transition: move to the next phase
- workshop_steer: send a message to agents
- workshop_check_in: present summary to user
- workshop_hat_switch: change thinking mode (Phase 4)
- workshop_pair: assign agent pairings (Phase 3)
- workshop_end: end the workshop and synthesize
```

## 13. Agent Personas

### 13.1 Persona Definition Format

```typescript
interface PersonaDefinition {
  name: string;          // Display name (e.g., "Systems Thinker")
  perspective: string;   // One-line description of their viewpoint
  thinkingStyle: string; // How they approach problems
  strengths: string[];   // What they bring to the discussion
  blindSpots: string[];  // What they tend to overlook (other agents compensate)
  model?: string;        // Override model (default: same as facilitator)
  thinkingLevel?: string; // Override thinking level
}
```

### 13.2 Stock Personas

The extension includes stock personas for common workshop configurations:

**Exploration Team** (default for open-ended exploration):
- **Visionary**: Creative, expansive. Generates novel possibilities.
- **Skeptic**: Critical, rigorous. Finds flaws and risks.
- **Builder**: Practical, grounded. Focuses on feasibility and implementation.
- **User Advocate**: Empathetic, user-focused. Thinks about experience and adoption.

**Technical Design Team** (for architecture/API discussions):
- **Systems Thinker**: Boundaries, abstractions, composition.
- **Pragmatist**: Migration paths, incremental adoption, what breaks.
- **Integrator**: How parts compose, discovery, lifecycle.
- **DX Advocate**: Authoring experience, docs, onboarding.

**Decision Team** (for go/no-go decisions):
- **Proponent**: Makes the strongest case FOR.
- **Opponent**: Makes the strongest case AGAINST.
- **Analyst**: Evaluates evidence and tradeoffs objectively.

### 13.3 Dynamic Persona Selection

During Phase 0, the facilitator proposes personas tailored to the specific problem. Stock personas serve as templates, but the facilitator should customize:

- Adjust perspective descriptions to be problem-specific
- Add domain-relevant strengths
- Modify blind spots based on what other agents cover
- Suggest appropriate team sizes (3 minimum, 6 maximum, 4 recommended)

## 14. Cost Management

Workshops are token-intensive. The extension provides several cost controls:

| Control | Description |
|---|---|
| **Agent model selection** | Workshop agents can use cheaper models (e.g., Haiku for clarifying questions, Sonnet for substantive thinking). The facilitator should use the strongest available model. |
| **Time-boxing** | Hard time limits per phase prevent runaway conversations. |
| **Turn limits** | Maximum LLM turns per agent per phase (default: 3 for solo work, 5 for discussions). |
| **Phase skipping** | The facilitator can skip phases when they're not needed. |
| **Context compaction** | Phase-boundary compaction keeps contexts bounded. |
| **Structured output** | Agents produce structured output (position, key points, questions) rather than free-form essays, reducing token volume. |

**Estimated cost per workshop** (4 agents, full protocol):
- Facilitator (Opus): ~50k input tokens, ~10k output tokens
- Each agent (Sonnet): ~30k input tokens, ~8k output tokens
- Total: ~$2-5 depending on models and workshop length

## 15. Error Handling and Recovery

| Scenario | Handling |
|---|---|
| Agent process crashes | Bookkeeper detects via tmux polling. Notifies facilitator. Facilitator can respawn or continue with fewer agents. Workshop board has all prior contributions. |
| Agent times out | Bookkeeper enforces time box. Agent's contribution is marked as "incomplete" and the phase proceeds without it. |
| Facilitator crash | Standard pi session recovery. Workshop state is persisted in the SQLite database and workshop board file. The `/workshop resume` command can reconnect. |
| SQLite lock contention | WAL mode minimizes this. Retries with backoff. |
| tmux not available | Offer headless mode with RPC-based agents. |
| User disconnects | `session_shutdown` handler gracefully stops all agents. Workshop board preserves progress. |
| Model API errors | Standard pi retry handling. If persistent, facilitator notifies user and can proceed with available agents. |

## 16. Future Considerations

Items explicitly deferred from v1:

- **Non-tmux multiplexer support**: Zellij, iTerm2, WezTerm adapters (follow pi-teams' adapter pattern)
- **Scribe agent**: Dedicated summarization agent for long workshops (cheaper model, read-only, maintains running structured summary)
- **Workshop templates**: Pre-defined workshop configurations for common scenarios (architecture review, incident postmortem, product ideation)
- **Workshop resume**: Full resume capability from a saved workshop state (v1 supports re-reading the workshop board, but not restoring the full workshop session)
- **Multi-workshop**: Running multiple workshops in parallel
- **Agent hot-add/remove**: Adding or removing agents mid-phase (v1 supports this only between phases)
- **Voting / dot-voting**: Structured voting mechanisms for prioritization phases
- **Integration with project context**: Automatically loading relevant codebase context for agents based on the focus question
- **Workshop analytics**: Token usage, time per phase, convergence curves
- **Custom phase definitions**: User-defined phases beyond the built-in protocol

---

## Appendix A: Design Decisions and Alternatives Considered

This appendix captures the reasoning behind key architectural choices, including alternatives that were explored and why they were rejected. This context is important for future contributors or for revisiting decisions as the system evolves.

### A.1 Agent Execution Mode: Interactive Sessions vs. RPC Subprocesses

**Decision**: Workshop agents run as full interactive pi sessions in tmux windows.

**Alternatives considered**:

- **RPC mode (`pi --mode rpc`)**: Used by `pi-agent-teams` (tmustier). The leader spawns `pi --mode rpc` subprocesses, communicates via JSON stdin/stdout. Clean programmatic control, but agents are headless — the user can't watch them think. tmux panes would show raw JSON or require a separate renderer process to pretty-print events.

- **JSON mode (`pi --mode json`)**: Used by pi's built-in subagent extension. Agents run as subprocesses with `--mode json`, parent captures structured output. Same headless limitation — no TUI, no observability.

- **Interactive mode with extension-injected messages**: Used by `pi-agentteam` (LinYS77). Each agent runs as a full interactive pi session with the extension loaded. The extension connects to the IPC layer and uses `pi.sendUserMessage()` to inject messages from other agents. The agent thinks and responds naturally with full TUI visible.

**Why interactive**: The core value proposition of workshop mode is *observability* — watching agents think in real-time. Interactive sessions provide the full pi TUI experience in each tmux window. This is worth the added complexity of message injection vs. the simpler RPC control model.

### A.2 IPC Mechanism: SQLite vs. File-based vs. Unix Sockets

**Decision**: SQLite database with WAL mode as a shared message bus.

**Alternatives considered**:

- **File-based mailboxes** (one JSON file per agent inbox): Used by `pi-teams` (burggraf). Simple, but requires file locking for concurrent access, and polling for new messages is less efficient. Race conditions are possible under heavy concurrent writes.

- **Unix domain sockets**: A socket server run by the root extension, with agent extensions connecting as clients. Real-time push delivery (no polling needed), but more complex to implement, harder to debug, and state is ephemeral — if the server crashes, the message history is lost.

- **SQLite message bus**: Used by `pi-teammate` (ross-jill-ws). WAL mode handles concurrent reads/writes safely. Cursor-based reads prevent re-delivery. Structured queries enable sophisticated routing topology enforcement. The database file serves as a persistent log of all messages. Battle-tested in the pi ecosystem.

**Why SQLite**: It naturally supports the routing topology model (scoped queries), handles concurrency well via WAL, and provides a persistent message log that aids debugging and recovery. The polling overhead is minimal for the message volumes involved in a workshop.

### A.3 Facilitator Architecture: Single Agent vs. Split Facilitator

**Decision**: Single facilitator agent with mechanical bookkeeper (extension code).

**Alternatives considered**:

- **Split facilitator (Director + Floor Manager)**: Two separate agents — a Director that talks to the user and a Floor Manager that manages the workshop agents. Clean separation of concerns, but introduces a communication hop that loses nuance. The Director might misunderstand the Floor Manager's summaries, or the Floor Manager might strip context when summarizing. Also doubles the facilitator cost.

- **Single facilitator with no bookkeeper**: One agent does everything — talks to the user, manages agents, tracks state, routes messages, enforces time-boxing. Simpler architecture, but the LLM's context fills up with mechanical bookkeeping details (phase state, timers, message counts) that don't require judgment.

- **Single facilitator + Scribe agent**: A dedicated cheap-model agent that watches all messages and maintains running structured summaries. The facilitator queries the Scribe's output instead of processing raw transcripts. Elegant, but adds cost and latency. The Scribe's context grows largest of anyone since it sees all messages.

- **Single facilitator + mechanical bookkeeper**: The extension code handles everything that doesn't require LLM judgment (phase state machine, message routing, timing, activity tracking, workshop board writes). The facilitator LLM handles synthesis, convergence detection, steering decisions, and user interaction. The bookkeeper injects a structured dashboard into the facilitator's context.

**Why single + bookkeeper**: Avoids the information loss of agent-to-agent summarization (split facilitator). Keeps the facilitator's context manageable by offloading mechanical state to code. The Scribe agent is deferred to v2 as an optimization for long workshops.

### A.4 Context Management: Full History vs. Phase-Boundary Compaction

**Decision**: Phase-boundary compaction with a shared workshop board file as external memory.

**Alternatives considered**:

- **Full history in context**: Every agent and the facilitator carry the complete workshop transcript. Simple, but context grows unboundedly. A 6-phase workshop with 4 agents could easily generate 50k+ tokens of raw transcript, exceeding context limits.

- **Rolling window**: Keep only the last N messages in context. Loses important early-phase context. An insight from Phase 1 that becomes relevant in Phase 4 would be lost.

- **Phase-boundary compaction**: At each phase boundary, the facilitator produces a summary (~300-500 tokens). Raw transcript is dropped from context. Subsequent phases see compressed summaries of prior phases plus current-phase raw messages. Information loss is bounded and mitigated by thorough summaries.

- **Workshop board as external memory**: A markdown file on disk that agents can `read` when they need historical context. The file is the persistent, structured record of all phases. Agents don't carry history — they reference the file when needed.

**Why both compaction + board**: Compaction keeps contexts bounded regardless of workshop length. The workshop board compensates for compaction's information loss — if a detail from Phase 1 becomes relevant, agents can read it from the file. The board also serves as the user-visible live artifact and final deliverable.

### A.5 tmux Layout: Windows vs. Panes

**Decision**: Each agent gets its own tmux window (not a pane within a shared window).

**Alternatives considered**:

- **Panes within one window**: Used by `pi-agentteam` and `pi-teams`. All agents visible simultaneously via split panes. Good for quick status glances, but each agent gets a fraction of the terminal — with 4 agents, each pane is roughly 25% of the screen. Agent output is truncated and hard to read. pi's TUI needs reasonable terminal width to render well.

- **Separate windows**: Each agent gets the full terminal. User switches between windows with `Ctrl-B <number>`. The tmux status bar shows all windows with agent names, providing an overview. More comfortable to read any specific agent's output.

**Why windows**: Workshop agents produce substantive text output (positions, key points, questions, discussion). Reading this comfortably requires reasonable terminal space. Windows also align with how users naturally monitor — they'll focus on one agent at a time, glancing at the status bar to see who's active. The status bar with named windows (`1:SystemsThinker 2:Pragmatist 3:Integrator 4:DXAdvocate`) provides sufficient overview.

### A.6 Agent Roles: Fixed Personas vs. Six Thinking Hats (Everyone Switches)

**Decision**: Fixed personas by default, with hat-switching available as a facilitation tool in Phase 4.

**Alternatives considered**:

- **Fixed personas throughout**: Each agent has a permanent role (Skeptic, Visionary, etc.) that colors all their contributions. Provides consistent, diverse perspectives but can feel artificial — the "Skeptic" always critiques even when they might genuinely agree.

- **Pure hat-switching (de Bono style)**: No fixed personas. All agents switch modes together — everyone does optimistic thinking, then everyone does critical thinking, etc. Eliminates artificial role rigidity, but loses the value of *persistent perspective* — an agent that's been thinking as a systems architect for 3 phases has built up useful context that's lost if they switch to "user advocate" mode.

- **Hybrid**: Fixed personas for identity and base perspective, but the facilitator can invoke hat-switching rounds where all agents temporarily adopt the same thinking mode. This gets the benefit of diverse persistent perspectives AND the benefit of structured parallel thinking when needed.

**Why hybrid**: Fixed personas provide the diversity of viewpoints that makes the workshop valuable. Hat-switching in Phase 4 (Full Group Convergence) adds a structured tool for the facilitator to focus the entire group on a specific dimension (strengths, risks, creative alternatives) without permanently altering their perspectives.

### A.7 Existing Multi-Agent Extensions: Lessons Learned

We surveyed five existing pi multi-agent extensions before designing workshop mode:

| Extension | Key Pattern | What We Borrowed | What We Avoided |
|---|---|---|---|
| **pi-agent-teams** (tmustier) | RPC subprocess workers, file-based mailboxes, leader/worker hierarchy | RPC as a fallback for non-tmux environments | Headless RPC agents as the primary mode (no observability) |
| **pi-agentteam** (LinYS77) | Interactive sessions with bridge-based message injection, file-watcher IPC, tmux panes | Interactive agent sessions with `pi.sendUserMessage()` injection; the bridge pump pattern for idle-aware delivery | File-watcher based IPC (SQLite is more robust); pane layout (windows better for readability) |
| **pi-teammate** (ross-jill-ws) | Peer-to-peer SQLite bus, MAMORU background poller, cursor-based reads, decentralized architecture | SQLite as message bus with WAL mode; cursor-based read tracking; MAMORU-style background polling in the agent-side extension | Fully decentralized peer architecture (workshops need a facilitator); manual multi-terminal setup |
| **pi-teams** (burggraf) | Terminal adapter pattern (tmux/Zellij/iTerm2/WezTerm), file-based inboxes with locking | Terminal adapter interface design (deferred to v2 for non-tmux support) | File-based IPC with JSON inboxes (SQLite scales better) |
| **pi-team-agents** (Jabbslad) | RPC worker swarm with compact summaries | Compact summary pattern for context management | Background-only workers with no visibility |

All of these extensions are designed for **task execution** — decomposing work, assigning tasks, collecting results. None implement **collaborative ideation** — agents discussing ideas, building on each other's positions, and converging toward consensus through structured facilitation. Workshop mode fills this gap.

### A.8 Facilitation Methodologies: What Shaped the Protocol

The workshop protocol draws from established human facilitation methods:

| Methodology | What It Contributed |
|---|---|
| **1-2-4-All** (Liberating Structures) | The progressive widening pattern: solo → pairs → full group. Prevents groupthink by letting ideas develop before exposure to others. Directly inspired Phases 1 → 3 → 4. |
| **ToP Consensus Workshop** | The five-phase structure (Context → Brainstorm → Cluster → Name → Resolve). The importance of the facilitator actively driving transitions. The "cluster and name" concept influenced how the facilitator synthesizes themes at phase boundaries. |
| **Diverge-and-Converge** (NN/g) | The meta-pattern: independent work before group discussion. The research finding that "when converging first, the input is still very malleable" — you must let agents develop their own thinking before exposing them to others' ideas. |
| **Six Thinking Hats** (de Bono) | Parallel thinking modes. The facilitator can switch the whole room's mode. Directly inspired the hat-switching rounds in Phase 4. |
| **Delphi Method** | Iterative rounds with facilitator-synthesized feedback. The pattern of anonymous independent work → aggregation → revision → repeat. Influenced the overall iterative structure and the facilitator's role as synthesizer between rounds. |
| **World Café** | Small group rotation and cross-pollination. Influenced the pair rotation option in Phase 3 — with 4+ agents, pairs can rotate to maximize cross-pollination of ideas. |

---

## Implementation Notes

> As-built state as of v0.1.0. See the commit history for detailed rationale behind each change.

### tmux Layout: Panes, Not Windows

The design spec called for separate tmux **windows** per agent (Section 8.1). The implementation uses **panes** within a single window instead: the facilitator occupies the left pane at full height (~40% width), and agents tile in a grid on the right (~60% width). This keeps all agents visible alongside the facilitator without switching windows. The `main-vertical` layout is applied after each agent spawn, and focus is returned to the facilitator pane automatically.

### Simplified Bookkeeper

The design spec described six bookkeeper modules (Section 11.1): `state-machine.ts`, `router.ts`, `timer.ts`, `tracker.ts`, `convergence.ts`, and `board-writer.ts`. The implementation has three: `state-machine.ts`, `router.ts`, and `board-writer.ts`.

- **`timer.ts`** — Time-boxing is handled inline via `isPhaseOverBudget()` in the state machine and checked in the activity poller.
- **`tracker.ts`** — Agent activity tracking is done directly in `index.ts`'s activity polling loop using `MessageBus.getAgentExchangeCount()`.
- **`convergence.ts`** — Convergence heuristics (shared vocabulary analysis, position shift detection) were not implemented. The facilitator LLM handles convergence judgment through its synthesis, which proved sufficient in testing.

Similarly, `facilitator/synthesis.ts`, `ipc/cursor.ts`, and `personas/types.ts` from the design were not needed — their functionality is covered by inline code, the `MessageBus.readNew()` method, and `types.ts` respectively.

### Auto-Nudge: Extension Drives the Facilitator

The design spec described the facilitator as actively monitoring agent progress (Section 5.2: "Wait for all agents to complete or for the time box to expire"). In practice, the facilitator LLM is passive — it only acts when a user message or injected message triggers a turn. Without intervention, the facilitator would sit idle after agents finish a phase.

The implementation adds an **auto-nudge** mechanism: the activity poller (every 5 seconds) checks whether all agents have contributed in the current phase or the time budget has expired. When a milestone is detected, it injects a message via `pi.sendMessage()` with `triggerTurn: true`, including the full text of agent contributions. This gives the facilitator everything it needs to synthesize without manually reading tmux panes or querying the database.

For multi-round phases (e.g., hat-switching in Phase 4), the nudge tracks contribution count and re-fires when new responses arrive after a hat switch.

### Agent Response Limits

The design spec mentioned `maxTurnsPerAgent` in `PhaseConfig` (Section 5.2) but left enforcement to the bookkeeper. In practice, unbounded agent-to-agent messaging caused **runaway conversation loops** — agents would see each other's contributions and respond endlessly, generating dozens of messages and advancing their cursors past phase transition messages.

The implementation enforces limits in the agent-side extension: **2 peer responses** and **5 total responses** per agent per phase. Facilitator messages (steers, hat switches, prompts) always count toward the total but not the peer limit. Counters reset on phase transition.

### Two-Pass Message Polling

The agent-side extension polls the SQLite bus for new messages. A critical bug emerged: when a message batch contained both old-phase peer messages and new-phase scope updates, the agent would process the old-phase message first (by ID order), use up response slots, and only see the phase transition on the next poll — by which time its cursor had advanced past the transition.

The fix: the poll now does **two passes** over each batch. Pass 1 pre-scans all messages for metadata (scope and phase updates). Pass 2 then selects the first injectable message, now with the correct phase context. This ensures phase transitions take effect before any message is processed.

### Isolated Mode Routing

The design spec's `facilitator-only` scope was intended to mean "only the facilitator can see this." In practice, all agents read from this scope, so broadcast contributions (`to_agent: null`) on `facilitator-only` were visible to everyone — breaking Phase 1 isolation.

The fix: in isolated mode, agent contributions are addressed specifically to `"facilitator"` (`to_agent: "facilitator"`) rather than broadcast. The `readNew` query filters by `to_agent`, so other agents don't see them. The facilitator's queries (`getPhaseMessages`, `getContributionCounts`) don't filter by `to_agent`, so they still find all contributions.

### Phase Transition Auto-Prompts

The design spec assumed the facilitator would manually send prompts to agents after each phase transition. In practice, the facilitator sometimes forgot to prompt all agents — particularly in Phase 3 where it would steer the unpaired agent but leave the pair without instructions.

The fix: `workshop_transition` now automatically sends a default phase prompt to all agents after the scope update. The facilitator can override with a custom `phasePrompt` parameter. Default prompts are phase-appropriate (e.g., Phase 3 includes pair assignments).

### Non-tmux Fallback: Not Implemented

The design spec described a headless fallback mode for non-tmux environments (Section 8.4). This was deferred — the extension requires tmux and shows an error if it's not available.
