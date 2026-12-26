import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, CheckCircle2, Code2, ShieldCheck } from "lucide-react";

const TITLE = "Risk Gate Proof Snapshot & Research Blog · GeoMacro Live";
const DESCRIPTION =
  "Timestamped Risk Gate proof snapshots across Geopolitics, Macro/FX, and Critical Minerals. Live feed results are shown when available; missing categories may use clearly labeled archived seed observations from December 7, 2026.";
const URL = "https://geomacro.live/blog";

type FindCard = {
  id: string;
  domain: string;
  published_at: string;
  date_precision?: string;
  archived_seed?: boolean;
  headline: string;
  what_changed: string;
  why_it_matters?: string;
};

const VERIFIED_SEED_CARDS: FindCard[] = [
  {
    id: "macro-98ebac43",
    domain: "macro",
    published_at: "2026-12-07T04:37:14.000Z",
    date_precision: "exact",
    archived_seed: true,
    headline: "GeoMacro Macro/FX Brief · Inflation And Prices - China (CHN)",
    what_changed:
      "WHAT CHANGED: GeoMacro's dated observation records a reported increase by national statistical and fiscal authorities, affecting inflation and prices in China; direction is easing (easing or restoration pressure).",
  },
  {
    id: "rare_earth-523942ba",
    domain: "rare_earth",
    published_at: "2026-12-07T04:31:15.000Z",
    date_precision: "exact",
    archived_seed: true,
    headline: "GeoMacro Critical Minerals Brief · Rare-Earth Supply - Pakistan (PAK)",
    what_changed:
      "WHAT CHANGED: GeoMacro's dated observation records a reported update by mineral regulators and supply-chain operators, affecting rare-earth supply in Pakistan.",
  },
  {
    id: "geopolitics-345fd188",
    domain: "geopolitics",
    published_at: "2026-12-07T03:49:17.000Z",
    date_precision: "exact",
    archived_seed: true,
    headline: "GeoMacro Geopolitics Brief · Geopolitical Security - Japan (JPN)",
    what_changed:
      "WHAT CHANGED: GeoMacro's dated observation records a reported update by public authorities and security actors, affecting geopolitical security in Japan.",
  },
];

const UNVERIFIED_PATTERN =
  /Actor not verified|no outcome is inferred|not establish who|does not establish a named actor|original\.dated publication/i;

function isVerifiedCard(card: FindCard | null | undefined): card is FindCard {
  if (!card || !card.domain || !card.headline || !card.what_changed) return false;
  return !UNVERIFIED_PATTERN.test(`${card.headline} ${card.what_changed}`);
}

function cleanHeadline(headline: string): string {
  return headline
    .replace(/^GeoMacro\s+[^·]+·\s*/i, "")
    .replace(/\s*[\u2014-]\s*/g, " - ")
    .trim();
}

function cleanChange(whatChanged: string): string {
  const cleaned = whatChanged
    .replace(/^WHAT CHANGED:\s*/i, "")
    .replace(/^GeoMacro's dated observation records a\s*/i, "")
    .trim();
  const firstSentence = cleaned.split(";")[0]?.trim() || cleaned;
  return firstSentence.length > 110 ? firstSentence.slice(0, 107).trimEnd() + "..." : firstSentence;
}

function shareOnXUrl(card: FindCard): string {
  const domainLabel =
    card.domain === "rare_earth"
      ? "Critical Minerals"
      : card.domain === "macro"
        ? "Macro/FX"
        : "Geopolitics";
  const title = cleanHeadline(card.headline);
  const summary = cleanChange(card.what_changed);
  const text =
    `[${domainLabel} Signal] ${title}\n\n` +
    `${summary}.\n\n` +
    `Skip $20k/yr terminals. Signed Risk Gate verdicts: $0.05/call or $15 one-time pack (110+ countries).\n` +
    `Proof (${card.id}):`;
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(URL)}`;
}

function shareDailySummaryOnXUrl(): string {
  const text =
    `GeoMacro Risk Gate proof snapshot (live feed plus archived fallback)\n\n` +
    `Archived fallback observations retain their original December 7, 2026 timestamps. For current intelligence, visit /intelligence.\n\n` +
    `Explore eligible per-call pricing and one-time credit packs:`;
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(URL)}`;
}

const COMPARISON = [
  { feature: "Hallucination & Rumor Guard", llm: "Generates plausible guesses even with no data", legacy: "Manual analyst judgment, delayed", geomacro: "Returns INSUFFICIENT_EVIDENCE at $0 cost" },
  { feature: "Source Provenance", llm: "Opaque web scrape, copyright risk", legacy: "Paywalled narrative PDFs", geomacro: "2 independent open-license official wires, zero raw text" },
  { feature: "Auditability", llm: "No signature or replay proof", legacy: "No machine-verifiable receipt", geomacro: "Ed25519 cryptographic receipt + execution_authorized: false" },
  { feature: "Workflow Integration", llm: "Unstructured prose", legacy: "Human reading required", geomacro: "35ms edge / structured JSON, 13-tool MCP, 5-chain x402 & API" },
  { feature: "Pricing for Lean Teams", llm: "Token burn + wrong decisions", legacy: "$15,000-$50,000/yr enterprise seats", geomacro: "$15 one-time pack (1,800 credits) or $0.05/call pay-per-use" },
];

export const Route = createFileRoute("/blog")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
      { property: "og:image", content: "https://geomacro.live/og-image-v2.png" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: BlogPage,
});

function BlogPage() {
  const [cards, setCards] = useState<FindCard[]>(VERIFIED_SEED_CARDS);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/finds")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.cards)) return;
        const picked: FindCard[] = [];
        const seen = new Set<string>();
        for (const c of data.cards as FindCard[]) {
          if (isVerifiedCard(c) && !seen.has(c.domain)) {
            seen.add(c.domain);
            picked.push(c);
          }
          if (picked.length >= 6) break;
        }
        for (const seed of VERIFIED_SEED_CARDS) {
          if (!seen.has(seed.domain)) {
            seen.add(seed.domain);
            picked.push(seed);
          }
        }
        if (picked.length > 0) setCards(picked);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: TITLE,
    description: DESCRIPTION,
    url: URL,
    provider: {
      "@type": "Organization",
      name: "GeoMacro Live",
      url: "https://geomacro.live",
    },
    itemListElement: cards.map((card, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Article",
        identifier: card.id,
        headline: card.headline,
        articleSection: card.domain,
        datePublished: card.published_at,
        description: card.what_changed,
        url: URL,
      },
    })),
  };

  return (
    <div className="gm-container py-12 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="max-w-3xl">
        <p className="gm-eyebrow">Risk Gate Proof Snapshot &amp; Research</p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">
          Inspect timestamped evidence before you execute.
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
          This page loads verified category observations from the existing findings feed. When a category has no feed result, it falls back to an archived seed snapshot dated December 7, 2026; those fallback cards are not daily updates. Visit /intelligence for current available intelligence.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
          <Link
            to="/pricing"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90"
          >
            Explore one-time packs &amp; API pricing <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link
            to="/risk-gate"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 font-medium text-foreground hover:border-primary/60"
          >
            Try Free Risk Gate <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <a
            href={shareDailySummaryOnXUrl()}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:border-primary/60 hover:text-foreground"
          >
            Share daily proof on X <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      </header>

      <section className="mt-12" aria-labelledby="daily-proof-heading">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="daily-proof-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Verified Observations (Live Feed + Archived Fallback)
          </h2>
          <span className="rounded-full border border-border px-3 py-1 font-mono text-xs text-muted-foreground">
            execution_authorized: false
          </span>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          {cards.map((card) => (
            <article key={card.id} className="flex flex-col justify-between rounded-2xl border border-border bg-card/60 p-6">
              <div>
                <div className="flex items-center justify-between gap-2 font-mono text-xs text-muted-foreground">
                  <span className="uppercase text-primary">{card.domain}</span>
                  <span>{card.archived_seed ? "Archived seed snapshot · " : "Findings feed · "}{card.published_at}</span>
                </div>
                <h3 className="mt-3 text-base font-semibold leading-snug text-foreground">{card.headline}</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{card.what_changed}</p>
              </div>
              <div className="mt-5 border-t border-border/60 pt-3">
                <div className="font-mono text-[11px] text-muted-foreground">
                  Receipt ID: {card.id} · Precision: {card.date_precision ?? "exact"}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                  <Link
                    to="/risk-gate"
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    Run Risk Gate ($0.05) <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                  <a
                    href={shareOnXUrl(card)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 font-medium text-muted-foreground hover:border-primary/60 hover:text-foreground"
                  >
                    Share on X <ArrowUpRight className="h-3 w-3" aria-hidden />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-10 rounded-2xl border border-primary/30 bg-primary/5 p-6 sm:p-8" aria-labelledby="sme-convert-heading">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <h2 id="sme-convert-heading" className="text-lg font-semibold tracking-tight sm:text-xl">
              Built for small teams that cannot justify $20,000/yr terminal fees
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Get automated geopolitical, macro/FX, and critical-minerals verdicts across 110+ countries. Start with a $15 one-time pack pack (1,800 credits, fiat or USDC) or pay $0.05 per call via x402.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/pricing"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Get 1,800 Credits ($15 one-time pack) <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              to="/data-api"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground hover:border-primary/60"
            >
              API &amp; MCP Docs <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border/60 pt-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <Code2 className="h-4 w-4 text-primary" aria-hidden /> Machine-readable for AI agents:
          </span>
          <a href="/api/v1/finds" className="font-mono underline hover:text-foreground">/api/v1/finds</a>
          <span>·</span>
          <a href="/api/public/risk-indices" className="font-mono underline hover:text-foreground">/api/public/risk-indices</a>
          <span>·</span>
          <a href="/api/mcp" className="font-mono underline hover:text-foreground">/api/mcp</a>
          <span>·</span>
          <a href="/llms.txt" className="font-mono underline hover:text-foreground">/llms.txt</a>
        </div>
      </section>

      <section className="mt-14" aria-labelledby="unbeatable-heading">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
          <h2 id="unbeatable-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Why GeoMacro Live Risk Gate Is Built for Real Buyers
          </h2>
        </div>
        <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-card/40">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/30 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Capability</th>
                <th className="px-4 py-3">Generic LLM</th>
                <th className="px-4 py-3">Legacy Research PDFs</th>
                <th className="px-4 py-3 text-primary">GeoMacro Live Risk Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {COMPARISON.map((row) => (
                <tr key={row.feature}>
                  <td className="px-4 py-3 font-medium text-foreground">{row.feature}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.llm}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.legacy}</td>
                  <td className="px-4 py-3 font-medium text-foreground">
                    <span className="inline-flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span>{row.geomacro}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="mt-14 rounded-2xl border border-border bg-card/50 p-6 sm:p-8" aria-labelledby="trust-proof-heading">
          <h2 id="trust-proof-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Security, Compliance &amp; Cryptographic Proof
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            Built for compliance-sensitive fintech, treasury, and AI-agent teams. GeoMacro Live does not claim paid 3rd-party SOC 2/ISO badges; instead, every control below is enforced in code and publicly verifiable:
          </p>
          <div className="mt-6 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <a href="/api/risk-object-keys" className="rounded-xl border border-border bg-background/70 p-4 hover:border-primary/50">
              <p className="font-semibold text-foreground">1. Ed25519 Signed Receipts</p>
              <p className="mt-1 text-muted-foreground">Verify every Risk Gate payload independently via /api/risk-object-keys.</p>
            </a>
            <div className="rounded-xl border border-border bg-background/70 p-4">
              <p className="font-semibold text-foreground">2. Zero-Custody Architecture</p>
              <p className="mt-1 text-muted-foreground">execution_authorized: false enforced on every call. Never holds funds or keys.</p>
            </div>
            <div className="rounded-xl border border-border bg-background/70 p-4">
              <p className="font-semibold text-foreground">3. Open-License Copyright Guard</p>
              <p className="mt-1 text-muted-foreground">raw_source_redacted: true. Only OGL v3.0, US PD, CC BY &amp; official central banks.</p>
            </div>
            <div className="rounded-xl border border-border bg-background/70 p-4">
              <p className="font-semibold text-foreground">4. Stateless Zero-PII &amp; Replay Guard</p>
              <p className="mt-1 text-muted-foreground">No stored personal query history; idempotent x402 settlement verification.</p>
            </div>
            <a href="https://github.com/blocknine0/geomacro/actions" target="_blank" rel="noreferrer" className="rounded-xl border border-border bg-background/70 p-4 hover:border-primary/50">
              <p className="font-semibold text-foreground">5. CodeQL &amp; Security Headers</p>
              <p className="mt-1 text-muted-foreground">Automated GitHub CodeQL scans, strict CSP/security headers &amp; lock audits.</p>
            </a>
            <a href="/.well-known/agent-registration.json" className="rounded-xl border border-border bg-background/70 p-4 hover:border-primary/50">
              <p className="font-semibold text-foreground">6. ERC-8004 &amp; Vulnerability Contact</p>
              <p className="mt-1 text-muted-foreground">Verified agent manifest &amp; direct security contact: contact@geomacro.live.</p>
            </a>
          </div>
        </section>

        <p className="mt-6 text-xs text-muted-foreground">
          GeoMacro Live (geomacro.live) is an independent automated Risk Gate and x402/MCP API operated by Pallab Das, not affiliated with BCA Research.
        </p>
      </section>
    </div>
  );
}
