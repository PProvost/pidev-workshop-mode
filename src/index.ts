/**
 * Workshop Mode — pi extension entry point.
 *
 * Registers commands, tools, and event handlers for
 * structured multi-agent workshopping sessions.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { WorkshopState } from "./types.ts";
import { TmuxManager } from "./tmux/manager.ts";
import { isInsideTmux } from "./tmux/detect.ts";
import { buildFacilitatorPrompt } from "./facilitator/system-prompt.ts";
import { buildDashboard } from "./facilitator/dashboard.ts";
import { createWorkshopLaunchTool } from "./tools/workshop-launch.ts";
import { createWorkshopTransitionTool } from "./tools/workshop-transition.ts";
import { createWorkshopSteerTool } from "./tools/workshop-steer.ts";
import { createWorkshopCheckInTool } from "./tools/workshop-check-in.ts";
import { createWorkshopEndTool } from "./tools/workshop-end.ts";
import { createWorkshopHatSwitchTool } from "./tools/workshop-hat-switch.ts";
import { MessageBus } from "./ipc/bus.ts";

export default function workshopMode(pi: ExtensionAPI) {
  let workshopState: WorkshopState | null = null;
  let tmuxManager: TmuxManager | null = null;
  let activityPollTimer: ReturnType<typeof setInterval> | null = null;
  let facilitatorBus: MessageBus | null = null;

  // --- State accessors ---

  function getState(): WorkshopState | null {
    return workshopState;
  }

  function setState(state: WorkshopState): void {
    workshopState = state;
    // Start activity polling when workshop begins
    if (!activityPollTimer) {
      activityPollTimer = setInterval(pollAgentActivity, 5000);
    }
  }

  function clearState(): void {
    workshopState = null;
    if (activityPollTimer) {
      clearInterval(activityPollTimer);
      activityPollTimer = null;
    }
    if (facilitatorBus) {
      facilitatorBus.close();
      facilitatorBus = null;
    }
  }

  function getTmux(): TmuxManager | null {
    if (!tmuxManager && isInsideTmux()) {
      tmuxManager = new TmuxManager();
    }
    return tmuxManager;
  }

  // --- Activity polling ---

  function pollAgentActivity(): void {
    if (!workshopState) return;

    try {
      if (!facilitatorBus) {
        facilitatorBus = new MessageBus(workshopState.dbPath);
      }
      for (const [name, agent] of workshopState.agents) {
        const count = facilitatorBus.getAgentExchangeCount(name);
        if (count > agent.exchangeCount) {
          agent.exchangeCount = count;
          agent.lastActivityMs = Date.now();
        }
      }
    } catch {
      // Ignore polling errors
    }
  }

  // --- Commands ---

  pi.registerCommand("workshop", {
    description: "Start or manage a workshop session",
    handler: async (args, ctx) => {
      const subcommand = args?.trim().split(/\s+/)[0] ?? "";

      switch (subcommand) {
        case "status": {
          if (!workshopState) {
            ctx.ui.notify("No active workshop.", "info");
            return;
          }
          const { PHASE_LABELS } = await import("./types.ts");
          ctx.ui.notify(
            `Workshop ${workshopState.id} — Phase ${workshopState.currentPhase} (${PHASE_LABELS[workshopState.currentPhase]})`,
            "info",
          );
          return;
        }

        case "end": {
          if (!workshopState) {
            ctx.ui.notify("No active workshop.", "info");
            return;
          }
          pi.sendUserMessage(
            "The user wants to end the workshop early. Please move to final synthesis.",
            { deliverAs: "followUp" },
          );
          return;
        }

        case "pause": {
          if (!workshopState) {
            ctx.ui.notify("No active workshop.", "info");
            return;
          }
          workshopState.status = "paused";
          ctx.ui.notify("Workshop paused.", "info");
          return;
        }

        case "resume": {
          if (!workshopState) {
            ctx.ui.notify("No active workshop.", "info");
            return;
          }
          workshopState.status = "running";
          ctx.ui.notify("Workshop resumed.", "info");
          return;
        }

        default: {
          // Start a new workshop — entering Phase 0 (Briefing)
          if (workshopState) {
            ctx.ui.notify(
              "A workshop is already active. Use /workshop end first.",
              "warning",
            );
            return;
          }

          if (!isInsideTmux()) {
            ctx.ui.notify(
              "Workshop mode requires tmux. Please start pi inside a tmux session.",
              "error",
            );
            return;
          }

          // Initialize the tmux manager
          tmuxManager = new TmuxManager();

          // Kick off the briefing conversation by injecting a facilitator message
          pi.sendMessage(
            {
              customType: "workshop-start",
              content:
                "The user wants to start a workshop. Enter briefing mode: ask what they'd like to workshop and help them design the session.",
              display: false,
            },
            { triggerTurn: true },
          );
          return;
        }
      }
    },
  });

  // --- Tools ---

  pi.registerTool(createWorkshopLaunchTool(getState, setState, getTmux) as any);
  pi.registerTool(createWorkshopTransitionTool(getState) as any);
  pi.registerTool(createWorkshopSteerTool(getState) as any);
  pi.registerTool(createWorkshopCheckInTool(getState) as any);
  pi.registerTool(createWorkshopEndTool(getState, clearState, getTmux) as any);
  pi.registerTool(createWorkshopHatSwitchTool(getState) as any);

  // --- Event handlers ---

  // Inject facilitator system prompt and dashboard
  pi.on("before_agent_start", async (event, ctx) => {
    const prompt = buildFacilitatorPrompt(workshopState);

    const result: any = {
      systemPrompt: event.systemPrompt + "\n\n" + prompt,
    };

    // Inject dashboard during active workshop phases
    if (workshopState && workshopState.currentPhase > 0) {
      result.message = {
        customType: "workshop-dashboard",
        content: buildDashboard(workshopState),
        display: false,
      };
    }

    return result;
  });

  // Cleanup on shutdown
  pi.on("session_shutdown", async () => {
    if (activityPollTimer) {
      clearInterval(activityPollTimer);
      activityPollTimer = null;
    }
    if (facilitatorBus) {
      facilitatorBus.close();
      facilitatorBus = null;
    }
    if (tmuxManager && workshopState) {
      tmuxManager.killAllAgents();
    }
  });
}
