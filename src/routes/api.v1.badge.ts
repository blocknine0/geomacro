import { createFileRoute } from "@tanstack/react-router";

const BADGE_COLORS: Record<string, string> = {
  RED: "#dc2626",
  AMBER: "#d97706",
  YELLOW: "#ca8a04",
  GREEN: "#16a34a",
  LIVE: "#2563eb"
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderBadgeSvg(label: string, status: string, color: string): string {
  const safeLabel = escapeXml(label);
  const safeStatus = escapeXml(status);
  const leftW = Math.max(76, safeLabel.length * 7 + 16);
  const rightW = Math.max(72, safeStatus.length * 7 + 16);
  const totalW = leftW + rightW;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="20" role="img" aria-label="${safeLabel}: ${safeStatus}">
  <rect width="${leftW}" height="20" rx="3" fill="#18181b"/>
  <rect x="${leftW}" width="${rightW}" height="20" rx="3" fill="${color}"/>
  <rect x="${leftW}" width="4" height="20" fill="${color}"/>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="${Math.round(leftW / 2)}" y="14">${safeLabel}</text>
    <text x="${leftW + Math.round(rightW / 2)}" y="14" font-weight="600">${safeStatus}</text>
  </g>
</svg>`;
}

export const Route = createFileRoute("/api/v1/badge")({
  server: {
    handlers: {
      GET: async () => {
        let status = "LIVE";
        let signals = 0;
        try {
          const res = await fetch("https://geomacro.live/api/v1/pulse", {
            signal: AbortSignal.timeout(4000)
          });
          if (res.ok) {
            const data = (await res.json()) as { status?: string; active_signal_count?: number };
            if (typeof data.status === "string" && data.status.trim()) {
              status = data.status.trim().toUpperCase().slice(0, 12);
            }
            if (typeof data.active_signal_count === "number") {
              signals = data.active_signal_count;
            }
          }
        } catch {
          status = "LIVE";
        }
        const badgeText = signals > 0 ? `${status} (${signals})` : status;
        const color = BADGE_COLORS[status] || BADGE_COLORS.LIVE;
        const svg = renderBadgeSvg("GeoMacro Risk", badgeText, color);
        return new Response(svg, {
          status: 200,
          headers: {
            "content-type": "image/svg+xml; charset=utf-8",
            "cache-control": "public, max-age=300",
            "x-content-type-options": "nosniff"
          }
        });
      }
    }
  }
});
