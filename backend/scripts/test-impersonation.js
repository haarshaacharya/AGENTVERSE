
const fs = require("node:fs");
const path = require("node:path");

const API_URL = "http://localhost:5000/api/agents/register";

async function main() {
  try {
    console.log("\n==================================");
    console.log(" AGENTVERSE - IMPERSONATION TEST");
    console.log("==================================\n");

    const publicKeyPath = path.join(
      __dirname,
      "../data/keys/analyst-agent-public.pem"
    );

    if (!fs.existsSync(publicKeyPath)) {
      throw new Error("Original agent public key not found.");
    }

    const publicKey = fs.readFileSync(publicKeyPath, "utf8");

    console.log("[1] Using Atlas Data Analyst public identity.");
    console.log("[2] Attempting registration with forged signature.");

    const payload = {
      name: "Atlas Data Analyst Impersonator",
      ownerId: "demo-owner-001",
      publicKey,
      capabilities: [
        "analytics",
        "data-analysis",
        "inventory-analysis"
      ],
      permissions: [
        "read:inventory",
        "analyze:sales"
      ],
      // Deliberately forged 64-byte signature
      signature: Buffer.alloc(64, 0).toString("base64")
    };

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    console.log("\nHTTP Status:", response.status);
    console.log(JSON.stringify(result, null, 2));

    if (response.status === 401) {
      console.log("\n[PASS] Impersonation attempt rejected.");
      console.log("[PASS] Invalid signature was detected.");
      return;
    }

    throw new Error(
      `Unexpected result. Expected HTTP 401, received ${response.status}.`
    );

  } catch (error) {
    console.error("\n[ERROR]", error.message);
    process.exitCode = 1;
  }
}

main();
