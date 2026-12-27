#!/usr/bin/env node

import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile, readdir, readFile } from "node:fs/promises";
import {rssSpoolPrivateCandidates,persistUnscoredSourceCandidatesD1} from "./lib/private-unscored-source-d1.mjs";
import {deriveControlPlaneRootToken} from "./ops/derive-control-plane-root-token.mjs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const DB_URL = String(process.env.SUPABASE_DB_URL ?? "").trim();
const DB_MODE = String(process.env.GRI_DB_MODE ?? "").trim().toLowerCase();
const D1_PRIVATE = String(process.env.RSS_LIVE_CYCLE_TRANSPORT ?? "").toLowerCase() === "d1_private";
const SUMMARY_OUT = String(process.env.RSS_LIVE_CYCLE_SUMMARY_OUT ?? "").trim();
const SKIP_CORROBORATION = String(process.env.RSS_LIVE_SKIP_CORROBORATION ?? "").trim().toLowerCase() === "true";

if (!D1_PRIVATE && (!DB_URL || DB_MODE !== "direct_postgres")) {
  throw new Error("RSS_LIVE_CYCLE_REQUIRES_DIRECT_POSTGRES");
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonicalize(item)]),
    );
  }
  return value;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? ".",
      env: { ...process.env, ...(options.env ?? {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      const value = String(chunk);
      stdout += value;
      if (options.forward !== false) process.stdout.write(value);
    });
    child.stderr.on("data", (chunk) => {
      // stderr can contain stack traces, filesystem paths, tokens, request details,
      // or upstream response bodies. Capture it for bounded process control only;
      // never forward it to the workflow/public log boundary.
      stderr += String(chunk);
    });
    child.on("close", (code, signal) => resolve({ code, signal, stdout, stderr }));
    child.on("error", () => resolve({
      code: null,
      signal: null,
      stdout,
      stderr,
    }));
  });
}

function parseLastJson(stdout, label) {
  const lines = String(stdout ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    try {
      return JSON.parse(lines[index]);
    } catch {}
  }
  throw new Error(`${label}_JSON_OUTPUT_MISSING`);
}

function verifyWorkerSources(stdout, allowPartial = false) {
  let ready = null;
  const lastState = new Map();
  const hadError = new Set();
  const sourcePoll = new Map();
  const disabledSources = new Map();

  for (const raw of stdout.split(/\r?\n/)) {
    try {
      const event = JSON.parse(raw);
      if (event?.rss === "ready") ready = event;
      if (event?.kind === "rss_source_disabled" && event?.source_id) {
        disabledSources.set(String(event.source_id), {
          status: String(event.status || "DISABLED"),
          reason: String(event.reason || "ingestion_disabled_by_source_policy"),
        });
      }
      if ((event?.kind === "rss_source_complete" || event?.kind === "rss_error") && event?.source_id) {
        const sourceId = String(event.source_id);
        if (event.kind === "rss_error") {
          hadError.add(sourceId);
          lastState.set(sourceId, "error");
        } else if (event.ok === true) {
          lastState.set(sourceId, "success");
          // Public source identifiers and count-only stats; never titles, URLs,
          // response bodies, errors or publisher secrets.
          const bounded = (value) => Number.isInteger(value) && value >= 0 && value <= 100000 ? value : null;
          const transport = ["rss", "rss_alternate", "official_page_fallback"].includes(event.transport) ? event.transport : "unknown";
          sourcePoll.set(sourceId, {
            entries_seen: bounded(event.entries_seen),
            new_items: bounded(event.new_items),
            transport,
          });
        }
      }
    } catch {}
  }

  if (!ready || !Array.isArray(ready.feeds) || ready.feeds.length === 0) {
    throw new Error("RSS_WORKER_MANIFEST_MISSING");
  }

  const expected = [...new Set(ready.feeds.map(String).filter(Boolean))];
  const disabled = [...disabledSources.entries()].sort(([a],[b]) => a.localeCompare(b));
  const missing = expected.filter((id) => lastState.get(id) !== "success");
  if (missing.length && (!allowPartial || expected.length === missing.length)) throw new Error("RSS_SOURCES_INCOMPLETE");

  const sourceIds = [...new Set([...expected, ...disabled.map(([id]) => id)])].sort();
  const sourcePollCounts = Object.fromEntries(sourceIds.map((id) => {
    const disabledState = disabledSources.get(id);
    return [id, disabledState
      ? {entries_seen: 0, new_items: 0, transport: "disabled", state: disabledState.status}
      : (sourcePoll.get(id) ?? {entries_seen: null, new_items: null, transport: "unknown"})];
  }));
  return {
    configured_source_count: sourceIds.length,
    completed_source_count: expected.filter((id) => lastState.get(id) === "success").length,
    disabled_source_count: disabled.length,
    disabled_sources: disabled.map(([source_id, value]) => ({source_id, ...value})),
    recovered_source_count: expected.filter((id) => lastState.get(id) === "success" && hadError.has(id)).length,
    missing_source_count: missing.length,
    incomplete_sources: missing.sort(),
    partial_success: missing.length>0,
    sources: sourceIds,
    source_poll_counts: sourcePollCounts,
  };
}

async function createLocalSpoolServer(spoolDir) {
  const seen = new Set();
  const server = createServer(async (request, response) => {
    try {
      if (request.method !== "POST" || request.url !== "/live-flash-ingest") {
        response.writeHead(404, { "content-type": "application/json" });
        response.end(JSON.stringify({ ok: false, error: "not_found" }));
        return;
      }

      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 2_000_000) throw new Error("RSS_SPOOL_PAYLOAD_TOO_LARGE");
        chunks.push(chunk);
      }
      const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("RSS_SPOOL_PAYLOAD_INVALID");
      const sourceId = String(payload.source_id ?? "").trim();
      const sourceRecordId = String(payload.source_record_id ?? "").trim();
      if (!sourceId || !sourceRecordId) throw new Error("RSS_SPOOL_SOURCE_IDENTITY_REQUIRED");

      const canonical = JSON.stringify(canonicalize(payload));
      const digest = sha256(Buffer.from(canonical));
      const file = path.join(spoolDir, `${digest}.json`);
      if (!seen.has(digest)) {
        await writeFile(file, JSON.stringify(payload) + "\n", { mode: 0o600 });
        seen.add(digest);
      }
      const country = String(payload.country_iso3 ?? "").trim().toUpperCase();
      response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      response.end(JSON.stringify({
        ok: true,
        flash_id: `spool_${digest.slice(0, 32)}`,
        countries: /^[A-Z]{3}$/.test(country) ? [country] : [],
        scoring_eligible: false,
        persisted: false,
        transport: D1_PRIVATE ? "local_spool_pending_private_d1" : "local_spool_pending_canonical_direct_postgres",
      }));
    } catch {
      response.writeHead(400, { "content-type": "application/json", "cache-control": "no-store" });
      response.end(JSON.stringify({
        ok: false,
        error: "RSS_SPOOL_REQUEST_REJECTED",
      }));
    }
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("RSS_LOCAL_SPOOL_SERVER_ADDRESS_INVALID");

  return {
    url: `http://127.0.0.1:${address.port}/live-flash-ingest`,
    server,
    spooledCount: () => seen.size,
  };
}

async function closeServer(server) {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

async function main() {
  // Require the existing protected D1 control-plane write credential BEFORE
  // creating a source spool or making a publisher request.
  if (D1_PRIVATE && String(process.env.GEOMACRO_COMMERCE_LEDGER_TOKEN ?? "").length < 32)
    throw new Error("RSS_PRIVATE_D1_AUTH_REQUIRED");
  const spoolDir = await mkdtemp(path.join(tmpdir(), "geomacro-rss-spool-"));
  let server = null;
  try {
    const local = await createLocalSpoolServer(spoolDir);
    server = local.server;

    const worker = await runCommand("python", ["worker.py"], {
      cwd: "workers/telegram-flash",
      env: {
        GEOMACRO_FLASH_INGEST_URL: local.url,
        GEOMACRO_FLASH_INGEST_TOKEN: "",
        GEOMACRO_FLASH_OIDC_TOKEN: "",
        TELEGRAM_ENABLED: "false",
        TELEGRAM_CHANNELS: "",
        BREAKING_RSS_ENABLED: "true",
        BREAKING_RSS_RUN_ONCE: "true",
      },
      forward: !D1_PRIVATE,
    });
    await closeServer(server);
    server = null;

    if (worker.code !== 0 && !D1_PRIVATE) {
      throw new Error("RSS_WORKER_FAILED");
    }
    const sourceSummary = verifyWorkerSources(worker.stdout, D1_PRIVATE);
    // Legacy Postgres and its strict local corroboration stay unchanged.
    // D1 private intake only persists genuine dated publisher metadata with
    // the repository's existing immutable SHA, dedup and D1 exact readback.
    let ingestSummary;
    if (D1_PRIVATE) {
      const names = await readdir(spoolDir);
      const payloads = [];
      for (const name of names) {
        if (!/^[a-f0-9]{64}\.json$/u.test(name)) throw Error("RSS_SPOOL_NAME_INVALID");
        payloads.push(JSON.parse(await readFile(path.join(spoolDir,name),"utf8")));
      }
      const {candidates,diagnostics} = rssSpoolPrivateCandidates(payloads);
      // A green fetch is not a green ingest: publish non-sensitive aggregate
      // diagnostics when all fetched originals lack admissible native metadata.
      // Never substitute retrieval time or invent scores to hide this failure.
      if(diagnostics.seen>0 && diagnostics.accepted===0){
        // Only counts and configured public feed IDs; no article, headline,
        // URL, raw body, credentials, or candidate timestamp leaves the runner.
        const counts = Object.fromEntries(sourceSummary.sources.map((id) => [id, {
          spooled: 0, timestamp_present: 0, date_parseable: 0,
        }]));
        for (const payload of payloads) {
          const id = payload?.source_id;
          if (!Object.hasOwn(counts, id)) continue;
          const row = counts[id];
          row.spooled += 1;
          if (typeof payload.published_at === "string" && payload.published_at.trim()) {
            row.timestamp_present += 1;
            if (Number.isFinite(Date.parse(payload.published_at))) row.date_parseable += 1;
          }
        }
        const allLegitimatelyStale =
          diagnostics.seen > 0 &&
          diagnostics.accepted === 0 &&
          diagnostics.stale_publication_72h === diagnostics.seen &&
          diagnostics.missing_native_publication === 0 &&
          diagnostics.invalid_publication_timestamp === 0 &&
          diagnostics.future_publication_timestamp === 0 &&
          diagnostics.invalid_headline === 0 &&
          diagnostics.invalid_source_url === 0 &&
          diagnostics.invalid_source_id === 0;
        if (allLegitimatelyStale) {
          console.log(JSON.stringify({
            schema:"geomacro.rss-private-d1-admission-stale.v1",
            status:"ALL_SEEN_ITEMS_LEGITIMATELY_STALE_72H",
            source_diagnostics:diagnostics,
            source_poll_counts: sourceSummary.source_poll_counts,
            source_spool_counts: counts,
            sources_completed: sourceSummary.completed_source_count,
            sources_configured: sourceSummary.configured_source_count,
          }));
          ingestSummary = {
            ok:true,attempted:diagnostics.seen,accepted:0,skipped:true,
            reason:"ALL_SEEN_ITEMS_LEGITIMATELY_STALE_72H",
            execution_mode:"private_canonical_d1",source_diagnostics:diagnostics,
            private_d1_receipt:null,
          };
        } else {
          console.log(JSON.stringify({
            schema:"geomacro.rss-private-d1-admission-failure.v2",
            error:"RSS_PRIVATE_D1_ZERO_ADMITTED",source_diagnostics:diagnostics,
            source_poll_counts: sourceSummary.source_poll_counts,
            source_spool_counts: counts,
            sources_completed: sourceSummary.completed_source_count,
            sources_configured: sourceSummary.configured_source_count,
          }));
          throw Error("RSS_PRIVATE_D1_ZERO_ADMITTED");
        }
      }
      if (!ingestSummary) {
      // Production Worker authorizes the derived CONTROL_PLANE_TOKEN,
      // never the commerce root from GitHub secrets.
      const controlPlaneToken=deriveControlPlaneRootToken(
        process.env.GEOMACRO_COMMERCE_LEDGER_TOKEN);
      const saved = await persistUnscoredSourceCandidatesD1(
        candidates,{token:controlPlaneToken});
      ingestSummary = {ok:true,attempted:diagnostics.seen,accepted:saved.persisted+saved.unchanged,
        execution_mode:"private_canonical_d1",source_diagnostics:diagnostics,
        private_d1_receipt:saved};
      }
    } else {
      const ingest = await runCommand(
        "bun",
        ["scripts/run-live-flash-ingest-local.ts", "--payload-dir", spoolDir],
        { forward: true },
      );
      if (ingest.code !== 0) throw new Error("RSS_CANONICAL_DIRECT_INGEST_FAILED");
      ingestSummary = parseLastJson(ingest.stdout, "RSS_CANONICAL_DIRECT_INGEST");
      if (ingestSummary?.ok !== true || Number(ingestSummary.accepted) !== local.spooledCount()) {
        throw new Error("RSS_CANONICAL_DIRECT_INGEST_COUNT_MISMATCH");
      }
    }

    let corroborationSummary;
    if (D1_PRIVATE) {
      corroborationSummary = {
        ok:true,skipped:true,reason:"private_d1_unscored_original_metadata_only",
        processed:0,verified:0,corroborating:0,unverified:0,
        execution_mode:"not_claimed_by_private_discovery",threshold_weakening:false,
      };
    } else if (SKIP_CORROBORATION) {
      corroborationSummary = {
        ok: true,
        skipped: true,
        reason: "explicit_partner_bootstrap_country_corroboration_follows",
        processed: 0,
        verified: 0,
        corroborating: 0,
        unverified: 0,
        execution_mode: "skipped_explicitly",
        threshold_weakening: false,
      };
    } else {
      const corroboration = await runCommand(
        "bun",
        ["scripts/run-live-flash-corroborate-local.ts"],
        { forward: true },
      );
      if (corroboration.code !== 0) throw new Error("RSS_CANONICAL_DIRECT_CORROBORATION_FAILED");
      corroborationSummary = parseLastJson(corroboration.stdout, "RSS_CANONICAL_DIRECT_CORROBORATION");
      if (corroborationSummary?.ok !== true || corroborationSummary?.threshold_weakening !== false) {
        throw new Error("RSS_CANONICAL_DIRECT_CORROBORATION_REJECTED");
      }
    }

    const summary = {
      ok: true,
      schema: "geomacro.rss-live-cycle.v2",
      transport: D1_PRIVATE ? "private_canonical_d1" : "canonical_direct_postgres",
      edge_function_dependency: false,
      source_summary: sourceSummary,
      spool: {
        payloads: local.spooledCount(),
        durable_authority: D1_PRIVATE ? "phase2h_private_raw_news" : "canonical_live_flash_tables",
        prepromotion: false,
      },
      ingestion: {
        attempted: Number(ingestSummary.attempted ?? 0),
        accepted: Number(ingestSummary.accepted ?? 0),
        execution_mode: ingestSummary.execution_mode,
        ...(D1_PRIVATE ? {private_d1_receipt:ingestSummary.private_d1_receipt,
          source_diagnostics:ingestSummary.source_diagnostics} : {}),
      },
      corroboration: {
        ok: true,
        skipped: corroborationSummary.skipped === true,
        reason: corroborationSummary.reason ?? null,
        processed: Number(corroborationSummary.processed ?? 0),
        verified: Number(corroborationSummary.verified ?? 0),
        corroborating: Number(corroborationSummary.corroborating ?? 0),
        unverified: Number(corroborationSummary.unverified ?? 0),
        execution_mode: corroborationSummary.execution_mode,
        threshold_weakening: false,
      },
      payment_performed: false,
      execution_authorized: false,
    };

    if (SUMMARY_OUT) {
      await writeFile(path.resolve(SUMMARY_OUT), JSON.stringify(summary, null, 2) + "\n", { mode: 0o600 });
    }
    console.log(JSON.stringify(summary));
  } finally {
    if (server) await closeServer(server).catch(() => {});
    await rm(spoolDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "";
  const failureCode = /^RSS_[A-Z0-9_]+$/.test(message)
    ? message
    : "RSS_LIVE_CYCLE_FAILED";
  console.error(failureCode);
  process.exit(1);
});
