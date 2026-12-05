import { createHmac, timingSafeEqual } from "node:crypto";
import process from "node:process";
import { createFileRoute } from "@tanstack/react-router";

const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;

const CREDITS_BY_PRICE_ID: Record<string, { pack_id: string; credits: number }> = {
  pri_01m92h2amm45bb99s1sf99c822: { pack_id: "risk-gate-small", credits: 1800 },
  pri_01m92h9arjy6bj44qgyvevbg7s: { pack_id: "risk-gate-standard", credits: 4000 },
  pri_01m92hfjgm0eh099jabd3c0tb4: { pack_id: "risk-gate-best", credits: 9000 },
};

function verifyPaddleSignature(header: string | null, rawBody: string, secret: string): boolean {
  if (!header || !secret) return false;
  let ts = "";
  const signatures: string[] = [];
  for (const part of header.split(";")) {
    const [k, v] = part.trim().split("=", 2);
    if (k === "ts" && v) ts = v;
    if (k === "h1" && v) signatures.push(v);
  }
  if (!ts || signatures.length === 0) return false;
  const expected = createHmac("sha256", secret).update(`${ts}:${rawBody}`).digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  return signatures.some((sig) => {
    if (!/^[0-9a-f]{64}$/i.test(sig)) return false;
    const sigBuf = Buffer.from(sig, "hex");
    return sigBuf.length === expectedBuf.length && timingSafeEqual(sigBuf, expectedBuf);
  });
}

export const Route = createFileRoute("/api/v1/payments/paddle-webhook")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          { ok: true, endpoint: "/api/v1/payments/paddle-webhook", signature_scheme: "Paddle-Signature-HMAC-SHA256" },
          { status: 200, headers: HEADERS },
        ),
      POST: async ({ request }: { request: Request }) => {
        const secret = String(process.env.PADDLE_WEBHOOK_SECRET ?? "").trim();
        if (!secret) {
          return Response.json({ ok: false, error: "PADDLE_WEBHOOK_SECRET_NOT_CONFIGURED" }, { status: 503, headers: HEADERS });
        }
        const rawBody = await request.text();
        const sig = request.headers.get("paddle-signature") ?? request.headers.get("Paddle-Signature");
        if (!verifyPaddleSignature(sig, rawBody, secret)) {
          return Response.json({ ok: false, error: "PADDLE_SIGNATURE_INVALID" }, { status: 401, headers: HEADERS });
        }
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(rawBody) as Record<string, unknown>;
        } catch {
          return Response.json({ ok: false, error: "INVALID_JSON" }, { status: 400, headers: HEADERS });
        }
        const eventType = String(payload.event_type ?? "");
        const data = (payload.data ?? {}) as Record<string, unknown>;
        const items = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];
        const firstPrice = (items[0]?.price as Record<string, unknown> | undefined)?.id ?? items[0]?.price_id;
        const priceId = typeof firstPrice === "string" ? firstPrice : "";
        const mapped = CREDITS_BY_PRICE_ID[priceId] ?? null;
        return Response.json(
          {
            ok: true,
            received: true,
            event_type: eventType,
            transaction_id: typeof data.id === "string" ? data.id : null,
            pack_id: mapped?.pack_id ?? null,
            credits: mapped?.credits ?? null,
          },
          { status: 200, headers: HEADERS },
        );
      },
    },
  },
});
