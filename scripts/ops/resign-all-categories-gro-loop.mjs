#!/usr/bin/env node
import { resignExpiredRiskStreamGro } from "../../workers/control-plane/src/risk-stream-gro-resigner.mjs";

const CATEGORIES = ["GEOPOLITICS", "MACRO_FX", "CRITICAL_MINERALS"];
const PER_CATEGORY_LIMIT = Number(process.env.GRO_RESIGN_LIMIT_PER_CAT || 60);
const CONCURRENCY = Number(process.env.GRO_RESIGN_CONCURRENCY || 8);
// Same-day (24h) window: today's Risk Gate stays active today and expires next day.
const WINDOW_MS = 72 * 3600_000;

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || "";
const apiToken = process.env.CLOUDFLARE_API_TOKEN || "";
let databaseId = process.env.D1_DATABASE_ID || "";

async function cfFetch(path, options = {}, retries = 4) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success) return data.result;
      const errMsg = JSON.stringify(data?.errors || data);
      if (attempt < retries && /rate|timeout|overload|busy|503|429/i.test(errMsg)) {
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
        continue;
      }
      throw new Error(`CF_API_ERROR: ${errMsg}`);
    }
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
      continue;
    }
    throw new Error(`CF_HTTP_${res.status}: ${await res.text()}`);
  }
}

async function resolveDatabaseId() {
  if (/^[0-9a-f-]{36}$/i.test(databaseId)) return databaseId;
  const list = await cfFetch(`/accounts/${accountId}/d1/database?per_page=100`);
  const match = (list || []).find((d) => d?.name === "geomacro-control-plane");
  if (!match?.uuid) throw new Error("D1_DATABASE_NOT_FOUND");
  databaseId = match.uuid;
  return databaseId;
}

async function d1Query(sql, params = []) {
  const dbId = await resolveDatabaseId();
  const res = await cfFetch(`/accounts/${accountId}/d1/database/${dbId}/query`, {
    method: "POST",
    body: JSON.stringify({ sql, params }),
  });
  return res?.[0]?.results || [];
}

function makeD1Adapter() {
  return {
    prepare(sql) {
      let bound = [];
      const stmt = {
        bind(...args) {
          bound = args;
          return stmt;
        },
        async first() {
          const rows = await d1Query(sql, bound);
          return rows[0] ?? null;
        },
        async all() {
          const results = await d1Query(sql, bound);
          return { results };
        },
        async run() {
          const results = await d1Query(sql, bound);
          return { success: true, results };
        },
        _sql: sql,
        _getBound: () => bound,
      };
      return stmt;
    },
    async batch(stmts) {
      const out = [];
      for (const st of stmts) {
        out.push(await st.run());
      }
      return out;
    },
  };
}

async function runPool(items, concurrency, fn) {
  let idx = 0;
  const results = new Array(items.length);
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      try {
        results[current] = { ok: true, value: await fn(items[current]) };
      } catch (err) {
        results[current] = { ok: false, error: String(err?.message || err) };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

async function main() {
  if (!accountId || !apiToken) throw new Error("MISSING_CLOUDFLARE_CREDS");
  if (!process.env.RISK_STREAM_GRO_SIGN_PKCS8_B64 || !process.env.RISK_STREAM_GRO_VERIFY_SPKI_B64) {
    throw new Error("MISSING_GRO_SIGNING_KEYS");
  }
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const minCreatedIso = new Date(now - WINDOW_MS).toISOString();
  const DB = makeD1Adapter();
  const env = {
    DB,
    RISK_STREAM_GRO_SIGN_PKCS8_B64: process.env.RISK_STREAM_GRO_SIGN_PKCS8_B64,
    RISK_STREAM_GRO_VERIFY_SPKI_B64: process.env.RISK_STREAM_GRO_VERIFY_SPKI_B64,
  };

  const summary = { started_at: nowIso, window_hours: 72, per_category: {} };

  for (const cat of CATEGORIES) {
    const candidates = await d1Query(
      `SELECT g.gro_id, g.country_iso3, g.category, g.event_fingerprint, g.payload_json, g.payload_sha256, g.signature_b64, g.expires_at
       FROM risk_stream_signed_gro g
       WHERE g.category = ? AND g.expires_at <= ? AND g.created_at >= ?
         AND NOT EXISTS (
           SELECT 1 FROM risk_stream_signed_gro n
           WHERE n.country_iso3 = g.country_iso3
             AND n.category = g.category
             AND n.event_fingerprint = g.event_fingerprint
             AND n.created_at > g.created_at
         )
       ORDER BY CASE WHEN g.country_iso3 = 'USA' THEN 0 ELSE 1 END, g.created_at DESC
       LIMIT ?`,
      [cat, nowIso, minCreatedIso, PER_CATEGORY_LIMIT],
    );

    const outcomes = await runPool(candidates, CONCURRENCY, (row) =>
      resignExpiredRiskStreamGro(env, row.gro_id, { now, row }),
    );

    const stats = { candidates: candidates.length, resigned: 0, already_active: 0, skipped: 0, errors: {}, first_policy_mismatch: null };
    for (let idx = 0; idx < outcomes.length; idx++) {
      const o = outcomes[idx];
      if (o.ok) {
        if (o.value?.status === "GRO_ALREADY_RESIGNED" || o.value?.status === "GRO_STILL_CURRENT") {
          stats.already_active++;
        } else {
          stats.resigned++;
        }
      } else {
        stats.skipped++;
        stats.errors[o.error] = (stats.errors[o.error] || 0) + 1;
        if (o.error === "RISK_STREAM_GRO_RESIGN_INTERNAL_PAYLOAD_POLICY_INVALID" && !stats.first_policy_mismatch) {
          try {
            const pl = JSON.parse(candidates[idx].payload_json);
            stats.first_policy_mismatch = {
              schema: pl?.schema,
              corroborated_originals: pl?.evidence_and_confidence?.corroborated_originals,
              independent_parent_entities: pl?.evidence_and_confidence?.independent_parent_entities,
              source_rights_and_origins: pl?.evidence_and_confidence?.source_rights_and_origins,
              factual_confidence: pl?.evidence_and_confidence?.factual_confidence,
              has_internal_corrob: Boolean(pl?.evidence_and_confidence?.internal_corroboration?.signal_count),
              risk_score_not_inferred: pl?.evidence_and_confidence?.risk_score_not_inferred,
              eligible_derived_score_null: pl?.eligible_derived_score === null,
              source_originals_len: Array.isArray(pl?.source_originals) ? pl.source_originals.length : -1,
              certified_risk_index: pl?.certified_risk_index,
              customer_delivery_authorized: pl?.customer_delivery_authorized,
            };
          } catch {}
        }
      }
    }
    summary.per_category[cat] = stats;
  }

  const activeRows = await d1Query(
    `SELECT category, COUNT(*) AS active_gro FROM risk_stream_signed_gro WHERE expires_at > ? GROUP BY category`,
    [new Date().toISOString()],
  );
  summary.active_after = activeRows;
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
