import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const VERSION = "geomacro.revenue-pipeline-state.enc.v1";
const ALGORITHM = "aes-256-gcm";

export function parseRevenuePipelineKey(value) {
  const key = String(value || "").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error("REVENUE_PIPELINE_STATE_KEY must be exactly 64 hexadecimal characters (32 bytes)");
  }
  return Buffer.from(key, "hex");
}

export function encryptRevenuePipelineState(plaintext, keyHex) {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("revenue pipeline plaintext must be a non-empty string");
  }
  const key = parseRevenuePipelineKey(keyHex);
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    schema_version: VERSION,
    algorithm: ALGORITHM,
    iv: iv.toString("base64"),
    auth_tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function decryptRevenuePipelineState(envelope, keyHex) {
  if (!envelope || envelope.schema_version !== VERSION || envelope.algorithm !== ALGORITHM) {
    throw new Error("unsupported encrypted revenue pipeline state envelope");
  }
  const key = parseRevenuePipelineKey(keyHex);
  const iv = Buffer.from(String(envelope.iv || ""), "base64");
  const authTag = Buffer.from(String(envelope.auth_tag || ""), "base64");
  const ciphertext = Buffer.from(String(envelope.ciphertext || ""), "base64");
  if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
    throw new Error("encrypted revenue pipeline state envelope is malformed");
  }
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, "utf8"));
}

async function writeAtomic(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = file + ".tmp";
  await fs.writeFile(temporary, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
  await fs.rename(temporary, file);
}

async function main() {
  const args = new Map(process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, "").split("=");
    return [key, rest.length ? rest.join("=") : true];
  }));
  const mode = args.has("encrypt") ? "encrypt" : args.has("decrypt") ? "decrypt" : null;
  if (!mode) throw new Error("choose --encrypt or --decrypt");
  const input = path.resolve(String(args.get("input") || ""));
  const output = path.resolve(String(args.get("output") || ""));
  if (!args.get("input") || !args.get("output") || input === output) {
    throw new Error("--input and --output must name different files");
  }
  const key = process.env.REVENUE_PIPELINE_STATE_KEY;
  if (mode === "encrypt") {
    const plaintext = await fs.readFile(input, "utf8");
    await writeAtomic(output, encryptRevenuePipelineState(plaintext, key));
  } else {
    const envelope = await readJson(input);
    const plaintext = decryptRevenuePipelineState(envelope, key);
    await fs.mkdir(path.dirname(output), { recursive: true });
    const temporary = output + ".tmp";
    await fs.writeFile(temporary, plaintext, { encoding: "utf8", mode: 0o600 });
    await fs.rename(temporary, output);
  }
  process.stdout.write("Revenue pipeline state encryption step completed.\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write("Revenue pipeline state encryption error: " + (error?.message || String(error)) + "\n");
    process.exitCode = 1;
  });
}
