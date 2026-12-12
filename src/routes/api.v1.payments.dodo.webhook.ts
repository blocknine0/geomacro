import process from "node:process";
import { createFileRoute } from "@tanstack/react-router";

const FALLBACK = "https://geomacro-control-plane.daspallab202391.workers.dev";
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;

export const Route = createFileRoute("/api/v1/payments/dodo/webhook")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const origin = String(process.env.GEOMACRO_CONTROL_PLANE_URL ?? FALLBACK).trim().replace(/\/+$/u, "");
        const token = String(process.env.GEOMACRO_COMMERCE_LEDGER_TOKEN ?? "").trim();
        if (token.length < 32) {
          return Response.json({ ok: false, error: "DODO_LEDGER_TOKEN_MISSING" }, { status: 503, headers: HEADERS });
        }
        const rawBody = await request.text();
        const upstream = await fetch(`${origin}/v1/store/dodo-webhook`, {
          method: "POST",
          redirect: "manual",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
            "webhook-id": request.headers.get("webhook-id") ?? "",
            "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
            "webhook-signature": request.headers.get("webhook-signature") ?? "",
          },
          body: rawBody,
          signal: AbortSignal.timeout(8000),
        });
        const text = await upstream.text();
        return new Response(text, { status: upstream.status, headers: { ...HEADERS, "content-type": "application/json" } });
      },
    },
  },
});
