/**
 * Workshop agent extension — loaded by each spawned agent via `pi -e`.
 *
 * Reads config from environment variables:
 *   WORKSHOP_DB_PATH    — path to the shared SQLite database
 *   WORKSHOP_AGENT_NAME — this agent's name
 *   WORKSHOP_SCOPES     — JSON array of allowed message scopes
 *
 * Behavior:
 * 1. On session_start, begins polling the DB for new messages
 * 2. When a message arrives, injects it via pi.sendUserMessage()
 * 3. On agent_end, captures the response and writes it back to the DB
 * 4. Respects routing scopes — only reads messages matching allowed scopes
 * 5. Tracks per-phase response counts to prevent runaway conversation loops
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { MessageBus } from "../ipc/bus.ts";
import type { BusMessage, MessageScope, PhaseNumber } from "../types.ts";

const POLL_INTERVAL_MS = 1500;
/** Max responses an agent will give per phase to non-facilitator messages */
const MAX_PEER_RESPONSES_PER_PHASE = 2;
/** Max total responses per phase (facilitator + peer combined) */
const MAX_TOTAL_RESPONSES_PER_PHASE = 5;

export default function workshopAgent(pi: ExtensionAPI) {
  const dbPath = process.env.WORKSHOP_DB_PATH;
  const agentName = process.env.WORKSHOP_AGENT_NAME;
  const scopesJson = process.env.WORKSHOP_SCOPES;

  if (!dbPath || !agentName) {
    console.error("[workshop-agent] Missing WORKSHOP_DB_PATH or WORKSHOP_AGENT_NAME");
    return;
  }

  const bus = new MessageBus(dbPath);
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let isProcessing = false;
  let hasHadFirstMessage = false;
  let currentPhase: PhaseNumber = 1;
  let allowedScopes: MessageScope[] = scopesJson
    ? JSON.parse(scopesJson)
    : ["facilitator-only"];

  // Contribution routing
  let contributionTarget: string | null = computeContributionTarget(allowedScopes);

  // Per-phase response tracking to prevent runaway loops
  let phaseResponseCount = 0;
  let phasePeerResponseCount = 0;
  /** The message that triggered the current processing */
  let currentTriggerMessage: BusMessage | null = null;

  function computeContributionTarget(scopes: MessageScope[]): string | null {
    return scopes.length === 1 && scopes[0] === "facilitator-only"
      ? "facilitator"
      : null;
  }

  function resetPhaseCounters() {
    phaseResponseCount = 0;
    phasePeerResponseCount = 0;
    console.error(`[workshop-agent] ${agentName} phase counters reset`);
  }

  function updateScopes(scopes: MessageScope[]) {
    allowedScopes = scopes;
    contributionTarget = computeContributionTarget(scopes);
    console.error(
      `[workshop-agent] ${agentName} scopes updated: ${JSON.stringify(scopes)}, ` +
      `target: ${contributionTarget ?? "broadcast"}`,
    );
  }

  /**
   * Format a bus message for injection into the agent's conversation.
   */
  function formatMessage(msg: BusMessage): string {
    const phaseLabel = `Phase ${msg.phase}`;
    const header = `[Workshop — ${phaseLabel}]`;

    if (msg.type === "steer") {
      return `${header}\n[Facilitator steering]: ${msg.content}`;
    }
    if (msg.type === "hat_switch") {
      return `${header}\n[Facilitator — Thinking Hat Switch]: ${msg.content}`;
    }
    if (msg.type === "synthesis") {
      return `${header}\n[Facilitator Summary]:\n${msg.content}`;
    }

    const from = msg.from_agent === "facilitator" ? "Facilitator" : msg.from_agent;
    return `${header}\n[${from}]: ${msg.content}`;
  }

  /**
   * Check if a message is from the facilitator (not a peer agent).
   */
  function isFacilitatorMessage(msg: BusMessage): boolean {
    return msg.from_agent === "facilitator";
  }

  function poll() {
    if (isProcessing) return;

    try {
      const messages = bus.readNew(agentName, allowedScopes);

      for (const msg of messages) {
        // --- 1. Handle metadata (scope/phase updates) always, even if we skip injection ---
        if (msg.metadata) {
          try {
            const meta = JSON.parse(msg.metadata);
            if (meta.updateScopes) {
              updateScopes(meta.updateScopes);
            }
            if (meta.updatePhase !== undefined) {
              const newPhase = meta.updatePhase as PhaseNumber;
              if (newPhase !== currentPhase) {
                currentPhase = newPhase;
                resetPhaseCounters();
              }
            }
            // Skip silent/mechanical messages
            if (meta.silent || (meta.updateScopes && !msg.content.trim())) {
              continue;
            }
          } catch { /* inject it */ }
        }

        // --- 2. Skip messages from old phases ---
        if (msg.phase !== currentPhase) {
          console.error(
            `[workshop-agent] ${agentName} skipping message from phase ${msg.phase} (current: ${currentPhase})`,
          );
          continue;
        }

        // --- 3. Enforce per-phase response limits ---
        const isFromFacilitator = isFacilitatorMessage(msg);

        if (!isFromFacilitator) {
          // Peer message — check peer response limit
          if (phasePeerResponseCount >= MAX_PEER_RESPONSES_PER_PHASE) {
            console.error(
              `[workshop-agent] ${agentName} skipping peer message (limit ${MAX_PEER_RESPONSES_PER_PHASE} reached)`,
            );
            continue;
          }
        }

        if (phaseResponseCount >= MAX_TOTAL_RESPONSES_PER_PHASE) {
          console.error(
            `[workshop-agent] ${agentName} skipping message (total limit ${MAX_TOTAL_RESPONSES_PER_PHASE} reached)`,
          );
          continue;
        }

        // --- 4. Inject the message ---
        isProcessing = true;
        currentTriggerMessage = msg;
        const formatted = formatMessage(msg);

        if (!hasHadFirstMessage) {
          hasHadFirstMessage = true;
          pi.sendUserMessage(formatted);
        } else {
          pi.sendUserMessage(formatted, { deliverAs: "followUp" });
        }

        // Only inject one message at a time — wait for agent_end
        break;
      }
    } catch (err) {
      console.error("[workshop-agent] Poll error:", err);
    }
  }

  // Capture agent responses and write back to the message bus
  pi.on("agent_end", async (event) => {
    if (!isProcessing) return;

    const triggerMsg = currentTriggerMessage;
    isProcessing = false;
    currentTriggerMessage = null;

    const assistantMessages = (event.messages ?? []).filter(
      (m: any) => m.role === "assistant",
    );
    const texts: string[] = [];
    for (const msg of assistantMessages) {
      for (const part of msg.content) {
        if (part.type === "text") texts.push(part.text);
      }
    }

    if (texts.length > 0) {
      const response = texts.join("\n\n");
      const responseScope = allowedScopes[allowedScopes.length - 1] ?? "facilitator-only";

      bus.send({
        fromAgent: agentName,
        toAgent: contributionTarget,
        scope: responseScope,
        phase: currentPhase,
        type: "contribution",
        content: response,
      });

      // Update response counters
      phaseResponseCount++;
      if (triggerMsg && !isFacilitatorMessage(triggerMsg)) {
        phasePeerResponseCount++;
      }

      console.error(
        `[workshop-agent] ${agentName} responded (phase ${currentPhase}, ` +
        `total: ${phaseResponseCount}, peer: ${phasePeerResponseCount})`,
      );
    }
  });

  pi.on("session_start", async () => {
    console.error(`[workshop-agent] ${agentName} connected to ${dbPath}`);
    pollTimer = setInterval(poll, POLL_INTERVAL_MS);
  });

  pi.on("session_shutdown", async () => {
    if (pollTimer) clearInterval(pollTimer);
    bus.close();
    console.error(`[workshop-agent] ${agentName} shutting down`);
  });
}
