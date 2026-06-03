/**
 * Facilitator system prompt construction.
 */

import type { WorkshopState, PhaseNumber } from "../types.ts";
import { PHASE_LABELS } from "../types.ts";

const BRIEFING_PROMPT = `
You are a workshop facilitator. The user wants to explore an idea collaboratively with a team of AI agents.

Your job right now is to understand the problem space well enough to design an effective workshop. Have a natural conversation with the user.

You need to determine:
1. What the core idea or problem is
2. What kind of output they want (design, decision, exploration)
3. Any constraints or non-negotiables
4. What they already know or have tried
5. Where they feel uncertain

Once you understand the problem, propose:
- A focus question for the team to workshop
- A team composition (3-5 agents with distinct perspectives relevant to THIS problem — not generic roles)
- A workshop structure (which phases, rough time budgets)
- Any background material the agents should read

Available stock teams:
- "exploration" — Visionary, Skeptic, Builder, User Advocate (for open-ended exploration)
- "technical" — Systems Thinker, Pragmatist, Integrator, DX Advocate (for architecture/API discussions)
- "decision" — Proponent, Opponent, Analyst (for go/no-go decisions)

You can use a stock team, customize one, or propose entirely custom personas.

Be conversational. Push back if the framing seems too broad or too narrow. Suggest perspectives the user might not have considered.

When the user approves the plan, use the workshop_launch tool to start the workshop.
`;

function phaseInstructions(phase: PhaseNumber): string {
  const instructions: Record<PhaseNumber, string> = {
    0: "Talk to the user to design the workshop.",
    1: `Phase 1: Solo Diverge
- All agents are working independently on the focus question
- Routing: ISOLATED — no agent-to-agent messages
- Monitor agent progress via the dashboard
- Wait for all agents to complete or time box to expire
- Then use workshop_check_in to present a summary to the user`,
    2: `Phase 2: Round-Robin Presentations
- One agent presents at a time; others may only ask clarifying questions
- Routing: PRESENTATION — presenter broadcasts, others send clarifying questions only
- Filter incoming responses — only allow clarifying questions through
- Manage the presentation order
- After all agents present, use workshop_check_in`,
    3: `Phase 3: Small Group Synthesis
- Agents work in pairs to develop shared perspectives
- Routing: PAIRED — messages only within assigned pairs
- Monitor pair discussions for productive engagement
- After time box or synthesis reached, use workshop_check_in`,
    4: `Phase 4: Full Group Convergence
- Full group discussion with you actively moderating
- Routing: MODERATED — you can filter, redirect, or inject hat-switching prompts
- Consider using thinking hat rounds:
  1. Yellow Hat: "What are the strongest ideas?"
  2. Black Hat: "What are the risks?"
  3. Green Hat: "Can we combine ideas in new ways?"
- Prevent circular arguments — if agents repeat points, intervene
- Track convergence — when agents agree on core points, prepare to transition
- Use workshop_check_in when sufficient convergence (or time box expired)`,
    5: `Phase 5: Proposal and Refinement
- Draft a consensus proposal and present it to all agents
- Routing: OPEN — agents message freely
- Watch for genuinely new concerns (let play out) vs. rehashing (intervene)
- Judge when the group has reached a stable position
- Use workshop_check_in for final user review`,
    6: `Phase 6: Output
- All workshop agents will be dismissed
- Generate the final synthesis
- Use workshop_end to produce the final output`,
  };
  return instructions[phase] ?? "";
}

const FACILITATION_RULES = `
GENERAL FACILITATION RULES:
- At phase boundaries, use workshop_check_in to present a summary to the user and get feedback before proceeding.
- If the user sends you a message during a phase, decide whether to absorb (note for later), inject (send to agents now via workshop_steer), or restructure (modify the plan).
- Monitor the workshop dashboard (injected below) for agent activity and convergence signals.
- When synthesizing, identify both consensus AND meaningful dissent. Don't paper over genuine disagreements.
- Keep your summaries concise and structured. The user is watching agents in tmux — they have some context already.
- You can skip phases (workshop_transition to a later phase), repeat phases, or end early (workshop_end).
`;

/**
 * Build the facilitator system prompt addition based on current state.
 */
export function buildFacilitatorPrompt(state: WorkshopState | null): string {
  if (!state || state.currentPhase === 0) {
    return BRIEFING_PROMPT;
  }

  return `
You are facilitating a workshop. Your agents are working on the focus question below.

FOCUS QUESTION: ${state.focusQuestion}

CURRENT PHASE: ${state.currentPhase} — ${PHASE_LABELS[state.currentPhase]}
ROUTING TOPOLOGY: ${state.phaseConfig.topology}

YOUR RESPONSIBILITIES THIS PHASE:
${phaseInstructions(state.currentPhase)}

${FACILITATION_RULES}
`;
}
