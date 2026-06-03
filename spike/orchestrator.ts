#!/usr/bin/env npx tsx
/**
 * Spike: Orchestrator
 *
 * Creates the SQLite DB, spawns two agents as tiled tmux panes,
 * sends each a prompt, and monitors for their responses.
 *
 * Usage:
 *   cd spike && npx tsx orchestrator.ts
 *
 * Prerequisites:
 *   - Must be running inside tmux (or a session will be created)
 *   - `pi` must be on PATH
 *   - `npm install` in this directory
 */

import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { openDb, sendMessage, type Message } from "./db.ts";

const SPIKE_DIR = __dirname;
const RUN_DIR = path.join(SPIKE_DIR, "test-run");
const DB_PATH = path.join(RUN_DIR, "messages.db");
const AGENT_EXT_PATH = path.join(SPIKE_DIR, "workshop-agent-spike.ts");

const AGENTS = [
  { name: "Alice", prompt: "You are Alice, a creative thinker. Be concise — respond in 2-3 sentences max." },
  { name: "Bob", prompt: "You are Bob, a pragmatic engineer. Be concise — respond in 2-3 sentences max." },
];

const TMUX_SESSION = "workshop-spike";

function ensureTmuxSession(): boolean {
  if (process.env.TMUX) {
    console.log("Already inside tmux.");
    return true;
  }

  try {
    execSync(`tmux has-session -t ${TMUX_SESSION} 2>/dev/null`);
    console.log(`Using existing tmux session: ${TMUX_SESSION}`);
  } catch {
    execSync(`tmux new-session -d -s ${TMUX_SESSION} -n orchestrator`);
    console.log(`Created tmux session: ${TMUX_SESSION}`);
  }
  return false;
}

function setupRunDir() {
  if (fs.existsSync(RUN_DIR)) {
    fs.rmSync(RUN_DIR, { recursive: true });
  }
  fs.mkdirSync(RUN_DIR, { recursive: true });
  console.log(`Run directory: ${RUN_DIR}`);
}

function writePersonaFile(agentName: string, prompt: string): string {
  const filePath = path.join(RUN_DIR, `${agentName}.md`);
  fs.writeFileSync(filePath, prompt);
  return filePath;
}

// --- Tiled pane management ---

let workshopWindowId: string | null = null;

function escapeForTmux(cmd: string): string {
  return cmd.replace(/'/g, "'\\''");
}

function spawnAgentPane(agentName: string, personaPath: string): string {
  const env = [
    `WORKSHOP_DB_PATH=${DB_PATH}`,
    `WORKSHOP_AGENT_NAME=${agentName}`,
  ].join(" ");

  const piCmd = `env ${env} pi --no-session --tools read,bash -e ${AGENT_EXT_PATH} --append-system-prompt ${personaPath}`;
  const escaped = escapeForTmux(piCmd);

  let paneId: string;
  if (!workshopWindowId) {
    // First agent: create a new tmux window
    const tmuxTarget = process.env.TMUX ? "" : `-t ${TMUX_SESSION}`;
    paneId = execSync(
      `tmux new-window ${tmuxTarget} -n "workshop" -P -F "#{pane_id}" '${escaped}'`,
    ).toString().trim();
    workshopWindowId = execSync(
      `tmux display-message -p -t ${paneId} "#{window_id}"`,
    ).toString().trim();
  } else {
    // Subsequent agents: split the workshop window and re-tile
    paneId = execSync(
      `tmux split-window -t ${workshopWindowId} -P -F "#{pane_id}" '${escaped}'`,
    ).toString().trim();
    execSync(`tmux select-layout -t ${workshopWindowId} tiled`);
  }

  console.log(`Spawned ${agentName} in pane ${paneId}`);
  return paneId;
}

function killWorkshopWindow() {
  if (workshopWindowId) {
    try {
      execSync(`tmux kill-window -t ${workshopWindowId}`);
    } catch { /* already closed */ }
    workshopWindowId = null;
  }
}

// --- Message monitoring ---

async function waitForResponses(
  db: ReturnType<typeof openDb>,
  expectedCount: number,
  timeoutMs: number = 60_000,
): Promise<Message[]> {
  const start = Date.now();
  const seen = new Set<number>();

  while (Date.now() - start < timeoutMs) {
    const contributions = db
      .prepare("SELECT * FROM messages WHERE type = 'contribution' ORDER BY id")
      .all() as Message[];

    const newOnes = contributions.filter((m) => !seen.has(m.id));
    for (const m of newOnes) {
      seen.add(m.id);
      console.log(`\n${"=".repeat(60)}`);
      console.log(`Response from ${m.from_agent}:`);
      console.log(`${"=".repeat(60)}`);
      console.log(m.content.slice(0, 500));
      if (m.content.length > 500) console.log("...(truncated)");
    }

    if (seen.size >= expectedCount) {
      return contributions;
    }

    await new Promise((r) => setTimeout(r, 1000));
  }

  console.error(`Timeout: got ${seen.size}/${expectedCount} responses`);
  return db
    .prepare("SELECT * FROM messages WHERE type = 'contribution' ORDER BY id")
    .all() as Message[];
}

// --- Main ---

async function main() {
  const isInsideTmux = ensureTmuxSession();
  setupRunDir();

  console.log("Initializing SQLite message bus...");
  const db = openDb(DB_PATH);

  // Spawn agents as tiled panes
  for (const agent of AGENTS) {
    const personaPath = writePersonaFile(agent.name, agent.prompt);
    spawnAgentPane(agent.name, personaPath);
  }

  // Wait for agents to start and connect
  console.log("\nWaiting 5s for agents to initialize...");
  await new Promise((r) => setTimeout(r, 5000));

  // Send a prompt to each agent
  const focusQuestion =
    "What is the single most important thing to get right when designing a plugin system for a CLI tool? Give your perspective in 2-3 sentences.";

  console.log("\nSending focus question to all agents...");
  for (const agent of AGENTS) {
    sendMessage(db, "facilitator", agent.name, "prompt", focusQuestion);
  }

  // Wait for responses
  console.log("\nWaiting for agent responses...");
  const responses = await waitForResponses(db, AGENTS.length);

  // Cross-agent test: relay Alice's response to Bob
  if (responses.length >= 1) {
    const aliceResponse = responses.find((r) => r.from_agent === "Alice");
    if (aliceResponse) {
      console.log("\n--- Cross-agent test ---");
      console.log("Sending Alice's response to Bob for comment...");
      sendMessage(
        db,
        "facilitator",
        "Bob",
        "prompt",
        `Alice said: "${aliceResponse.content}"\n\nWhat do you think about Alice's perspective? Respond in 1-2 sentences.`,
      );

      console.log("Waiting for Bob's reaction...");
      await waitForResponses(db, responses.length + 1);
    }
  }

  // Summary
  const allMessages = db
    .prepare("SELECT * FROM messages ORDER BY id")
    .all() as Message[];
  console.log(`\n${"=".repeat(60)}`);
  console.log("SPIKE SUMMARY");
  console.log(`${"=".repeat(60)}`);
  console.log(`Total messages in DB: ${allMessages.length}`);
  for (const m of allMessages) {
    console.log(
      `  [${m.id}] ${m.from_agent} → ${m.to_agent ?? "all"} (${m.type}): ${m.content.slice(0, 80)}...`,
    );
  }

  // Cleanup
  console.log("\nCleaning up agent panes...");
  killWorkshopWindow();
  db.close();

  if (!isInsideTmux) {
    try {
      execSync(`tmux kill-session -t ${TMUX_SESSION}`);
    } catch { /* ignore */ }
  }

  console.log("\n✓ Spike complete. Check the output above for results.");
}

main().catch((err) => {
  console.error("Spike failed:", err);
  process.exit(1);
});
