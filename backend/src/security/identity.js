const crypto = require("node:crypto");

function canonicalize(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(",")}]`;
  }

  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();

    return `{${keys.map(
      key => `${JSON.stringify(key)}:${canonicalize(value[key])}`
    ).join(",")}}`;
  }

  return JSON.stringify(value);
}

function verifyAgentSignature(publicKey, payload, signature) {
  try {
    const key = crypto.createPublicKey(publicKey);

    if (key.asymmetricKeyType !== "ed25519") {
      return false;
    }

    const message = Buffer.from(canonicalize(payload), "utf8");
    const signatureBuffer = Buffer.from(signature, "base64");

    if (signatureBuffer.length !== 64) {
      return false;
    }

    return crypto.verify(
      null,
      message,
      key,
      signatureBuffer
    );
  } catch {
    return false;
  }
}

module.exports = {
  canonicalize,
  verifyAgentSignature
};