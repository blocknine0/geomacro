import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";

type PulseStatus = "GREEN" | "YELLOW" | "RED" | "UNAVAILABLE";

interface PulseView {
  status: PulseStatus;
  count: number | null;
  freshness: "live" | "stale_cache" | null;
}

const STYLE_BY_STATUS: Record<PulseStatus, { dot: string; border: string; label: string }> = {
  GREEN: {
    dot: "bg-emerald-500",
    border: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    label: "Calm",
  },
  YELLOW: {
    dot: "bg-amber-500",
    border: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    label: "Watch",
  },
  RED: {
    dot: "bg-rose-600",
    border: "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    label: "Elevated",
  },
  UNAVAILABLE: {
    dot: "bg-sky-500",
    border: "border-border bg-muted/50 text-foreground/80",
    label: "Live feed",
  },
};

export function DailyPulsePill() {
  const [pulse, setPulse] = useState<PulseView | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    fetch("/api/v1/pulse", { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (res) => {
        if (!res.ok) throw new Error("non_ok");
        const data = (await res.json()) as Record<string, unknown>;
        const st = data?.status;
        if (st === "GREEN" || st === "YELLOW" || st === "RED") {
          setPulse({
            status: st,
            count: typeof data?.active_signal_count === "number" ? data.active_signal_count : null,
            freshness: data?.data_freshness === "stale_cache" ? "stale_cache" : "live",
          });
        } else {
          setPulse({ status: "UNAVAILABLE", count: null, freshness: null });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPulse({ status: "UNAVAILABLE", count: null, freshness: null });
        }
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const view = pulse ?? { status: "UNAVAILABLE" as PulseStatus, count: null, freshness: null };
  const styles = STYLE_BY_STATUS[view.status];
  const target = view.status === "GREEN" ? "/intelligence" : "/risk-gate";

  return (
    <Link
      to={target}
      className={`mt-4 inline-flex min-h-[30px] items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] font-medium tabular-nums tracking-tight transition-colors hover:bg-muted/70 ${styles.border}`}
      aria-live="polite"
    >
      <span className="relative flex h-2 w-2" aria-hidden>
        {(view.status === "RED" || view.status === "YELLOW") && (
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${styles.dot}`} />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${styles.dot}`} />
      </span>
      {pulse === null ? (
        <span>LIVE 24H RISK PULSE · 110+ COUNTRIES</span>
      ) : view.status === "UNAVAILABLE" ? (
        <span>LIVE 24H RISK PULSE · OPEN GATE</span>
      ) : (
        <span>
          24H PULSE: <strong>{view.status}</strong> ({styles.label}
          {view.count !== null ? ` · ${view.count} signals` : ""}
          {view.freshness === "stale_cache" ? " · cached" : ""})
        </span>
      )}
    </Link>
  );
}
