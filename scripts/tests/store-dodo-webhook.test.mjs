import test from "node:test";
import assert from "node:assert/strict";
import { verifyStandardWebhookSignature, storeDodoWebhook } from "../../workers/control-plane/src/store-dodo-webhook.mjs";

async function sign(secret, id, ts, body) {
  const keyBytes = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`));
  return "v1," + btoa(String.fromCharCode(...new Uint8Array(sig)));
}

test("Dodo webhook verifies Standard Webhook signature and rejects tampered body", async () => {
  const secret = "whsec_" + btoa("super-secret-dodo-key-123456");
  const body = JSON.stringify({ type: "payment.succeeded", data: { payment_id: "pay_1", customer: { email: "a@b.com" }, product_cart: [{ product_id: "pdt_0NteERHzGH3ZVukgwqTei", quantity: 1 }] } });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = await sign(secret, "msg_1", ts, body);
  assert.equal(await verifyStandardWebhookSignature({ secret, webhookId: "msg_1", webhookTimestamp: ts, webhookSignature: sig, rawBody: body }), true);
  assert.equal(await verifyStandardWebhookSignature({ secret, webhookId: "msg_1", webhookTimestamp: ts, webhookSignature: sig, rawBody: body + "x" }), false);
});

test("Dodo webhook credits 4000 credits for Growth Pack payment.succeeded", async () => {
  const secret = "whsec_" + btoa("super-secret-dodo-key-123456");
  const ledgerToken = "a".repeat(40);
  const body = JSON.stringify({ type: "payment.succeeded", data: { payment_id: "pay_99", customer: { email: "buyer@corp.com" }, product_cart: [{ product_id: "pdt_0NteEosEliAQATCNMWKap", quantity: 1 }] } });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = await sign(secret, "msg_99", ts, body);
  const batches = [];
  const env = {
    GEOMACRO_COMMERCE_LEDGER_TOKEN: ledgerToken,
    DODO_PAYMENTS_WEBHOOK_SECRET: secret,
    DB: {
      prepare: (sql) => ({
        bind: (...args) => ({
          first: async () => sql.includes("FROM users") ? { id: "u_1", email: "buyer@corp.com" } : null,
          sql, args,
        }),
      }),
      batch: async (stmts) => { batches.push(stmts); return stmts.map(() => ({ success: true })); },
    },
  };
  const req = new Request("https://example.com/v1/store/dodo-webhook", {
    method: "POST",
    headers: { authorization: `Bearer ${ledgerToken}`, "webhook-id": "msg_99", "webhook-timestamp": ts, "webhook-signature": sig },
    body,
  });
  const res = await storeDodoWebhook(req, env);
  const json = await res.json();
  assert.equal(res.status, 200);
  assert.equal(json.payment_funded, true);
  assert.equal(json.credits_funded, 4000);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 3);
});
