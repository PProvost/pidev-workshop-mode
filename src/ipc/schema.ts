/**
 * SQLite schema for the workshop message bus.
 */

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_agent TEXT NOT NULL,
  to_agent TEXT,
  scope TEXT NOT NULL,
  phase INTEGER NOT NULL,
  round INTEGER,
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cursors (
  agent_name TEXT NOT NULL,
  last_read_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (agent_name)
);

CREATE INDEX IF NOT EXISTS idx_messages_scope ON messages(scope);
CREATE INDEX IF NOT EXISTS idx_messages_phase ON messages(phase);
CREATE INDEX IF NOT EXISTS idx_messages_to_agent ON messages(to_agent);
`;
