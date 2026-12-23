import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  Fingerprint,
  Layers,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const TITLE = "Pre-Action Guard · GeoMacro";
const DESCRIPTION =
  "Real-time Ed25519-signed pre-action risk guard across 25 live crypto macro, on-chain exploit, and hidden equity signals. Unified credit pricing with GeoMacro Risk Gate.";

const TIERS = [
  {
    name: "basic_focused",
    price: "$0.05",
    credits: "5 credits",
    packChecks: "800 checks / $30 pack",
    detail: "Fast pre-trade or pre-payout go/throttle check across live baseline triggers.",
  },
  {
    name: "standard",
    price: "$0.15",
    credits: "15 credits",
    packChecks: "266 checks / $30 pack",
    detail: "Full 3-layer signal fusion with signed risk verdict and trigger breakdown.",
  },
  {
    name: "complex_full",
    price: "$0.25",
    credits: "25 credits",
    packChecks: "160 checks / $30 pack",
    detail: "Deep cross-asset assessment with Ed25519 verification metadata for treasury agents.",
  },
] as const;

const LAYERS = [
  {
    name: "Layer 1: Crypto Macro",
    coverage: "13 / 13 live",
    detail: "Macro liquidity, stablecoin stress, rate shock, and global market regime signals.",
  },
  {
    name: "Layer 2: On-Chain Exploit",
    coverage: "7 / 7 live",
    detail: "Active exploit indicators, bridge/protocol stress, and sudden anomaly alerts.",
  },
  {
    name: "Layer 3: Equities Hidden Signals",
    coverage: "5 / 5 live",
    detail: "Cross-market equity stress and hidden macro spillovers before execution.",
  },
] as const;

const CURL_SNIPPET = `curl -X POST https://guard.geomacro.live/api/v1/pre-action-guard \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: gmk_live_YOUR_KEY" \\
  -d '{
    "tier": "basic_focused",
    "action_type": "swap",
    "chain": "base",
    "asset": "USDC",
    "amount_usd": 2500
  }'`;

export const Route = createFileRoute("/pre-action-guard")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: PreActionGuardPage,
});

function PreActionGuardPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-12 space-y-12">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">Production Live</Badge>
          <Badge variant="secondary">25/25 Live Signals</Badge>
          <Badge variant="secondary">Ed25519 Signed</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          GeoMacro Pre-Action Guard
        </h1>
        <p className="max-w-3xl text-base text-muted-foreground">
          Real-time execution gate for autonomous crypto, treasury, and payment agents. Call{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-sm">
            guard.geomacro.live
          </code>{" "}
          before signing a transaction to check 25 live signals across crypto macro, on-chain
          exploits, and equity spillovers. Fail-closed outputs, cryptographic signatures, and one
          unified{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-sm">gmk_live_*</code>{" "}
          credit ledger shared with GeoMacro Risk Gate.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button asChild>
            <Link to="/pricing">
              Get API Credits <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/risk-gate">View Country Risk Gate</Link>
          </Button>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-semibold">Unified Production Pricing</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Same per-call credit schedule as GeoMacro Risk Gate (1 credit = $0.01 USD; FOCUSED / STANDARD / COMPLEX). One key, one balance, no separate
          subscription required.
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          {TIERS.map((tier) => (
            <div
              key={tier.name}
              className="rounded-lg border bg-card p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <code className="text-sm font-semibold">{tier.name}</code>
                <span className="text-lg font-bold">{tier.price}</span>
              </div>
              <div className="text-xs font-medium text-muted-foreground">
                {tier.credits} | {tier.packChecks}
              </div>
              <p className="text-sm text-muted-foreground">{tier.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-semibold">3-Layer Live Coverage (25/25)</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {LAYERS.map((layer) => (
            <div
              key={layer.name}
              className="rounded-lg border bg-card p-5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-sm">{layer.name}</h3>
                <Badge variant="outline">{layer.coverage}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{layer.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-semibold">Production Endpoint &amp; Curl</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Production endpoint. Verify signatures against{" "}
          <a
            href="https://guard.geomacro.live/.well-known/guard-keys.json"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            /.well-known/guard-keys.json
          </a>{" "}
          and live health at{" "}
          <a
            href="https://guard.geomacro.live/api/v1/pre-action-guard/health"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            /api/v1/pre-action-guard/health
          </a>
          .
        </p>
        <pre className="overflow-x-auto rounded-lg border bg-muted p-4 text-xs leading-relaxed">
          <code>{CURL_SNIPPET}</code>
        </pre>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Fingerprint className="h-4 w-4 text-primary" />
            Cryptographic Verification
          </div>
          <p className="text-sm text-muted-foreground">
            Every verdict is signed with persistent Ed25519 key{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              pre-action-guard-2026-12-v1
            </code>{" "}
            so agents can verify integrity before taking action.
          </p>
        </div>
        <div className="rounded-lg border p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            Fail-Closed Safety
          </div>
          <p className="text-sm text-muted-foreground">
            Unknown request fields return HTTP 400. Missing or degraded feeds never produce an
            unsafe proceed signal; responses always declare{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              execution_authorized: false
            </code>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
