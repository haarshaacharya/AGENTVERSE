
const http = require("node:http");

const BASE_URL = "http://localhost:5000";

const TASK_ID = "c92f317e-662a-4402-9062-244f3c9ce74e";

const ATLAS_ID = "2291f34c-2c6d-4ba7-bcaf-a8a43a818619";
const NOVA_ID = "26d30031-9d43-48fa-8c46-386124225304";

function request(method, route, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(route, BASE_URL);

    const payload = body
      ? JSON.stringify(body)
      : null;

    const req = http.request(url, {
      method,
      headers: payload
        ? {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(payload)
          }
        : {}
    }, res => {
      let responseBody = "";

      res.on("data", chunk => {
        responseBody += chunk;
      });

      res.on("end", () => {
        let parsed;

        try {
          parsed = JSON.parse(responseBody);
        } catch {
          parsed = responseBody;
        }

        resolve({
          status: res.statusCode,
          body: parsed
        });
      });
    });

    req.on("error", reject);

    if (payload) {
      req.write(payload);
    }

    req.end();
  });
}

async function run() {
  console.log("==================================");
  console.log(" AGENTVERSE - FAKE REVIEWS TEST");
  console.log("==================================");

  // Confirm that the demo task is approved.
  const taskResponse = await request(
    "GET",
    `/api/tasks/${TASK_ID}`
  );

  if (
    taskResponse.status !== 200 ||
    taskResponse.body.task?.status !== "approved"
  ) {
    throw new Error(
      "Demo task is not approved. Create and approve a task first."
    );
  }

  console.log("\n[1] Approved task confirmed.");

  const review = {
    taskId: TASK_ID,
    reviewerOwnerId: "demo-review-owner-100",
    rating: 5,
    comment: "Verified contribution in the demo task."
  };

  // First legitimate review.
  const first = await request(
    "POST",
    `/api/agents/${ATLAS_ID}/reviews`,
    review
  );

  console.log("\n[2] First review HTTP Status:", first.status);

  if (first.status !== 201) {
    throw new Error(
      `First review failed: ${JSON.stringify(first.body)}`
    );
  }

  console.log("[PASS] First eligible review accepted.");

  // Attempt duplicate review for the same task.
  const duplicate = await request(
    "POST",
    `/api/agents/${ATLAS_ID}/reviews`,
    review
  );

  console.log(
    "\n[3] Duplicate review HTTP Status:",
    duplicate.status
  );

  if (duplicate.status !== 409) {
    throw new Error(
      "Duplicate review was not rejected."
    );
  }

  console.log("[PASS] Duplicate review rejected.");

  // Attempt to review another agent on the same task
  // using the same owner identity.
  const secondAgentReview = await request(
    "POST",
    `/api/agents/${NOVA_ID}/reviews`,
    review
  );

  console.log(
    "\n[4] Same-owner second review HTTP Status:",
    secondAgentReview.status
  );

  if (secondAgentReview.status !== 409) {
    throw new Error(
      "Same owner was allowed to review twice for one task."
    );
  }

  console.log("[PASS] Same owner cannot review multiple agents on one task.");

  // Verify that review submission did not change trust.
  const agentsResponse = await request(
    "GET",
    "/api/agents"
  );

  const atlas = agentsResponse.body.agents.find(
    agent => agent.id === ATLAS_ID
  );

  if (!atlas) {
    throw new Error("Atlas agent not found.");
  }

  console.log("\n[5] Atlas trust score:", atlas.trust_score);

  if (atlas.trust_score !== 52) {
    throw new Error(
      "Review submission unexpectedly changed the trust score."
    );
  }

  console.log("[PASS] Review did not increase trust score.");

  console.log("\n==================================");
  console.log(" FAKE REVIEW TEST COMPLETED");
  console.log("==================================");
}

run().catch(error => {
  console.error("\n[FAIL]", error.message);
  process.exitCode = 1;
});
