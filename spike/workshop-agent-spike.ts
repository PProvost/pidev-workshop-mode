/**
 * Spike: Workshop agent extension
 *
 * Loaded by each spawned agent via `pi -e ./workshop-agent-spike.ts`.
 * Reads config from environment variables:
 *   WORKSHOP_DB_PATH  — path to the shared SQLite database
 *   WORKSHOP_AGENT_NAME — this agent's name
 *
 * Behavior:
 * 1. On session_start, begins polling the DB for new messages
 * 2. When a message arrives, injects it via pi.sendUserMessage()
 * 3. On agent_end, captures the response and writes it back to the DB
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { openDb, readNewMessages, sendMessage } from "./db.ts";

const POLL_INTERVAL_MS = 1500;

export default function (pi: ExtensionAPI) {
  const dbPath = process.env.WORKSHOP_DB_PATH;
  const agentName = process.env.WORKSHOP_AGENT_NAME;

  if (!dbPath || !agentName) {
    console.error(
      "[workshop-agent-spike] Missing WORKSHOP_DB_PATH or WORKSHOP_AGENT_NAME",
    );
    return;
  }

  const db = openDb(dbPath);
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let isProcessing = false;

  function poll() {
    if (isProcessing) return;

    try {
      const messages = readNewMessages(db, agentName);
      for (const msg of messages) {
        isProcessing = true;
        const formatted = `[From ${msg.from_agent}] (${msg.type})\n\n${msg.content}`;
        pi.sendUserMessage(formatted);
        // Only inject one message at a time — wait for agent_end before polling again
        break;
      }
    } catch (err) {
      console.error("[workshop-agent-spike] Poll error:", err);
    }
  }

  // Capture agent responses and write back to DB
  pi.on("agent_end", async (event) => {
    if (!isProcessing) return;
    isProcessing = false;

    // Extract text from assistant messages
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
      sendMessage(db, agentName, null, "contribution", response);
      console.error(
        `[workshop-agent-spike] ${agentName} wrote response (${response.length} chars)`,
      );
    }
  });

  pi.on("session_start", async () => {
    console.error(
      `[workshop-agent-spike] ${agentName} connected to ${dbPath}`,
    );
    pollTimer = setInterval(poll, POLL_INTERVAL_MS);
  });

  pi.on("session_shutdown", async () => {
    if (pollTimer) clearInterval(pollTimer);
    db.close();
    console.error(`[workshop-agent-spike] ${agentName} shutting down`);
  });
}
