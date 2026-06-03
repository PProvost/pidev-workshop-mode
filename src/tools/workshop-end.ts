/**
 * Tool: workshop_end
 *
 * End the workshop, produce final output, teardown agents.
 */

import { Type } from "typebox";
import type { WorkshopState, PhaseNumber } from "../types.ts";
import { transitionPhase } from "../bookkeeper/state-machine.ts";
import { appendFinalSynthesis } from "../bookkeeper/board-writer.ts";
import { TmuxManager } from "../tmux/manager.ts";

export const workshopEndSchema = Type.Object({
  consensusView: Type.String({ description: "What the group agreed on" }),
  keyTensions: Type.String({ description: "Where meaningful disagreement remains" }),
  openQuestions: Type.String({ description: "What needs more exploration" }),
  recommendations: Type.String({ description: "Prioritized next steps" }),
  minorityOpinions: Type.Optional(
    Type.String({ description: "Positions that didn't achieve consensus but have merit" }),
  ),
});

export type WorkshopEndInput = {
  consensusView: string;
  keyTensions: string;
  openQuestions: string;
  recommendations: string;
  minorityOpinions?: string;
};

export function createWorkshopEndTool(
  getState: () => WorkshopState | null,
  clearState: () => void,
  getTmux: () => TmuxManager | null,
) {
  return {
    name: "workshop_end",
    label: "End Workshop",
    description: "End the workshop, write the final synthesis, and dismiss agents.",
    promptSnippet: "End the workshop and produce final synthesis",
    parameters: workshopEndSchema,

    async execute(
      _toolCallId: string,
      params: WorkshopEndInput,
    ) {
      const state = getState();
      if (!state) {
        return {
          content: [{ type: "text" as const, text: "No active workshop." }],
          details: {},
        };
      }

      // Build final synthesis
      const synthesis = `### Consensus View
${params.consensusView}

### Key Tensions
${params.keyTensions}

### Open Questions
${params.openQuestions}

### Recommendations
${params.recommendations}
${params.minorityOpinions ? `\n### Minority Opinions\n${params.minorityOpinions}` : ""}`;

      // Write to board
      appendFinalSynthesis(state.boardPath, synthesis);

      // Transition to Phase 6
      transitionPhase(state, 6 as PhaseNumber);

      // Kill agent panes
      const tmux = getTmux();
      if (tmux) {
        tmux.killAllAgents();
      }

      // Clear workshop state
      clearState();

      return {
        content: [
          {
            type: "text" as const,
            text: `Workshop complete! Final synthesis written to \`workshop-board.md\`.

${synthesis}

The workshop board file has the full structured record of the session. You can continue chatting here for follow-up questions or to start implementing recommendations.`,
          },
        ],
        details: { boardPath: state.boardPath },
      };
    },
  };
}
