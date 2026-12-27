
const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");
const env = require("../config/env");

const databasePath = path.resolve(env.DATABASE_PATH);

fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const db = new Database(databasePath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

db.exec(`
  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    public_key TEXT NOT NULL UNIQUE,
    capabilities TEXT NOT NULL,
    permissions TEXT NOT NULL,
    trust_score REAL NOT NULL DEFAULT 50,
    status TEXT NOT NULL DEFAULT 'active'
      CHECK(status IN ('active', 'suspended', 'revoked')),
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_agents_status
  ON agents(status);

  CREATE INDEX IF NOT EXISTS idx_agents_owner
  ON agents(owner_id);

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_agent_id TEXT,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(actor_agent_id) REFERENCES agents(id)
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    task_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'created'
      CHECK(status IN (
        'created',
        'running',
        'awaiting_human_review',
        'approved',
        'rejected',
        'stopped',
        'failed'
      )),
    input_data TEXT NOT NULL,
    final_output TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tasks_status
  ON tasks(status);

  CREATE INDEX IF NOT EXISTS idx_tasks_created
  ON tasks(created_at);

  CREATE TABLE IF NOT EXISTS task_contributions (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    role TEXT NOT NULL,
    contribution TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted'
      CHECK(status IN ('submitted', 'verified', 'rejected')),
    created_at TEXT NOT NULL,
    FOREIGN KEY(task_id)
      REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY(agent_id)
      REFERENCES agents(id),
    UNIQUE(task_id, agent_id)
  );

  CREATE INDEX IF NOT EXISTS idx_contributions_task
  ON task_contributions(task_id);

  CREATE TABLE IF NOT EXISTS task_verifications (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    verifier_agent_id TEXT NOT NULL,
    contribution_id TEXT,
    result TEXT NOT NULL
      CHECK(result IN ('passed', 'failed')),
    evidence TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(task_id)
      REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY(verifier_agent_id)
      REFERENCES agents(id),
    FOREIGN KEY(contribution_id)
      REFERENCES task_contributions(id)
  );

  CREATE INDEX IF NOT EXISTS idx_verifications_task
  ON task_verifications(task_id);

  CREATE TABLE IF NOT EXISTS trust_events (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    task_id TEXT,
    event_type TEXT NOT NULL,
    score_change REAL NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(agent_id)
      REFERENCES agents(id),
    FOREIGN KEY(task_id)
      REFERENCES tasks(id)
  );

  CREATE INDEX IF NOT EXISTS idx_trust_events_agent
  ON trust_events(agent_id);

  -- =========================================
  -- AGENT REVIEWS
  -- =========================================

  CREATE TABLE IF NOT EXISTS agent_reviews (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    reviewer_owner_id TEXT NOT NULL,
    rating INTEGER NOT NULL
      CHECK(rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL,

    FOREIGN KEY(task_id)
      REFERENCES tasks(id) ON DELETE CASCADE,

    FOREIGN KEY(agent_id)
      REFERENCES agents(id),

    UNIQUE(task_id, reviewer_owner_id)
  );

  CREATE INDEX IF NOT EXISTS idx_reviews_agent
  ON agent_reviews(agent_id);

  CREATE INDEX IF NOT EXISTS idx_reviews_task
  ON agent_reviews(task_id);
`);

module.exports = db;
