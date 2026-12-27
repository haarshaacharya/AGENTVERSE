
const crypto = require("node:crypto");
const db = require("../database/database");
const env = require("../config/env");
const { verifyInventoryWork } = require("./sentinel-verifier");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function findAgentByCapability(capability) {
  const agents = db.prepare(`
    SELECT id, name, capabilities, trust_score, status
    FROM agents
    WHERE status = 'active'
  `).all();

  const matches = agents.filter(agent => {
    try {
      return JSON.parse(agent.capabilities).includes(capability);
    } catch {
      return false;
    }
  });

  if (matches.length !== 1) {
    throw createError(
      `Expected exactly one active agent with capability: ${capability}`,
      409
    );
  }

  return matches[0];
}

function calculateInventoryMetrics(rows) {
  const totalUnitsSold = rows.reduce(
    (sum, item) => sum + item.unitsSold,
    0
  );

  const totalRevenue = Number(
    rows.reduce(
      (sum, item) => sum + item.unitsSold * item.unitPrice,
      0
    ).toFixed(2)
  );

  const products = rows.map(item => {
    const averageDailyDemand = item.unitsSold / 30;

    const reorderThreshold =
      averageDailyDemand * item.leadTimeDays * 1.5;

    const targetStock = Math.ceil(
      averageDailyDemand * (item.leadTimeDays + 7)
    );

    const needsReorder = item.currentStock < reorderThreshold;

    return {
      sku: item.sku,
      name: item.name,
      unitsSold: item.unitsSold,
      currentStock: item.currentStock,
      averageDailyDemand: Number(averageDailyDemand.toFixed(2)),
      needsReorder,
      reorderQuantity: needsReorder
        ? Math.max(0, targetStock - item.currentStock)
        : 0
    };
  });

  return {
    totalSkus: rows.length,
    totalUnitsSold,
    totalRevenue,
    lowStockItems: products.filter(
      product => product.needsReorder
    ).length,
    products
  };
}

function createStrategyRecommendations(metrics) {
  return {
    recommendations: metrics.products
      .filter(product => product.needsReorder)
      .map(product => ({
        sku: product.sku,
        product: product.name,
        action: "REORDER",
        quantity: product.reorderQuantity,
        reason:
          "Current inventory is below the calculated safety threshold."
      }))
  };
}

function getTaskById(taskId) {
  const task = db.prepare(`
    SELECT * FROM tasks WHERE id = ?
  `).get(taskId);

  if (!task) return null;

  const contributions = db.prepare(`
    SELECT
      tc.id,
      tc.agent_id,
      a.name AS agent_name,
      tc.role,
      tc.contribution,
      tc.status,
      tc.created_at
    FROM task_contributions tc
    JOIN agents a ON a.id = tc.agent_id
    WHERE tc.task_id = ?
    ORDER BY tc.created_at ASC
  `).all(taskId);

  const verifications = db.prepare(`
    SELECT
      tv.*,
      a.name AS verifier_name
    FROM task_verifications tv
    JOIN agents a ON a.id = tv.verifier_agent_id
    WHERE tv.task_id = ?
    ORDER BY tv.created_at ASC
  `).all(taskId);

  return {
    ...task,
    input_data: JSON.parse(task.input_data),
    final_output: task.final_output
      ? JSON.parse(task.final_output)
      : null,
    contributions: contributions.map(item => ({
      ...item,
      contribution: JSON.parse(item.contribution)
    })),
    verifications: verifications.map(item => ({
      ...item,
      evidence: JSON.parse(item.evidence)
    }))
  };
}

function createInventoryAnalysisTask(data) {
  if (data.simulateBadWork && env.NODE_ENV !== "development") {
    throw createError(
      "Bad-work simulation is available only in development.",
      403
    );
  }

  const analyst = findAgentByCapability("inventory-analysis");
  const strategist = findAgentByCapability("strategy");
  const verifier = findAgentByCapability("verification");

  const taskId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  // Atlas: inventory analysis.
  const analysis = calculateInventoryMetrics(data.rows);

  // Controlled attack simulation: corrupt Atlas's output.
  if (data.simulateBadWork) {
    analysis.totalRevenue = Number(
      (analysis.totalRevenue + 999).toFixed(2)
    );
  }

  // Nova: recommendations based on Atlas's submitted analysis.
  const recommendations = createStrategyRecommendations(analysis);

  // Sentinel: independent verification from original input.
  const verification = verifyInventoryWork(
    data.rows,
    analysis,
    recommendations
  );

  const {
    analysisPassed,
    strategyPassed,
    verificationPassed,
    expectedAnalysis,
    expectedRecommendations,
    checks
  } = verification;

  const verificationEvidence = {
    analysisPassed,
    strategyPassed,
    verificationPassed,
    checks,
    attackSimulation: Boolean(data.simulateBadWork),
    detectedIssues: [
      ...(!analysisPassed
        ? [
            "Atlas submitted inventory calculations that differ from independently calculated results."
          ]
        : []),
      ...(!strategyPassed
        ? [
            "Nova submitted recommendations that differ from independently calculated recommendations."
          ]
        : [])
    ]
  };

  const finalOutput = {
    analysis,
    recommendations,
    verification: verificationEvidence,
    humanApprovalRequired: true
  };

  const now = new Date().toISOString();

  const transaction = db.transaction(() => {
    db.prepare(`
      INSERT INTO tasks (
        id, title, description, task_type, status,
        input_data, final_output, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, 'running', ?, NULL, ?, ?)
    `).run(
      taskId,
      data.title,
      "Three-agent collaborative inventory analysis with independent verification.",
      "inventory-analysis",
      JSON.stringify(data.rows),
      createdAt,
      createdAt
    );

    const insertContribution = db.prepare(`
      INSERT INTO task_contributions (
        id, task_id, agent_id, role,
        contribution, status, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertContribution.run(
      crypto.randomUUID(),
      taskId,
      analyst.id,
      "data-analyst",
      JSON.stringify(analysis),
      analysisPassed ? "verified" : "rejected",
      createdAt
    );

    insertContribution.run(
      crypto.randomUUID(),
      taskId,
      strategist.id,
      "strategy",
      JSON.stringify(recommendations),
      strategyPassed ? "verified" : "rejected",
      createdAt
    );

    // Sentinel is verified when it correctly performs its verification role.
    insertContribution.run(
      crypto.randomUUID(),
      taskId,
      verifier.id,
      "independent-verifier",
      JSON.stringify(verificationEvidence),
      "verified",
      createdAt
    );

    const insertVerification = db.prepare(`
      INSERT INTO task_verifications (
        id, task_id, verifier_agent_id,
        contribution_id, result, evidence, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const analysisContribution = db.prepare(`
      SELECT id FROM task_contributions
      WHERE task_id = ? AND agent_id = ?
    `).get(taskId, analyst.id);

    const strategyContribution = db.prepare(`
      SELECT id FROM task_contributions
      WHERE task_id = ? AND agent_id = ?
    `).get(taskId, strategist.id);

    insertVerification.run(
      crypto.randomUUID(),
      taskId,
      verifier.id,
      analysisContribution.id,
      analysisPassed ? "passed" : "failed",
      JSON.stringify({
        check: "Independent inventory calculation",
        expected: expectedAnalysis,
        received: analysis
      }),
      createdAt
    );

    insertVerification.run(
      crypto.randomUUID(),
      taskId,
      verifier.id,
      strategyContribution.id,
      strategyPassed ? "passed" : "failed",
      JSON.stringify({
        check: "Independent recommendation validation",
        expected: expectedRecommendations,
        received: recommendations
      }),
      createdAt
    );

    const penalties = [
      {
        agentId: analyst.id,
        failed: !analysisPassed,
        amount: -3,
        reason: "Inventory calculation failed independent verification."
      },
      {
        agentId: strategist.id,
        failed: !strategyPassed,
        amount: -2,
        reason: "Strategy recommendations failed independent verification."
      }
    ];

    for (const penalty of penalties) {
      if (!penalty.failed) continue;

      db.prepare(`
        UPDATE agents
        SET trust_score = MAX(0, trust_score + ?)
        WHERE id = ?
      `).run(penalty.amount, penalty.agentId);

      db.prepare(`
        INSERT INTO trust_events (
          id, agent_id, task_id, event_type,
          score_change, reason, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        penalty.agentId,
        taskId,
        "failed_verification",
        penalty.amount,
        penalty.reason,
        now
      );
    }

    db.prepare(`
      UPDATE tasks
      SET status = 'awaiting_human_review',
          final_output = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      JSON.stringify(finalOutput),
      now,
      taskId
    );

    db.prepare(`
      INSERT INTO audit_logs (
        id, actor_agent_id, action, details, created_at
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      verifier.id,
      verificationPassed
        ? "task_verification_passed"
        : "task_verification_failed",
      JSON.stringify({
        taskId,
        verificationPassed,
        analysisPassed,
        strategyPassed,
        detectedIssues: verificationEvidence.detectedIssues
      }),
      now
    );
  });

  transaction();

  return getTaskById(taskId);
}

function listTasks() {
  return db.prepare(`
    SELECT id, title, task_type, status, created_at, updated_at
    FROM tasks
    ORDER BY created_at DESC
  `).all();
}

function approveTask(taskId, decisionBy = "human-operator") {
  const task = db.prepare(`
    SELECT * FROM tasks WHERE id = ?
  `).get(taskId);

  if (!task) throw createError("Task not found", 404);

  if (task.status !== "awaiting_human_review") {
    throw createError("Task is not awaiting human review", 409);
  }

  const output = JSON.parse(task.final_output);

  if (!output.verification?.verificationPassed) {
    throw createError(
      "Task failed independent verification and cannot be approved.",
      409
    );
  }

  const contributions = db.prepare(`
    SELECT agent_id, role FROM task_contributions
    WHERE task_id = ? AND status = 'verified'
  `).all(taskId);

  const rewards = {
    "data-analyst": 2,
    strategy: 2,
    "independent-verifier": 1
  };

  const transaction = db.transaction(() => {
    const updateTrust = db.prepare(`
      UPDATE agents
      SET trust_score = MIN(100, MAX(0, trust_score + ?))
      WHERE id = ?
    `);

    const insertEvent = db.prepare(`
      INSERT INTO trust_events (
        id, agent_id, task_id, event_type,
        score_change, reason, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const contribution of contributions) {
      const reward = rewards[contribution.role] || 0;
      if (reward <= 0) continue;

      updateTrust.run(reward, contribution.agent_id);

      insertEvent.run(
        crypto.randomUUID(),
        contribution.agent_id,
        taskId,
        "task_approved",
        reward,
        "Contribution was independently verified and human-approved.",
        new Date().toISOString()
      );
    }

    db.prepare(`
      UPDATE tasks
      SET status = 'approved', updated_at = ?
      WHERE id = ?
    `).run(new Date().toISOString(), taskId);

    db.prepare(`
      INSERT INTO audit_logs (
        id, actor_agent_id, action, details, created_at
      )
      VALUES (?, NULL, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      "human_task_approved",
      JSON.stringify({ taskId, decisionBy }),
      new Date().toISOString()
    );
  });

  transaction();

  return getTaskById(taskId);
}

function rejectTask(taskId, reason, decisionBy = "human-operator") {
  const task = db.prepare(`
    SELECT id, status FROM tasks WHERE id = ?
  `).get(taskId);

  if (!task) throw createError("Task not found", 404);

  if (task.status !== "awaiting_human_review") {
    throw createError("Task is not awaiting human review", 409);
  }

  const transaction = db.transaction(() => {
    db.prepare(`
      UPDATE tasks
      SET status = 'rejected', updated_at = ?
      WHERE id = ?
    `).run(new Date().toISOString(), taskId);

    db.prepare(`
      INSERT INTO audit_logs (
        id, actor_agent_id, action, details, created_at
      )
      VALUES (?, NULL, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      "human_task_rejected",
      JSON.stringify({ taskId, reason, decisionBy }),
      new Date().toISOString()
    );
  });

  transaction();

  return getTaskById(taskId);
}

function stopTask(taskId, decisionBy = "human-operator") {
  const task = db.prepare(`
    SELECT id, status FROM tasks WHERE id = ?
  `).get(taskId);

  if (!task) throw createError("Task not found", 404);

  if (!["created", "running", "awaiting_human_review"].includes(task.status)) {
    throw createError("Task cannot be stopped in its current state", 409);
  }

  const transaction = db.transaction(() => {
    db.prepare(`
      UPDATE tasks
      SET status = 'stopped', updated_at = ?
      WHERE id = ?
    `).run(new Date().toISOString(), taskId);

    db.prepare(`
      INSERT INTO audit_logs (
        id, actor_agent_id, action, details, created_at
      )
      VALUES (?, NULL, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      "human_task_stopped",
      JSON.stringify({ taskId, decisionBy }),
      new Date().toISOString()
    );
  });

  transaction();

  return getTaskById(taskId);
}

module.exports = {
  createInventoryAnalysisTask,
  getTaskById,
  listTasks,
  approveTask,
  rejectTask,
  stopTask
};
