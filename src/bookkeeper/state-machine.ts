/**
 * Workshop phase state machine.
 *
 * Manages phase transitions, enforces valid transitions,
 * and tracks phase timing.
 */

import type {
  PhaseNumber,
  PhaseConfig,
  RoutingTopology,
  WorkshopState,
  WorkshopStatus,
} from "../types.ts";
import { PHASE_LABELS } from "../types.ts";

/** Default phase configurations */
export function defaultPhaseConfig(phase: PhaseNumber): PhaseConfig {
  const defaults: Record<PhaseNumber, Omit<PhaseConfig, "phase">> = {
    0: { timeBudgetMs: Infinity, maxTurnsPerAgent: 0, topology: "isolated" },
    1: { timeBudgetMs: 5 * 60_000, maxTurnsPerAgent: 3, topology: "isolated" },
    2: { timeBudgetMs: 3 * 60_000, maxTurnsPerAgent: 2, topology: "presentation" },
    3: { timeBudgetMs: 6 * 60_000, maxTurnsPerAgent: 5, topology: "paired" },
    4: { timeBudgetMs: 8 * 60_000, maxTurnsPerAgent: 5, topology: "moderated" },
    5: { timeBudgetMs: 8 * 60_000, maxTurnsPerAgent: 5, topology: "open" },
    6: { timeBudgetMs: Infinity, maxTurnsPerAgent: 0, topology: "isolated" },
  };
  return { phase, ...defaults[phase] };
}

/** Build a default full phase plan */
export function defaultPhasePlan(): PhaseConfig[] {
  return [1, 2, 3, 4, 5, 6].map((p) => defaultPhaseConfig(p as PhaseNumber));
}

export interface PhaseTransitionResult {
  success: boolean;
  error?: string;
  previousPhase?: PhaseNumber;
  newPhase?: PhaseNumber;
}

/**
 * Attempt a phase transition. Validates the transition and updates state.
 */
export function transitionPhase(
  state: WorkshopState,
  toPhase: PhaseNumber,
  config?: Partial<PhaseConfig>,
): PhaseTransitionResult {
  const previousPhase = state.currentPhase;

  // Phase 0 can only go forward
  if (previousPhase === 0 && toPhase < 1) {
    return { success: false, error: "Cannot go backward from briefing" };
  }

  // Can't transition to phase 0 once started
  if (toPhase === 0 && previousPhase > 0) {
    return { success: false, error: "Cannot return to briefing phase" };
  }

  // Phase 6 is terminal
  if (previousPhase === 6) {
    return { success: false, error: "Workshop is already complete" };
  }

  // Find the config for the target phase
  const planned = state.phasePlan.find((p) => p.phase === toPhase);
  const baseConfig = planned ?? defaultPhaseConfig(toPhase);
  const phaseConfig: PhaseConfig = { ...baseConfig, ...config, phase: toPhase };

  // Update state
  state.currentPhase = toPhase;
  state.phaseConfig = phaseConfig;
  state.phaseStartedAt = Date.now();

  if (toPhase === 6) {
    state.status = "complete";
  } else if (state.status !== "paused") {
    state.status = "running";
  }

  return { success: true, previousPhase, newPhase: toPhase };
}

/**
 * Get elapsed time in the current phase.
 */
export function phaseElapsedMs(state: WorkshopState): number {
  return Date.now() - state.phaseStartedAt;
}

/**
 * Check if the current phase has exceeded its time budget.
 */
export function isPhaseOverBudget(state: WorkshopState): boolean {
  if (state.phaseConfig.timeBudgetMs === Infinity) return false;
  return phaseElapsedMs(state) > state.phaseConfig.timeBudgetMs;
}

/**
 * Get the topology for the current phase.
 */
export function currentTopology(state: WorkshopState): RoutingTopology {
  return state.phaseConfig.topology;
}

/**
 * Format elapsed time as "Xm YYs".
 */
export function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}m ${sec.toString().padStart(2, "0")}s`;
}

/**
 * Format a time budget as "Xm YYs" or "∞".
 */
export function formatBudget(ms: number): string {
  if (ms === Infinity) return "∞";
  return formatElapsed(ms);
}
