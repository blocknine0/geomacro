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
const TRANSPORT = String(process.env.RSS_LIVE_CYCLE_TRANSPORT ?? "").toLowerCase();
const D1_PRIVATE = TRANSPORT === "d1_private";
const READ_ONLY_PROBE = TRANSPORT === "read_only_probe";
const SUMMARY_OUT = String(process.env.RSS_LIVE_CYCLE_SUMMARY_OUT ?? "").trim();
const SKIP_CORROBORATION = String(process.env.RSS_LIVE_SKIP_CORROBORATION ?? "").trim().toLowerCase() === "true";

if (!D1_PRIVATE && !READ_ONLY_PROBE && (!DB_URL || DB_MODE !== "direct_postgres")) {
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

function verifyWorkerSources(stdout, allowPartial = false, allowAllMissing = false) {
  let ready = null;
  const lastState = new Map();
  const hadError = new Set();
  const sourcePoll = new Map();
  const sourceErrors = new Map();

  for (const raw of stdout.split(/\r?\n/)) {
    try {
      const event = JSON.parse(raw);
      if (event?.rss === "ready") ready = event;
      if ((
        event?.kind === "rss_source_complete" ||
        event?.kind === "rss_source_quarantined" ||
        event?.kind === "rss_error"
      ) && event?.source_id) {
        const sourceId = String(event.source_id);
        if (event.kind === "rss_source_quarantined" && event.quarantined === true && event.ok === true) {
          lastState.set(sourceId, "quarantined");
          const code = typeof event.error_code === "string" && /^[A-Z0-9_]{3,80}$/.test(event.error_code)
            ? event.error_code : "SOURCE_DISABLED";
          sourceErrors.set(sourceId, code);
          sourcePoll.set(sourceId, {
            entries_seen: 0,
            new_items: 0,
            native_publication_enriched: 0,
            parser_mode: "quarantined",
            transport: "quarantined",
            error_code: code,
          });
        } else if (event.kind === "rss_error") {
          hadError.add(sourceId);
          lastState.set(sourceId, "error");
          const code = typeof event.error_code === "string" && /^[A-Z0-9_]{3,48}$/.test(event.error_code)
            ? event.error_code : "SOURCE_FETCH_OR_PARSE_FAILED";
          sourceErrors.set(sourceId, code);
        } else if (event.ok === true) {
          lastState.set(sourceId, "success");
          // Public source identifiers and bounded counts/statuses only.
          // Never titles, URLs, response bodies or publisher secrets.
          const bounded = (value) => Number.isInteger(value) && value >= 0 && value <= 100000 ? value : null;
          const transport = ["rss", "official_page_fallback"].includes(event.transport) ? event.transport : "unknown";
          const parserMode = ["rss", "rss_lenient", "official_page_fallback"].includes(event.parser_mode)
            ? event.parser_mode : "unknown";
          const candidate = {
            entries_seen: bounded(event.entries_seen),
            new_items: bounded(event.new_items),
            native_publication_enriched: bounded(event.native_publication_enriched_count),
            parser_mode: parserMode,
            transport,
            up_to_date: event.up_to_date === true,
          };
          const previous = sourcePoll.get(sourceId);
          // A later retry may receive 304 after an earlier successful fetch.
          // Retain the actual fetch/parser counts instead of the empty 304.
          if (
            !previous ||
            (previous.parser_mode === "unknown" && candidate.parser_mode !== "unknown") ||
            ((candidate.entries_seen ?? 0) > (previous.entries_seen ?? 0))
          ) {
            sourcePoll.set(sourceId, candidate);
          }
          sourceErrors.delete(sourceId);
        }
      }
    } catch {}
  }

  if (!ready || !Array.isArray(ready.feeds) || ready.feeds.length === 0) {
    throw new Error("RSS_WORKER_MANIFEST_MISSING");
  }

  const expected = [...new Set(ready.feeds.map(String).filter(Boolean))];
  const quarantined = expected.filter((id) => lastState.get(id) === "quarantined");
  const missing = expected.filter((id) => lastState.get(id) !== "success" && lastState.get(id) !== "quarantined");
  if (missing.length && (!allowPartial || (expected.length === missing.length && !allowAllMissing))) {
    throw new Error("RSS_SOURCES_INCOMPLETE");
  }

  return {
    configured_source_count: expected.length,
    completed_source_count: expected.filter((id) => lastState.get(id) === "success").length,
    recovered_source_count: expected.filter((id) => lastState.get(id) === "success" && hadError.has(id)).length,
    quarantined_source_count: quarantined.length,
    quarantined_sources: quarantined.sort(),
    missing_source_count: missing.length,
    incomplete_sources: missing.sort(),
    source_error_codes: Object.fromEntries([...sourceErrors.entries()].sort(([a], [b]) => a.localeCompare(b))),
    partial_success: missing.length > 0,
    sources: expected.sort(),
    source_poll_counts: Object.fromEntries(expected.sort().map((id) => [
      id, sourcePoll.get(id) ?? {
        entries_seen: null, new_items: null, native_publication_enriched: null,
        parser_mode: "unknown", transport: "unknown",
        ...(sourceErrors.has(id) ? {error_code: sourceErrors.get(id)} : {}),
      },
    ])),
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
        transport: D1_PRIVATE
          ? "local_spool_pending_private_d1"
          : READ_ONLY_PROBE
            ? "local_spool_read_only_probe"
            : "local_spool_pending_canonical_direct_postgres",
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
      forward: !D1_PRIVATE && !READ_ONLY_PROBE,
    });
    await closeServer(server);
    server = null;

    if (worker.code !== 0 && !D1_PRIVATE && !READ_ONLY_PROBE) {
      throw new Error("RSS_WORKER_FAILED");
    }
    const sourceSummary = verifyWorkerSources(
      worker.stdout,
      D1_PRIVATE || READ_ONLY_PROBE,
      READ_ONLY_PROBE,
    );
    // Legacy Postgres and its strict local corroboration stay unchanged.
    // D1 private intake only persists genuine dated publisher metadata with
    // the repository's existing immutable SHA, dedup and D1 exact readback.
    let ingestSummary;
    if (D1_PRIVATE || READ_ONLY_PROBE) {
      const names = await readdir(spoolDir);
      const payloads = [];
      for (const name of names) {
        if (!/^[a-f0-9]{64}\.json$/u.test(name)) throw Error("RSS_SPOOL_NAME_INVALID");
        payloads.push(JSON.parse(await readFile(path.join(spoolDir,name),"utf8")));
      }
      const {candidates,diagnostics} = rssSpoolPrivateCandidates(payloads);
      if (READ_ONLY_PROBE) {
        // PR live probes fetch real first-party sources but never authorize a
        // D1/Postgres/B2 write, source-rights grant, score or payment.
        ingestSummary = {
          ok: true,
          attempted: diagnostics.seen,
          accepted: diagnostics.accepted,
          execution_mode: "read_only_ephemeral_probe",
          source_diagnostics: diagnostics,
          private_d1_receipt: null,
          persisted: false,
          paid_eligible: false,
          commercial_rights_verified: false,
          no_database_write: true,
        };
      } else {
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
    if (D1_PRIVATE || READ_ONLY_PROBE) {
      corroborationSummary = {
        ok:true,skipped:true,reason: READ_ONLY_PROBE
          ? "read_only_first_party_source_probe_no_durable_storage"
          : "private_d1_unscored_original_metadata_only",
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
      transport: READ_ONLY_PROBE
        ? "read_only_source_probe"
        : D1_PRIVATE ? "private_canonical_d1" : "canonical_direct_postgres",
      edge_function_dependency: false,
      source_summary: sourceSummary,
      spool: {
        payloads: local.spooledCount(),
        durable_authority: READ_ONLY_PROBE
          ? "ephemeral_local_spool"
          : D1_PRIVATE ? "phase2h_private_raw_news" : "canonical_live_flash_tables",
        prepromotion: false,
        persisted: !READ_ONLY_PROBE,
      },
      ingestion: {
        attempted: Number(ingestSummary.attempted ?? 0),
        accepted: Number(ingestSummary.accepted ?? 0),
        execution_mode: ingestSummary.execution_mode,
        ...(D1_PRIVATE ? {private_d1_receipt:ingestSummary.private_d1_receipt,
          source_diagnostics:ingestSummary.source_diagnostics} : {}),
        ...(READ_ONLY_PROBE ? {
          source_diagnostics: ingestSummary.source_diagnostics,
          database_write_performed: false,
          paid_eligible: false,
          commercial_rights_verified: false,
        } : {}),
      },
      ...(READ_ONLY_PROBE ? {
        persistence: {
          database_writes: 0,
          d1_exact_readback_performed: false,
          private_records_persisted: 0,
          source_body_stored: false,
        },
      } : {}),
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
