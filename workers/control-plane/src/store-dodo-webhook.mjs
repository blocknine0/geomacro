import { CUSTOMER_CREDIT_CONTRACT } from './customer-paid-ledger.mjs';

export const DODO_PRODUCT_CATALOG = Object.freeze({
  pdt_0NteERHzGH3ZVukgwqTei: Object.freeze({ sku: 'risk-gate-small', tier: 'risk_gate_pack_small', amountMinorUnits: 1500, credits: 1800 }),
  pdt_0NteEosEliAQATCNMWKap: Object.freeze({ sku: 'risk-gate-standard', tier: 'risk_gate_pack_standard', amountMinorUnits: 3000, credits: 4000 }),
  pdt_0NteF85FYGM94UbJob7Vc: Object.freeze({ sku: 'risk-gate-best', tier: 'risk_gate_pack_best', amountMinorUnits: 6000, credits: 9000 }),
});

const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (body, status = 200) => Response.json(body, { status, headers: HEADERS });

function secureEqualBytes(a, b) {
  if (a.length !== b.length || a.length < 16) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function secureEqualStr(a, b) {
  const enc = new TextEncoder();
  return secureEqualBytes(enc.encode(String(a ?? '')), enc.encode(String(b ?? '')));
}

export async function verifyStandardWebhookSignature({ secret, webhookId, webhookTimestamp, webhookSignature, rawBody, nowMs = Date.now() }) {
  if (!secret || !webhookId || !webhookTimestamp || !webhookSignature) return false;
  const tsSec = Number(webhookTimestamp);
  if (!Number.isFinite(tsSec) || Math.abs(nowMs / 1000 - tsSec) > 300) return false;
  const rawSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  let keyBytes;
  try {
    keyBytes = Uint8Array.from(atob(rawSecret), c => c.charCodeAt(0));
  } catch {
    return false;
  }
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const payload = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const expectedBytes = new Uint8Array(sigBuf);
  const parts = String(webhookSignature).split(' ').map(s => s.trim()).filter(Boolean);
  for (const part of parts) {
    const [ver, b64] = part.split(',', 2);
    if (ver !== 'v1' || !b64) continue;
    try {
      const actualBytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      if (secureEqualBytes(expectedBytes, actualBytes)) return true;
    } catch {}
  }
  return false;
}

export async function storeDodoWebhook(request, env, { now = () => Date.now() } = {}) {
  if (request.method !== 'POST') return json({ ok: false, error: 'METHOD_NOT_ALLOWED' }, 405);
  const expectedToken = String(env?.GEOMACRO_COMMERCE_LEDGER_TOKEN ?? '').trim();
  const auth = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (expectedToken.length < 32 || !secureEqualStr(auth, expectedToken)) {
    return json({ ok: false, error: 'DODO_WEBHOOK_UNAUTHORIZED' }, 401);
  }
  const whSecret = String(env?.DODO_PAYMENTS_WEBHOOK_SECRET ?? '').trim();
  if (!whSecret) return json({ ok: false, error: 'DODO_WEBHOOK_SECRET_NOT_CONFIGURED' }, 503);

  const rawBody = await request.text();
  const valid = await verifyStandardWebhookSignature({
    secret: whSecret,
    webhookId: request.headers.get('webhook-id'),
    webhookTimestamp: request.headers.get('webhook-timestamp'),
    webhookSignature: request.headers.get('webhook-signature'),
    rawBody,
    nowMs: now(),
  });
  if (!valid) return json({ ok: false, error: 'DODO_WEBHOOK_SIGNATURE_INVALID' }, 401);

  let event;
  try { event = JSON.parse(rawBody); } catch { return json({ ok: false, error: 'INVALID_JSON' }, 400); }
  if (event?.type !== 'payment.succeeded') {
    return json({ ok: true, ignored: true, type: event?.type ?? null });
  }

  const data = event?.data ?? {};
  const paymentId = String(data.payment_id ?? '').trim();
  const email = String(data.customer?.email ?? '').trim().toLowerCase();
  const cart = Array.isArray(data.product_cart) ? data.product_cart : [];
  if (!paymentId || !email || !cart.length) {
    return json({ ok: false, error: 'DODO_PAYMENT_PAYLOAD_INCOMPLETE' }, 400);
  }

  let totalCredits = 0;
  let totalMinor = 0;
  let primaryPack = null;
  for (const item of cart) {
    const pack = DODO_PRODUCT_CATALOG[String(item?.product_id ?? '').trim()];
    const qty = Math.max(1, Number(item?.quantity ?? 1) || 1);
    if (pack) {
      if (!primaryPack) primaryPack = pack;
      totalCredits += pack.credits * qty;
      totalMinor += pack.amountMinorUnits * qty;
    }
  }
  if (!primaryPack || totalCredits <= 0) {
    return json({ ok: true, ignored: true, reason: 'NO_MATCHING_GEOMACRO_PACK' });
  }

  const user = await env.DB.prepare('SELECT id, email FROM users WHERE LOWER(email)=LOWER(?) LIMIT 1').bind(email).first();
  if (!user) {
    return json({ ok: false, error: 'CUSTOMER_ACCOUNT_NOT_FOUND', email }, 404);
  }

  const receiptId = 'r_dodo_' + paymentId;
  const existing = await env.DB.prepare('SELECT receipt_id FROM customer_payment_receipts WHERE receipt_id=?').bind(receiptId).first();
  if (existing) {
    return json({ ok: true, idempotent_replay: true, receipt_id: receiptId, credits_funded: totalCredits, email: user.email });
  }

  const at = new Date(now()).toISOString();
  const settledAt = typeof data.created_at === 'string' ? data.created_at : at;
  const grantId = 'g_dodo_' + paymentId;
  const fundingId = 'f_dodo_' + paymentId;
  const shaBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`dodo:${paymentId}:${user.id}:${totalCredits}`));
  const sha = Array.from(new Uint8Array(shaBytes), b => b.toString(16).padStart(2, '0')).join('');

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO customer_payment_receipts (receipt_id,user_id,provider,environment,provider_event_id,sku,amount_minor_units,currency,settled_at,verified_at,verification_sha256)
       VALUES(?,?,'dodo_payments','live',?,?,?,'USD',?,?,?)`
    ).bind(receiptId, user.id, paymentId, primaryPack.sku, totalMinor, settledAt, at, sha),
    env.DB.prepare(
      `INSERT INTO customer_entitlement_grants (grant_id,user_id,receipt_id,tier,contract_version,starts_at,expires_at,status)
       VALUES(?,?,?,?,?,?,'9999-12-31T23:59:59.999Z','active')`
    ).bind(grantId, user.id, receiptId, primaryPack.tier, CUSTOMER_CREDIT_CONTRACT, at),
    env.DB.prepare(
      `INSERT INTO credit_ledger (event_id,user_id,event_type,delta_credits,receipt_id,occurred_at)
       VALUES(?,?,'funding',?,?,?)`
    ).bind(fundingId, user.id, totalCredits, receiptId, at),
  ]);

  return json({ ok: true, payment_funded: true, receipt_id: receiptId, credits_funded: totalCredits, email: user.email });
}
