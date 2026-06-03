/**
 * Shared type definitions for workshop mode.
 */

// --- Phases ---

export type PhaseNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type PhaseName =
  | "briefing"
  | "solo-diverge"
  | "presentations"
  | "small-group"
  | "full-group"
  | "proposal"
  | "output";

export const PHASE_NAMES: Record<PhaseNumber, PhaseName> = {
  0: "briefing",
  1: "solo-diverge",
  2: "presentations",
  3: "small-group",
  4: "full-group",
  5: "proposal",
  6: "output",
};

export const PHASE_LABELS: Record<PhaseNumber, string> = {
  0: "Facilitator Briefing",
  1: "Solo Diverge",
  2: "Round-Robin Presentations",
  3: "Small Group Synthesis",
  4: "Full Group Convergence",
  5: "Proposal and Refinement",
  6: "Output",
};

// --- Routing ---

export type RoutingTopology =
  | "isolated"
  | "presentation"
  | "paired"
  | "moderated"
  | "open";

export type MessageScope =
  | "facilitator-only"
  | `presentation:${string}`
  | `pair:${string}`
  | "moderated"
  | "open";

export type MessageType =
  | "prompt"
  | "contribution"
  | "clarifying_question"
  | "clarification"
  | "synthesis"
  | "steer"
  | "hat_switch"
  | "human_input";

export type ThinkingHat = "yellow" | "black" | "green";

// --- Personas ---

export interface PersonaDefinition {
  name: string;
  perspective: string;
  thinkingStyle: string;
  strengths: string[];
  blindSpots: string[];
  model?: string;
  thinkingLevel?: string;
}

// --- Phase Configuration ---

export interface PhaseConfig {
  phase: PhaseNumber;
  timeBudgetMs: number;
  maxTurnsPerAgent: number;
  topology: RoutingTopology;
  /** For Phase 2: presentation order */
  presentationOrder?: string[];
  /** For Phase 3: agent pairings */
  pairs?: [string, string][];
  /** For Phase 4: hat sequence */
  hatSequence?: ThinkingHat[];
}

// --- Workshop State ---

export type WorkshopStatus = "briefing" | "running" | "paused" | "complete";

export interface AgentStatus {
  name: string;
  persona: PersonaDefinition;
  paneId: string;
  exchangeCount: number;
  lastActivityMs: number;
  /** Which agent(s) this agent is paired with in Phase 3 */
  pairedWith?: string[];
}

export interface WorkshopState {
  id: string;
  workshopDir: string;
  dbPath: string;
  cwd: string;
  status: WorkshopStatus;
  focusQuestion: string;
  agents: Map<string, AgentStatus>;
  currentPhase: PhaseNumber;
  phaseConfig: PhaseConfig;
  phasePlan: PhaseConfig[];
  phaseStartedAt: number;
  phaseSummaries: Map<PhaseNumber, string>;
  pendingSteeringNotes: string[];
  boardPath: string;
}

// --- IPC Messages ---

export interface BusMessage {
  id: number;
  from_agent: string;
  to_agent: string | null;
  scope: MessageScope;
  phase: PhaseNumber;
  round: number | null;
  type: MessageType;
  content: string;
  metadata: string | null;
  created_at: number;
}
