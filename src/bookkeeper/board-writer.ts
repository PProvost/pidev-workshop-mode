/**
 * Workshop board file writer.
 *
 * Maintains the workshop-board.md file as a persistent,
 * evolving record of the workshop session.
 */

import * as fs from "node:fs";
import type { WorkshopState, PersonaDefinition, PhaseNumber } from "../types.ts";
import { PHASE_LABELS } from "../types.ts";

/**
 * Initialize the workshop board with header and Phase 0 info.
 */
export function initializeBoard(state: WorkshopState): void {
  const agents = Array.from(state.agents.values());
  const agentList = agents
    .map((a) => `- **${a.name}**: ${a.persona.perspective}`)
    .join("\n");

  const phaseList = state.phasePlan
    .map((p) => `- Phase ${p.phase}: ${PHASE_LABELS[p.phase]}`)
    .join("\n");

  const content = `# Workshop: ${state.focusQuestion}

**Focus Question**: ${state.focusQuestion}
**Date**: ${new Date().toISOString().split("T")[0]}
**Participants**: ${agents.map((a) => a.name).join(", ")}
**Status**: In Progress

---

## Phase 0: Briefing

**Workshop Plan**:

**Team**:
${agentList}

**Structure**:
${phaseList}
`;

  fs.writeFileSync(state.boardPath, content);
}

/**
 * Append a phase summary to the workshop board.
 */
export function appendPhaseSummary(
  boardPath: string,
  phase: PhaseNumber,
  summary: string,
): void {
  const section = `
---

## Phase ${phase}: ${PHASE_LABELS[phase]}

${summary}
`;

  fs.appendFileSync(boardPath, section);
}

/**
 * Append the final synthesis to the workshop board.
 */
export function appendFinalSynthesis(
  boardPath: string,
  synthesis: string,
): void {
  const section = `
---

## Final Synthesis

${synthesis}
`;

  fs.appendFileSync(boardPath, section);

  // Update status to Complete
  const content = fs.readFileSync(boardPath, "utf-8");
  const updated = content.replace("**Status**: In Progress", "**Status**: Complete");
  fs.writeFileSync(boardPath, updated);
}

/**
 * Read the current workshop board content.
 */
export function readBoard(boardPath: string): string {
  try {
    return fs.readFileSync(boardPath, "utf-8");
  } catch {
    return "";
  }
}
