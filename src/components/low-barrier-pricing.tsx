import { useState } from "react";
import { GEOMACRO_LOW_BARRIER_VERSION } from "@/lib/low-barrier-pricing";
import { LockedDualRailCheckout, type CheckoutSelection } from "@/components/dual-rail-checkout";

const RISK_GATE_PACKS = [
  { id: "risk-gate-small", name: "Small", priceUsd: 15, credits: 1_800, basic: 360, standard: 120, complex: 72 },
  { id: "risk-gate-standard", name: "Standard", priceUsd: 30, credits: 4_000, basic: 800, standard: 266, complex: 160, popular: true },
  { id: "risk-gate-best", name: "Best", priceUsd: 60, credits: 9_000, basic: 1_800, standard: 600, complex: 360 },
] as const;

/** Read-only catalog plus selectable dual-rail checkout preview; no money is accepted. */
export function LowBarrierPricing({
  activeView = "all",
  onSelectPackForCheckout,
}: {
  activeView?: "all" | "packs" | "payment";
  onSelectPackForCheckout?: () => void;
}) {
  const initialPack = RISK_GATE_PACKS[0];
  const [selection, setSelection] = useState<CheckoutSelection>({
    id: initialPack.id,
    name: `${initialPack.name} Risk Gate Pack`,
    amountUsd: initialPack.priceUsd,
    credits: initialPack.credits,
    kind: "monthly_plan",
  });
  const selectProduct = (product: CheckoutSelection) => {
    setSelection(product);
    onSelectPackForCheckout?.();
    document.getElementById("payment-checkout")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section aria-label="Monthly Risk Gate packs" data-pricing-version={GEOMACRO_LOW_BARRIER_VERSION} className="space-y-9">
      <div className={activeView === "payment" ? "hidden" : ""}>
        <p className="gm-eyebrow">One-Time Risk Gate Packs</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">Choose a balance for your Risk Gate workload.</h2>
        <p className="mt-3 text-sm text-muted-foreground">
          Each pack is a one-time purchase, not an expiring subscription. 1 credit = $0.01 USD;
          eligible Risk Gate deliveries cost 5 FOCUSED, 15 STANDARD, or 25 COMPLEX credits across all three categories.
          One-time credit packs (unused credits never expire). Mainnet USDC pack activation supports Base, Polygon, and Arc; PayPal international USD checkout is live (cross-border only; India domestic payments excluded).
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {RISK_GATE_PACKS.map(pack => (
            <article key={pack.id} data-pack-id={pack.id} className={`flex flex-col rounded-2xl border p-6 transition ${"popular" in pack && pack.popular ? "border-primary/60 bg-primary/5 shadow-lg shadow-primary/10" : "border-border bg-background"}`}>
              <div className="flex min-h-7 items-start justify-between gap-2">
                <h3 className="text-lg font-semibold">{pack.name}</h3>
                {"popular" in pack && pack.popular && <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">Most Popular</span>}
              </div>
              <p className="mt-4">
                <span className="text-3xl font-semibold">{"$"}{pack.priceUsd}</span>
                <span className="text-sm text-muted-foreground"> USD one-time pack</span>
              </p>
              <p className="mt-2 font-medium">{pack.credits.toLocaleString("en-US")} credits</p>
              <p className="mt-2 text-xs text-muted-foreground">Up to {pack.basic} FOCUSED · {pack.standard} STANDARD · {pack.complex} COMPLEX calls</p>
              <ul className="mt-4 flex-1 list-disc space-y-2 pl-4 text-sm text-muted-foreground">
                <li>Unused credits never expire; your balance rolls over month to month.</li>
                <li>Same Risk Gate access for GEOPOLITICS, MACRO_FX, and CRITICAL_MINERALS.</li>
              </ul>
              <button type="button"
                onClick={() => selectProduct({
                  id:pack.id,name:`${pack.name} Risk Gate Pack`,amountUsd:pack.priceUsd,
                  credits:pack.credits,kind:"monthly_plan",
                })}
                className={`mt-5 inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition ${"popular" in pack && pack.popular ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border border-primary text-primary hover:bg-primary/5"}`}>
                {selection.id === pack.id ? "Selected · View payment methods" : "Select pack & payment methods"}
              </button>
            </article>
          ))}
        </div>

        <aside className="mt-9 rounded-2xl border border-primary/30 bg-primary/5 p-5 sm:p-6" aria-label="Risk Gate recharge and agent fallback">
          <h3 className="text-base font-semibold">Keep your Risk Gate workflow ready</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Agent integrations can use direct mainnet USDC pay-per-call for eligible $0.05 / $0.15 / $0.25 deliveries on Base, Polygon, Arc, X Layer, or BNB Smart Chain.
            Insufficient evidence costs $0. Risk Gate provides decision support only and never authorizes or submits customer transactions.
          </p>
        </aside>
      </div>

      <div className={activeView === "packs" ? "hidden" : ""}>
        <LockedDualRailCheckout selection={selection} />
      </div>

    </section>
  );
}
