/**
 * Agent spawner — creates pi sessions in tmux panes
 * with the workshop-agent extension loaded.
 */

import * as path from "node:path";
import type { PersonaDefinition, MessageScope } from "../types.ts";
import { TmuxManager } from "../tmux/manager.ts";
import { writePersonaFile } from "./persona-writer.ts";

/**
 * Path to the workshop-agent extension file.
 * Resolved relative to this module's location in the package.
 */
function getAgentExtensionPath(): string {
  return path.resolve(__dirname, "workshop-agent.ts");
}

/**
 * Build the pi command for spawning an agent.
 */
export function buildAgentCommand(opts: {
  agentName: string;
  personaPath: string;
  dbPath: string;
  scopes: MessageScope[];
  cwd: string;
  model?: string;
  thinkingLevel?: string;
}): string {
  const extensionPath = getAgentExtensionPath();

  // Quote paths and values that may contain spaces or special characters
  const q = (s: string) => `"${s.replace(/"/g, '\\"')}"`;

  const envVars = [
    `WORKSHOP_DB_PATH=${q(opts.dbPath)}`,
    `WORKSHOP_AGENT_NAME=${q(opts.agentName)}`,
    `WORKSHOP_SCOPES='${JSON.stringify(opts.scopes)}'`,
  ].join(" ");

  let cmd = `env ${envVars} pi --no-session`;
  cmd += ` --tools read,bash,grep,find,ls`;
  cmd += ` -e ${q(extensionPath)}`;
  cmd += ` --append-system-prompt ${q(opts.personaPath)}`;

  if (opts.model) {
    cmd += ` --model ${opts.model}`;
  }
  if (opts.thinkingLevel) {
    cmd += ` --thinking ${opts.thinkingLevel}`;
  }

  return cmd;
}

/**
 * Spawn all workshop agents in tmux panes.
 */
export function spawnAgents(
  tmux: TmuxManager,
  personas: PersonaDefinition[],
  workshopDir: string,
  dbPath: string,
  cwd: string,
  initialScopes: MessageScope[],
): Map<string, string> {
  const paneIds = new Map<string, string>();

  for (const persona of personas) {
    const personaPath = writePersonaFile(workshopDir, persona);
    const command = buildAgentCommand({
      agentName: persona.name,
      personaPath,
      dbPath,
      scopes: initialScopes,
      cwd,
      model: persona.model,
      thinkingLevel: persona.thinkingLevel,
    });

    const paneId = tmux.spawnAgentPane(persona.name, command);
    paneIds.set(persona.name, paneId);
  }

  return paneIds;
}
