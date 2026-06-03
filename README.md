# Workshop Mode

A [pi](https://pi.dev) extension that runs structured multi-agent brainstorming sessions. Describe a problem, and the extension spawns a team of AI agents with distinct perspectives that collaborate through a facilitated, phased discussion protocol — visible in real-time via tmux panes.

## What It Does

You start a workshop by typing `/workshop` and describing your problem. The facilitator (your root pi session) helps you frame the question, proposes a team, and then launches the workshop. Agents appear in tmux panes to the right of your session, and you can watch them think in real-time.

```
┌──────────────────┬──────────────┬──────────────┐
│                  │  Pragmatist  │  Integrator  │
│   Facilitator    ├──────────────┼──────────────┤
│   (your pane)    │  Systems     │  DX          │
│                  │  Thinker     │  Advocate    │
└──────────────────┴──────────────┴──────────────┘
```

The workshop follows a phased protocol inspired by established facilitation methodologies (1-2-4-All, ToP Consensus Workshop, Six Thinking Hats, Delphi Method). Each phase has specific rules about how agents communicate:

| Phase | What Happens | Agent Communication |
|-------|-------------|-------------------|
| **0. Briefing** | You and the facilitator design the session | No agents yet |
| **1. Solo Diverge** | Each agent independently responds to the focus question | Isolated — no cross-talk |
| **2. Presentations** | Agents present one at a time; others ask clarifying questions | One-to-many |
| **3. Paired Synthesis** | Agents work in pairs to find common ground | Pair-only |
| **4. Full Group** | Moderated discussion with Six Thinking Hats | All-to-all, facilitated |
| **5. Proposal** | Agents refine a draft consensus | Open discussion |
| **6. Output** | Final synthesis written to workshop board | Agents dismissed |

The facilitator manages phase transitions, synthesizes positions, and checks in with you at each boundary. You can steer the workshop at any time.

## Install

```bash
pi install npm:pi-workshop-mode
```

Or try it without installing:

```bash
pi -e npm:pi-workshop-mode
```

**Requirements**: tmux (agents run in tmux panes)

## Usage

### Start a Workshop

```bash
# Start pi inside tmux
tmux
pi
```

Then type `/workshop` and describe your problem:

```
You: /workshop

Facilitator: What would you like to workshop today?

You: We keep debating whether to use a monorepo or polyrepo 
for our microservices. I want to hear different perspectives.

Facilitator: [asks clarifying questions, proposes a team and plan]

You: Let's go.
```

### During a Workshop

- **Watch agents** — switch tmux panes to see agents thinking in real-time
- **Steer** — type in the facilitator pane at any time to add constraints or redirect
- **Check status** — `/workshop status`
- **Pause/resume** — `/workshop pause` and `/workshop resume`
- **End early** — `/workshop end`

### Workshop Output

When the workshop completes, you get:

1. **A `workshop-board.md` file** — structured record of the full session (positions, themes, synthesis)
2. **A final synthesis** from the facilitator with consensus view, key tensions, open questions, recommendations, and minority opinions
3. **Your facilitator session continues** — ask follow-up questions or start implementing

## Stock Teams

Three preset team configurations for common scenarios:

### Exploration (default for open-ended questions)

| Agent | Perspective |
|-------|------------|
| Visionary | Creative, expansive — generates novel possibilities |
| Skeptic | Critical, rigorous — finds flaws and risks |
| Builder | Practical, grounded — focuses on feasibility |
| User Advocate | Empathetic — prioritizes experience and adoption |

### Technical (for architecture and API discussions)

| Agent | Perspective |
|-------|------------|
| Systems Thinker | Boundaries, abstractions, composition |
| Pragmatist | Migration paths, what actually breaks |
| Integrator | How parts compose, discovery, lifecycle |
| DX Advocate | Authoring experience, docs, onboarding |

### Decision (for go/no-go decisions)

| Agent | Perspective |
|-------|------------|
| Proponent | Strongest case FOR |
| Opponent | Strongest case AGAINST |
| Analyst | Evaluates evidence and tradeoffs |

### Custom Personas

The facilitator can propose custom personas tailored to your problem, or you can specify them explicitly. Teams can have 2–6 agents.

## How It Works

### Architecture

- **Facilitator** — the LLM in your root pi session. Talks to you, orchestrates the workshop, synthesizes.
- **Bookkeeper** — TypeScript code (no LLM) that manages the phase state machine, message routing, time-boxing, and the workshop board file.
- **Workshop Agents** — full interactive pi sessions in tmux panes, each with a persona and the `workshop-agent` extension loaded.
- **Message Bus** — SQLite database (WAL mode) shared by all agents and the facilitator for inter-agent communication with cursor-based reads and scoped routing.

### Routing Topologies

Each phase enforces communication rules through message scoping:

| Topology | Who Can Talk to Whom |
|----------|---------------------|
| **Isolated** | Only facilitator → agent. No agent-to-agent. |
| **Presentation** | Presenter broadcasts; others send clarifying questions. |
| **Paired** | Messages only within assigned pairs. |
| **Moderated** | All agents can message; facilitator can filter/redirect. |
| **Open** | All agents message freely. |

### Six Thinking Hats

In Phase 4, the facilitator can switch all agents to a thinking mode:

- 🟡 **Yellow Hat** — Focus on strengths and value
- ⚫ **Black Hat** — Focus on risks and concerns
- 🟢 **Green Hat** — Focus on creative alternatives

### Auto-Nudge

The extension monitors agent activity and automatically nudges the facilitator when:
- All agents have responded in the current phase
- A phase's time budget has expired
- New responses arrive after a hat switch

The nudge includes the full text of agent contributions so the facilitator can synthesize without manually inspecting panes.

## Commands

| Command | Description |
|---------|-------------|
| `/workshop` | Start a new workshop session |
| `/workshop status` | Show current phase and agent status |
| `/workshop pause` | Pause the workshop |
| `/workshop resume` | Resume a paused workshop |
| `/workshop end` | End early and produce final synthesis |

## Configuration

Workshop behavior is controlled through the facilitator conversation in Phase 0. You can:

- Choose a stock team or define custom personas
- Skip phases (e.g., skip presentations and go straight to paired synthesis)
- Set the focus question
- Add constraints that the facilitator will inject into the discussion

Default time budgets and response limits are built in but the facilitator can adjust them based on the workshop dynamics.

## Cost

Workshops are token-intensive since they run multiple concurrent LLM sessions. Rough estimates for a full workshop:

| Component | Tokens |
|-----------|--------|
| Facilitator | ~50k input, ~10k output |
| Each agent | ~30k input, ~8k output |
| **4-agent workshop** | **~$1–3** depending on models |

Cost controls:
- Agents have per-phase response limits (2 peer responses, 5 total per phase)
- Phases are time-boxed
- The facilitator can skip phases when they're not needed
- Agents can use cheaper models than the facilitator

## Development

```bash
git clone <repo>
cd pi-workshop-mode
npm install

# Test locally
pi -e ./src/index.ts
```

### Project Structure

```
src/
├── index.ts                    # Entry point — commands, tools, events
├── types.ts                    # Shared type definitions
├── facilitator/
│   ├── system-prompt.ts        # Facilitator system prompt construction
│   └── dashboard.ts            # Workshop state dashboard for context injection
├── bookkeeper/
│   ├── state-machine.ts        # Phase state machine
│   ├── router.ts               # Message routing topology enforcement
│   └── board-writer.ts         # Workshop board markdown file writer
├── ipc/
│   ├── schema.ts               # SQLite schema
│   └── bus.ts                  # Message bus read/write operations
├── tmux/
│   ├── manager.ts              # Pane layout and lifecycle management
│   └── detect.ts               # tmux detection
├── agents/
│   ├── workshop-agent.ts       # Agent-side extension (loaded by spawned agents)
│   ├── spawner.ts              # Agent process spawning
│   └── persona-writer.ts       # Persona markdown file generation
├── personas/
│   └── stock.ts                # Stock persona definitions
└── tools/
    ├── workshop-launch.ts      # Launch the workshop
    ├── workshop-transition.ts  # Phase transitions
    ├── workshop-steer.ts       # Send steering messages
    ├── workshop-check-in.ts    # Present summaries to user
    ├── workshop-end.ts         # End and synthesize
    └── workshop-hat-switch.ts  # Six Thinking Hats mode switching
```

## License

MIT
