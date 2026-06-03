/**
 * Workshop Mode — pi extension entry point.
 *
 * Registers commands, tools, and event handlers for
 * structured multi-agent workshopping sessions.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { WorkshopState, PhaseNumber } from "./types.ts";
import { PHASE_LABELS } from "./types.ts";
import { isPhaseOverBudget, phaseElapsedMs, formatElapsed } from "./bookkeeper/state-machine.ts";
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
  /** Track whether we've already nudged the facilitator for the current phase */
  let hasNudgedForPhase: PhaseNumber | null = null;
  /** Track the phase when agents were last checked, to reset nudge on transition */
  let lastPolledPhase: PhaseNumber | null = null;
  /** Track contribution count at last nudge, for multi-round re-nudging */
  let lastNudgedContributionCount: number | null = null;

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

  // --- Activity polling + milestone detection ---

  function pollAgentActivity(): void {
    if (!workshopState || workshopState.status !== "running") return;
    if (workshopState.currentPhase === 0 || workshopState.currentPhase === 6) return;

    try {
      if (!facilitatorBus) {
        facilitatorBus = new MessageBus(workshopState.dbPath);
      }

      // Reset nudge tracking on phase change
      if (lastPolledPhase !== workshopState.currentPhase) {
        lastPolledPhase = workshopState.currentPhase;
        hasNudgedForPhase = null;
        lastNudgedContributionCount = null;
      }

      // Update exchange counts
      for (const [name, agent] of workshopState.agents) {
        const count = facilitatorBus.getAgentExchangeCount(name);
        if (count > agent.exchangeCount) {
          agent.exchangeCount = count;
          agent.lastActivityMs = Date.now();
        }
      }

      // --- Milestone detection ---
      const phase = workshopState.currentPhase;
      const agentCount = workshopState.agents.size;
      const contributionCounts = facilitatorBus.getContributionCounts(phase);
      const agentsWithContributions = contributionCounts.size;
      const totalContributions = Array.from(contributionCounts.values()).reduce((a, b) => a + b, 0);
      const allResponded = agentsWithContributions >= agentCount;
      const overBudget = isPhaseOverBudget(workshopState);
      const elapsed = phaseElapsedMs(workshopState);

      // Don't nudge twice for the same milestone
      if (hasNudgedForPhase === workshopState.currentPhase) {
        // But DO re-nudge if contribution count has grown significantly
        // (handles multi-round phases like hat-switching in Phase 4)
        if (totalContributions <= (lastNudgedContributionCount ?? 0)) return;
      }

      let nudgeMessage: string | null = null;

      if (allResponded || overBudget) {
        // Build the nudge with actual contribution content
        const phaseMessages = facilitatorBus.getPhaseMessages(phase);
        const contributions = phaseMessages.filter(
          (m) => m.type === "contribution",
        );

        // Only include contributions added since last nudge
        const newContributions = lastNudgedContributionCount
          ? contributions.slice(lastNudgedContributionCount)
          : contributions;

        const header = allResponded
          ? `All ${agentCount} agents have responded in Phase ${phase} (${PHASE_LABELS[phase]}). Time elapsed: ${formatElapsed(elapsed)}.`
          : `Phase ${phase} (${PHASE_LABELS[phase]}) has exceeded its time budget (${formatElapsed(elapsed)}). ${agentsWithContributions}/${agentCount} agents responded.`;

        const agentSummaries = newContributions
          .map((c) => {
            // Truncate long contributions to keep context manageable
            const content = c.content.length > 1500
              ? c.content.slice(0, 1500) + "\n... (truncated)"
              : c.content;
            return `### ${c.from_agent}\n${content}`;
          })
          .join("\n\n");

        nudgeMessage = `${header}\n\n## Agent Contributions\n\n${agentSummaries}\n\nUse workshop_check_in to present a summary to the user, then proceed with the workshop plan.`;
      }

      if (nudgeMessage) {
        hasNudgedForPhase = workshopState.currentPhase;
        lastNudgedContributionCount = totalContributions;
        console.error(
          `[workshop-poll] NUDGE phase=${phase} agents=${agentsWithContributions}/${agentCount} ` +
          `contribs=${totalContributions} elapsed=${formatElapsed(elapsed)}`,
        );
        pi.sendMessage(
          {
            customType: "workshop-milestone",
            content: nudgeMessage,
            display: false,
          },
          { triggerTurn: true },
        );
      } else if (agentsWithContributions > 0) {
        console.error(
          `[workshop-poll] waiting phase=${phase} agents=${agentsWithContributions}/${agentCount} ` +
          `contribs=${totalContributions} elapsed=${formatElapsed(elapsed)}`,
        );
      }
    } catch (err) {
      console.error("[workshop-poll] ERROR:", err);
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
