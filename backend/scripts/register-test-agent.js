
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const { canonicalize } = require("../src/security/identity");

const API_URL = "http://localhost:5000/api/agents/register";

const KEY_DIRECTORY = path.join(
  __dirname,
  "../data/keys"
);

const PRIVATE_KEY_PATH = path.join(
  KEY_DIRECTORY,
  "strategy-agent-private.pem"
);

const PUBLIC_KEY_PATH = path.join(
  KEY_DIRECTORY,
  "strategy-agent-public.pem"
);

async function main() {
  try {
    console.log("\n==================================");
    console.log(" AGENTVERSE - NOVA REGISTRATION");
    console.log("==================================\n");

    fs.mkdirSync(KEY_DIRECTORY, { recursive: true });

    let privateKey;
    let publicKey;

    if (
      fs.existsSync(PRIVATE_KEY_PATH) &&
      fs.existsSync(PUBLIC_KEY_PATH)
    ) {
      console.log("[1] Loading existing Nova identity.");

      privateKey = crypto.createPrivateKey(
        fs.readFileSync(PRIVATE_KEY_PATH, "utf8")
      );

      publicKey = fs.readFileSync(
        PUBLIC_KEY_PATH,
        "utf8"
      );

    } else {
      console.log("[1] Generating Nova Ed25519 identity.");

      const keyPair = crypto.generateKeyPairSync("ed25519", {
        publicKeyEncoding: {
          type: "spki",
          format: "pem"
        },
        privateKeyEncoding: {
          type: "pkcs8",
          format: "pem"
        }
      });

      privateKey = crypto.createPrivateKey(keyPair.privateKey);
      publicKey = keyPair.publicKey;

      fs.writeFileSync(
        PRIVATE_KEY_PATH,
        keyPair.privateKey,
        { mode: 0o600 }
      );

      fs.writeFileSync(
        PUBLIC_KEY_PATH,
        publicKey
      );

      console.log("[OK] Nova identity generated.");
    }

    const payload = {
      name: "Nova Strategy Agent",
      ownerId: "demo-owner-002",
      publicKey,
      capabilities: [
        "strategy",
        "inventory-planning",
        "business-recommendations"
      ],
      permissions: [
        "read:verified-analysis",
        "recommend:inventory"
      ]
    };

    console.log("[2] Signing registration payload.");

    const signature = crypto.sign(
      null,
      Buffer.from(canonicalize(payload), "utf8"),
      privateKey
    ).toString("base64");

    console.log("[3] Sending registration request.");

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        ...payload,
        signature
      })
    });

    const result = await response.json();

    console.log("\nHTTP Status:", response.status);
    console.log(JSON.stringify(result, null, 2));

    if (!response.ok) {
      throw new Error(result.error || "Registration failed");
    }

    console.log("\n[SUCCESS] Nova Strategy Agent registered.");
    console.log("[OK] Identity verified.");
    console.log("[OK] Private key stored locally.");

  } catch (error) {
    console.error("\n[ERROR]", error.message);
    process.exitCode = 1;
  }
}

main();
