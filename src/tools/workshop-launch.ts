/**
 * Tool: workshop_launch
 *
 * Called by the facilitator to spawn agents and start the workshop.
 * Transitions from Phase 0 (Briefing) to Phase 1 (Solo Diverge).
 */

import { Type } from "typebox";
import { StringEnum } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { PersonaDefinition, PhaseConfig, WorkshopState, AgentStatus, PhaseNumber } from "../types.ts";
import { STOCK_TEAMS } from "../personas/stock.ts";
import { defaultPhasePlan, defaultPhaseConfig, transitionPhase } from "../bookkeeper/state-machine.ts";
import { TmuxManager } from "../tmux/manager.ts";
import { MessageBus } from "../ipc/bus.ts";
import { spawnAgents } from "../agents/spawner.ts";
import { initializeBoard } from "../bookkeeper/board-writer.ts";
import { isInsideTmux } from "../tmux/detect.ts";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

const PersonaSchema = Type.Object({
  name: Type.String({ description: "Display name for the agent" }),
  perspective: Type.String({ description: "One-line description of their viewpoint" }),
  thinkingStyle: Type.String({ description: "How they approach problems" }),
  strengths: Type.Array(Type.String(), { description: "What they bring to the discussion" }),
  blindSpots: Type.Array(Type.String(), { description: "What they tend to overlook" }),
  model: Type.Optional(Type.String({ description: "Override model for this agent" })),
  thinkingLevel: Type.Optional(Type.String({ description: "Override thinking level" })),
});

export const workshopLaunchSchema = Type.Object({
  focusQuestion: Type.String({ description: "The focus question for the workshop" }),
  stockTeam: Type.Optional(
    StringEnum(["exploration", "technical", "decision"] as const, {
      description: "Use a stock team preset instead of custom agents",
    }),
  ),
  agents: Type.Optional(
    Type.Array(PersonaSchema, {
      description: "Custom agent personas (used if stockTeam is not set)",
    }),
  ),
  skipPhases: Type.Optional(
    Type.Array(Type.Number(), {
      description: "Phase numbers to skip (e.g., [2, 3] to skip presentations and small group)",
    }),
  ),
});

export type WorkshopLaunchInput = {
  focusQuestion: string;
  stockTeam?: "exploration" | "technical" | "decision";
  agents?: PersonaDefinition[];
  skipPhases?: number[];
};

export function createWorkshopLaunchTool(
  getState: () => WorkshopState | null,
  setState: (state: WorkshopState) => void,
  getTmux: () => TmuxManager | null,
) {
  return {
    name: "workshop_launch",
    label: "Launch Workshop",
    description:
      "Spawn workshop agents and start the workshop. Use after the user approves the workshop plan in Phase 0.",
    promptSnippet: "Launch a workshop with agents and a focus question",
    parameters: workshopLaunchSchema,

    async execute(
      _toolCallId: string,
      params: WorkshopLaunchInput,
      _signal: AbortSignal | undefined,
    ) {
      // Validate we're in Phase 0
      const existing = getState();
      if (existing && existing.currentPhase > 0) {
        return {
          content: [{ type: "text" as const, text: "Workshop already launched." }],
          details: {},
        };
      }

      // Check tmux
      if (!isInsideTmux()) {
        return {
          content: [
            {
              type: "text" as const,
              text: "Workshop mode requires tmux. Please start pi inside a tmux session.",
            },
          ],
          details: {},
        };
      }

      // Resolve personas
      let personas: PersonaDefinition[];
      if (params.stockTeam) {
        personas = STOCK_TEAMS[params.stockTeam];
        if (!personas) {
          return {
            content: [
              { type: "text" as const, text: `Unknown stock team: ${params.stockTeam}` },
            ],
            details: {},
          };
        }
      } else if (params.agents && params.agents.length > 0) {
        personas = params.agents;
      } else {
        return {
          content: [
            {
              type: "text" as const,
              text: "Provide either stockTeam or agents array.",
            },
          ],
          details: {},
        };
      }

      if (personas.length < 2 || personas.length > 6) {
        return {
          content: [
            { type: "text" as const, text: "Team size must be 2-6 agents." },
          ],
          details: {},
        };
      }

      // Create workshop directory
      const workshopId = crypto.randomUUID().slice(0, 8);
      const workshopDir = path.join(os.homedir(), ".pi", "agent", "workshops", workshopId);
      fs.mkdirSync(workshopDir, { recursive: true });

      const cwd = process.cwd();
      const dbPath = path.join(workshopDir, "messages.db");
      const boardPath = path.join(cwd, "workshop-board.md");

      // Build phase plan
      let phasePlan = defaultPhasePlan();
      if (params.skipPhases) {
        phasePlan = phasePlan.filter(
          (p) => !params.skipPhases!.includes(p.phase),
        );
      }

      // Initialize message bus
      const bus = new MessageBus(dbPath);

      // Use the shared tmux manager from index.ts
      const tmux = getTmux();
      if (!tmux) {
        bus.close();
        return {
          content: [{ type: "text" as const, text: "tmux manager not available." }],
          details: {},
        };
      }

      // Build initial state
      const agentsMap = new Map<string, AgentStatus>();
      for (const persona of personas) {
        agentsMap.set(persona.name, {
          name: persona.name,
          persona,
          paneId: "", // filled after spawn
          exchangeCount: 0,
          lastActivityMs: Date.now(),
        });
      }

      const state: WorkshopState = {
        id: workshopId,
        workshopDir,
        dbPath,
        cwd,
        status: "running",
        focusQuestion: params.focusQuestion,
        agents: agentsMap,
        currentPhase: 0 as PhaseNumber,
        phaseConfig: defaultPhaseConfig(0),
        phasePlan,
        phaseStartedAt: Date.now(),
        phaseSummaries: new Map(),
        pendingSteeringNotes: [],
        boardPath,
      };

      // Spawn agents
      const initialScopes = ["facilitator-only"] as any[];
      const paneIds = spawnAgents(tmux, personas, workshopDir, dbPath, cwd, initialScopes);

      // Update pane IDs in state
      for (const [name, paneId] of paneIds) {
        const agent = agentsMap.get(name);
        if (agent) agent.paneId = paneId;
      }

      // Initialize workshop board
      initializeBoard(state);

      // Transition to Phase 1
      transitionPhase(state, 1 as PhaseNumber);

      // Store state
      setState(state);

      // Send the focus question to all agents after a brief delay
      // (agents need time to start up)
      setTimeout(() => {
        const delayedBus = new MessageBus(dbPath);
        for (const persona of personas) {
          delayedBus.send({
            fromAgent: "facilitator",
            toAgent: persona.name,
            scope: "facilitator-only",
            phase: 1 as PhaseNumber,
            type: "prompt",
            content: `Focus question for the workshop:\n\n"${params.focusQuestion}"\n\nPlease provide your initial response with your Position, Key Points, and Open Questions.`,
          });
        }
        delayedBus.close();
      }, 5000);

      // Close the initial bus (delayed send uses its own connection)
      bus.close();

      const agentNames = personas.map((p) => p.name).join(", ");
      return {
        content: [
          {
            type: "text" as const,
            text: `Workshop launched!\n\n**ID**: ${workshopId}\n**Focus**: ${params.focusQuestion}\n**Team**: ${agentNames}\n**Phase**: 1 (Solo Diverge)\n\nAgents are initializing in tmux panes to the right. They'll receive the focus question in a few seconds and begin working independently.\n\nYou can switch to their tmux panes to watch them think. I'll monitor their progress and present a summary when they're done.`,
          },
        ],
        details: { workshopId, agents: agentNames, phase: 1 },
      };
    },
  };
}
