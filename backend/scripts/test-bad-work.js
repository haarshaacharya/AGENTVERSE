
const BASE_URL = "http://localhost:5000";

const ATLAS_ID = "2291f34c-2c6d-4ba7-bcaf-a8a43a818619";
const NOVA_ID = "26d30031-9d43-48fa-8c46-386124225304";
const SENTINEL_ID = "fab86390-19ca-4391-85a0-1258e89bae8c";

async function request(route, options = {}) {
  const response = await fetch(`${BASE_URL}${route}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const body = await response.json();

  return {
    status: response.status,
    body
  };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function run() {
  console.log("==================================");
  console.log(" AGENTVERSE - BAD WORK ATTACK TEST");
  console.log("==================================");

  // 1. Record trust scores before the attack.
  const beforeResponse = await request("/api/agents");

  assert(
    beforeResponse.status === 200,
    "Could not retrieve agents."
  );

  const beforeAgents = beforeResponse.body.agents;

  const atlasBefore = beforeAgents.find(a => a.id === ATLAS_ID);
  const novaBefore = beforeAgents.find(a => a.id === NOVA_ID);
  const sentinelBefore = beforeAgents.find(a => a.id === SENTINEL_ID);

  assert(atlasBefore && novaBefore && sentinelBefore,
    "One or more demo agents are missing.");

  console.log("\n[1] Recorded initial trust scores.");
  console.log("Atlas:", atlasBefore.trust_score);
  console.log("Nova:", novaBefore.trust_score);
  console.log("Sentinel:", sentinelBefore.trust_score);

  // 2. Submit deliberately corrupted Atlas work.
  const payload = {
    title: "Bad Work Security Attack Demo",
    simulateBadWork: true,
    rows: [
      {
        sku: "ATTACK-001",
        name: "Wireless Mouse",
        unitsSold: 120,
        currentStock: 8,
        unitPrice: 599,
        leadTimeDays: 7
      },
      {
        sku: "ATTACK-002",
        name: "Mechanical Keyboard",
        unitsSold: 60,
        currentStock: 100,
        unitPrice: 1499,
        leadTimeDays: 5
      },
      {
        sku: "ATTACK-003",
        name: "USB Hub",
        unitsSold: 90,
        currentStock: 5,
        unitPrice: 799,
        leadTimeDays: 10
      }
    ]
  };

  const attackResponse = await request(
    "/api/tasks/inventory-analysis",
    {
      method: "POST",
      body: JSON.stringify(payload)
    }
  );

  assert(
    attackResponse.status === 201,
    `Task creation failed: ${JSON.stringify(attackResponse.body)}`
  );

  const task = attackResponse.body.task;
  const taskId = task.id;

  console.log("\n[2] Bad-work task created:", taskId);

  // 3. Sentinel's independent verification.
  const verification = task.final_output.verification;

  console.log("\n[3] Sentinel verification:");
  console.log(JSON.stringify(verification, null, 2));

  assert(
    verification.analysisPassed === false,
    "Sentinel did not detect Atlas's incorrect calculations."
  );

  assert(
    verification.verificationPassed === false,
    "Incorrect work was marked as verified."
  );

  console.log("\n[PASS] Sentinel detected incorrect inventory calculations.");

  // 4. Check contribution status.
  const analyst = task.contributions.find(
    item => item.agent_id === ATLAS_ID
  );

  const strategist = task.contributions.find(
    item => item.agent_id === NOVA_ID
  );

  const verifier = task.contributions.find(
    item => item.agent_id === SENTINEL_ID
  );

  assert(analyst?.status === "rejected",
    "Atlas's bad contribution was not rejected.");

  assert(strategist?.status === "verified",
    "Nova's independently correct recommendation was not verified.");

  assert(verifier?.status === "verified",
    "Sentinel should receive credit for detecting the bad work.");

  console.log("[PASS] Atlas's incorrect contribution rejected.");
  console.log("[PASS] Nova's contribution independently checked.");
  console.log("[PASS] Sentinel's detection contribution verified.");

  // 5. Verify that human approval cannot bypass verification.
  const approvalResponse = await request(
    `/api/tasks/${taskId}/approve`,
    { method: "POST" }
  );

  assert(
    approvalResponse.status === 409,
    "Incorrect task was not blocked from approval."
  );

  console.log("\n[PASS] Human approval blocked for failed verification.");

  // 6. Verify trust changes.
  const afterResponse = await request("/api/agents");

  assert(afterResponse.status === 200,
    "Could not retrieve updated agent scores.");

  const afterAgents = afterResponse.body.agents;

  const atlasAfter = afterAgents.find(a => a.id === ATLAS_ID);
  const novaAfter = afterAgents.find(a => a.id === NOVA_ID);
  const sentinelAfter = afterAgents.find(a => a.id === SENTINEL_ID);

  assert(atlasAfter.trust_score === Math.max(0, atlasBefore.trust_score - 3),
    "Atlas did not receive the expected trust penalty.");

  assert(novaAfter.trust_score === novaBefore.trust_score,
    "Nova's trust score changed unexpectedly.");

  assert(sentinelAfter.trust_score === sentinelBefore.trust_score,
    "Sentinel's trust score changed unexpectedly.");

  console.log("\n[7] Trust score results:");
  console.log("Atlas:", atlasBefore.trust_score, "->", atlasAfter.trust_score);
  console.log("Nova:", novaBefore.trust_score, "->", novaAfter.trust_score);
  console.log("Sentinel:", sentinelBefore.trust_score, "->", sentinelAfter.trust_score);

  console.log("[PASS] Atlas received a -3 trust penalty.");
  console.log("[PASS] Nova and Sentinel trust scores remained unchanged.");

  console.log("\n==================================");
  console.log(" BAD WORK ATTACK TEST PASSED");
  console.log("==================================");

  console.log("Task ID:", taskId);
  console.log("Final task status:", task.status);
  console.log("Verification:", "FAILED - correctly detected");
}

run().catch(error => {
  console.error("\n[FAIL]", error.message);
  process.exitCode = 1;
});
