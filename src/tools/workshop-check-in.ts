/**
 * Tool: workshop_check_in
 *
 * Present a phase summary to the user and wait for feedback.
 */

import { Type } from "typebox";
import type { WorkshopState, PhaseNumber } from "../types.ts";
import { PHASE_LABELS } from "../types.ts";

export const workshopCheckInSchema = Type.Object({
  summary: Type.String({
    description: "Structured summary of the current phase for the user",
  }),
  recommendation: Type.String({
    description: "What you recommend doing next (e.g., proceed to Phase 3, adjust pairings, end early)",
  }),
});

export type WorkshopCheckInInput = {
  summary: string;
  recommendation: string;
};

export function createWorkshopCheckInTool(
  getState: () => WorkshopState | null,
) {
  return {
    name: "workshop_check_in",
    label: "Workshop Check-in",
    description:
      "Present a phase summary to the user and ask for feedback before proceeding. Use at phase boundaries.",
    promptSnippet: "Present a workshop phase summary to the user",
    parameters: workshopCheckInSchema,

    async execute(
      _toolCallId: string,
      params: WorkshopCheckInInput,
    ) {
      const state = getState();
      if (!state) {
        return {
          content: [{ type: "text" as const, text: "No active workshop." }],
          details: {},
        };
      }

      const phase = state.currentPhase;
      const nextPhase = Math.min(phase + 1, 6) as PhaseNumber;

      return {
        content: [
          {
            type: "text" as const,
            text: `**Phase ${phase} (${PHASE_LABELS[phase]}) — Check-in**

${params.summary}

**Recommendation**: ${params.recommendation}

**Options**:
- "proceed" — continue with the recommended plan
- "adjust" — modify the next phase (pairings, focus, time budget)
- "steer" — inject a constraint or direction for the agents
- "end early" — skip to final synthesis`,
          },
        ],
        details: {
          phase,
          nextPhase,
        },
      };
    },
  };
}
