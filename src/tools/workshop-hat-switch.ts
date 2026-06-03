/**
 * Tool: workshop_hat_switch
 *
 * Switch all agents to a thinking mode (Phase 4).
 */

import { Type } from "typebox";
import { StringEnum } from "@earendil-works/pi-ai";
import type { WorkshopState, ThinkingHat, PhaseNumber } from "../types.ts";
import { MessageBus } from "../ipc/bus.ts";

const HAT_PROMPTS: Record<ThinkingHat, string> = {
  yellow:
    "🟡 YELLOW HAT — Focus on VALUE and STRENGTHS. What are the strongest ideas from the discussion so far? What should we definitely keep? What are the benefits we shouldn't overlook?",
  black:
    "⚫ BLACK HAT — Focus on RISKS and CONCERNS. What could go wrong? What are the weaknesses in our current thinking? What edge cases or failure modes are we ignoring?",
  green:
    "🟢 GREEN HAT — Focus on CREATIVE ALTERNATIVES. Can we combine the best ideas in new ways? Are there approaches we haven't considered? What if we removed a constraint — what becomes possible?",
};

export const workshopHatSwitchSchema = Type.Object({
  hat: StringEnum(["yellow", "black", "green"] as const, {
    description: "Which thinking hat to switch to",
  }),
  additionalPrompt: Type.Optional(
    Type.String({ description: "Additional context or focus for this hat round" }),
  ),
});

export type WorkshopHatSwitchInput = {
  hat: ThinkingHat;
  additionalPrompt?: string;
};

export function createWorkshopHatSwitchTool(
  getState: () => WorkshopState | null,
) {
  return {
    name: "workshop_hat_switch",
    label: "Hat Switch",
    description: "Switch all agents to a thinking mode (yellow=strengths, black=risks, green=creative). Use in Phase 4.",
    promptSnippet: "Switch agents to a Six Thinking Hats mode",
    parameters: workshopHatSwitchSchema,

    async execute(
      _toolCallId: string,
      params: WorkshopHatSwitchInput,
    ) {
      const state = getState();
      if (!state) {
        return {
          content: [{ type: "text" as const, text: "No active workshop." }],
          details: {},
        };
      }

      const prompt = params.additionalPrompt
        ? `${HAT_PROMPTS[params.hat]}\n\n${params.additionalPrompt}`
        : HAT_PROMPTS[params.hat];

      const bus = new MessageBus(state.dbPath);
      for (const [agentName] of state.agents) {
        bus.send({
          fromAgent: "facilitator",
          toAgent: agentName,
          scope: "facilitator-only",
          phase: state.currentPhase,
          type: "hat_switch",
          content: prompt,
        });
      }
      bus.close();

      const hatLabel = params.hat.charAt(0).toUpperCase() + params.hat.slice(1);
      return {
        content: [
          {
            type: "text" as const,
            text: `Switched all agents to ${hatLabel} Hat thinking mode.`,
          },
        ],
        details: { hat: params.hat },
      };
    },
  };
}
