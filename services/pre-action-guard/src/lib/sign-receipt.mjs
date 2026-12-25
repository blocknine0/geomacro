import crypto from "node:crypto";

export function canonicalizeJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalizeJson).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalizeJson(value[k])).join(",") + "}";
}

function sha256Hex(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

let cachedEphemeral = null;

export function resolveSigningKey(env = process.env) {
  const pem = env?.GUARD_ED25519_PRIVATE_KEY_PEM;
  const keyId = env?.GUARD_ED25519_KEY_ID || "pre-action-guard-2026-12-v1";
  if (pem) {
    const privateKey = crypto.createPrivateKey(pem);
    const publicKey = crypto.createPublicKey(privateKey);
    return {
      key_id: keyId,
      privateKey,
      publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
      ephemeral: false
    };
  }
  if (!cachedEphemeral) {
    const kp = crypto.generateKeyPairSync("ed25519");
    cachedEphemeral = {
      key_id: `${keyId}-ephemeral`,
      privateKey: kp.privateKey,
      publicKeyPem: kp.publicKey.export({ type: "spki", format: "pem" }).toString(),
      ephemeral: true
    };
  }
  return cachedEphemeral;
}

export function getPublicKeyMetadata(env = process.env) {
  const k = resolveSigningKey(env);
  return {
    alg: "Ed25519",
    key_id: k.key_id,
    ephemeral_dev_key: k.ephemeral,
    public_key_pem: k.publicKeyPem
  };
}

export function signReceipt(unsignedReceipt, env = process.env) {
  const k = resolveSigningKey(env);
  const canonical = canonicalizeJson(unsignedReceipt);
  const payloadSha256 = sha256Hex(canonical);
  const sigBase64 = crypto.sign(null, Buffer.from(payloadSha256, "utf8"), k.privateKey).toString("base64");
  return {
    ...unsignedReceipt,
    signature: {
      alg: "Ed25519",
      key_id: k.key_id,
      payload_sha256: payloadSha256,
      sig_base64: sigBase64
    }
  };
}

export function verifyReceipt(receipt, publicKeyPem) {
  if (!receipt || !receipt.signature || !publicKeyPem) return false;
  const { signature, ...unsigned } = receipt;
  if (signature.alg !== "Ed25519" || !signature.payload_sha256 || !signature.sig_base64) return false;
  const expectedSha = sha256Hex(canonicalizeJson(unsigned));
  if (expectedSha !== signature.payload_sha256) return false;
  try {
    return crypto.verify(
      null,
      Buffer.from(expectedSha, "utf8"),
      publicKeyPem,
      Buffer.from(signature.sig_base64, "base64")
    );
  } catch {
    return false;
  }
}
