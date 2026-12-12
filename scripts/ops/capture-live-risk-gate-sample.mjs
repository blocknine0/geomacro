#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import process from "node:process";
import readline from "node:readline";
import { Wallet, hexlify, randomBytes } from "ethers";

function arg(name, fallback = "") {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const country = arg("country", "USA").toUpperCase();
const category = arg("category", "MACRO_FX").toUpperCase();
const tier = arg("tier", "BASIC").toUpperCase();
const network = arg("network", "base").toLowerCase();
const txHash = arg("tx-hash", "").trim();
const outPath = arg("out", `artifacts/samples/${country}-${category}-${tier}-${network}.json`);

const endpoint =
  network === "xlayer"
    ? "https://geomacro.live/api/v1/payments/xlayer-risk-gate"
    : "https://geomacro.live/api/v1/payments/usdc-risk-gate";

const reqBody = { country_iso3: country, category, tier, network };

if (txHash) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...reqBody, tx_hash: txHash }),
  });
  const json = await res.json();
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ captured_at: new Date().toISOString(), endpoint, request: reqBody, status: res.status, response: json }, null, 2) + "\n");
  console.log(`Status: ${res.status} | Saved: ${outPath}`);
  console.log(JSON.stringify(json, null, 2));
  process.exit(res.ok ? 0 : 1);
}

async function promptHidden(question) {
  if (!process.stdin.isTTY) return "";
  return await new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.stdoutMuted = true;
    rl._writeToOutput = function _writeToOutput(str) {
      if (rl.stdoutMuted) rl.output.write("*");
      else rl.output.write(str);
    };
    rl.question(question, (ans) => {
      rl.history = [];
      rl.close();
      process.stdout.write("\n");
      resolve(ans.trim());
    });
  });
}

let pk = (process.env.X402_PAYER_PRIVATE_KEY || process.env.EVM_PRIVATE_KEY || "").trim();
if (!pk) {
  pk = await promptHidden("Enter one-time Base/EVM private key (hidden): ");
}
if (!pk) {
  console.error("Private key or --tx-hash is required.");
  process.exit(1);
}
if (!pk.startsWith("0x")) pk = "0x" + pk;

const probe = await fetch(endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(reqBody),
});
if (probe.status !== 402) {
  console.error(`Expected 402 challenge, got ${probe.status}:`, await probe.text());
  process.exit(1);
}

const reqHeader = probe.headers.get("payment-required");
if (!reqHeader) {
  console.error("Missing PAYMENT-REQUIRED header on 402 response.");
  process.exit(1);
}
const reqJson = JSON.parse(Buffer.from(reqHeader, "base64").toString("utf8"));
const accepted = reqJson.accepts?.[0];
if (!accepted) {
  console.error("No payment option in accepts[]:", reqJson);
  process.exit(1);
}

const wallet = new Wallet(pk);
const chainId = Number(String(accepted.network).split(":")[1]);
const now = Math.floor(Date.now() / 1000);
const authorization = {
  from: wallet.address,
  to: accepted.payTo,
  value: String(accepted.amount || accepted.maxAmountRequired),
  validAfter: String(now - 60),
  validBefore: String(now + (accepted.maxTimeoutSeconds || 300)),
  nonce: hexlify(randomBytes(32)),
};

const domain = {
  name: accepted.extra?.name || "USD Coin",
  version: accepted.extra?.version || "2",
  chainId,
  verifyingContract: accepted.asset,
};
const types = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
};

const signature = await wallet.signTypedData(domain, types, authorization);
const paymentPayload = {
  x402Version: 2,
  resource: reqJson.resource,
  accepted,
  payload: { signature, authorization },
};
const paymentSigB64 = Buffer.from(JSON.stringify(paymentPayload), "utf8").toString("base64");

console.log(`Paying $${Number(authorization.value) / 1e6} from ${wallet.address} on ${accepted.network}...`);
const paidRes = await fetch(endpoint, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "PAYMENT-SIGNATURE": paymentSigB64,
  },
  body: JSON.stringify(reqBody),
});

const paidJson = await paidRes.json();
const paymentRespHeader = paidRes.headers.get("payment-response");
const paymentResponse = paymentRespHeader
  ? JSON.parse(Buffer.from(paymentRespHeader, "base64").toString("utf8"))
  : null;

const pubKeyRes = await fetch("https://geomacro.live/v1/risk-stream/commercial-public-key").then((r) => r.json()).catch(() => null);

const bundle = {
  captured_at: new Date().toISOString(),
  endpoint,
  request: reqBody,
  status: paidRes.status,
  public_key_registry: pubKeyRes,
  payment_response: paymentResponse,
  response: paidJson,
};

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(bundle, null, 2) + "\n");
console.log(`Status: ${paidRes.status} | Saved: ${outPath}`);
console.log(JSON.stringify(bundle, null, 2));
