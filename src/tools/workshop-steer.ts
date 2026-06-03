/**
 * Tool: workshop_steer
 *
 * Send a steering message to one or all agents.
 */

import { Type } from "typebox";
import { StringEnum } from "@earendil-works/pi-ai";
import type { WorkshopState, PhaseNumber } from "../types.ts";
import { MessageBus } from "../ipc/bus.ts";

export const workshopSteerSchema = Type.Object({
  target: Type.String({
    description: 'Agent name to steer, or "all" for all agents',
  }),
  message: Type.String({ description: "Steering message content" }),
  urgency: StringEnum(["absorb", "inject"] as const, {
    description: '"inject" sends immediately; "absorb" queues for next transition',
  }),
});

export type WorkshopSteerInput = {
  target: string;
  message: string;
  urgency: "absorb" | "inject";
};

export function createWorkshopSteerTool(
  getState: () => WorkshopState | null,
) {
  return {
    name: "workshop_steer",
    label: "Steer Agent",
    description: "Send a steering message to one or all workshop agents.",
    promptSnippet: "Send a steering message to workshop agents",
    parameters: workshopSteerSchema,

    async execute(
      _toolCallId: string,
      params: WorkshopSteerInput,
    ) {
      const state = getState();
      if (!state) {
        return {
          content: [{ type: "text" as const, text: "No active workshop." }],
          details: {},
        };
      }

      if (params.urgency === "absorb") {
        state.pendingSteeringNotes.push(
          `[To ${params.target}]: ${params.message}`,
        );
        return {
          content: [
            {
              type: "text" as const,
              text: `Noted for next transition: "${params.message}" → ${params.target}`,
            },
          ],
          details: {},
        };
      }

      // Inject immediately
      const bus = new MessageBus(state.dbPath);
      const targets =
        params.target === "all"
          ? Array.from(state.agents.keys())
          : [params.target];

      for (const target of targets) {
        bus.send({
          fromAgent: "facilitator",
          toAgent: target,
          scope: "facilitator-only",
          phase: state.currentPhase,
          type: "steer",
          content: params.message,
        });
      }
      bus.close();

      return {
        content: [
          {
            type: "text" as const,
            text: `Steering message sent to ${params.target}: "${params.message}"`,
          },
        ],
        details: { target: params.target },
      };
    },
  };
}
