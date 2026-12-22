import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";

type PulseStatus = "GREEN" | "YELLOW" | "RED" | "UNKNOWN";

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
    dot: "bg-rose-500",
    border: "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    label: "Elevated",
  },
  UNKNOWN: {
    dot: "bg-muted-foreground/60",
    border: "border-border bg-muted/40 text-muted-foreground",
    label: "Unavailable",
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
        const data = (await res.json()) as any;
        const st = data?.status;
        if (st === "GREEN" || st === "YELLOW" || st === "RED") {
          setPulse({
            status: st,
            count: typeof data?.active_signal_count === "number" ? data.active_signal_count : null,
            freshness: data?.data_freshness === "stale_cache" ? "stale_cache" : "live",
          });
        } else {
          setPulse({ status: "UNKNOWN", count: null, freshness: null });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPulse({ status: "UNKNOWN", count: null, freshness: null });
        }
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const view = pulse ?? { status: "UNKNOWN" as PulseStatus, count: null, freshness: null };
  const styles = STYLE_BY_STATUS[view.status];
  const target = view.status === "GREEN" ? "/intelligence" : "/risk-gate";

  return (
    <Link
      to={target}
      className={`mt-4 inline-flex min-h-[28px] items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-opacity hover:opacity-90 ${styles.border}`}
      aria-live="polite"
    >
      <span className={`h-2 w-2 rounded-full ${styles.dot}`} aria-hidden />
      {pulse === null ? (
        <span>Checking 24h Pulse...</span>
      ) : view.status === "UNKNOWN" ? (
        <span>24h Pulse: UNKNOWN</span>
      ) : (
        <span>
          24h Pulse: <strong>{view.status}</strong> ({styles.label}
          {view.count !== null ? ` · ${view.count} signals` : ""}
          {view.freshness === "stale_cache" ? " · cached" : ""})
        </span>
      )}
    </Link>
  );
}
