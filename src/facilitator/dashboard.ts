/**
 * Workshop dashboard — structured state injected into the
 * facilitator's context via before_agent_start.
 */

import type { WorkshopState } from "../types.ts";
import { PHASE_LABELS } from "../types.ts";
import {
  phaseElapsedMs,
  formatElapsed,
  formatBudget,
} from "../bookkeeper/state-machine.ts";

/**
 * Build the dashboard string injected into the facilitator's context.
 */
export function buildDashboard(state: WorkshopState): string {
  const elapsed = phaseElapsedMs(state);
  const budget = state.phaseConfig.timeBudgetMs;

  const agentLines = Array.from(state.agents.values())
    .map((a) => {
      const parts = [`  ${a.name}:`];
      parts.push(`${a.exchangeCount} exchanges`);
      if (a.pairedWith && a.pairedWith.length > 0) {
        parts.push(`paired with ${a.pairedWith.join(", ")}`);
      }
      const idleSec = Math.floor((Date.now() - a.lastActivityMs) / 1000);
      if (idleSec > 30) {
        parts.push(`idle ${idleSec}s`);
      } else {
        parts.push("active");
      }
      return parts.join(", ");
    })
    .join("\n");

  const steeringNotes =
    state.pendingSteeringNotes.length > 0
      ? state.pendingSteeringNotes.map((n) => `  - ${n}`).join("\n")
      : "  (none)";

  const phaseSummaries = Array.from(state.phaseSummaries.entries())
    .sort(([a], [b]) => a - b)
    .map(([phase, summary]) => `  [Phase ${phase} — ${PHASE_LABELS[phase]}]: ${summary}`)
    .join("\n\n");

  return `[Workshop Dashboard — injected by extension]
Session: ${state.id}
Phase: ${state.currentPhase} of 6 (${PHASE_LABELS[state.currentPhase]})
Topology: ${state.phaseConfig.topology}
Time in phase: ${formatElapsed(elapsed)} / ${formatBudget(budget)}
Focus question: "${state.focusQuestion}"

Agent Status:
${agentLines}

Human Steering Notes (pending):
${steeringNotes}

Prior Phase Summaries:
${phaseSummaries || "  (none yet)"}`;
}
