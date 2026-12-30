import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const SCORE_THRESHOLD = 75;
const DELTA_THRESHOLD = 15;

export function selectAlertCandidates(events, alreadySentHashes = new Set()) {
  if (!Array.isArray(events)) return [];
  return events.filter((ev) => {
    if (!ev?.evidence_sha256 || alreadySentHashes.has(ev.evidence_sha256)) return false;
    const score = Number(ev.signal_score_0_100 ?? 0);
    const delta = Number(ev.delta ?? 0);
    return score >= SCORE_THRESHOLD || delta >= DELTA_THRESHOLD;
  });
}

async function postWebhook(url, candidates) {
  const body = JSON.stringify({
    service: "geomacro-risk-alerts",
    generated_at: new Date().toISOString(),
    execution_authorized: false,
    thresholds: { score: SCORE_THRESHOLD, delta: DELTA_THRESHOLD },
    alerts: candidates,
  });
  const sig = createHash("sha256").update(body, "utf8").digest("hex");
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-GeoMacro-SHA256": sig,
    },
    body,
  });
  if (!resp.ok) throw new Error(`WEBHOOK_HTTP_${resp.status}`);
  return true;
}

async function sendTelegram(botToken, chatId, candidates) {
  const lines = [
    `GeoMacro Risk Gate Alert (${candidates.length} new)`,
    ...candidates.slice(0, 8).map(
      (a) =>
        `- ${a.country_iso3} | ${a.category} | score ${a.signal_score_0_100}/100 (delta ${a.delta >= 0 ? "+" : ""}${a.delta}, ${a.corroboration_sources_count} sources)`,
    ),
    "Advisory only (execution_authorized: false) | https://geomacro.live",
  ];
  const resp = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: lines.join("\n"),
      disable_web_page_preview: true,
    }),
  });
  if (!resp.ok) throw new Error(`TELEGRAM_HTTP_${resp.status}`);
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] || "data/public-mesh";
  const proofPath = path.join(dir, "proof-archive.json");
  const statePath = process.argv[3] || "/tmp/geomacro-alert-dispatch-state.json";

  const proof = existsSync(proofPath) ? JSON.parse(readFileSync(proofPath, "utf8")) : { events: [] };
  const prevState = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : { sent: [] };
  const sentSet = new Set(Array.isArray(prevState.sent) ? prevState.sent : []);
  const candidates = selectAlertCandidates(proof.events, sentSet);

  const webhookUrl = (process.env.RISK_ALERT_WEBHOOK_URL || "").trim();
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const tgChat = (process.env.TELEGRAM_CHAT_ID || "").trim();

  if (candidates.length === 0) {
    console.log("ALERT_DISPATCH_NONE | candidates=0");
    process.exit(0);
  }
  if (!webhookUrl && !(tgToken && tgChat)) {
    console.log(`ALERT_DISPATCH_DRY_RUN | candidates=${candidates.length} | reason=no_webhook_or_telegram_secret`);
    process.exit(0);
  }

  let delivered = 0;
  if (webhookUrl) {
    await postWebhook(webhookUrl, candidates);
    delivered += 1;
  }
  if (tgToken && tgChat) {
    await sendTelegram(tgToken, tgChat, candidates);
    delivered += 1;
  }

  const nextSent = [...candidates.map((c) => c.evidence_sha256), ...sentSet].slice(0, 500);
  writeFileSync(statePath, JSON.stringify({ updated_at: new Date().toISOString(), sent: nextSent }, null, 2) + "\n");
  console.log(`ALERT_DISPATCH_OK | candidates=${candidates.length} | channels=${delivered}`);
}
