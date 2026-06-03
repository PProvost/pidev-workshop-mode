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
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { MessageBus } from "../ipc/bus.ts";
import type { BusMessage, MessageScope, PhaseNumber } from "../types.ts";

const POLL_INTERVAL_MS = 1500;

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
  // In isolated mode, contributions go to facilitator only (not broadcast)
  // In other modes, contributions are broadcast (to_agent: null)
  let contributionTarget: string | null = allowedScopes.length === 1 && allowedScopes[0] === "facilitator-only"
    ? "facilitator"
    : null;

  /**
   * Update the allowed scopes (called when phase transitions happen).
   * The facilitator sends scope updates via steer messages with metadata.
   */
  function updateScopes(scopes: MessageScope[]) {
    allowedScopes = scopes;
    // If only facilitator-only scope, we're in isolated mode — send to facilitator
    // Otherwise, broadcast
    contributionTarget = scopes.length === 1 && scopes[0] === "facilitator-only"
      ? "facilitator"
      : null;
    console.error(`[workshop-agent] ${agentName} scopes updated: ${JSON.stringify(scopes)}, target: ${contributionTarget ?? 'broadcast'}`);
  }

  /**
   * Format a bus message for injection into the agent's conversation.
   */
  function formatMessage(msg: BusMessage): string {
    const phaseLabel = `Phase ${msg.phase}`;
    const header = `[Workshop — ${phaseLabel}]`;

    // Handle special message types
    if (msg.type === "steer") {
      return `${header}\n[Facilitator steering]: ${msg.content}`;
    }
    if (msg.type === "hat_switch") {
      return `${header}\n[Facilitator — Thinking Hat Switch]: ${msg.content}`;
    }
    if (msg.type === "synthesis") {
      return `${header}\n[Facilitator Summary]:\n${msg.content}`;
    }

    // Regular messages: attribute to sender
    const from = msg.from_agent === "facilitator" ? "Facilitator" : msg.from_agent;
    return `${header}\n[${from}]: ${msg.content}`;
  }

  function poll() {
    if (isProcessing) return;

    try {
      const messages = bus.readNew(agentName, allowedScopes);

      for (const msg of messages) {
        // Handle scope update messages (metadata-driven)
        if (msg.metadata) {
          try {
            const meta = JSON.parse(msg.metadata);
            if (meta.updateScopes) {
              updateScopes(meta.updateScopes);
            }
            if (meta.updatePhase !== undefined) {
              currentPhase = meta.updatePhase;
            }
          } catch { /* ignore parse errors */ }
        }

        // Skip purely mechanical messages (scope updates, silent steers)
        if (msg.metadata) {
          try {
            const meta = JSON.parse(msg.metadata);
            if (meta.silent || (meta.updateScopes && !msg.content.trim())) {
              continue; // Mechanical message, no content to inject
            }
          } catch { /* inject it */ }
        }

        // Inject the message into the agent's conversation
        isProcessing = true;
        const formatted = formatMessage(msg);

        if (!hasHadFirstMessage) {
          // First message: send directly (agent is idle, no streaming)
          hasHadFirstMessage = true;
          pi.sendUserMessage(formatted);
        } else {
          // Subsequent messages: use followUp to avoid throwing if streaming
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
    isProcessing = false;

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
      // Determine the scope for the response:
      // Use the most permissive scope (last one) so other agents can see it
      // In isolated mode: "facilitator-only" (only scope)
      // In presentation mode: "presentation:agentName" (agents read this)
      // In paired mode: "pair:id" 
      // In moderated/open: "moderated" or "open"
      const responseScope = allowedScopes[allowedScopes.length - 1] ?? "facilitator-only";

      bus.send({
        fromAgent: agentName,
        toAgent: contributionTarget,
        scope: responseScope,
        phase: currentPhase,
        type: "contribution",
        content: response,
      });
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
