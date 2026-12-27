
const db = require("../database/database");

function safeJsonParse(value, fallback = {}) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function getTrustGraph() {
  const agents = db.prepare(`
    SELECT
      id,
      name,
      capabilities,
      trust_score,
      status,
      created_at
    FROM agents
    ORDER BY trust_score DESC, name ASC
  `).all();

  const contributions = db.prepare(`
    SELECT
      tc.id,
      tc.task_id,
      tc.agent_id,
      tc.role,
      tc.status,
      tc.created_at,
      a.name AS agent_name,
      t.title AS task_title,
      t.status AS task_status
    FROM task_contributions tc
    JOIN agents a ON a.id = tc.agent_id
    JOIN tasks t ON t.id = tc.task_id
    ORDER BY tc.created_at DESC
  `).all();

  const tasks = db.prepare(`
    SELECT
      id,
      title,
      task_type,
      status,
      created_at,
      updated_at
    FROM tasks
    ORDER BY created_at DESC
  `).all();

  const verifications = db.prepare(`
    SELECT
      tv.id,
      tv.task_id,
      tv.contribution_id,
      tv.result,
      tv.evidence,
      tv.created_at,
      tv.verifier_agent_id,
      a.name AS verifier_name
    FROM task_verifications tv
    JOIN agents a ON a.id = tv.verifier_agent_id
    ORDER BY tv.created_at DESC
  `).all();

  const trustEvents = db.prepare(`
    SELECT
      te.id,
      te.agent_id,
      a.name AS agent_name,
      te.task_id,
      t.title AS task_title,
      te.event_type,
      te.score_change,
      te.reason,
      te.created_at
    FROM trust_events te
    JOIN agents a ON a.id = te.agent_id
    LEFT JOIN tasks t ON t.id = te.task_id
    ORDER BY te.created_at DESC
  `).all();

  const reviews = db.prepare(`
    SELECT
      agent_id,
      COUNT(*) AS review_count,
      ROUND(AVG(rating), 2) AS average_rating
    FROM agent_reviews
    GROUP BY agent_id
  `).all();

  const humanDecisions = db.prepare(`
    SELECT
      id,
      action,
      details,
      created_at
    FROM audit_logs
    WHERE action IN (
      'human_task_approved',
      'human_task_rejected',
      'human_task_stopped'
    )
    ORDER BY created_at DESC
  `).all();

  const reviewMap = new Map(
    reviews.map(review => [review.agent_id, review])
  );

  const agentNodes = agents.map(agent => {
    const review = reviewMap.get(agent.id);

    return {
      id: agent.id,
      name: agent.name,
      capabilities: safeJsonParse(agent.capabilities, []),
      trustScore: agent.trust_score,
      status: agent.status,
      createdAt: agent.created_at,
      reviewCount: review?.review_count || 0,
      averageRating: review?.average_rating ?? null
    };
  });

  const taskMap = new Map(
    tasks.map(task => [task.id, {
      id: task.id,
      title: task.title,
      taskType: task.task_type,
      status: task.status,
      createdAt: task.created_at,
      updatedAt: task.updated_at,
      participants: [],
      verification: {
        passed: 0,
        failed: 0
      },
      humanDecision: null
    }])
  );

  const contributionMap = new Map();

  for (const contribution of contributions) {
    const task = taskMap.get(contribution.task_id);
    if (!task) continue;

    task.participants.push({
      agentId: contribution.agent_id,
      agentName: contribution.agent_name,
      role: contribution.role,
      contributionStatus: contribution.status,
      contributedAt: contribution.created_at
    });

    const key = `${contribution.task_id}:${contribution.agent_id}`;
    contributionMap.set(key, contribution);
  }

  for (const verification of verifications) {
    const task = taskMap.get(verification.task_id);
    if (!task) continue;

    if (verification.result === "passed") {
      task.verification.passed += 1;
    } else {
      task.verification.failed += 1;
    }
  }

  const decisionLabels = {
    human_task_approved: "approved",
    human_task_rejected: "rejected",
    human_task_stopped: "stopped"
  };

  for (const decision of humanDecisions) {
    const details = safeJsonParse(decision.details, {});
    const task = taskMap.get(details.taskId);

    if (!task || task.humanDecision) continue;

    task.humanDecision = {
      decision: decisionLabels[decision.action],
      reason: details.reason || null,
      decidedBy: details.decisionBy || "human-operator",
      decidedAt: decision.created_at
    };
  }

  const edgeMap = new Map();

  for (const task of taskMap.values()) {
    const participants = [
      ...new Map(
        task.participants.map(item => [
          item.agentId,
          item
        ])
      ).values()
    ];

    for (let i = 0; i < participants.length; i += 1) {
      for (let j = i + 1; j < participants.length; j += 1) {
        const first = participants[i];
        const second = participants[j];

        const sortedIds = [first.agentId, second.agentId].sort();
        const edgeId = `${sortedIds[0]}:${sortedIds[1]}`;

        if (!edgeMap.has(edgeId)) {
          edgeMap.set(edgeId, {
            id: edgeId,
            source: sortedIds[0],
            target: sortedIds[1],
            collaborationCount: 0,
            verifiedCollaborationCount: 0,
            taskIds: [],
            latestCollaboration: null
          });
        }

        const edge = edgeMap.get(edgeId);

        edge.collaborationCount += 1;

        if (
          first.contributionStatus === "verified" &&
          second.contributionStatus === "verified"
        ) {
          edge.verifiedCollaborationCount += 1;
        }

        edge.taskIds.push(task.id);

        if (
          !edge.latestCollaboration ||
          task.updatedAt > edge.latestCollaboration
        ) {
          edge.latestCollaboration = task.updatedAt;
        }
      }
    }
  }

  const graphTasks = [...taskMap.values()].map(task => ({
    ...task,
    participants: task.participants
  }));

  const totalVerifications = verifications.length;
  const passedVerifications = verifications.filter(
    item => item.result === "passed"
  ).length;
  const failedVerifications = totalVerifications - passedVerifications;

  return {
    success: true,
    generatedAt: new Date().toISOString(),

    summary: {
      totalAgents: agentNodes.length,
      activeAgents: agentNodes.filter(
        agent => agent.status === "active"
      ).length,
      totalTasks: graphTasks.length,
      approvedTasks: graphTasks.filter(
        task => task.status === "approved"
      ).length,
      rejectedTasks: graphTasks.filter(
        task => task.status === "rejected"
      ).length,
      totalCollaborations: [...edgeMap.values()].reduce(
        (sum, edge) => sum + edge.collaborationCount,
        0
      ),
      totalVerifications,
      passedVerifications,
      failedVerifications,
      totalTrustEvents: trustEvents.length
    },

    nodes: agentNodes,
    edges: [...edgeMap.values()],

    tasks: graphTasks,

    verifications: verifications.map(item => ({
      id: item.id,
      taskId: item.task_id,
      contributionId: item.contribution_id,
      verifierAgentId: item.verifier_agent_id,
      verifierName: item.verifier_name,
      result: item.result,
      evidence: safeJsonParse(item.evidence, {}),
      createdAt: item.created_at
    })),

    trustHistory: trustEvents.map(item => ({
      id: item.id,
      agentId: item.agent_id,
      agentName: item.agent_name,
      taskId: item.task_id,
      taskTitle: item.task_title,
      eventType: item.event_type,
      scoreChange: item.score_change,
      reason: item.reason,
      createdAt: item.created_at
    }))
  };
}

module.exports = {
  getTrustGraph
};
