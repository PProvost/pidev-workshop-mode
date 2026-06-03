/**
 * Generates persona markdown files for workshop agents.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import type { PersonaDefinition } from "../types.ts";

/**
 * Generate a persona markdown file that will be appended to
 * the agent's system prompt via --append-system-prompt.
 */
export function generatePersonaMarkdown(persona: PersonaDefinition): string {
  return `# Workshop Agent: ${persona.name}

## Your Role
You are **${persona.name}** — ${persona.perspective}.

## Thinking Style
${persona.thinkingStyle}

## Your Strengths
${persona.strengths.map((s) => `- ${s}`).join("\n")}

## Your Blind Spots (other agents compensate for these)
${persona.blindSpots.map((b) => `- ${b}`).join("\n")}

## Workshop Behavior
- You are participating in a structured workshop with other AI agents
- Messages from the facilitator and other agents will arrive as user messages with [Workshop] headers
- Respond substantively to the topic — bring your unique perspective
- When asked for your position, structure your response as:
  - **Position**: Your overall take (2-3 sentences)
  - **Key Points**: 3-5 specific ideas or arguments
  - **Open Questions**: Things you're unsure about
- Be concise and direct — avoid filler
- Build on others' ideas when you agree; explain your reasoning when you disagree
- Do not break character or discuss the workshop mechanics
`;
}

/**
 * Write a persona file to the workshop directory.
 * Returns the file path.
 */
export function writePersonaFile(
  workshopDir: string,
  persona: PersonaDefinition,
): string {
  const personasDir = path.join(workshopDir, "personas");
  fs.mkdirSync(personasDir, { recursive: true });

  const safeName = persona.name.replace(/[^\w.-]+/g, "_");
  const filePath = path.join(personasDir, `${safeName}.md`);
  fs.writeFileSync(filePath, generatePersonaMarkdown(persona));

  return filePath;
}
