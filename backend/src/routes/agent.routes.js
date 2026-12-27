
const express = require("express");
const { z } = require("zod");
const crypto = require("node:crypto");

const {
  registerAgent,
  getAgentById,
  getAllAgents,
  findByPublicKey,
  submitAgentReview,
  getAgentReviews
} = require("../services/agent.service");

const { verifyAgentSignature } = require("../security/identity");
const db = require("../database/database");

const router = express.Router();

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(50),
  ownerId: z.string().trim().min(3).max(100),
  publicKey: z.string().min(50).max(2000),
  capabilities: z.array(
    z.string().trim().min(2).max(50)
  ).min(1).max(15),
  permissions: z.array(
    z.string().trim().min(2).max(50)
  ).max(15),
  signature: z.string()
    .regex(/^[A-Za-z0-9+/]+={0,2}$/)
    .max(200)
}).strict();

const reviewSchema = z.object({
  taskId: z.string().uuid(),
  reviewerOwnerId: z.string().trim().min(3).max(100),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(3).max(500)
}).strict();

const registerAgentTransaction = db.transaction((data) => {
  const agent = registerAgent(data);

  db.prepare(`
    INSERT INTO audit_logs (
      id, actor_agent_id, action, details, created_at
    )
    VALUES (?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    agent.id,
    "AGENT_REGISTERED",
    JSON.stringify({
      agentName: agent.name,
      capabilities: agent.capabilities
    }),
    new Date().toISOString()
  );

  return agent;
});

// =========================================
// REGISTER AGENT
// =========================================

router.post("/register", (req, res, next) => {
  try {
    const validation = registrationSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: "Invalid registration data",
        details: validation.error.issues.map(issue => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      });
    }

    const data = validation.data;

    const signedPayload = {
      name: data.name,
      ownerId: data.ownerId,
      publicKey: data.publicKey,
      capabilities: data.capabilities,
      permissions: data.permissions
    };

    const validSignature = verifyAgentSignature(
      data.publicKey,
      signedPayload,
      data.signature
    );

    if (!validSignature) {
      return res.status(401).json({
        success: false,
        error: "Agent identity verification failed",
        reason: "Invalid cryptographic signature"
      });
    }

    if (findByPublicKey(data.publicKey)) {
      return res.status(409).json({
        success: false,
        error: "This public key is already registered"
      });
    }

    const agent = registerAgentTransaction(data);

    return res.status(201).json({
      success: true,
      message: "Agent registered and identity verified",
      agent
    });

  } catch (error) {
    if (
      error.code === "SQLITE_CONSTRAINT_UNIQUE" ||
      error.code === "SQLITE_CONSTRAINT_PRIMARYKEY"
    ) {
      return res.status(409).json({
        success: false,
        error: "Agent identity already exists"
      });
    }

    next(error);
  }
});

// =========================================
// AGENT DISCOVERY
// =========================================

router.get("/discovery/search", (req, res) => {
  const capability = req.query.capability;

  if (
    typeof capability !== "string" ||
    capability.trim().length < 2 ||
    capability.trim().length > 50
  ) {
    return res.status(400).json({
      success: false,
      error: "A valid capability query is required"
    });
  }

  const normalizedCapability = capability.trim().toLowerCase();

  const agents = getAllAgents().filter(agent =>
    agent.capabilities.some(item =>
      item.toLowerCase() === normalizedCapability
    )
  );

  return res.json({
    success: true,
    capability: normalizedCapability,
    count: agents.length,
    agents
  });
});

// =========================================
// LIST AGENTS
// =========================================

router.get("/", (req, res) => {
  const agents = getAllAgents();

  return res.json({
    success: true,
    count: agents.length,
    agents
  });
});

// =========================================
// SUBMIT REVIEW
// =========================================

router.post("/:id/reviews", (req, res, next) => {
  try {
    const validation = reviewSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: "Invalid review data",
        details: validation.error.issues
      });
    }

    const review = submitAgentReview(
      req.params.id,
      validation.data
    );

    return res.status(201).json({
      success: true,
      message: "Review accepted and stored.",
      trustScoreChanged: false,
      review
    });

  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        error: error.message
      });
    }

    next(error);
  }
});

// =========================================
// GET AGENT REVIEWS
// =========================================

router.get("/:id/reviews", (req, res) => {
  const agent = getAgentById(req.params.id);

  if (!agent) {
    return res.status(404).json({
      success: false,
      error: "Agent not found"
    });
  }

  const reviews = getAgentReviews(req.params.id);

  return res.json({
    success: true,
    agentId: req.params.id,
    count: reviews.length,
    reviews
  });
});

// =========================================
// GET AGENT BY ID
// =========================================

router.get("/:id", (req, res) => {
  const agent = getAgentById(req.params.id);

  if (!agent) {
    return res.status(404).json({
      success: false,
      error: "Agent not found"
    });
  }

  return res.json({
    success: true,
    agent
  });
});

module.exports = router;
