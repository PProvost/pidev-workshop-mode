/**
 * Spike: Shared SQLite message bus
 *
 * Minimal version of the IPC layer. Two tables:
 * - messages: all messages with from/to routing
 * - cursors: per-agent read position tracking
 */

import Database from "better-sqlite3";
import * as path from "node:path";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_agent TEXT NOT NULL,
  to_agent TEXT,
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cursors (
  agent_name TEXT NOT NULL,
  last_read_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (agent_name)
);
`;

export interface Message {
  id: number;
  from_agent: string;
  to_agent: string | null;
  type: string;
  content: string;
  created_at: number;
}

export function openDb(dbPath: string): Database.Database {
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.exec(SCHEMA);
  return db;
}

export function sendMessage(
  db: Database.Database,
  fromAgent: string,
  toAgent: string | null,
  type: string,
  content: string,
): void {
  db.prepare(
    "INSERT INTO messages (from_agent, to_agent, type, content, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(fromAgent, toAgent, type, content, Date.now());
}

export function readNewMessages(
  db: Database.Database,
  agentName: string,
): Message[] {
  // Ensure cursor exists
  db.prepare(
    "INSERT OR IGNORE INTO cursors (agent_name, last_read_id) VALUES (?, 0)",
  ).run(agentName);

  const cursor = db.prepare(
    "SELECT last_read_id FROM cursors WHERE agent_name = ?",
  ).get(agentName) as { last_read_id: number };

  const messages = db.prepare(
    `SELECT * FROM messages
     WHERE id > ?
       AND from_agent != ?
       AND (to_agent IS NULL OR to_agent = ?)
     ORDER BY id ASC`,
  ).all(cursor.last_read_id, agentName, agentName) as Message[];

  if (messages.length > 0) {
    const maxId = messages[messages.length - 1].id;
    db.prepare(
      "UPDATE cursors SET last_read_id = ? WHERE agent_name = ?",
    ).run(maxId, agentName);
  }

  return messages;
}
