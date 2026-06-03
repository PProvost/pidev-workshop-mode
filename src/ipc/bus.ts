/**
 * SQLite message bus — read/write operations with routing enforcement.
 *
 * Used by both the facilitator extension and the workshop-agent extension.
 * WAL mode allows concurrent reads/writes from multiple processes.
 */

import Database from "better-sqlite3";
import { SCHEMA } from "./schema.ts";
import type { BusMessage, MessageScope, MessageType, PhaseNumber } from "../types.ts";

export class MessageBus {
  private db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("busy_timeout = 5000");
    this.db.exec(SCHEMA);
  }

  /**
   * Send a message to the bus.
   */
  send(opts: {
    fromAgent: string;
    toAgent?: string | null;
    scope: MessageScope;
    phase: PhaseNumber;
    round?: number | null;
    type: MessageType;
    content: string;
    metadata?: Record<string, unknown> | null;
  }): number {
    const result = this.db
      .prepare(
        `INSERT INTO messages (from_agent, to_agent, scope, phase, round, type, content, metadata, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        opts.fromAgent,
        opts.toAgent ?? null,
        opts.scope,
        opts.phase,
        opts.round ?? null,
        opts.type,
        opts.content,
        opts.metadata ? JSON.stringify(opts.metadata) : null,
        Date.now(),
      );
    return Number(result.lastInsertRowid);
  }

  /**
   * Read new messages for an agent, advancing its cursor.
   * Only returns messages the agent is allowed to see:
   * - Not from the agent itself
   * - Addressed to the agent (to_agent = agentName) or broadcast (to_agent IS NULL)
   * - Matching one of the allowed scopes
   */
  readNew(agentName: string, allowedScopes: MessageScope[]): BusMessage[] {
    if (allowedScopes.length === 0) return [];

    // Ensure cursor exists
    this.db
      .prepare("INSERT OR IGNORE INTO cursors (agent_name, last_read_id) VALUES (?, 0)")
      .run(agentName);

    const cursor = this.db
      .prepare("SELECT last_read_id FROM cursors WHERE agent_name = ?")
      .get(agentName) as { last_read_id: number };

    const scopePlaceholders = allowedScopes.map(() => "?").join(", ");
    const messages = this.db
      .prepare(
        `SELECT * FROM messages
         WHERE id > ?
           AND from_agent != ?
           AND (to_agent IS NULL OR to_agent = ?)
           AND scope IN (${scopePlaceholders})
         ORDER BY id ASC`,
      )
      .all(
        cursor.last_read_id,
        agentName,
        agentName,
        ...allowedScopes,
      ) as BusMessage[];

    if (messages.length > 0) {
      const maxId = messages[messages.length - 1].id;
      this.db
        .prepare("UPDATE cursors SET last_read_id = ? WHERE agent_name = ?")
        .run(maxId, agentName);
    }

    return messages;
  }

  /**
   * Get all messages for a specific phase.
   */
  getPhaseMessages(phase: PhaseNumber): BusMessage[] {
    return this.db
      .prepare("SELECT * FROM messages WHERE phase = ? ORDER BY id ASC")
      .all(phase) as BusMessage[];
  }

  /**
   * Get all contribution messages from a specific agent in a phase.
   */
  getAgentContributions(agentName: string, phase: PhaseNumber): BusMessage[] {
    return this.db
      .prepare(
        `SELECT * FROM messages
         WHERE from_agent = ? AND phase = ? AND type = 'contribution'
         ORDER BY id ASC`,
      )
      .all(agentName, phase) as BusMessage[];
  }

  /**
   * Count contributions per agent for a given phase.
   */
  getContributionCounts(phase: PhaseNumber): Map<string, number> {
    const rows = this.db
      .prepare(
        `SELECT from_agent, COUNT(*) as count
         FROM messages
         WHERE phase = ? AND type = 'contribution'
         GROUP BY from_agent`,
      )
      .all(phase) as Array<{ from_agent: string; count: number }>;

    return new Map(rows.map((r) => [r.from_agent, r.count]));
  }

  /**
   * Get the total exchange count for an agent across all phases.
   */
  getAgentExchangeCount(agentName: string): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) as count FROM messages
         WHERE from_agent = ? AND type = 'contribution'`,
      )
      .get(agentName) as { count: number };
    return row.count;
  }

  /**
   * Get all messages in the database, ordered by id.
   */
  getAllMessages(): BusMessage[] {
    return this.db
      .prepare("SELECT * FROM messages ORDER BY id ASC")
      .all() as BusMessage[];
  }

  /**
   * Close the database connection.
   */
  close(): void {
    this.db.close();
  }
}
