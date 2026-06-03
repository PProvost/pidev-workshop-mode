/**
 * Tool: workshop_transition
 *
 * Transitions to the next workshop phase.
 */

import { Type } from "typebox";
import type { WorkshopState, PhaseNumber, MessageScope } from "../types.ts";
import { PHASE_LABELS } from "../types.ts";
import { transitionPhase } from "../bookkeeper/state-machine.ts";
import { getAllowedScopes } from "../bookkeeper/router.ts";
import { appendPhaseSummary } from "../bookkeeper/board-writer.ts";
import { MessageBus } from "../ipc/bus.ts";

export const workshopTransitionSchema = Type.Object({
  toPhase: Type.Number({ description: "Phase number to transition to (1-6)" }),
  phaseSummary: Type.String({
    description: "Summary of the phase that just completed (written to the workshop board)",
  }),
  phasePrompt: Type.Optional(
    Type.String({
      description: "Prompt to send to all agents for the new phase. If omitted, a default prompt is generated based on the phase.",
    }),
  ),
  pairs: Type.Optional(
    Type.Array(
      Type.Object({
        agent1: Type.String({ description: "First agent in the pair" }),
        agent2: Type.String({ description: "Second agent in the pair" }),
      }),
      { description: "Agent pairings for Phase 3" },
    ),
  ),
  presentationOrder: Type.Optional(
    Type.Array(Type.String(), {
      description: "Presentation order for Phase 2",
    }),
  ),
});

export type WorkshopTransitionInput = {
  toPhase: number;
  phaseSummary: string;
  pairs?: Array<{ agent1: string; agent2: string }>;
  presentationOrder?: string[];
  phasePrompt?: string;
};

function defaultPhasePrompt(phase: PhaseNumber, state: WorkshopState): string {
  const focus = state.focusQuestion;
  switch (phase) {
    case 1:
      return `Focus question: "${focus}"\n\nProvide your independent analysis with your Position, Key Points, and Open Questions.`;
    case 2:
      return `We're now in the presentations round. When it's your turn, present your position to the group. When others present, you may ask clarifying questions only — no rebuttals yet.`;
    case 3: {
      const pairInfo = state.phaseConfig.pairs
        ?.map(([a, b]) => `${a} ↔ ${b}`)
        .join(", ") ?? "(pairs not assigned)";
      return `We're now in paired synthesis. Pairs: ${pairInfo}\n\nDiscuss with your partner: What common ground do you share? What tensions or tradeoffs exist? Develop a synthesized position together.`;
    }
    case 4:
      return `We're now in full group convergence. Build on the discussion so far. What are the strongest ideas? Where do tensions remain? Work toward a shared position.`;
    case 5:
      return `We're now in the proposal refinement phase. A draft consensus has been presented. Refine it — raise genuinely new concerns, suggest improvements, but don't rehash settled points.`;
    default:
      return `Entering Phase ${phase}. Continue the workshop discussion on: "${focus}"`;
  }
}

export function createWorkshopTransitionTool(
  getState: () => WorkshopState | null,
) {
  return {
    name: "workshop_transition",
    label: "Phase Transition",
    description: "Transition to the next workshop phase. Writes the phase summary to the workshop board.",
    promptSnippet: "Transition to the next workshop phase",
    parameters: workshopTransitionSchema,

    async execute(
      _toolCallId: string,
      params: WorkshopTransitionInput,
    ) {
      const state = getState();
      if (!state) {
        return {
          content: [{ type: "text" as const, text: "No active workshop." }],
          details: {},
        };
      }

      const previousPhase = state.currentPhase;

      // Write phase summary to board
      appendPhaseSummary(state.boardPath, previousPhase, params.phaseSummary);
      state.phaseSummaries.set(previousPhase, params.phaseSummary);

      // Perform the transition
      const result = transitionPhase(state, params.toPhase as PhaseNumber, {
        pairs: params.pairs?.map((p) => [p.agent1, p.agent2] as [string, string]),
        presentationOrder: params.presentationOrder,
      });

      if (!result.success) {
        return {
          content: [
            { type: "text" as const, text: `Transition failed: ${result.error}` },
          ],
          details: {},
        };
      }

      // Notify agents of scope change + send phase prompt
      const bus = new MessageBus(state.dbPath);
      const toPhase = params.toPhase as PhaseNumber;
      const prompt = params.phasePrompt || defaultPhasePrompt(toPhase, state);

      for (const [agentName] of state.agents) {
        const newScopes = getAllowedScopes(agentName, state);

        // Silent scope update
        bus.send({
          fromAgent: "facilitator",
          toAgent: agentName,
          scope: "facilitator-only",
          phase: toPhase,
          type: "steer",
          content: "",
          metadata: {
            updateScopes: newScopes,
            updatePhase: params.toPhase,
            silent: true,
          },
        });

        // Phase prompt (skip for Phase 6 — output phase has no agents)
        if (toPhase < 6) {
          bus.send({
            fromAgent: "facilitator",
            toAgent: agentName,
            scope: "facilitator-only",
            phase: toPhase,
            type: "prompt",
            content: prompt,
          });
        }
      }
      bus.close();

      return {
        content: [
          {
            type: "text" as const,
            text: `Transitioned from Phase ${previousPhase} to Phase ${params.toPhase} (${PHASE_LABELS[params.toPhase as PhaseNumber]}).`,
          },
        ],
        details: {
          previousPhase,
          newPhase: params.toPhase,
        },
      };
    },
  };
}
