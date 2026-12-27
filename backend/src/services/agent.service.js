
const crypto = require("node:crypto");
const db = require("../database/database");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function registerAgent(data) {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  const insert = db.prepare(`
    INSERT INTO agents (
      id,
      name,
      owner_id,
      public_key,
      capabilities,
      permissions,
      created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insert.run(
    id,
    data.name,
    data.ownerId,
    data.publicKey,
    JSON.stringify(data.capabilities),
    JSON.stringify(data.permissions),
    createdAt
  );

  return getAgentById(id);
}

function getAgentById(id) {
  const agent = db.prepare(`
    SELECT
      id, name, owner_id, public_key,
      capabilities, permissions,
      trust_score, status, created_at
    FROM agents
    WHERE id = ?
  `).get(id);

  if (!agent) return null;

  return {
    ...agent,
    capabilities: JSON.parse(agent.capabilities),
    permissions: JSON.parse(agent.permissions)
  };
}

function getAllAgents() {
  const agents = db.prepare(`
    SELECT
      id, name, owner_id, public_key,
      capabilities, permissions,
      trust_score, status, created_at
    FROM agents
    WHERE status = 'active'
    ORDER BY created_at DESC
  `).all();

  return agents.map(agent => ({
    ...agent,
    capabilities: JSON.parse(agent.capabilities),
    permissions: JSON.parse(agent.permissions)
  }));
}

function findByPublicKey(publicKey) {
  return db.prepare(`
    SELECT id FROM agents WHERE public_key = ?
  `).get(publicKey);
}

// =========================================
// SUBMIT AGENT REVIEW
// =========================================

function submitAgentReview(agentId, data) {
  const agent = db.prepare(`
    SELECT id, name, owner_id, status
    FROM agents
    WHERE id = ?
  `).get(agentId);

  if (!agent) {
    throw createError("Agent not found", 404);
  }

  if (agent.status !== "active") {
    throw createError("Cannot review an inactive agent", 409);
  }

  const task = db.prepare(`
    SELECT id, status
    FROM tasks
    WHERE id = ?
  `).get(data.taskId);

  if (!task) {
    throw createError("Task not found", 404);
  }

  if (task.status !== "approved") {
    throw createError(
      "Reviews are allowed only for human-approved tasks",
      409
    );
  }

  const contribution = db.prepare(`
    SELECT id, status
    FROM task_contributions
    WHERE task_id = ? AND agent_id = ?
  `).get(data.taskId, agentId);

  if (!contribution) {
    throw createError(
      "This agent did not participate in the selected task",
      403
    );
  }

  if (contribution.status !== "verified") {
    throw createError(
      "Only verified contributions can receive reviews",
      409
    );
  }

  if (agent.owner_id === data.reviewerOwnerId) {
    throw createError(
      "An agent owner cannot review their own agent",
      403
    );
  }

  const reviewId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  const transaction = db.transaction(() => {
    db.prepare(`
      INSERT INTO agent_reviews (
        id,
        task_id,
        agent_id,
        reviewer_owner_id,
        rating,
        comment,
        created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      reviewId,
      data.taskId,
      agentId,
      data.reviewerOwnerId,
      data.rating,
      data.comment,
      createdAt
    );

    db.prepare(`
      INSERT INTO audit_logs (
        id,
        actor_agent_id,
        action,
        details,
        created_at
      )
      VALUES (?, NULL, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      "AGENT_REVIEW_SUBMITTED",
      JSON.stringify({
        reviewId,
        taskId: data.taskId,
        agentId,
        rating: data.rating
      }),
      createdAt
    );
  });

  try {
    transaction();
  } catch (error) {
    if (
      error.code === "SQLITE_CONSTRAINT_UNIQUE" ||
      error.code === "SQLITE_CONSTRAINT_PRIMARYKEY"
    ) {
      throw createError(
        "This owner has already reviewed an agent for this task",
        409
      );
    }

    throw error;
  }

  return db.prepare(`
    SELECT
      id,
      task_id,
      agent_id,
      reviewer_owner_id,
      rating,
      comment,
      created_at
    FROM agent_reviews
    WHERE id = ?
  `).get(reviewId);
}

// =========================================
// GET AGENT REVIEWS
// =========================================

function getAgentReviews(agentId) {
  return db.prepare(`
    SELECT
      id,
      task_id,
      agent_id,
      reviewer_owner_id,
      rating,
      comment,
      created_at
    FROM agent_reviews
    WHERE agent_id = ?
    ORDER BY created_at DESC
  `).all(agentId);
}

module.exports = {
  registerAgent,
  getAgentById,
  getAllAgents,
  findByPublicKey,
  submitAgentReview,
  getAgentReviews
};
