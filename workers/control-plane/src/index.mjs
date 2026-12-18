import {serveReviewedSignedRiskIndices} from "./reviewed-risk-indices-delivery.mjs";
import {readHot50ActivationCensus,readP0bParityManifest} from "./hot50-production-activation-census.mjs";
import {handleCustomerRuntime} from './customer-runtime.mjs';
import {handleAskPublicModelCache,purgeExpiredAskPublicModelCache} from "./ask-public-model-cache.mjs";
import {handleCustomerPayPalRefundRuntime} from './customer-paypal-refund.mjs';
import {relayTelegramFlashWebhook} from './telegram-flash-relay.mjs';
import {syncCorridorSevenDay,pruneCorridorSevenDay,corridorSevenDayStatus} from './corridor-seven-day-cache.mjs';
import {corridorWatchTick,corridorWatchRead} from './corridor-pipeline-health.mjs';
import {readNewsProductFactory} from './news-product-factory.mjs';
import {serveSelfCertifiedNewsSeverityGri,serveSnapshotNewsSeverityGri} from "./geomacro-news-severity-gri.mjs";
import {readPublicMacro,loadMacroState,storeMacroState,runMacroReleaseTick,MACRO_FASTLANE_BODY_MAX_BYTES} from "./macro-fastlane.mjs";
import {publicSignedNews} from './public-signed-news.mjs';
import {authorizePrivateNewsProof} from './private-news-proof-auth.mjs';
import {handlePrivateOsint15m} from './private-osint-15m.mjs';
import {readPrivateTelegramResearchJson} from './telegram-research-json.mjs';
import {readPrivateTelegramFreeLiveJson} from './telegram-free-live-research.mjs';
import {publicReusableSourceNews,publishReusableSourceNews} from './reusable-source-news.mjs';
import {putPrivateCorridorNativeNews,readPrivateCorridorNativeNews,purgeExpiredCorridorNativeNews} from './corridor-native-news.mjs';
import {putOfficialCorridorReference,readOfficialCorridorReference,purgeExpiredOfficialCorridorReferences} from './corridor-official-reference.mjs';
import {putPrivateCorridorResearch,getPrivateCorridorResearch,purgeExpiredPrivateCorridorResearch} from './corridor-private-research.mjs';
import {putPrivateRiskGateSourcePack,readPrivateRiskGateSourcePack,purgePrivateRiskGateSourcePack,materializeCanonicalRiskGateSourcePack} from "./corridor-risk-gate-source-pack.mjs";
import {tickPrivateStrategicRiskGate,readPrivateRiskGateJit,purgePrivateStrategicRiskGate} from "./corridor-risk-gate-jit.mjs";
import {putPrivateRiskGateGdelt,readPrivateRiskGateGdelt,readPrivateRiskGateGdeltContinuity,readPrivateRiskGateGdeltBatchReceipt,purgePrivateRiskGateGdelt} from "./risk-gate-gdelt-event-index.mjs";
import {putPrivateCryptoNewsResearch,readPrivateCryptoNewsResearch,purgePrivateCryptoNewsResearch} from "./corridor-crypto-individual-research.mjs";
import {writeOwnerTelegramExportJson,privateOwnerTelegramExportJson} from './telegram-export-derived-json.mjs';
import {MACHINE_INTELLIGENCE_PROOF_SCHEMA,isIntelligenceProofSchema,isIntelligenceSourceContract} from "../../../lib/intelligence-publication-authority.mjs";
import {consumeCentralSecurityBudget} from './central-security-budget.mjs';
import { reserveB2AccountQuota, readB2AccountQuota } from "./b2-account-quota.mjs";
import { readDerivedStories, readDerivedStoriesBundle, publishDerivedStories, renderDerivedStoriesHtml, DERIVED_NEWS_TOPIC_POLICY_REVISION } from "./website-derived-intelligence.mjs";
import {refreshMaterializedNewsPages} from "./materialized-public-news-pages.mjs";
import {refreshHot50MaterializedNews} from "./hot50-materialized-news.mjs";
import {publicSharedDerivedNewsFeed} from "./shared-derived-news-feed.mjs";
import {projectPublicMachineDomainResponse} from "./public-machine-domain-reuse.mjs";
import {readNewsIntakePolicy,storeNewsIntakePolicy,admitProgressiveRiskFacts,projectUnverifiedProgressiveObservations} from "./news-intake-policy.mjs";
import {predgeResearchDerivedNewsFeed} from "./predge-research-derived-news.mjs";
import {predgePaidRiskGateD1,predgeRiskGateD1,predgeRiskGateD1Readiness,verifyPredgePaidVerdictD1} from "./predge-risk-gate-d1.mjs";
import {recordPredgeDeliveryObservation,reconcilePredgeDaily} from "./predge-daily-delivery-ledger.mjs";
import {controlledRiskGateEvaluate} from "./risk-gate-controlled-bypass.mjs";
import {DAILY_RG_CORRIDORS,runDailyRiskGates,syncDailyRiskToSupabase,cleanupDailyRiskSupabase,getDailyRiskGate} from "./daily-risk-gate-generator.mjs";
import {readGroAutoSigningHealth} from "./gro-auto-signing-health.mjs";
import {enqueueRiskStreamEvents,consumeRiskStreamQueue,riskStreamRuntimeStatus,
 readRiskStreamEventReadback} from "./risk-stream-pipeline.mjs";
import {attestRiskStreamOriginal} from "./risk-stream-attester-bridge.mjs";
import {dispatchRiskStreamOutbox,consumeRiskStreamDelivery} from "./risk-stream-delivery.mjs";
import {dispatchLicensedCommercialOutbox} from "./risk-stream-commercial-outbox.mjs";
import {runCommercialIssuerTick} from "./risk-stream-commercial-issuer.mjs";
import {acceptScopedUntrustedRiskStreamLeads} from "./risk-stream-index-listener.mjs";
import {runHot50AutonomousStreamTick} from "./risk-stream-autonomous-hot50.mjs";
import {resignExpiredRiskStreamGro} from "./risk-stream-gro-resigner.mjs";
import {readDailyNewsGros} from "./risk-stream-news-gro.mjs";
import {readUnsignedDailyNewsGros} from "./risk-stream-unsigned-gro.mjs";
import {runCommercialRiskHistoryAppendTick} from "./risk-stream-seven-day-chain.mjs";
import {scheduledUnifiedRisk,unifiedRiskGateEvaluate,generateUnifiedSnapshot,syncUnifiedRiskSupabase,cleanupUnifiedRiskSupabase,runUnifiedRiskAssessmentTick,verifyUnifiedRiskDailyRemoteCensus,runUnifiedRiskSevenDayRollup} from "./unified-risk-gate.mjs";
import {predgePilotCheckV2,publishPredgePilotCheckV2} from "./predge-pilot-check-v2.mjs";
import {getAutomatedFinds,putAutomatedFinds} from "./automated-finds.ts";
import {getAutomatedInputs,putAutomatedInputs} from './automated-intelligence-inputs.ts';
import {getInternalNewsScores,putInternalNewsScores} from './internal-signed-news-scores.ts';
import {handleLowSourceReviews} from './low-source-reviews.ts';
import {handlePrivateSourceHandoffs} from './private-source-handoffs.ts';
import {phase2hPrivateRawPut,phase2hPrivateRawGet,phase2hPrivateRawMarkArchived,phase2hPrivateRawArchiveExportV2,phase2hPrivateRawObjectReferenceGet,phase2hPrivateRawObjectReferencesBatchGet} from "./phase2h-private-raw-news.mjs";
import {backfillRiskCountryIndex} from "./phase2h-risk-country-index.mjs";
import {groEvidenceTick,groEvidenceBackfill,groEvidenceStatus,pruneExpiredGroEvidence} from "./gro-evidence-enrichment.mjs";
import {riskGapEnrichmentTick} from "./risk-gap-enrichment.mjs";
import {commercialRiskGateEvaluate} from "./commercial-risk-gate.mjs";
import {storeRiskGateD1} from "./store-risk-gate.mjs";
import {storeRiskGateUsdcD1} from "./store-risk-gate-usdc.mjs";
import {storeUsdcPackActivate} from "./store-usdc-pack-activate.mjs";
import {baseUsdcAttributionHandler} from "./base-usdc-attribution.mjs";
import {storeDodoWebhook} from "./store-dodo-webhook.mjs";
import {readIncrementalWebsiteCategoryFeed} from "./website-incremental-feed.mjs";
import {putUnifiedEvents,readUnifiedEvents,exportUnifiedEvents,reserveUnifiedEventArchiveSlot,verifyUnifiedB2Archive,ackUnifiedEventsArchive,pruneUnifiedEvents} from "./unified-event-stream.mjs";
import {pingUnifiedIngestorHealth} from "./unified-ingestor-keepalive.mjs";
import {handleDerivedRiskGateDiscovery} from "./derived-risk-gate-discovery-bridge.mjs";
import {consumeDerivedDiscoveryQueue} from "./derived-discovery-queue.mjs";
import {getSourceRuntimeContext,getSourceRuntimeStatus} from "./source-runtime-status.mjs";
import {pollP0aSources,handleP0aAdmin} from './p0a-source-registry.mjs';
import {dispatchP1DueSources,consumeP1SourcePollBatch,p1SourceCoverageHealth,p1UpsertSourceCellMap}
 from './p1-source-fanout.mjs';
import {getP0bIngestionStatus} from './p0b-ingestion-status.mjs';
import {verifyLatestP0bCommitted} from './p0b-production-verifier.mjs';
import {handleQueueBatch} from '../../../src/workers/ingest-consumer.ts';
import {drainBacklog,drainP0bArchiveOutbox,drainR2Fallback} from '../../../src/workers/backlog-drain-cron.ts';
import {getPrivateLegacySourceDirectory,getPrivateLegacySourceDirectoryCoverage} from "./private-source-directory.mjs";
import {threeDomainEvidenceContinuity} from "./three-domain-evidence-continuity.mjs";
import {deliverThreeDomainStructuredWithCacheRecovery} from "./three-domain-structured-delivery.mjs";
import {readPublicFreeD1Cached,eligiblePublicFreeD1CacheRequest,
  eligiblePublicFreeD1MaterializedNewsPageRequest} from "./public-free-d1-cache.mjs";
import {withPublicEtag} from "./public-http-etag.mjs";
import {readPublicNewsR2Snapshot,publishPublicNewsR2Snapshot,PUBLIC_NEWS_R2_MAX_BYTES}
  from "./public-news-r2-offload.mjs";
import { makeGriHistoricalContinuityMetadata } from "./global-risk-historical-status.mjs";
import { makeRiskIndicesHistoricalMetadata } from "./risk-indices-historical-status.mjs";
import { projectPublic30mPulse } from "./source-pulse-public.mjs";
import {
  privateVerifiedGriHistoryProjection,
  VERIFIED_GRI_B2_PROOF_SCHEMA,
  WEBSITE_GRI_HISTORY_LIMIT,
  WEBSITE_GRI_HISTORY_PRUNE_SQL,
  WEBSITE_GRI_HISTORY_RETENTION_MS,
  WEBSITE_GRI_DELAY_MS,
} from "./website-gri-history.mjs";
const MAX_BODY_BYTES = 64 * 1024;
const MAX_HOT_SNAPSHOT_BODY_BYTES = 1024 * 1024;
const MAX_HOT_SNAPSHOT_BYTES = 768 * 1024;
const HASH_RE = /^[0-9a-f]{64}$/;
const SOURCE_KEY_RE = /^[a-z0-9][a-z0-9_.:-]{1,127}$/;
const COUNTRY_RE = /^[A-Z]{3}$/;
const DOMAIN_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const OBJECT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{2,191}$/;
const STATUS_RE = /^[A-Z0-9][A-Z0-9_-]{1,63}$/;
const PUBLIC_INTELLIGENCE_OVERLAY_KEY = "public_intelligence_live_observed_v1";
const PUBLIC_INTELLIGENCE_OVERLAY_SCHEMA = "geomacro.public-intelligence-live-observed.v1";
const PUBLIC_INTELLIGENCE_OVERLAY_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const PUBLIC_INTELLIGENCE_VERIFIED_BASELINE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const PUBLIC_INTELLIGENCE_OVERLAY_MAX_ROWS = 24;
const GLOBAL_RISK_CURRENT_PROOF_SCHEMA = "geomacro.public-global-risk-current-proof.v1";
const GLOBAL_RISK_CURRENT_PROOF_MODE = "independent-gri-proof-over-b2-baseline";
const GLOBAL_RISK_B2_BASELINE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const HOT_SNAPSHOT_PRODUCTS = Object.freeze({
  intelligence: {
    schema: "geomacro.public-intelligence-live.v1",
    proofSchema: "geomacro.public-intelligence-live-proof.v1",
    b2Key: "geomacro-evidence/v1/live/public-intelligence/latest.json.gz",
    maxAgeMs: 12 * 60 * 60 * 1000,
  },
  "global-risk": {
    schema: "geomacro.public-global-risk-live.v1",
    proofSchema: "geomacro.public-global-risk-live-proof.v1",
    b2Key: "geomacro-evidence/v1/live/global-risk/latest.json.gz",
    maxAgeMs: 180 * 60 * 1000,
  },
  "risk-indices": {
    schema: "geomacro.public-risk-indices-live.v1",
    proofSchema: "geomacro.public-risk-indices-live-proof.v1",
    b2Key: "geomacro-evidence/v1/live/risk-indices-independent/latest.json.gz",
    maxAgeMs: 180 * 60 * 1000,
  },
});

function json(payload, status = 200) {
  return Response.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}

const RISK_STREAM_PUBLIC_CATEGORY=Object.freeze({
  GEOPOLITICS:"geopolitics",MACRO_FX:"macro",CRITICAL_MINERALS:"rare_earth",
});
const RISK_STREAM_PUBLIC_TOPIC=Object.freeze({
  GEOPOLITICS:"foreign policy",
  MACRO_FX:"monetary policy",
  CRITICAL_MINERALS:"rare-earth supply",
});
const RISK_STREAM_PUBLIC_PUBLISHER_TEXT=/\b(?:Reuters|Associated Press|AP News|Bloomberg|Financial Times|The Guardian|BBC News|Al Jazeera|CNBC|CNN|The New York Times|New York Times|Wall Street Journal|Nikkei|The Hindu|France-Presse|AFP|publisher|according to|reported by|published by|source(?:d)? by|risk_score_0_100|value_0_100|agent_decision|source_originals|signature_b64)\b|\b(?:risk )?score\s*[:=]\s*\d+\b|(?:https?:\/\/|www\.|[a-z0-9_-]{4,}\.(?:com|org|gov|net)\b)/iu;
function sourceRedactedRiskStreamText(value,max){
  if(typeof value!=="string")return null;
  const text=value.replace(/\s+/gu," ").trim();
  if(text.length<25||text.length>max||/[<>]/u.test(text)||
     RISK_STREAM_PUBLIC_PUBLISHER_TEXT.test(text))return null;
  return text;
}
function projectRiskStreamPublicTeaser(row,now){
  if(!row||!/^[a-f0-9]{64}$/u.test(row.gro_id??"")||
     !/^[A-Z]{3}$/u.test(row.country_iso3??""))return null;
  const category=Object.hasOwn(RISK_STREAM_PUBLIC_CATEGORY,row.category)?
    RISK_STREAM_PUBLIC_CATEGORY[row.category]:null;
  if(!category)return null;
  const id=`${category}-${String(row.gro_id).toLowerCase().replace(/[^0-9a-f]/g,"").slice(0,8)}`;
  if(!/^(?:geopolitics|macro|rare_earth)-[0-9a-f]{8}$/u.test(id))return null;
  const published=Date.parse(row.created_at??"");
  if(!Number.isFinite(published)||published>now||published<now-24*60*60_000)return null;
  let payload;
  try{payload=JSON.parse(row.payload_json)}catch{return null}
  if(payload?.schema!=="geomacro.event-stream-gro.v1"||
     payload?.subject?.type!=="COUNTRY"||payload.subject.id!==row.country_iso3||
     payload.category!==row.category)return null;
  const what=sourceRedactedRiskStreamText(payload.what_happened,650)??
    `Official update recorded for ${row.country_iso3}.`;
  const brief=payload?.eligible_derived_score?.analyst_brief;
  const mechanism=sourceRedactedRiskStreamText(brief?.risk_mechanism,360);
  const downstream=sourceRedactedRiskStreamText(brief?.downstream_effects,360);
  const whyText=mechanism&&downstream?
    "Risk mechanism: "+mechanism+" Downstream effects: "+downstream:
    `This official update may affect public policy and market conditions in ${row.country_iso3}.`;
  const why=whyText.length>700?whyText.slice(0,697).trimEnd()+"...":whyText;
  if(what.length<25||why.length<25||/[<>]/u.test(what+why)||
     /(?:https?:\/\/|www\.)/iu.test(what+why)||
     RISK_STREAM_PUBLIC_PUBLISHER_TEXT.test(what+why))return null;
  return {
    id,category,title:("Geomacro finds an official event signal for "+row.country_iso3).slice(0,240),
    what_changed:what,why_it_matters:why,topic:RISK_STREAM_PUBLIC_TOPIC[row.category],
    geography:row.country_iso3,
    development_type:"official update",published_at:new Date(published).toISOString(),
    date_precision:"exact",observed_release_count:1,sources_credited:[],
    status:"official_release_observed_unscored",same_event_corrob_verified:false,severity:null,
  };
}
async function readRiskStreamPublicTeasers(env,now=Date.now()){
  if(!env?.DB?.prepare)return json({ok:false,error:"RISK_STREAM_PUBLIC_TEASERS_UNAVAILABLE",signals:[]},503);
  try{
    const {results=[]}=await env.DB.prepare(
      "SELECT gro_id,country_iso3,category,payload_json,created_at "+
      "FROM risk_stream_signed_gro WHERE created_at>=? AND created_at<=? "+
      "ORDER BY created_at DESC,gro_id LIMIT 120")
      .bind(new Date(now-24*60*60_000).toISOString(),new Date(now).toISOString()).all();
    if(!Array.isArray(results)||results.length>120)
      throw Error("RISK_STREAM_PUBLIC_TEASER_READ_LIMIT");
    const byId=new Map();
    for(const row of results){
      const signal=projectRiskStreamPublicTeaser(row,now);
      if(signal&&!byId.has(signal.id))byId.set(signal.id,signal);
    }
    const signals=[...byId.values()];
    return Response.json({ok:true,schema:"geomacro.risk-stream-public-teasers.v1",
      checked_at:new Date(now).toISOString(),retention_hours:24,limit:120,
      score_free:true,source_redacted:true,signals},{headers:{
        "Cache-Control":"public, max-age=30, stale-while-revalidate=60",
        "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
        "Access-Control-Allow-Origin":"*",
      }});
  }catch{
    return json({ok:false,error:"RISK_STREAM_PUBLIC_TEASERS_UNAVAILABLE",signals:[]},503);
  }
}

function nowIso() {
  return new Date().toISOString();
}

function secureEqual(left, right) {
  const a = new TextEncoder().encode(String(left ?? ""));
  const b = new TextEncoder().encode(String(right ?? ""));
  if (a.length !== b.length || a.length < 32) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

function bearer(request) {
  const value = String(request.headers.get("authorization") ?? "");
  return value.startsWith("Bearer ") ? value.slice(7).trim() : "";
}

function authorized(request, env) {
  const expected = String(env.CONTROL_PLANE_TOKEN ?? "").trim();
  if (!expected || expected.length < 32) return { ok: false, status: 503, error: "CONTROL_PLANE_AUTH_UNCONFIGURED" };
  const supplied = bearer(request);
  if (!secureEqual(supplied, expected)) return { ok: false, status: 401, error: "UNAUTHORIZED" };
  return { ok: true };
}

async function observedPredgeResponse(request,env,apiVersion,handler){
  try{
    const response=await handler(request,env);
    await recordPredgeDeliveryObservation({request,response,env,apiVersion});
    return response;
  }catch(error){
    await recordPredgeDeliveryObservation({request,
      response:Response.json({ok:false,error:"PREDGE_HANDLER_FAILED"},{status:500}),env,apiVersion});
    throw error;
  }
}

async function predgeDailyLedgerSummary(env,url){
  const keys=[...url.searchParams.keys()];
  if(keys.some(k=>k!=="day_utc")||url.searchParams.getAll("day_utc").length>1)
    return json({ok:false,error:"PREDGE_DAILY_LEDGER_QUERY_INVALID"},400);
  const day=url.searchParams.get("day_utc")??new Date().toISOString().slice(0,10);
  const start=`${day}T00:00:00`,parsed=Date.parse(`${day}T00:00:00.000Z`);
  if(!/^\\d{4}-\\d{2}-\\d{2}$/u.test(day)||!Number.isFinite(parsed)||new Date(parsed).toISOString().slice(0,10)!==day)
    return json({ok:false,error:"PREDGE_DAILY_LEDGER_DAY_INVALID"},400);
  if(!env?.DB?.prepare)return json({ok:false,error:"PREDGE_DAILY_LEDGER_UNAVAILABLE"},503);
  const next=new Date(parsed+86400000).toISOString().slice(0,19);
  try{
    const created=await env.DB.prepare(`SELECT gro_id,country_iso3,category,created_at,payload_json,
      COALESCE(json_extract(payload_json,'$.eligible_derived_score.agent_decision.tier'),
      json_extract(payload_json,'$.agent_decision.tier'),json_extract(payload_json,'$.tier')) AS tier
      FROM risk_stream_signed_gro WHERE created_at>=? AND created_at<?`).bind(start,next).all();
    const deliveries=await env.DB.prepare(`SELECT gro_id,receipt_sha256,day_utc,country_iso3,category,tier,delivery_status
      FROM risk_stream_predge_daily_delivery_ledger WHERE day_utc=?`).bind(day).all();
    const summary=reconcilePredgeDaily({day,createdRows:created?.results??[],deliveryRows:deliveries?.results??[]});
    return Response.json({ok:true,...summary},{headers:{"Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
  }catch{return json({ok:false,error:"PREDGE_DAILY_LEDGER_UNAVAILABLE"},503);}
}

async function readJson(request, maxBytes = MAX_BODY_BYTES) {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error("BODY_TOO_LARGE");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > maxBytes) throw new Error("BODY_TOO_LARGE");
  const parsed = JSON.parse(raw || "{}");
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("INVALID_BODY");
  return parsed;
}

function boundedText(value, max, required = true) {
  const normalized = String(value ?? "").trim();
  if (!normalized) {
    if (required) throw new Error("MISSING_VALUE");
    return null;
  }
  if (normalized.length > max) throw new Error("VALUE_TOO_LONG");
  return normalized;
}

function status(value) {
  const normalized = boundedText(value, 64);
  if (!STATUS_RE.test(normalized)) throw new Error("INVALID_STATUS");
  return normalized;
}

function iso(value, required = false) {
  if (value == null || String(value).trim() === "") {
    if (required) throw new Error("MISSING_TIMESTAMP");
    return null;
  }
  const normalized = String(value).trim();
  const millis = Date.parse(normalized);
  if (!Number.isFinite(millis)) throw new Error("INVALID_TIMESTAMP");
  return new Date(millis).toISOString();
}

function smallJson(value, max = 16 * 1024) {
  const encoded = JSON.stringify(value ?? {});
  if (new TextEncoder().encode(encoded).byteLength > max) throw new Error("METADATA_TOO_LARGE");
  return encoded;
}

function rejectDurablePayloadFields(body) {
  const forbidden = ["payload", "raw", "raw_payload", "evidence", "evidence_payload", "record", "signed_risk_object"];
  for (const key of forbidden) {
    if (Object.prototype.hasOwnProperty.call(body, key)) throw new Error("DURABLE_PAYLOAD_BELONGS_IN_B2");
  }
}

function publicJson(payload, status = 200) {
  return Response.json(payload, {
    status,
    headers: {
      "Cache-Control": status === 200 ? "public, max-age=60" : "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

function validatePublicIntelligenceOverlay(value, now = Date.now()) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (
    value.schema !== PUBLIC_INTELLIGENCE_OVERLAY_SCHEMA ||
    value.source_id !== "gdelt_v2_events" ||
    value.synthetic_score !== false ||
    value.raw_source_headlines_exposed !== false ||
    value.provider_identity_exposed !== false ||
    value.verified_b2_key !== "geomacro-evidence/v1/live/public-intelligence/latest.json.gz" ||
    !/^[0-9a-f]{64}$/u.test(String(value.verified_b2_sha256 ?? "")) ||
    value.full_b2_readback_verified !== true ||
    value.exact_gzip_restore_verified !== true
  ) return null;

  const generatedAt = Date.parse(String(value.generated_at ?? ""));
  const verifiedB2GeneratedAt = Date.parse(
    String(value.verified_b2_generated_at ?? value.generated_at ?? ""),
  );
  const sourceBatchAt = Date.parse(String(value.current_source_batch_at ?? ""));
  if (
    !Number.isFinite(generatedAt) ||
    !Number.isFinite(verifiedB2GeneratedAt) ||
    !Number.isFinite(sourceBatchAt) ||
    generatedAt > now + 5 * 60_000 ||
    verifiedB2GeneratedAt > now + 5 * 60_000 ||
    sourceBatchAt > now + 5 * 60_000 ||
    now - generatedAt > PUBLIC_INTELLIGENCE_OVERLAY_MAX_AGE_MS ||
    now - verifiedB2GeneratedAt > PUBLIC_INTELLIGENCE_VERIFIED_BASELINE_MAX_AGE_MS ||
    now - sourceBatchAt > PUBLIC_INTELLIGENCE_OVERLAY_MAX_AGE_MS
  ) return null;

  if (
    !Array.isArray(value.rows) ||
    value.rows.length < 1 ||
    value.rows.length > PUBLIC_INTELLIGENCE_OVERLAY_MAX_ROWS
  ) return null;

  const allowedKeys = new Set([
    "id", "source_title", "summary", "category", "severity", "delta",
    "created_at", "published_at", "public_status",
  ]);
  const rows = [];
  const seen = new Set();
  for (const raw of value.rows) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (Object.keys(raw).some((key) => !allowedKeys.has(key))) return null;
    const id = String(raw.id ?? "").trim();
    const title = String(raw.source_title ?? "").replace(/\s+/g, " ").trim();
    const createdAt = String(raw.created_at ?? "").trim();
    const publishedAt = raw.published_at == null ? null : String(raw.published_at).trim();
    const timestamp = Date.parse(publishedAt || createdAt);
    if (
      !id ||
      id.length > 192 ||
      title.length < 24 ||
      title.length > 280 ||
      !title.startsWith("Geomacro observes ") ||
      raw.category !== "geopolitics" ||
      raw.public_status !== "live_observed" ||
      raw.severity !== null ||
      raw.delta !== null ||
      !Number.isFinite(timestamp) ||
      timestamp > now + 5 * 60_000 ||
      now - timestamp > PUBLIC_INTELLIGENCE_OVERLAY_MAX_AGE_MS
    ) return null;
    const key = `${id}|${title.toLowerCase()}`;
    if (seen.has(key)) return null;
    seen.add(key);
    rows.push({
      id,
      source_title: title,
      summary: raw.summary == null ? null : String(raw.summary).replace(/\s+/g, " ").trim().slice(0, 500),
      category: "geopolitics",
      severity: null,
      delta: null,
      created_at: createdAt,
      published_at: publishedAt,
      public_status: "live_observed",
    });
  }

  return {
    schema: PUBLIC_INTELLIGENCE_OVERLAY_SCHEMA,
    generated_at: new Date(generatedAt).toISOString(),
    source_id: "gdelt_v2_events",
    current_source_transport: boundedText(value.current_source_transport, 80),
    current_source_batch_at: new Date(sourceBatchAt).toISOString(),
    current_evidence_contract: boundedText(value.current_evidence_contract, 160),
    synthetic_score: false,
    raw_source_headlines_exposed: false,
    provider_identity_exposed: false,
    verified_b2_key: "geomacro-evidence/v1/live/public-intelligence/latest.json.gz",
    verified_b2_sha256: String(value.verified_b2_sha256),
    verified_b2_generated_at: new Date(verifiedB2GeneratedAt).toISOString(),
    full_b2_readback_verified: true,
    exact_gzip_restore_verified: true,
    rows,
  };
}

async function getPublicIntelligenceOverlay(env) {
  try {
    const row = await env.DB.prepare(
      "SELECT value_json FROM control_state WHERE key = ? LIMIT 1",
    ).bind(PUBLIC_INTELLIGENCE_OVERLAY_KEY).first();
    if (!row?.value_json) {
      return publicJson({ ok: false, error: "INTELLIGENCE_OVERLAY_UNAVAILABLE" }, 503);
    }
    let parsed;
    try {
      parsed = JSON.parse(String(row.value_json));
    } catch {
      return publicJson({ ok: false, error: "INTELLIGENCE_OVERLAY_INVALID" }, 503);
    }
    const overlay = validatePublicIntelligenceOverlay(parsed);
    if (!overlay) return publicJson({ ok: false, error: "INTELLIGENCE_OVERLAY_STALE_OR_INVALID" }, 503);
    return publicJson({ ok: true, ...overlay });
  } catch {
    return publicJson({ ok: false, error: "D1_UNAVAILABLE" }, 503);
  }
}


function validGlobalRiskCurrentProof(value, proof) {
  const data = value?.data;
  const domains = data?.domainIndices;
  const hashPairs = [
    ["proofHash", "proof_hash"],
    ["evidenceHash", "evidence_hash"],
    ["calculationHash", "calculation_hash"],
    ["dispositionHash", "disposition_hash"],
    ["inputHash", "input_hash"],
    ["methodologyHash", "methodology_hash"],
    ["changeHash", "change_hash"],
  ];
  if (
    value?.verification_mode !== GLOBAL_RISK_CURRENT_PROOF_MODE ||
    value?.current_b2_snapshot_promoted !== false ||
    !HASH_RE.test(String(value?.baseline_b2_sha256 ?? "")) ||
    !HASH_RE.test(String(value?.baseline_payload_sha256 ?? "")) ||
    !/^\d{1,20}$/.test(String(value?.baseline_source_run_id ?? "")) ||
    proof?.schema !== GLOBAL_RISK_CURRENT_PROOF_SCHEMA ||
    proof?.verification_mode !== GLOBAL_RISK_CURRENT_PROOF_MODE ||
    proof?.independent_gri_proof_verified !== true ||
    proof?.baseline_b2_readback_verified !== true ||
    proof?.baseline_exact_gzip_restore_verified !== true ||
    proof?.current_b2_readback_verified !== false ||
    proof?.current_b2_snapshot_promoted !== false ||
    proof?.baseline_b2_sha256 !== value?.baseline_b2_sha256 ||
    proof?.baseline_payload_sha256 !== value?.baseline_payload_sha256 ||
    String(proof?.baseline_source_run_id ?? "") !== String(value?.baseline_source_run_id ?? "") ||
    data?.verificationStatus !== "verified" ||
    data?.methodologyVersion !== "gri-v1.2.0" ||
    data?.auditPersisted !== true ||
    proof?.snapshot_id !== data?.snapshotId ||
    Date.parse(String(proof?.snapshot_as_of ?? "")) !== Date.parse(String(data?.snapshotAsOf ?? "")) ||
    !domains || typeof domains !== "object" || Array.isArray(domains)
  ) return false;

  for (const [dataKey, proofKey] of hashPairs) {
    if (!HASH_RE.test(String(data?.[dataKey] ?? "")) || proof?.[proofKey] !== data?.[dataKey]) return false;
  }
  if (
    Number(proof?.candidate_event_count) !== Number(data?.candidateEventCount) ||
    Number(proof?.reconciliation_residual) !== Number(data?.reconciliationResidual) ||
    Number(proof?.change_residual) !== Number(data?.changeResidual)
  ) return false;

  return ["geopolitics", "macro", "rare_earth"].every((key) => {
    const domain = domains[key];
    return domain && typeof domain === "object" &&
      Array.isArray(domain?.series?.["7D"]?.buckets) &&
      domain.series["7D"].buckets.length >= 2 &&
      Array.isArray(domain?.series?.["30D"]?.buckets) &&
      domain.series["30D"].buckets.length >= domain.series["7D"].buckets.length;
  });
}

async function readGlobalRiskB2Anchor(env, now = Date.now()) {
  const row = await env.DB.prepare(`
    SELECT product, schema_name, generated_at, source_as_of, expires_at, b2_object_key, b2_sha256,
      payload_sha256, proof_schema, verified_at, source_run_id, payload_json
    FROM public_b2_hot_snapshot WHERE product = ? LIMIT 1
  `).bind("global-risk").first();
  if (!row) return null;

  const payloadJson = String(row.payload_json ?? "");
  const actualPayloadSha256 = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payloadJson));
  const actualHex = Array.from(new Uint8Array(actualPayloadSha256), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (
    row.product !== "global-risk" ||
    row.schema_name !== HOT_SNAPSHOT_PRODUCTS["global-risk"].schema ||
    row.b2_object_key !== HOT_SNAPSHOT_PRODUCTS["global-risk"].b2Key ||
    !HASH_RE.test(String(row.b2_sha256 ?? "")) ||
    !HASH_RE.test(String(row.payload_sha256 ?? "")) ||
    !/^\d{1,20}$/.test(String(row.source_run_id ?? "")) ||
    actualHex !== row.payload_sha256
  ) return null;

  let value;
  try { value = JSON.parse(payloadJson); } catch { return null; }
  if (
    value?.schema !== HOT_SNAPSHOT_PRODUCTS["global-risk"].schema ||
    value?.source_project !== "ldpwajisioljyjtojvfx"
  ) return null;

  if (row.proof_schema === HOT_SNAPSHOT_PRODUCTS["global-risk"].proofSchema) {
    const generatedMs = Date.parse(String(row.generated_at ?? ""));
    // The original snapshot timestamp is checked against the payload. It
    // cannot be replaced with a later archive/check/retry timestamp.
    const sourceMs = Date.parse(String(row.source_as_of ?? ""));
    if (!Number.isFinite(generatedMs) ||
        generatedMs > now + 5 * 60_000 ||
        now - generatedMs > GLOBAL_RISK_B2_BASELINE_MAX_AGE_MS) {
      return null;
    }
    // Preserve the existing authenticated B2 anchor semantics for old
    // publishers, but NEVER show original source_as_of in the new public
    // historical view unless the D1 row and SHA-bound body agree precisely.
    const originalTimeProved = Number.isFinite(sourceMs) &&
      value?.data?.snapshotAsOf === row.source_as_of &&
      sourceMs <= generatedMs + 5 * 60_000;
    return {
      b2_sha256: String(row.b2_sha256),
      payload_sha256: String(row.payload_sha256),
      source_run_id: String(row.source_run_id),
      generated_at: String(row.generated_at),
      snapshot_as_of: originalTimeProved ? String(row.source_as_of) : null,
      anchor_kind: "direct_verified_b2_snapshot",
    };
  }

  if (
    row.proof_schema === GLOBAL_RISK_CURRENT_PROOF_SCHEMA &&
    validGlobalRiskCurrentProof(value, {
      schema: GLOBAL_RISK_CURRENT_PROOF_SCHEMA,
      verification_mode: GLOBAL_RISK_CURRENT_PROOF_MODE,
      independent_gri_proof_verified: true,
      baseline_b2_readback_verified: true,
      baseline_exact_gzip_restore_verified: true,
      current_b2_readback_verified: false,
      current_b2_snapshot_promoted: false,
      baseline_b2_sha256: value?.baseline_b2_sha256,
      baseline_payload_sha256: value?.baseline_payload_sha256,
      baseline_source_run_id: value?.baseline_source_run_id,
      snapshot_id: value?.data?.snapshotId,
      snapshot_as_of: value?.data?.snapshotAsOf,
      proof_hash: value?.data?.proofHash,
      evidence_hash: value?.data?.evidenceHash,
      calculation_hash: value?.data?.calculationHash,
      disposition_hash: value?.data?.dispositionHash,
      input_hash: value?.data?.inputHash,
      methodology_hash: value?.data?.methodologyHash,
      change_hash: value?.data?.changeHash,
      candidate_event_count: value?.data?.candidateEventCount,
      reconciliation_residual: value?.data?.reconciliationResidual,
      change_residual: value?.data?.changeResidual,
    })
  ) {
    const baselineGeneratedMs = Date.parse(String(value?.baseline_generated_at ?? ""));
    if (
      !Number.isFinite(baselineGeneratedMs) ||
      baselineGeneratedMs > now + 5 * 60_000 ||
      now - baselineGeneratedMs > GLOBAL_RISK_B2_BASELINE_MAX_AGE_MS
    ) return null;
    return {
      b2_sha256: String(value.baseline_b2_sha256),
      payload_sha256: String(value.baseline_payload_sha256),
      source_run_id: String(value.baseline_source_run_id),
      generated_at: String(value.baseline_generated_at),
      // This is the original B2 baseline, NOT the recently recomputed GRI
      // snapshot. Its source_as_of is not proved by the overlay metadata.
      snapshot_as_of: null,
      anchor_kind: "prior_b2_baseline_of_independent_gri_proof",
    };
  }
  return null;
}

/** Public read-only provenance. The CURRENT GRI/paid hot route stays 503
 * if original source evidence is stale. This adds ZERO B2 requests/writes. */
async function getHistoricalGlobalRiskContinuity(env) {
  try {
    const now=Date.now();
    const anchor=await readGlobalRiskB2Anchor(env,now);
    if(!anchor) return json({
      ok:false,error:"GLOBAL_RISK_VERIFIED_ARCHIVE_UNAVAILABLE",
      historical_only:true,current_snapshot_available:false,
    },503);
    const metadata=makeGriHistoricalContinuityMetadata(anchor,{now});
    // Metadata-only route is intentionally public. Never return the original
    // D1 JSON, source URL/title, B2 object key, private hashes or raw scores.
    return new Response(JSON.stringify(metadata),{
      status:200,
      headers:{
        "Content-Type":"application/json; charset=utf-8",
        "Cache-Control":"no-store",
        "Access-Control-Allow-Origin":"*",
        "X-Content-Type-Options":"nosniff",
        "Referrer-Policy":"no-referrer",
      },
    });
  } catch {
    return json({ok:false,error:"GLOBAL_RISK_VERIFIED_ARCHIVE_UNAVAILABLE",
      historical_only:true,current_snapshot_available:false},503);
  }
}


/**
 * Risk Indices retain the last independently B2-readback-verified D1 anchor
 * even after the strict 90-minute hot snapshot expires. A D1 row is not a
 * fresh B2 GET and cannot create current scoring or a chargeable receipt.
 */
async function getHistoricalRiskIndicesContinuity(env) {
  const unavailable = () => json({
    ok: false, error: "RISK_INDICES_VERIFIED_ARCHIVE_UNAVAILABLE",
    historical_only: true, current_snapshot_available: false,
  }, 503);
  try {
    const row = await env.DB.prepare(`
      SELECT product, schema_name, generated_at, source_as_of, expires_at, b2_object_key, b2_sha256,
        payload_sha256, proof_schema, verified_at, source_run_id, payload_json
      FROM public_b2_hot_snapshot WHERE product = ? LIMIT 1
    `).bind("risk-indices").first();
    if (!row) return unavailable();
    const config = HOT_SNAPSHOT_PRODUCTS["risk-indices"];
    const payloadJson = String(row.payload_json ?? "");
    if (new TextEncoder().encode(payloadJson).byteLength > MAX_HOT_SNAPSHOT_BYTES ||
        row.product !== "risk-indices" ||
        row.schema_name !== config.schema ||
        row.proof_schema !== config.proofSchema ||
        row.b2_object_key !== config.b2Key ||
        !HASH_RE.test(String(row.b2_sha256 ?? "")) ||
        !HASH_RE.test(String(row.payload_sha256 ?? "")) ||
        !/^\d{1,20}$/u.test(String(row.source_run_id ?? ""))) return unavailable();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payloadJson));
    const actualHash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    if (actualHash !== row.payload_sha256) return unavailable();
    let value;
    try { value = JSON.parse(payloadJson); } catch { return unavailable(); }
    const data = value?.data;
    if (value?.schema !== config.schema ||
        value?.source_project !== "ldpwajisioljyjtojvfx" ||
        value?.generated_at !== row.generated_at ||
        data?.snapshotAsOf !== row.source_as_of ||
        data?.verificationStatus !== "verified" ||
        data?.contractVersion !== "risk-indices-v1.1.0" ||
        data?.parentMethodologyVersion !== "gri-v1.2.0" ||
        !Array.isArray(data?.indices) || data.indices.length !== 3) return unavailable();
    const expected = new Set(["geopolitics", "macro", "critical_minerals"]);
    for (const index of data.indices) {
      if (!expected.delete(index?.key) || index?.status !== "available" ||
          !Array.isArray(index?.series?.["7D"]?.buckets) ||
          index.series["7D"].buckets.length < 2 ||
          !Array.isArray(index?.series?.["30D"]?.buckets) ||
          index.series["30D"].buckets.length < index.series["7D"].buckets.length) return unavailable();
    }
    if (expected.size) return unavailable();
    const metadata = makeRiskIndicesHistoricalMetadata({
      anchor_kind: "direct_verified_b2_snapshot",
      b2_sha256: row.b2_sha256,
      payload_sha256: row.payload_sha256,
      source_run_id: row.source_run_id,
      generated_at: row.generated_at,
      snapshot_as_of: row.source_as_of,
    });
    return new Response(JSON.stringify(metadata), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch {
    return unavailable();
  }
}

async function getGlobalRiskB2Anchor(env) {
  try {
    const anchor = await readGlobalRiskB2Anchor(env);
    if (!anchor) return json({ ok: false, error: "GLOBAL_RISK_B2_ANCHOR_UNAVAILABLE" }, 503);
    return json({
      ok: true,
      schema: "geomacro.global-risk-b2-anchor.v1",
      product: "global-risk",
      b2_object_key: HOT_SNAPSHOT_PRODUCTS["global-risk"].b2Key,
      ...anchor,
      baseline_b2_readback_verified: true,
      baseline_exact_gzip_restore_verified: true,
    });
  } catch {
    return json({ ok: false, error: "D1_UNAVAILABLE" }, 503);
  }
}

// Defense in depth: the authenticated publisher is NOT a license to write
// news bodies, publisher/source links or internal provenance into public D1.
// D1 GET serves payload_json directly; browser-side stripping is too late.
const PUBLIC_DERIVED_ROW_FIELDS=Object.freeze([
  "id","source_title","summary","category","severity",
  "delta","created_at","published_at","public_status",
]);
const PUBLIC_DERIVED_ROW_FIELD_SET=new Set(PUBLIC_DERIVED_ROW_FIELDS);
const PUBLIC_INTELLIGENCE_VALUE_FIELDS=new Set([
  "schema","source_project","generated_at","rows",
]);
const PUBLIC_DERIVED_TEXT_LEAK=/(?:https?:\/\/|www\.|<[^>]*>|\[(?:source|provider|publisher)\])/iu;
const PUBLIC_DERIVED_EDITORIAL=/\b(?:articles?|pieces?)\b/iu;
const PUBLIC_DERIVED_ISO_TIME=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/u;
function pureDerivedText(value,min,max) {
  if(typeof value!=="string"||value.length<min||value.length>max||
     value!==value.replace(/\s+/gu," ").trim()||
     PUBLIC_DERIVED_TEXT_LEAK.test(value)||
     PUBLIC_DERIVED_EDITORIAL.test(value))
    return false;
  return true;
}
function checkedCurrentUtcTime(value,now,maxAgeMs) {
  if(typeof value!=="string"||!PUBLIC_DERIVED_ISO_TIME.test(value))return false;
  const ms=Date.parse(value);
  return Number.isFinite(ms)&&ms<=now+5*60_000&&ms>=0&&
    now-ms<=maxAgeMs;
}
function validDerivedIntelligencePayload(value,now,maximumOriginalAgeMs) {
  if(!value||typeof value!=="object"||Array.isArray(value)||
     Object.keys(value).length!==PUBLIC_INTELLIGENCE_VALUE_FIELDS.size||
     Object.keys(value).some(k=>!PUBLIC_INTELLIGENCE_VALUE_FIELDS.has(k))||
     !Array.isArray(value.rows)||value.rows.length<1||value.rows.length>300)
    return false;
  const seenIds=new Set();
  const scoredCategories=new Set();
  for(const row of value.rows){
    if(!row||typeof row!=="object"||Array.isArray(row)||
       Object.keys(row).length!==PUBLIC_DERIVED_ROW_FIELDS.length||
       Object.keys(row).some(k=>!PUBLIC_DERIVED_ROW_FIELD_SET.has(k))||
       PUBLIC_DERIVED_ROW_FIELDS.some(k=>!Object.hasOwn(row,k))||
       typeof row.id!=="string"||!/^[-_A-Za-z0-9]{1,128}$/u.test(row.id)||
       seenIds.has(row.id)||
       row.public_status!=="verified_b2"||
       !["geopolitics","macro","rare_earth"].includes(row.category)||
       !pureDerivedText(row.source_title,22,280)||
       !row.source_title.startsWith("Geomacro finds ")||
       (row.summary!==null&&!pureDerivedText(row.summary,8,190))||
       !Number.isInteger(row.severity)||row.severity<0||row.severity>100||
       (row.delta!==null&&
         (typeof row.delta!=="number"||!Number.isFinite(row.delta)))||
       !checkedCurrentUtcTime(row.created_at,now,30*24*60*60_000)||
       !checkedCurrentUtcTime(row.published_at,now,maximumOriginalAgeMs))
      return false;
    seenIds.add(row.id);
    scoredCategories.add(row.category);
  }
  // A single-source/missing-domain payload cannot masquerade as the public
  // 3-category Intelligence product, even if it claims a qualified count.
  return ["geopolitics","macro","rare_earth"].every(d=>scoredCategories.has(d));
}

// Two independent reviewed original publishers, NOT GDELT index timestamps.

export function validateHotSnapshot(body, product, now = Date.now()) {
  const config = HOT_SNAPSHOT_PRODUCTS[product];
  if (!config || !body || typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_HOT_SNAPSHOT");
  const value = body.value;
  const proof = body.proof;
  if (!value || typeof value !== "object" || Array.isArray(value) || !proof || typeof proof !== "object") {
    throw new Error("INVALID_HOT_SNAPSHOT");
  }
  const payloadJson = JSON.stringify(value);
  if (new TextEncoder().encode(payloadJson).byteLength > MAX_HOT_SNAPSHOT_BYTES) throw new Error("HOT_SNAPSHOT_TOO_LARGE");
  const generatedAt = iso(value.generated_at, true);
  const generatedMs = Date.parse(generatedAt);
  const sourceAsOf = iso(product === "intelligence" ? proof.current_source_batch_at : proof.snapshot_as_of, true);
  const sourceAsOfMs = Date.parse(sourceAsOf);
  const globalRiskRecovery =
    product === "global-risk" &&
    proof.schema === GLOBAL_RISK_CURRENT_PROOF_SCHEMA &&
    proof.verification_mode === GLOBAL_RISK_CURRENT_PROOF_MODE;
  const directB2 =
    (proof.schema === config.proofSchema || product === "intelligence" && isIntelligenceProofSchema(proof.schema)) &&
    proof.live_key === config.b2Key &&
    HASH_RE.test(String(proof.compressed_sha256 ?? "")) &&
    proof.full_b2_readback_verified === true &&
    proof.exact_gzip_restore_verified === true;

  if (
    value.schema !== config.schema ||
    value.source_project !== "ldpwajisioljyjtojvfx" ||
    proof.live_key !== config.b2Key ||
    proof.generated_at !== generatedAt ||
    (product === "intelligence" && (
      !isIntelligenceSourceContract(proof)
    )) ||
    (product !== "intelligence" && (
      proof.snapshot_id !== value.data?.snapshotId ||
      Date.parse(String(proof.snapshot_as_of ?? "")) !== Date.parse(String(value.data?.snapshotAsOf ?? ""))
    )) ||
    generatedMs > now + 5 * 60_000 ||
    sourceAsOfMs > now + 5 * 60_000 ||
    now - sourceAsOfMs > config.maxAgeMs ||
    (!directB2 && !globalRiskRecovery)
  ) throw new Error("HOT_SNAPSHOT_PROOF_BINDING_INVALID");

  if (globalRiskRecovery && !validGlobalRiskCurrentProof(value, proof)) {
    throw new Error("HOT_SNAPSHOT_GLOBAL_RISK_CURRENT_PROOF_INVALID");
  }

  // Public D1 is directly readable, so this MUST run before payload_json
  // is inserted or exposed. The exact whitelisted derived row contract must
  // hold regardless of who authenticates the producer PUT.
  if(product==="intelligence" &&
     !validDerivedIntelligencePayload(value,now,config.maxAgeMs))
    throw new Error("HOT_SNAPSHOT_PUBLIC_DERIVED_ONLY_REQUIRED");

  // A poll, B2 write, D1 update or deployment cannot advance this product's
  // source clock. Tie the hot TTL to the latest REAL original event/article
  // publication time in the independently reviewed exact customer rows.
  if(product==="intelligence"){
    const latestSignedSourceMs=Math.max(...value.rows.map(row=>
      Date.parse(row.published_at)));
    if(sourceAsOfMs!==latestSignedSourceMs)
      throw new Error("HOT_SNAPSHOT_NATIVE_ORIGINAL_BATCH_CLOCK_MISMATCH");
  }

  // Server-side defense-in-depth. A historical/one-outlet/GDELT observation
  // MUST NOT be promoted to a fresh commercial Intelligence hot snapshot.
  // Authenticated producer must supply the hash of its private multi-source
  // event qualification receipt. Private publisher identities/URLs never
  // enter public D1 payload_json. This metadata binding is not a replacement
  // for independent upstream verification or the signed GRO trust chain.
  if (product === "intelligence") {
    const checkedMs = Date.parse(String(proof.commercial_multi_source_checked_at ?? ""));
    if (!Number.isFinite(checkedMs) || checkedMs > now + 5 * 60_000 ||
        now - checkedMs > 5 * 60_000 ||
        proof.commercial_multi_source_verified !== true ||
        !HASH_RE.test(String(proof.commercial_multi_source_receipt_sha256 ?? "")) ||
        !Array.isArray(value.rows) || value.rows.length < 1 ||
        value.rows.some(item => item?.public_status !== "verified_b2" ||
          !["geopolitics", "macro", "rare_earth"].includes(item?.category) ||
          !Number.isInteger(item?.severity) ||
          item.severity < 0 || item.severity > 100) ||
        proof.commercial_multi_source_qualified_count !== value.rows.length) {
      throw new Error("HOT_SNAPSHOT_INDEPENDENT_MULTI_SOURCE_PROOF_REQUIRED");
    }
  }

  let qualifiedUntil = sourceAsOfMs + config.maxAgeMs;
  if(product === "intelligence" && proof.schema === MACHINE_INTELLIGENCE_PROOF_SCHEMA) {
    const deadline=Date.parse(String(proof.qualified_until ?? ""));
    if(!Number.isFinite(deadline)||deadline<=now||deadline>now+60*60_000)
      throw Error("HOT_SNAPSHOT_MACHINE_QUALIFICATION_EXPIRED");
    qualifiedUntil=Math.min(qualifiedUntil,deadline);
  }
  const sourceRunId = boundedText(body.source_run_id, 32);
  if (!/^\d{1,20}$/.test(sourceRunId)) throw new Error("INVALID_HOT_SNAPSHOT_RUN_ID");
  const payloadSha256 = String(body.payload_sha256 ?? "").trim().toLowerCase();
  if (!HASH_RE.test(payloadSha256)) throw new Error("INVALID_HASH");
  return {
    product,
    schema: config.schema,
    generatedAt,
    sourceAsOf,
    expiresAt: new Date(qualifiedUntil).toISOString(),
    b2Key: config.b2Key,
    b2Sha256: globalRiskRecovery ? String(proof.baseline_b2_sha256) : String(proof.compressed_sha256),
    payloadSha256,
    proofSchema: globalRiskRecovery ? GLOBAL_RISK_CURRENT_PROOF_SCHEMA : proof.schema,
    verificationMode: globalRiskRecovery ? GLOBAL_RISK_CURRENT_PROOF_MODE : "direct-b2-readback",
    baselinePayloadSha256: globalRiskRecovery ? String(proof.baseline_payload_sha256) : payloadSha256,
    baselineSourceRunId: globalRiskRecovery ? String(proof.baseline_source_run_id) : sourceRunId,
    baselineGeneratedAt: globalRiskRecovery ? String(proof.baseline_generated_at) : generatedAt,
    verifiedAt: nowIso(),
    sourceRunId,
    payloadJson,
  };
}

async function putPublicHotSnapshot(env, product, body) {
  const row = validateHotSnapshot(body, product);
  const actualPayloadSha256 = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(row.payloadJson));
  const actualHex = Array.from(new Uint8Array(actualPayloadSha256), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (actualHex !== row.payloadSha256) throw new Error("HOT_SNAPSHOT_PAYLOAD_HASH_MISMATCH");
  if (row.verificationMode === GLOBAL_RISK_CURRENT_PROOF_MODE) {
    const anchor = await readGlobalRiskB2Anchor(env);
    if (
      !anchor ||
      anchor.b2_sha256 !== row.b2Sha256 ||
      anchor.payload_sha256 !== row.baselinePayloadSha256 ||
      anchor.source_run_id !== row.baselineSourceRunId ||
      Date.parse(String(anchor.generated_at ?? "")) !== Date.parse(String(row.baselineGeneratedAt ?? ""))
    ) throw new Error("HOT_SNAPSHOT_GLOBAL_RISK_B2_ANCHOR_MISMATCH");
  }
  const currentStatement=env.DB.prepare(`
    INSERT INTO public_b2_hot_snapshot (
      product, schema_name, generated_at, source_as_of, expires_at, b2_object_key, b2_sha256,
      payload_sha256, proof_schema, verified_at, source_run_id, payload_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(product) DO UPDATE SET
      schema_name = excluded.schema_name,
      generated_at = excluded.generated_at,
      source_as_of = excluded.source_as_of,
      expires_at = excluded.expires_at,
      b2_object_key = excluded.b2_object_key,
      b2_sha256 = excluded.b2_sha256,
      payload_sha256 = excluded.payload_sha256,
      proof_schema = excluded.proof_schema,
      verified_at = excluded.verified_at,
      source_run_id = excluded.source_run_id,
      payload_json = excluded.payload_json,
      updated_at = excluded.updated_at
  `).bind(
    row.product, row.schema, row.generatedAt, row.sourceAsOf, row.expiresAt, row.b2Key, row.b2Sha256,
    row.payloadSha256, row.proofSchema, row.verifiedAt, row.sourceRunId, row.payloadJson, row.verifiedAt,
  );
  // Durable WEBSITE-ONLY historical ring. Only an actually direct B2
  // readback/hash/restore-verified ORIGINAL GRI artifact qualifies; the
  // independent current-over-old-baseline proof never becomes a historical
  // signed/B2 snapshot by relabeling metadata.
  if(row.product==="global-risk" &&
     row.proofSchema===VERIFIED_GRI_B2_PROOF_SCHEMA &&
     row.verificationMode==="direct-b2-readback"){
    const historicalInsert=env.DB.prepare(`
      INSERT OR IGNORE INTO website_verified_gri_snapshot_history
      (source_as_of,payload_sha256,b2_sha256,original_generated_at,
       original_verified_at,proof_schema,payload_json,created_at)
      VALUES (?,?,?,?,?,?,?,?)
    `).bind(row.sourceAsOf,row.payloadSha256,row.b2Sha256,
      row.generatedAt,row.verifiedAt,row.proofSchema,row.payloadJson,nowIso());
    const cutoffIso=new Date(Date.now()-WEBSITE_GRI_HISTORY_RETENTION_MS).toISOString();
    const websiteCutoff=new Date(Date.now()-WEBSITE_GRI_DELAY_MS).toISOString();
    const prune=env.DB.prepare(WEBSITE_GRI_HISTORY_PRUNE_SQL)
      .bind(cutoffIso,WEBSITE_GRI_HISTORY_LIMIT,websiteCutoff);
    // D1 batch is transactional: do not promote current if the history
    // migration is missing or the verified predecessor cannot be retained.
    await env.DB.batch([currentStatement,historicalInsert,prune]);
  }else{
    await currentStatement.run();
  }
  const recovery = row.verificationMode === GLOBAL_RISK_CURRENT_PROOF_MODE;
  return json({
    ok: true,
    product: row.product,
    generated_at: row.generatedAt,
    source_as_of: row.sourceAsOf,
    expires_at: row.expiresAt,
    b2_object_key: row.b2Key,
    b2_sha256: row.b2Sha256,
    payload_sha256: row.payloadSha256,
    proof_schema: row.proofSchema,
    verification_mode: row.verificationMode,
    full_b2_readback_verified: recovery ? false : true,
    exact_gzip_restore_verified: recovery ? false : true,
    baseline_b2_readback_verified: true,
    baseline_exact_gzip_restore_verified: true,
    current_b2_readback_verified: recovery ? false : true,
    current_b2_snapshot_promoted: recovery ? false : true,
  });
}

async function getWebsiteLaggedGriHistory(env,now=Date.now()){
  const cutoff=new Date(now-WEBSITE_GRI_DELAY_MS).toISOString();
  let rows;
  try{
    const out=await env.DB.prepare(`
      SELECT source_as_of,payload_sha256,b2_sha256,
        original_generated_at,original_verified_at,proof_schema,payload_json
      FROM website_verified_gri_snapshot_history
      WHERE source_as_of <= ?
      ORDER BY source_as_of DESC LIMIT ?
    `).bind(cutoff,WEBSITE_GRI_HISTORY_LIMIT).all();
    rows=out?.results;
  }catch{
    return json({ok:false,error:"WEBSITE_GRI_HISTORY_UNAVAILABLE",
      chargeable:false,source_identity_disclosed:false},503);
  }
  for(const row of Array.isArray(rows)?rows:[]){
    // Verify the immutable original D1 historical artifact byte-for-byte
    // before materializing a privacy-only projection.
    const bytes=new TextEncoder().encode(String(row.payload_json??""));
    if(bytes.byteLength<2||bytes.byteLength>MAX_HOT_SNAPSHOT_BYTES)continue;
    const digest=await crypto.subtle.digest("SHA-256",bytes);
    const hex=Array.from(new Uint8Array(digest),
      byte=>byte.toString(16).padStart(2,"0")).join("");
    if(hex!==row.payload_sha256)continue;
    const view=privateVerifiedGriHistoryProjection(row,{now});
    if(view)return json(view);
  }
  // READ-ONLY aging fallback. The original direct-B2 hot row may have been
  // too young at the one-time SQL migration but become release-eligible later,
  // especially when B2 Class B and producer quotas are frozen. Avoid a new
  // B2 GET, a write-on-GET, Supabase or false data-clock backdating. This
  // performs exactly ONE additional bounded D1 SELECT only on ring miss.
  try{
    const previous=await env.DB.prepare(`
      SELECT source_as_of,payload_sha256,b2_sha256,
        generated_at AS original_generated_at,
        verified_at AS original_verified_at,
        proof_schema,payload_json
      FROM public_b2_hot_snapshot
      WHERE product='global-risk'
        AND schema_name='geomacro.public-global-risk-live.v1'
        AND proof_schema='geomacro.public-global-risk-live-proof.v1'
        AND b2_object_key=?
        AND source_as_of<=?
      LIMIT 1
    `).bind(HOT_SNAPSHOT_PRODUCTS["global-risk"].b2Key,cutoff).first();
    if(previous){
      const bytes=new TextEncoder().encode(String(previous.payload_json??""));
      if(bytes.byteLength>=2&&bytes.byteLength<=MAX_HOT_SNAPSHOT_BYTES){
        const hash=await crypto.subtle.digest("SHA-256",bytes);
        const actual=Array.from(new Uint8Array(hash),
          b=>b.toString(16).padStart(2,"0")).join("");
        if(actual===previous.payload_sha256){
          const lagged=privateVerifiedGriHistoryProjection(previous,{now});
          if(lagged)return json(lagged);
        }
      }
    }
  }catch{
    return json({ok:false,error:"WEBSITE_GRI_HISTORY_UNAVAILABLE",
      chargeable:false,source_identity_disclosed:false},503);
  }
  return json({ok:false,error:"WEBSITE_GRI_60MIN_VERIFIED_HISTORY_NOT_FOUND",
    chargeable:false,source_identity_disclosed:false},503);
}

async function getPublicHotSnapshot(env, product, now = Date.now()) {
  const config = HOT_SNAPSHOT_PRODUCTS[product];
  if (!config) return json({ ok: false, error: "HOT_SNAPSHOT_NOT_FOUND" }, 404);
  try {
    const row = await env.DB.prepare(`
      SELECT product, schema_name, generated_at, source_as_of, expires_at, b2_object_key, b2_sha256,
        payload_sha256, proof_schema, verified_at, source_run_id, payload_json
      FROM public_b2_hot_snapshot WHERE product = ? LIMIT 1
    `).bind(product).first();
    if (!row) return json({ ok: false, error: "HOT_SNAPSHOT_UNAVAILABLE" }, 503);
    const generatedMs = Date.parse(String(row.generated_at ?? ""));
    const sourceAsOfMs = Date.parse(String(row.source_as_of ?? ""));
    const expiresMs = Date.parse(String(row.expires_at ?? ""));
    const payloadJson = String(row.payload_json ?? "");
    if (
      row.product !== product ||
      row.schema_name !== config.schema ||
      !(
        row.proof_schema === config.proofSchema ||
        product === "intelligence" && isIntelligenceProofSchema(row.proof_schema) ||
        product === "global-risk" && row.proof_schema === GLOBAL_RISK_CURRENT_PROOF_SCHEMA
      ) ||
      row.b2_object_key !== config.b2Key ||
      !HASH_RE.test(String(row.b2_sha256 ?? "")) ||
      !HASH_RE.test(String(row.payload_sha256 ?? "")) ||
      !/^\d{1,20}$/.test(String(row.source_run_id ?? "")) ||
      !Number.isFinite(generatedMs) ||
      !Number.isFinite(sourceAsOfMs) ||
      !Number.isFinite(expiresMs) ||
      generatedMs > now + 5 * 60_000 ||
      sourceAsOfMs > now + 5 * 60_000 ||
      now - sourceAsOfMs > config.maxAgeMs ||
      expiresMs <= now ||
      expiresMs > sourceAsOfMs + config.maxAgeMs ||
      expiresMs <= sourceAsOfMs ||
      new TextEncoder().encode(payloadJson).byteLength > MAX_HOT_SNAPSHOT_BYTES
    ) return json({ ok: false, error: "HOT_SNAPSHOT_STALE_OR_INVALID" }, 503);
    let value;
    try { value = JSON.parse(payloadJson); } catch {
      return json({ ok: false, error: "HOT_SNAPSHOT_INVALID" }, 503);
    }
    const actualPayloadSha256 = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payloadJson));
    const actualHex = Array.from(new Uint8Array(actualPayloadSha256), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (actualHex !== row.payload_sha256 || value?.schema !== config.schema || value?.generated_at !== row.generated_at) {
      return json({ ok: false, error: "HOT_SNAPSHOT_HASH_MISMATCH" }, 503);
    }
    const globalRiskRecovery =
      product === "global-risk" &&
      row.proof_schema === GLOBAL_RISK_CURRENT_PROOF_SCHEMA;
    if (globalRiskRecovery) {
      if (
        value?.verification_mode !== GLOBAL_RISK_CURRENT_PROOF_MODE ||
        value?.current_b2_snapshot_promoted !== false ||
        value?.baseline_b2_sha256 !== row.b2_sha256 ||
        !HASH_RE.test(String(value?.baseline_payload_sha256 ?? "")) ||
        !/^\d{1,20}$/.test(String(value?.baseline_source_run_id ?? "")) ||
        value?.data?.verificationStatus !== "verified" ||
        value?.data?.methodologyVersion !== "gri-v1.2.0" ||
        value?.data?.auditPersisted !== true
      ) return json({ ok: false, error: "HOT_SNAPSHOT_GLOBAL_RISK_CURRENT_PROOF_INVALID" }, 503);
    }
    return json({
      ok: true,
      product,
      schema: config.schema,
      generated_at: row.generated_at,
      source_as_of: row.source_as_of,
      expires_at: row.expires_at,
      // Durable signature/reference validity (12h/3h) is explicitly
      // distinct from <=60min live source freshness / paid eligibility.
      live_freshness_eligible: now - sourceAsOfMs <= 60 * 60 * 1000,
      freshness_status: now - sourceAsOfMs <= 60 * 60 * 1000
        ? "LIVE_SOURCE_WINDOW" : "VALID_SIGNED_REFERENCE_NOT_LIVE",
      b2_object_key: row.b2_object_key,
      b2_sha256: row.b2_sha256,
      payload_sha256: row.payload_sha256,
      proof_schema: row.proof_schema,
      verification_mode: globalRiskRecovery ? GLOBAL_RISK_CURRENT_PROOF_MODE : "direct-b2-readback",
      verified_at: row.verified_at,
      full_b2_readback_verified: globalRiskRecovery ? false : true,
      exact_gzip_restore_verified: globalRiskRecovery ? false : true,
      baseline_b2_readback_verified: true,
      baseline_exact_gzip_restore_verified: true,
      current_b2_readback_verified: globalRiskRecovery ? false : true,
      current_b2_snapshot_promoted: globalRiskRecovery ? false : true,
      payload_json: payloadJson,
    });
  } catch {
    return json({ ok: false, error: "D1_UNAVAILABLE" }, 503);
  }
}


async function getCountryGroVerifiedHot(env, country, url, now = Date.now()) {
  if (!COUNTRY_RE.test(country)) return json({ ok: false, error: "INVALID_COUNTRY" }, 400);
  const atRaw = String(url.searchParams.get("at_or_before") ?? new Date(now).toISOString()).trim();
  const atMs = Date.parse(atRaw);
  if (!Number.isFinite(atMs) || atMs > now + 5 * 60_000) {
    return json({ ok: false, error: "INVALID_TIMESTAMP" }, 400);
  }
  try {
    const row = await env.DB.prepare(`
      SELECT country_iso3, object_id, schema_version, generated_at, expires_at,
        signing_key_id, payload_hash, record_sha256, archive_key, archive_sha256,
        archive_write_acknowledged, archive_readback_verified, object_json, verified_at
      FROM country_gro_verified_hot
      WHERE country_iso3 = ? AND generated_at <= ? AND expires_at > ?
      LIMIT 1
    `).bind(country, new Date(atMs).toISOString(), new Date(atMs).toISOString()).first();
    if (!row) return json({ ok: false, error: "COUNTRY_GRO_HOT_UNAVAILABLE" }, 404);
    const objectJson = String(row.object_json ?? "");
    if (
      row.country_iso3 !== country ||
      row.archive_write_acknowledged !== 1 ||
      !HASH_RE.test(String(row.payload_hash ?? "")) ||
      !HASH_RE.test(String(row.record_sha256 ?? "")) ||
      !HASH_RE.test(String(row.archive_sha256 ?? "")) ||
      new TextEncoder().encode(objectJson).byteLength > 512 * 1024
    ) return json({ ok: false, error: "COUNTRY_GRO_HOT_INVALID" }, 503);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(objectJson));
    const digestHex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (digestHex !== row.record_sha256) return json({ ok: false, error: "COUNTRY_GRO_HOT_HASH_MISMATCH" }, 503);
    let object;
    try { object = JSON.parse(objectJson); } catch {
      return json({ ok: false, error: "COUNTRY_GRO_HOT_INVALID" }, 503);
    }
    if (
      object?.object_id !== row.object_id ||
      object?.schema_version !== row.schema_version ||
      object?.subject?.type !== "country" ||
      object?.subject?.id !== country ||
      object?.integrity?.signing_key_id !== row.signing_key_id ||
      object?.integrity?.payload_hash !== row.payload_hash ||
      object?.generated_at !== row.generated_at ||
      object?.expires_at !== row.expires_at
    ) return json({ ok: false, error: "COUNTRY_GRO_HOT_BINDING_INVALID" }, 503);
    return json({
      ok: true,
      serving_store: "cloudflare-d1",
      archive_store: "backblaze-b2",
      archive_write_acknowledged: true,
      archive_readback_verified: row.archive_readback_verified === 1,
      archive_readback_required_for_serving: false,
      country_iso3: country,
      object_id: row.object_id,
      signing_key_id: row.signing_key_id,
      payload_hash: row.payload_hash,
      record_sha256: row.record_sha256,
      archive_key: row.archive_key,
      archive_sha256: row.archive_sha256,
      verified_at: row.verified_at,
      object,
    });
  } catch {
    return json({ ok: false, error: "D1_UNAVAILABLE" }, 503);
  }
}

async function health(env) {
  if (!env.DB) return json({ ok: false, error: "D1_BINDING_MISSING" }, 503);
  try {
    const row = await env.DB.prepare("SELECT version, updated_at FROM schema_meta WHERE name = ?")
      .bind("control-plane")
      .first();
    if (!row || Number(row.version) < 1) return json({ ok: false, error: "D1_SCHEMA_NOT_READY" }, 503);
    return json({ ok: true, store: "d1", schema_version: Number(row.version), durable_payload_store: "b2", commerce_ledger: "durable_object",
      derived_news_topic_policy_revision: DERIVED_NEWS_TOPIC_POLICY_REVISION,
      deployed_source_sha: /^[a-f0-9]{40}$/.test(String(env.GEOMACRO_SOURCE_SHA ?? ""))
        ? env.GEOMACRO_SOURCE_SHA : null });
  } catch {
    return json({ ok: false, error: "D1_UNAVAILABLE" }, 503);
  }
}

async function putControl(env, key, body) {
  const safeKey = boundedText(key, 128);
  const valueJson = smallJson(body.value, 32 * 1024);
  const version = Number(body.version ?? 1);
  if (!Number.isInteger(version) || version < 1) throw new Error("INVALID_VERSION");
  const updatedAt = nowIso();
  await env.DB.prepare(`
    INSERT INTO control_state (key, value_json, version, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value_json = excluded.value_json,
      version = excluded.version,
      updated_at = excluded.updated_at
  `).bind(safeKey, valueJson, version, updatedAt).run();
  return json({ ok: true, key: safeKey, updated_at: updatedAt });
}

async function putSource(env, sourceKey, body) {
  rejectDurablePayloadFields(body);
  const safeKey = boundedText(sourceKey, 128);
  if (!SOURCE_KEY_RE.test(safeKey)) throw new Error("INVALID_SOURCE_KEY");
  const enabled = body.enabled === true ? 1 : body.enabled === false ? 0 : null;
  if (enabled == null) throw new Error("INVALID_ENABLED");
  const updatedAt = nowIso();
  const values = [
    safeKey,
    enabled,
    status(body.certification_status),
    status(body.rights_status),
    status(body.endpoint_status),
    status(body.schema_status),
    status(body.freshness_status),
    status(body.provenance_status),
    status(body.independence_status),
    status(body.runtime_status),
    status(body.fallback_status),
    iso(body.last_checked_at),
    iso(body.next_check_at),
    smallJson(body.metadata),
    updatedAt,
  ];
  await env.DB.prepare(`
    INSERT INTO source_state (
      source_key, enabled, certification_status, rights_status, endpoint_status,
      schema_status, freshness_status, provenance_status, independence_status,
      runtime_status, fallback_status, last_checked_at, next_check_at, metadata_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(source_key) DO UPDATE SET
      enabled = excluded.enabled,
      certification_status = excluded.certification_status,
      rights_status = excluded.rights_status,
      endpoint_status = excluded.endpoint_status,
      schema_status = excluded.schema_status,
      freshness_status = excluded.freshness_status,
      provenance_status = excluded.provenance_status,
      independence_status = excluded.independence_status,
      runtime_status = excluded.runtime_status,
      fallback_status = excluded.fallback_status,
      last_checked_at = excluded.last_checked_at,
      next_check_at = excluded.next_check_at,
      metadata_json = excluded.metadata_json,
      updated_at = excluded.updated_at
  `).bind(...values).run();
  return json({ ok: true, source_key: safeKey, updated_at: updatedAt });
}

async function putCountryDomain(env, country, domain, body) {
  rejectDurablePayloadFields(body);
  if (!COUNTRY_RE.test(country)) throw new Error("INVALID_COUNTRY");
  if (!DOMAIN_RE.test(domain)) throw new Error("INVALID_DOMAIN");
  const certified = Number(body.certified_source_count ?? 0);
  const review = Number(body.review_source_count ?? 0);
  const unavailable = Number(body.unavailable_source_count ?? 0);
  for (const value of [certified, review, unavailable]) {
    if (!Number.isInteger(value) || value < 0 || value > 10000) throw new Error("INVALID_SOURCE_COUNT");
  }
  const updatedAt = nowIso();
  await env.DB.prepare(`
    INSERT INTO country_domain_state (
      country_code, domain, readiness_status, certified_source_count,
      review_source_count, unavailable_source_count, last_verified_at, metadata_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(country_code, domain) DO UPDATE SET
      readiness_status = excluded.readiness_status,
      certified_source_count = excluded.certified_source_count,
      review_source_count = excluded.review_source_count,
      unavailable_source_count = excluded.unavailable_source_count,
      last_verified_at = excluded.last_verified_at,
      metadata_json = excluded.metadata_json,
      updated_at = excluded.updated_at
  `).bind(
    country,
    domain,
    status(body.readiness_status),
    certified,
    review,
    unavailable,
    iso(body.last_verified_at),
    smallJson(body.metadata),
    updatedAt,
  ).run();
  return json({ ok: true, country_code: country, domain, updated_at: updatedAt });
}

async function putRiskIndex(env, objectId, body) {
  rejectDurablePayloadFields(body);
  if (!OBJECT_ID_RE.test(objectId)) throw new Error("INVALID_OBJECT_ID");
  const payloadHash = String(body.payload_hash ?? "").trim().toLowerCase();
  const recordSha = String(body.record_sha256 ?? "").trim().toLowerCase();
  const archiveSha = String(body.archive_sha256 ?? "").trim().toLowerCase();
  if (!HASH_RE.test(payloadHash) || !HASH_RE.test(recordSha) || !HASH_RE.test(archiveSha)) throw new Error("INVALID_HASH");
  const archiveKey = boundedText(body.archive_key, 512);
  if (!archiveKey.startsWith("geomacro-")) throw new Error("INVALID_ARCHIVE_KEY");
  const updatedAt = nowIso();
  await env.DB.prepare(`
    INSERT INTO risk_object_index (
      object_id, schema_version, subject_type, subject_id, generated_at, expires_at,
      verification_status, commercial_eligibility_status, signing_key_id,
      payload_hash, record_sha256, archive_key, archive_sha256, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(object_id) DO UPDATE SET
      schema_version = excluded.schema_version,
      subject_type = excluded.subject_type,
      subject_id = excluded.subject_id,
      generated_at = excluded.generated_at,
      expires_at = excluded.expires_at,
      verification_status = excluded.verification_status,
      commercial_eligibility_status = excluded.commercial_eligibility_status,
      signing_key_id = excluded.signing_key_id,
      payload_hash = excluded.payload_hash,
      record_sha256 = excluded.record_sha256,
      archive_key = excluded.archive_key,
      archive_sha256 = excluded.archive_sha256,
      updated_at = excluded.updated_at
  `).bind(
    objectId,
    boundedText(body.schema_version, 32),
    boundedText(body.subject_type, 64),
    boundedText(body.subject_id, 128),
    iso(body.generated_at, true),
    iso(body.expires_at, true),
    status(body.verification_status),
    status(body.commercial_eligibility_status),
    boundedText(body.signing_key_id, 128),
    payloadHash,
    recordSha,
    archiveKey,
    archiveSha,
    updatedAt,
  ).run();
  return json({ ok: true, object_id: objectId, updated_at: updatedAt });
}

async function putCheckpoint(env, pipeline, scope, body) {
  rejectDurablePayloadFields(body);
  const safePipeline = boundedText(pipeline, 96);
  const safeScope = boundedText(scope, 128);
  if (!SOURCE_KEY_RE.test(safePipeline) || !SOURCE_KEY_RE.test(safeScope)) throw new Error("INVALID_CHECKPOINT_KEY");
  const updatedAt = nowIso();
  await env.DB.prepare(`
    INSERT INTO pipeline_checkpoint (
      pipeline, scope, status, last_attempt_at, last_success_at, cursor, metadata_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(pipeline, scope) DO UPDATE SET
      status = excluded.status,
      last_attempt_at = excluded.last_attempt_at,
      last_success_at = excluded.last_success_at,
      cursor = excluded.cursor,
      metadata_json = excluded.metadata_json,
      updated_at = excluded.updated_at
  `).bind(
    safePipeline,
    safeScope,
    status(body.status),
    iso(body.last_attempt_at),
    iso(body.last_success_at),
    boundedText(body.cursor, 1024, false),
    smallJson(body.metadata),
    updatedAt,
  ).run();
  return json({ ok: true, pipeline: safePipeline, scope: safeScope, updated_at: updatedAt });
}

async function getPublicThreeDomain30MinSourcePulse(env) {
  try {
    const query = await env.DB.prepare(
      "SELECT scope,status,last_attempt_at,metadata_json FROM pipeline_checkpoint WHERE pipeline=? AND scope IN ('geopolitics','macro','rare_earth') LIMIT 4"
    ).bind("official_source_pulse_30m").all();
    const rows = query?.results;
    return json(projectPublic30mPulse(rows), 200);
  } catch {
    return json({ok:false,error:"THREE_DOMAIN_SOURCE_PULSE_D1_UNAVAILABLE",chargeable:false},503);
  }
}

export default {
  async scheduled(controller,env,ctx){
    // Independent 150-cell, three-category, metadata-only discovery rotation.
    // Cannot promote indexed/unverified sources to a signed original or
    // authorize paid delivery. Runs on the existing one-minute Worker cron.
    if(env?.RISK_STREAM_HOT50_AUTONOMOUS_ENABLED==="1")
      ctx.waitUntil(runHot50AutonomousStreamTick(env,{
        now:controller?.scheduledTime??Date.now(),perTick:5}).then(r=>{
        if(r.status!=="HOT50_RESEARCH_TICK_D1_READBACK_PASS")
          console.warn("RISK_STREAM_HOT50_GAPFILL_HELD",r.status);
      }).catch(e=>console.error("RISK_STREAM_HOT50_GAPFILL_UNAVAILABLE",e?.message??"")));
    // Append ONLY previously reviewed, already licensed customer GROs to
    // a private verified D1/R2 seven-day history; no synthetic backfill.
    if(env?.GEOMACRO_COMMERCIAL_STREAM_RELEASE==="1"&&
       env?.RISK_STREAM_SEVEN_DAY_ARCHIVE_APPROVED==="1")
      ctx.waitUntil(runCommercialRiskHistoryAppendTick(env).then(r=>{
        if(r.held)console.warn("RISK_STREAM_HISTORY_PENDING",r.status);
      }).catch(()=>console.error("RISK_STREAM_HISTORY_UNAVAILABLE")));
    // Protected commercial-derivative outbox. A separate signed release
    // certificate, verified client entitlement and GeoMacro signing key are
    // REQUIRED. No cron flag or index hit alone grants redistribution rights.
    if(env?.GEOMACRO_COMMERCIAL_STREAM_RELEASE==="1"&&env?.DB?.prepare)
      ctx.waitUntil(runCommercialIssuerTick(env).then(()=>
        dispatchLicensedCommercialOutbox(env)).then(receipt=>{
          if(receipt.retry||receipt.held)
            console.warn("GEOMACRO_COMMERCIAL_LICENSED_OUTBOX_HOLD",receipt.status);
        }).catch(()=>console.error("GEOMACRO_COMMERCIAL_ISSUER_OR_OUTBOX_HELD")));
    // Durable internal stream delivery retry; does not block real-time queue
    // evaluation and cannot issue payments or a certified risk index.
    if(env?.RISK_STREAM_ACTIVE==="1"&&env?.DB?.prepare&&env?.DB?.batch&&
       env?.RISK_STREAM_GRO_SIGN_PKCS8_B64&&env?.RISK_STREAM_GRO_VERIFY_SPKI_B64&&
       new Date(controller?.scheduledTime??Date.now()).getUTCMinutes()%5===1){
      const resignNow=controller?.scheduledTime??Date.now();
      ctx.waitUntil((async()=>{
        const cutoff=new Date(resignNow-72*3600000).toISOString();
        const nowIso=new Date(resignNow).toISOString();
        for(const cat of ["GEOPOLITICS","MACRO_FX","CRITICAL_MINERALS"]){
          const expired=await env.DB.prepare(
            "SELECT g.gro_id,g.country_iso3,g.category,g.event_fingerprint,g.payload_json,g.payload_sha256,g.signature_b64,g.expires_at "+
            "FROM risk_stream_signed_gro g WHERE g.category=? AND g.expires_at<=? AND g.created_at>=? "+
            "AND NOT EXISTS (SELECT 1 FROM risk_stream_signed_gro a WHERE a.country_iso3=g.country_iso3 AND a.category=g.category AND a.event_fingerprint=g.event_fingerprint AND a.expires_at>?) "+
            "ORDER BY g.created_at DESC LIMIT 12"
          ).bind(cat,nowIso,cutoff,nowIso).all();
          for(const row of (expired?.results??[])){
            try{await resignExpiredRiskStreamGro(env,row.gro_id,{now:resignNow,row});}catch{}
          }
        }
      })().catch(()=>console.error("RISK_STREAM_3CAT_RESIGN_DEFERRED")));
    }
    if(env?.RISK_STREAM_ACTIVE==="1"&&env?.DB?.prepare&&
       new Date(controller?.scheduledTime??Date.now()).getUTCMinutes()%5===0)
      ctx.waitUntil(dispatchRiskStreamOutbox(env).catch(()=>
       console.error("RISK_STREAM_OUTBOX_RETRY_DEFERRED")));
    // At most one daily bounded TTL cleanup; never blocks the source ingest.
    const askTtlAt=new Date(controller?.scheduledTime??Date.now());
    if(env?.DB?.prepare&&askTtlAt.getUTCHours()===0&&askTtlAt.getUTCMinutes()===13)
      ctx.waitUntil(purgeExpiredAskPublicModelCache(env,askTtlAt.getTime())
        .catch(()=>console.error("ASK_MODEL_CACHE_TTL_DEFERRED")));
    ctx.waitUntil(runMacroReleaseTick(env).then(receipt=>console.log(JSON.stringify({schema:"geomacro.macro-release-tick.v1",...receipt}))).catch(()=>console.error("MACRO_RELEASE_TICK_UNAVAILABLE")));
    // Existing 1-minute Worker cron: one bounded daily deletion, no new
    // schedule, secrets, source pulls or partner route changes.
    const utc=new Date();
    // Render Free sleeps after 15 minutes without inbound requests. The
    // existing one-minute Cron Trigger sends one minimal liveness GET every
    // ten minutes only after an owner configures the Render /healthz URL.
    // This uses no D1 rows, queue messages, B2 calls or additional trigger.
    if(env?.GEOMACRO_UNIFIED_INGESTOR_HEALTH_URL&&utc.getUTCMinutes()%10===4)
      ctx.waitUntil(pingUnifiedIngestorHealth(env).then(r=>{
        if(r.ok&&!r.skipped){
          console.log(JSON.stringify({
            schema:"geomacro.unified-ingestor-health-ping.v1",
            ok:true,
            status:r.status,
            observed_at:new Date().toISOString()
          }));
        }else if(r.skipped){
          console.warn("UNIFIED_INGESTOR_HEALTH_PING_SKIPPED",r.reason);
        }else{
          console.error("UNIFIED_INGESTOR_HEALTH_PING_HELD",r.error);
        }
      }).catch(()=>console.error("UNIFIED_INGESTOR_HEALTH_PING_HELD")));
    // Feature-gated CQRS publisher on existing cron; a quiet source revision
    // avoids rescanning canonical D1 and news ingestion never waits for it.
    if(env?.GEOMACRO_D1_READ_HOTSPOT_V2==="1"&&env?.DB?.prepare&&
       env?.DB?.batch&&utc.getUTCMinutes()%10===2)
      ctx.waitUntil(refreshHot50MaterializedNews(env,utc.getTime())
        .then(r=>{if(!r.ok)console.error("HOT50_CQRS_REFRESH_DEFERRED",r.status)})
        .catch(()=>console.error("HOT50_CQRS_REFRESH_UNAVAILABLE")));
    // Rotating 12-cell search page every 20 minutes across the 195x3 matrix
    // and registered corridors. Results remain unverified observations.
    if(env?.DB?.prepare&&env?.DB?.batch&&utc.getUTCMinutes()%20===0)
      ctx.waitUntil(riskGapEnrichmentTick(env,{now:utc.getTime()}).then(r=>{
        if(!r.ok)console.error("RISK_GAP_ENRICHMENT_UNAVAILABLE");
      }).catch(()=>console.error("RISK_GAP_ENRICHMENT_UNAVAILABLE")));
    // P0-B: leverage the EXISTING one-minute Worker cron, no extra trigger.
    if(env?.GEOMACRO_P0B_ADMISSION_ACTIVE==='1'&&utc.getUTCMinutes()%10===0&&env?.DB?.prepare&&env?.INGEST_QUEUE?.send)
      ctx.waitUntil(drainBacklog(env,{now:utc.getTime()}).then(r=>{
        if(!['DRAINED_BATCH','DRAIN_CLEAN'].includes(r.status))console.error('P0B_DRAIN_DEFERRED',r.status);
      }).catch(()=>console.error('P0B_DRAIN_UNAVAILABLE')));
    if(env?.GEOMACRO_P0B_ADMISSION_ACTIVE==='1'&&
       utc.getUTCMinutes()%10===0&&env?.DB?.prepare)
      ctx.waitUntil(drainP0bArchiveOutbox(env,{now:utc.getTime()}).then(receipt=>{
        if(!['P0B_OUTBOX_REPLAY_OK','P0B_OUTBOX_B2_CIRCUIT_HELD'].includes(receipt.status))
          console.error('P0B_OUTBOX_REPLAY_UNVERIFIED',receipt.status);
      }).catch(()=>console.error('P0B_OUTBOX_DRAIN_UNAVAILABLE')));
    if(env?.GEOMACRO_P0B_ADMISSION_ACTIVE==='1'&&
       utc.getUTCMinutes()%10===0&&env?.P0B_PRIVATE_FALLBACK_R2)
      ctx.waitUntil(drainR2Fallback(env,{now:utc.getTime()}).then(receipt=>{
        if(!['R2_FALLBACK_REPLAY_OK'].includes(receipt.status))
          console.error('P0B_R2_PENDING_REPLAY',receipt.status);
      }).catch(()=>console.error('P0B_R2_REPLAY_UNAVAILABLE')));
    // Independent 108-source/minute D1-leased fanout. Queue workers have
    // their own throughput and failure isolation from the B2 spool queue.
    if(env?.GEOMACRO_P1_FANOUT_ENABLED==='1'&&env?.DB?.prepare)
      ctx.waitUntil(dispatchP1DueSources(env,{now:utc.getTime()}).then(r=>{
        if(!['P1_DISPATCH_IDLE','P1_DISPATCH_QUEUED'].includes(r.status))
          console.error('P1_FANOUT_DEFERRED',r.status);
      }).catch(()=>console.error('P1_FANOUT_DISPATCH_UNAVAILABLE')));
    // P0-A: D1-authoritative per-source due polling; empty registry is inert.
    // One source failure cannot poison the cron or unrelated risk publishers.
    if(env?.GEOMACRO_P1_FANOUT_ENABLED!=='1'&&env?.DB?.prepare)
      ctx.waitUntil((async()=>{
        if(env.GEOMACRO_P0B_ADMISSION_ACTIVE==='1'){
          // First after each 00:00 UTC quota reset: admin-controlled 3–5
          // real-source canary. Broad polls cannot preempt its verified ACK.
          if(utc.getUTCMinutes()%5!==0)return;
          const day=utc.toISOString().slice(0,10)+'T00:00:00.000Z';
          const result=await env.DB.prepare(
            'SELECT COUNT(*) AS verified FROM ingestion_spool_bundles '+
            "WHERE created_at>=? AND state='D1_COMMITTED' AND acked_at IS NOT NULL"
          ).bind(day).first();
          if((result?.verified??0)<1){
            console.error('P0B_DAILY_CANARY_AWAITING_B2_D1_PARITY');return;
          }
          if(typeof env.INGEST_QUEUE?.metrics!=='function'){
            console.error('P0B_DAILY_CANARY_QUEUE_METRICS_UNAVAILABLE');return;
          }
          const metrics=await env.INGEST_QUEUE.metrics();
          if(metrics?.backlogCount!==0){
            console.error('P0B_DAILY_CANARY_QUEUE_ACK_UNVERIFIED');return;
          }
        }
        const r=await pollP0aSources(env,{now:utc.getTime()});
        if(!r.ok)console.error('P0A_SOURCE_POLL_UNAVAILABLE');
      })().catch(()=>console.error('P0A_SOURCE_POLL_UNAVAILABLE')));
    // P2 GRO evidence: archive D1 trigger creates durable work outbox.
    // Small independent batches on the EXISTING one-minute Worker cron;
    // never couple a source writer, B2 archive ACK or website response to LLM.
    // Four source readers are untouched and no B2 request is generated here.
    if(env?.DB?.prepare&&env?.DB?.batch&&utc.getUTCMinutes()%2===0){
      ctx.waitUntil(groEvidenceTick(env,utc.getTime()).then(r=>{
        if(!r.ok)console.error("GRO_EVIDENCE_TICK_UNVERIFIED");
      }).catch(()=>console.error("GRO_EVIDENCE_TICK_UNAVAILABLE")));
    }
    // Schema-free pre-reset de-escalation: only the historical cursor
    // replay is reduced from 720 invocations/day to 24 (minute :59).
    // New B2 ACKs still enqueue GRO jobs, and the even-minute evidence
    // tick, source ingestion, archive, signatures and customer APIs remain.
    // A protected Worker rollout is required; merging code alone is inert.
    if(env?.DB?.prepare&&env?.DB?.batch&&utc.getUTCMinutes()%2===1&&
       utc.getUTCMinutes()===59){
      ctx.waitUntil(groEvidenceBackfill(env,utc.getTime()).then(r=>{
        if(!r.ok)console.error("GRO_EVIDENCE_BACKFILL_UNVERIFIED");
      }).catch(()=>console.error("GRO_EVIDENCE_BACKFILL_UNAVAILABLE")));
    }
    // Hourly hot outbox TTL. Raw/B2 retention remains in its own authority.
    if(env?.DB?.prepare&&utc.getUTCMinutes()===47)
      ctx.waitUntil(pruneExpiredGroEvidence(env,utc.getTime())
       .catch(()=>console.error("GRO_EVIDENCE_TTL_UNAVAILABLE")));
    // Unified live index has a seven-day cap. Delete only rows with an exact
    // acknowledged hourly archive pointer, in one bounded statement/hour.
    if(env?.DB?.prepare&&utc.getUTCMinutes()===44)
      ctx.waitUntil(pruneUnifiedEvents(env,utc.getTime(),500)
       .catch(()=>console.error("UNIFIED_EVENT_TTL_UNAVAILABLE")));
    // 195 country/day (one country/minute 05:00-08:14 UTC), then 12
    // separate strategic corridors (08:20-08:31 UTC); D1-first/no funds.
    // Successful generated snapshots are immutable per UTC day.
    if(env?.DB?.prepare){
      const minute=utc.getUTCHours()*60+utc.getUTCMinutes();
      if(minute>=300&&minute<495||minute>=500&&minute<1095)
        ctx.waitUntil(scheduledUnifiedRisk(env,utc.getTime())
          .then(r=>{if(!r.ok)throw Error("UNIFIED_195X3_GENERATION_DEFERRED:"+r.error)}));
      // Drain up to 12 real SHA-confirmed records every five minutes.
      // Previous six per 15 minutes left genuine D1 originals unsynced.
      if(utc.getUTCMinutes()%5===0&&env?.RISK_GATE_SUPABASE_ACCEPTANCE==="ACCEPTED_PRIVATE_RISK_GATE_DAILY")
        ctx.waitUntil(syncUnifiedRiskSupabase(env,{now:utc.getTime()})
          .then(r=>{if(!r.ok)throw Error("UNIFIED_SUPABASE_SYNC_DEFERRED:"+r.error)}));
      // Reuse the existing one-minute Worker cron for a bounded, zero-fetch
      // 40-original materialized-country backfill, not another scheduler.
      // Partial D1 index makes the legacy NULL page cheap and resumable.
      if(utc.getUTCMinutes()%2===1)
        ctx.waitUntil(backfillRiskCountryIndex(env,{now:utc.getTime()})
          .then(r=>{if(!r.ok)throw Error("RISK_COUNTRY_INDEX_BACKFILL_FAILED:"+r.error)}));
      // Dedicated daily rollup at 00:15 UTC; retention purge remains separate.
      if(utc.getUTCHours()===0&&utc.getUTCMinutes()===15&&
         env?.RISK_GATE_SUPABASE_ACCEPTANCE==="ACCEPTED_PRIVATE_RISK_GATE_DAILY")
        ctx.waitUntil(runUnifiedRiskSevenDayRollup(env,{now:utc.getTime(),mode:"DAILY"})
          .then(r=>{if(!r.ok)throw Error("RISK_GATE_7D_ROLLUP_DEFERRED:"+r.error)}));
      // Current qualified GROs can arrive after the immutable daily snapshot.
      // Refresh only their supplementary assessment hashes every 20 minutes.
      if(utc.getUTCMinutes()%20===7&&
         env?.RISK_GATE_SUPABASE_ACCEPTANCE==="ACCEPTED_PRIVATE_RISK_GATE_DAILY")
        ctx.waitUntil(runUnifiedRiskAssessmentTick(env,{now:utc.getTime()})
          .then(r=>{if(!r.ok)throw Error("RISK_GATE_ASSESSMENT_TICK_DEFERRED:"+r.error)}));
      // Run hourly at :35 UTC to enforce the seven-day rolling retention bound.
      if(utc.getUTCMinutes()===35&&
         env?.RISK_GATE_SUPABASE_ACCEPTANCE==="ACCEPTED_PRIVATE_RISK_GATE_DAILY")
        ctx.waitUntil(cleanupUnifiedRiskSupabase(env,{now:utc.getTime()})
          .then(r=>{if(!r.ok)throw Error("UNIFIED_SUPABASE_CLEANUP_DEFERRED:"+r.error)}));
    }
    // D1-first daily 06 UTC, two of twelve corridors per 5-minute slot.
    // Slots repeat after 30 minutes to retry interrupted batches for free-tier CPU.
    if(env?.RISK_GATE_COUNTRY_SCOPE!=="HOT50"&&utc.getUTCHours()===6&&utc.getUTCMinutes()%5===0&&env?.DB?.prepare)
      ctx.waitUntil(runDailyRiskGates(env,{now:utc.getTime(),corridors:
        DAILY_RG_CORRIDORS.slice(Math.floor((utc.getUTCMinutes()%30)/5)*2,
          Math.floor((utc.getUTCMinutes()%30)/5)*2+2)})
        .then(r=>{if(!r.ok)console.error("RG_DAILY_GENERATION_INCOMPLETE");})
        .catch(()=>console.error("RG_DAILY_GENERATION_UNAVAILABLE")));
    if(env?.RISK_GATE_COUNTRY_SCOPE!=="HOT50"&&utc.getUTCMinutes()%15===9&&env?.RISK_GATE_SUPABASE_ACCEPTANCE==="ACCEPTED_PRIVATE_RISK_GATE_DAILY")
      ctx.waitUntil(syncDailyRiskToSupabase(env,{now:utc.getTime()})
        .then(r=>{if(!r.ok)console.error("RG_DAILY_SUPABASE_SYNC_DEFERRED");})
        .catch(()=>console.error("RG_DAILY_SUPABASE_SYNC_DEFERRED")));
    if(utc.getUTCHours()===6&&utc.getUTCMinutes()===12&&env?.RISK_GATE_SUPABASE_ACCEPTANCE==="ACCEPTED_PRIVATE_RISK_GATE_DAILY")
      ctx.waitUntil(cleanupDailyRiskSupabase(env,{now:utc.getTime()})
        .then(r=>{if(!r.ok)console.error("RG_TEN_DAY_CLEANUP_DEFERRED");})
        .catch(()=>console.error("RG_TEN_DAY_CLEANUP_DEFERRED")));
    // Isolated private Supabase; no network without explicit owner acceptance.
    if(utc.getUTCMinutes()%15===11&&env?.GEOMACRO_SUPABASE_7D_ACCEPTANCE==='ACCEPTED_NEW_PRIVATE_SUPABASE_7D')
      ctx.waitUntil(syncCorridorSevenDay(env).then(r=>{if(!r.ok)console.error('CORRIDOR_7D_SYNC_DEFERRED')}).catch(()=>console.error('CORRIDOR_7D_SYNC_DEFERRED')));
    if(utc.getUTCMinutes()===13&&env?.GEOMACRO_SUPABASE_7D_ACCEPTANCE==='ACCEPTED_NEW_PRIVATE_SUPABASE_7D')
      ctx.waitUntil(pruneCorridorSevenDay(env).then(r=>{if(!r.ok)console.error('CORRIDOR_7D_TTL_DEFERRED')}).catch(()=>console.error('CORRIDOR_7D_TTL_DEFERRED')));
    if(utc.getUTCMinutes()%15===7&&env?.DB?.prepare)
      ctx.waitUntil(corridorWatchTick(env).then(r=>{if(!r.ok)console.error('CORRIDOR_WATCH_UNAVAILABLE')}).catch(()=>console.error('CORRIDOR_WATCH_UNAVAILABLE')));
    // Independent 15-minute Worker-native strategic Risk Gate context cache.
    // D1 only, 5 pre-registered corridors, no external provider quota,
    // paid delivery, new cron trigger or customer debit.
    // GDELT 15-minute GitHub producer is independent. Check accepted B2+D1
    // batch freshness from the Worker 1-minute cron, without any B2 quota.
    if(utc.getUTCMinutes()%15===12&&env?.DB?.prepare)
      ctx.waitUntil(readPrivateRiskGateGdeltContinuity(env,utc.getTime())
        .then(async r=>{
          const p=await r.json();
          if(r.status!==200||p.healthy!==true)
            console.error("RG_GDELT_B2_D1_FRESHNESS_STALE");
        }).catch(()=>console.error("RG_GDELT_B2_D1_FRESHNESS_STALE")));
    if(utc.getUTCMinutes()%15===8&&env?.DB?.prepare&&env?.DB?.batch)
      ctx.waitUntil(tickPrivateStrategicRiskGate(env,utc.getTime()).then(r=>{
        if(r.status!==200)console.error("RG_STRATEGIC_15M_TICK_UNAVAILABLE");
      }).catch(()=>console.error("RG_STRATEGIC_15M_TICK_UNAVAILABLE")));
    // Six-hour fallback TTL for corridor-only private original-link metadata.
    // Ingest also prunes every hour; no extra cron, public route or quota loop.
    if([0,6,12,18].includes(utc.getUTCHours())&&utc.getUTCMinutes()===13&&env?.DB?.prepare)
      ctx.waitUntil(purgeExpiredCorridorNativeNews(env).then(r=>{
        if(!r.ok)console.error("CORRIDOR_NATIVE_D1_TTL_DEFERRED");
      }).catch(()=>console.error("CORRIDOR_NATIVE_D1_TTL_DEFERRED")));
    if([0,6,12,18].includes(utc.getUTCHours())&&utc.getUTCMinutes()===13&&env?.DB?.prepare)
      ctx.waitUntil(purgeExpiredOfficialCorridorReferences(env).then(r=>{
        if(!r.ok)console.error("CORRIDOR_OFFICIAL_REFERENCE_TTL_DEFERRED");
      }).catch(()=>console.error("CORRIDOR_OFFICIAL_REFERENCE_TTL_DEFERRED")));
    if([0,6,12,18].includes(utc.getUTCHours())&&utc.getUTCMinutes()===13&&env?.DB?.prepare)
      ctx.waitUntil(purgeExpiredPrivateCorridorResearch(env).then(r=>{
        if(!r.ok)console.error("CORRIDOR_PRIVATE_RESEARCH_TTL_DEFERRED");
      }).catch(()=>console.error("CORRIDOR_PRIVATE_RESEARCH_TTL_DEFERRED")));

    if([0,6,12,18].includes(utc.getUTCHours())&&utc.getUTCMinutes()===13&&env?.DB?.prepare)
      ctx.waitUntil(purgePrivateCryptoNewsResearch(env).then(r=>{
        if(!r.ok)console.error("CRYPTO_NEWS_D1_TTL_DEFERRED");
      }).catch(()=>console.error("CRYPTO_NEWS_D1_TTL_DEFERRED")));

    if([0,6,12,18].includes(utc.getUTCHours())&&utc.getUTCMinutes()===13&&env?.DB?.prepare)
      ctx.waitUntil(purgePrivateRiskGateGdelt(env).then(r=>{
        if(!r.ok)console.error("RG_GDELT_TTL_DEFERRED");
      }).catch(()=>console.error("RG_GDELT_TTL_DEFERRED")));
    if([0,6,12,18].includes(utc.getUTCHours())&&utc.getUTCMinutes()===13&&env?.DB?.prepare)
      ctx.waitUntil(purgePrivateStrategicRiskGate(env).then(r=>{
        if(!r.ok)console.error("RG_STRATEGIC_TTL_DEFERRED");
      }).catch(()=>console.error("RG_STRATEGIC_TTL_DEFERRED")));
    if([0,6,12,18].includes(utc.getUTCHours())&&utc.getUTCMinutes()===13&&env?.DB?.prepare)
      ctx.waitUntil(purgePrivateRiskGateSourcePack(env).then(r=>{
        if(!r.ok)console.error("RG_SOURCE_PACK_TTL_DEFERRED");
      }).catch(()=>console.error("RG_SOURCE_PACK_TTL_DEFERRED")));

    if(utc.getUTCHours()===0&&utc.getUTCMinutes()===13&&env?.DB?.prepare){
      ctx.waitUntil(env.DB.prepare(
        "DELETE FROM predge_pilot_signed_news_context WHERE singleton=1 AND expires_at<=?"
      ).bind(utc.toISOString()).run().catch(()=>
        console.error("PREDGE_PILOT_EXPIRED_SAMPLE_PURGE_UNAVAILABLE")));
    }
  },
  async queue(batch,env,ctx){
    if(batch?.queue==='geomacro-derived-discovery')
      return consumeDerivedDiscoveryQueue(batch,env);
    if(batch?.queue==='geomacro-risk-stream'){
      const receipt=await consumeRiskStreamQueue(batch,env,ctx);
      ctx.waitUntil(dispatchRiskStreamOutbox(env).catch(()=>
       console.error("RISK_STREAM_OUTBOX_DISPATCH_DEFERRED")));
      return receipt;
    }
    if(batch?.queue==='geomacro-risk-stream-delivery')
      return consumeRiskStreamDelivery(batch,env);
    if(batch?.queue==='geomacro-source-poll')
      return consumeP1SourcePollBatch(batch,env);
    // Unknown future queue types never receive a P0B durable ACK.
    if(batch?.queue&&batch.queue!=='geomacro-ingestion-spool')
      throw Error('P1_UNKNOWN_QUEUE_BINDING');
    await handleQueueBatch(batch,env);
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Distinct narrow capability: never expose root-admin rights to OSINT producers.
    if(url.pathname==="/v1/internal/risk-stream/index-leads"&&request.method==="POST")
      return acceptScopedUntrustedRiskStreamLeads(request,env);
    if(url.pathname==="/api/webhooks/telegram-flash")
      return relayTelegramFlashWebhook(request,env);
    // Independent customer authentication boundary; no inherited operator auth.
    if(url.pathname.startsWith('/v1/internal/customer/'))return handleCustomerRuntime(request,env);
    if(url.pathname==='/v1/internal/paypal-reversal')return handleCustomerPayPalRefundRuntime(request,env);
    const publicReadCache=(run,cacheRequest=request)=>readPublicFreeD1Cached(cacheRequest,run,{
      cache:typeof caches!=="undefined"?caches.default:null,
      waitUntil:typeof ctx?.waitUntil==="function"?task=>ctx.waitUntil(task):null,
      swr:env?.GEOMACRO_D1_READ_HOTSPOT_V2==="1",
    });
    const readCachedImmediateJournal=async(now)=>{
      const signals=[];let first=null;
      for(const offset of [0,250,500]){
        const pageUrl=new URL(request.url);
        pageUrl.pathname="/v1/public/website-derived-news-immediate";
        pageUrl.search=offset?"?offset="+offset:"";
        const pageRequest=new Request(pageUrl.toString(),{
          method:"GET",headers:{Accept:"application/json"}});
        const page=await publicReadCache(async()=>
          await readPublicNewsR2Snapshot(pageRequest,env,now) ??
          await readDerivedStories(env,now,offset,0,
            eligiblePublicFreeD1MaterializedNewsPageRequest(pageRequest)||
            env?.GEOMACRO_D1_READ_HOTSPOT_V2==="1"),pageRequest);
        if(page.status!==200)return page;
        const doc=await page.json();
        if(doc?.ok!==true||doc.schema!=="geomacro.website-derived-news-feed.v1"||
          !Array.isArray(doc.signals)||doc.signals.length>250)
          return Response.json({ok:false,error:"DERIVED_NEWS_FEED_SCHEMA_INVALID"},{status:503});
        if(!first)first=doc;
        signals.push(...doc.signals);
        if(signals.length>600)return Response.json({ok:false,error:"DERIVED_NEWS_FEED_TOO_LARGE"},{status:503});
        if(doc.has_more!==true||doc.next_offset!==offset+250)break;
      }
      return Response.json({...first,signals,page_offset:0,page_size:signals.length,
        has_more:false,next_offset:null},{status:200,headers:{
          "Content-Type":"application/json; charset=utf-8",
          "Cache-Control":"public, max-age=60, stale-while-revalidate=300"}});
    };
    // Authenticated, SHA-keyed, public-format-only Ask cache; never expose
    // endpoint or any cache entry to unauthenticated visitors.
    if(url.pathname==="/v1/internal/ask/public-model-cache"){
      // Dedicated cache-only HMAC. The existing Groq key itself NEVER leaves
      // the website SSR and is never provisioned to the D1 Worker.
      const expected=String(env.ASK_PUBLIC_MODEL_CACHE_TOKEN??"").trim();
      if(!/^[a-f0-9]{64}$/u.test(expected))
        return json({ok:false,error:"ASK_CACHE_AUTH_UNCONFIGURED"},503);
      if(!secureEqual(bearer(request),expected))
        return json({ok:false,error:"UNAUTHORIZED"},401);
      return handleAskPublicModelCache(request,env);
    }
    const parts = url.pathname.split("/").filter(Boolean);

    if (request.method === "GET" && url.pathname === "/health") return health(env);
    if (request.method === "GET" && url.pathname === "/v1/risk-stream/commercial-public-key") {
      let keys = [];
      for (const raw of [env.RISK_OBJECT_VERIFY_KEYS_JSON, env.RISK_GATE_VERIFY_KEYS_JSON]) {
        if (!raw) continue;
        try {
          const parsed = JSON.parse(String(raw));
          if (Array.isArray(parsed) && parsed.length > 0) {
            keys = parsed;
            break;
          } else if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            const mapped = Object.entries(parsed)
              .filter(([, pub]) => typeof pub === "string" && pub.length > 0)
              .map(([key_id, public_key_spki_b64]) => ({
                key_id,
                algorithm: "Ed25519",
                public_key_spki_b64,
                status: "active",
              }));
            if (mapped.length > 0) {
              keys = mapped;
              break;
            }
          }
        } catch {}
      }
      if (keys.length === 0 && env.RISK_OBJECT_SIGNING_KEY_ID && env.RISK_OBJECT_SIGNING_PUBLIC_KEY_SPKI_B64) {
        keys = [{
          key_id: env.RISK_OBJECT_SIGNING_KEY_ID,
          algorithm: "Ed25519",
          public_key_spki_b64: env.RISK_OBJECT_SIGNING_PUBLIC_KEY_SPKI_B64,
          status: "active",
        }];
      }
      if (keys.length === 0 && env.RISK_GATE_DECISION_ED25519_KEY_ID && env.RISK_GATE_DECISION_ED25519_PUBLIC_KEY_SPKI_B64) {
        keys = [{
          key_id: env.RISK_GATE_DECISION_ED25519_KEY_ID,
          algorithm: "Ed25519",
          public_key_spki_b64: env.RISK_GATE_DECISION_ED25519_PUBLIC_KEY_SPKI_B64,
          status: "active",
        }];
      }
      if (keys.length === 0 && env.GEOMACRO_LICENSE_ED25519_PUBLIC_KEY_SPKI_B64) {
        keys = [{
          key_id: env.GEOMACRO_LICENSE_ED25519_KEY_ID || "geomacro-license-v1",
          algorithm: "Ed25519",
          public_key_spki_b64: env.GEOMACRO_LICENSE_ED25519_PUBLIC_KEY_SPKI_B64,
          status: "active",
        }];
      }
      return json({ ok: true, algorithm: "Ed25519", keys }, keys.length > 0 ? 200 : 503);
    }
    // R2-only public latest-feed. Return a real degraded status rather than
    // running an unbudgeted D1 query or rebuilding the website.
    if(request.method==="GET"&&url.pathname==="/v1/public/latest-feed.json"&&!url.search){
      return await readPublicNewsR2Snapshot(request,env) ??
        json({ok:false,error:"PUBLIC_NEWS_R2_SNAPSHOT_UNAVAILABLE",
          free_website_only:true,chargeable:false},503);
    }
    if (!env.DB) return json({ ok: false, error: "D1_BINDING_MISSING" }, 503);
    // P2 current Website Intelligence: immutable source clocks, bounded
    // per-category D1 reads and one-minute per-POP cache; no static rebuild.
    if(request.method==="GET"&&
       /^\/api\/v1\/feed\/(geopolitics|macro|rare_earth)$/u.test(url.pathname)&&!url.search)
      return publicReadCache(()=>readIncrementalWebsiteCategoryFeed(
       env,url.pathname.slice("/api/v1/feed/".length)));
    if(request.method==="GET"&&url.pathname==="/api/v1/feed")
      return publicReadCache(()=>readUnifiedEvents(env,url));
    if(request.method==="GET"&&url.pathname==="/v1/public/macro-fastlane"&&!url.search)return publicReadCache(()=>readPublicMacro(env));
    if(request.method==="GET"&&url.pathname==="/v1/public/source-runtime"&&!url.search)return publicReadCache(()=>getSourceRuntimeStatus(env));
    if(request.method==="GET"&&url.pathname==="/v1/public/reusable-source-news")
      return publicReadCache(()=>publicReusableSourceNews(env,url.searchParams));
    if(request.method==="GET"&&url.pathname==="/v1/public/three-domain-continuity"&&!url.search)
      return publicReadCache(()=>threeDomainEvidenceContinuity(env));
    if(request.method==="GET"&&url.pathname==="/v1/public/three-domain-structured-output"&&!url.search){
      // Reuse the exact anonymous POP cache key of the existing verified D1
      // three-domain continuity read. A second public machine endpoint must
      // not double origin row-read demand or bypass Cache-Control: no-cache.
      const originalUrl=new URL("/v1/public/three-domain-continuity",request.url);
      const originalCacheRequest=new Request(originalUrl,{method:"GET",
        headers:request.headers});
      // A 200 POP cache entry may no longer satisfy current projector proof.
      // Bypass ONCE only for an invalid cached source; ordinary responses use
      // the exact shared 45s cache and cost no extra D1 origin reads.
      const noCacheHeaders=new Headers(request.headers);
      noCacheHeaders.set("Cache-Control","no-cache");
      const canonicalRequest=new Request(originalUrl,{method:"GET",
        headers:noCacheHeaders});
      return deliverThreeDomainStructuredWithCacheRecovery(env,()=>Date.now(),
        ()=>publicReadCache(()=>threeDomainEvidenceContinuity(env),originalCacheRequest),
        ()=>publicReadCache(()=>threeDomainEvidenceContinuity(env),canonicalRequest));
    }
    if(request.method==="GET"&&url.pathname==="/v1/public/source-runtime-context"){
      if([...url.searchParams.keys()].some(k=>k!=="category")||url.searchParams.getAll("category").length!==1)
        return json({ok:false,error:"SOURCE_RUNTIME_QUERY_INVALID"},400);
      return publicReadCache(()=>getSourceRuntimeContext(env,url.searchParams.get("category")));
    }
    if(request.method==="GET"&&url.pathname==="/v1/public/automated-finds"){
      if([...url.searchParams.keys()].some(k=>k!=="category")||url.searchParams.getAll("category").length>1)
        return json({ok:false,error:"AUTOMATED_FINDS_QUERY_INVALID"},400);
      return getAutomatedFinds(env,url.searchParams.get("category"));
    }
    if(request.method==="GET"&&url.pathname==="/v1/public/fastlane-intelligence")
      return publicReadCache(()=>publicSharedDerivedNewsFeed(env,url.searchParams,Date.now(),"attributed_research",true));
    if(request.method==="GET"&&url.pathname==="/v1/public/derived-structural-72h")
      return publicReadCache(async()=>{
        // The 3 public category variants project from one source-neutral
        // full feed (one bounded D1 scan / public POP cache key), not three
        // independent 601-row journal scans. Authenticated/no-cache and
        // invalid query requests always retain their canonical origin path.
        const domain=url.searchParams.get("domain");
        if(domain!==null&&eligiblePublicFreeD1CacheRequest(request)){
          const baseUrl=new URL(request.url);
          baseUrl.search="";
          const baseRequest=new Request(baseUrl.toString(),{method:"GET"});
          const source=await publicReadCache(async()=>
            await readPublicNewsR2Snapshot(baseRequest,env) ??
            await publicSharedDerivedNewsFeed(env,new URLSearchParams(),Date.now(),
              "source_neutral",false,true),baseRequest);
          return projectPublicMachineDomainResponse(source,domain);
        }
        return await readPublicNewsR2Snapshot(request,env) ??
          await publicSharedDerivedNewsFeed(env,url.searchParams,Date.now(),
            "source_neutral",false,eligiblePublicFreeD1CacheRequest(request)||env?.GEOMACRO_D1_READ_HOTSPOT_V2==="1");
      });
    // Optional pilot sample; separate from the unchanged production partner Risk Gate.
    if(url.pathname==="/v1/pilot/check")return predgePilotCheckV2(request,env);
    if(url.pathname==="/v1/internal/predge-pilot-news-context-publish")
      return publishPredgePilotCheckV2(request,env);
    if(request.method==="GET"&&url.pathname==="/v1/partner/predge/derived-structural-72h")
      return predgeResearchDerivedNewsFeed(request,env);
    // Public verification material only; private signer remains protected.
    // Current genuinely reviewed GRI v1.2 only: Ed25519 delivery receipt.
    // No internal news severity, machine triage, replay or fabricated score.
    if(request.method==="GET"&&url.pathname==="/v1/public/reviewed-risk-indices"&&!url.search)
      return serveReviewedSignedRiskIndices(env,
        product=>getPublicHotSnapshot(env,product));
    if(request.method==="GET"&&url.pathname==="/v1/public/risk-gate-decision-key"&&!url.search){
      const id=String(env.RISK_GATE_DECISION_ED25519_KEY_ID??"");
      const spki=String(env.RISK_GATE_DECISION_ED25519_PUBLIC_KEY_SPKI_B64??"");
      if(!/^[A-Za-z0-9._:-]{4,120}$/.test(id)||
         !/^[A-Za-z0-9+/]{55,120}={0,2}$/.test(spki))
        return json({ok:false,error:"RISK_GATE_DECISION_KEY_UNAVAILABLE"},503);
      return Response.json({ok:true,schema:"geomacro.risk-gate-decision-key.v1",
        key_id:id,scheme:"Ed25519",public_key_spki_b64:spki},{
        status:200,headers:{"Cache-Control":"public, max-age=120",
          "X-Content-Type-Options":"nosniff"}});
    }
    if(request.method==="GET"&&url.pathname==="/v1/public/risk-gate-d1-readiness"&&!url.search)
      return predgeRiskGateD1Readiness(env);
    // Distinct risk-gate credential and D1 quota; never inherit root admin auth.
    if(url.pathname==="/v1/partner/predge/risk-gate")
      return observedPredgeResponse(request,env,"v1",predgeRiskGateD1);
    if(url.pathname==="/v2/partner/predge/paid-risk-gate")
      return observedPredgeResponse(request,env,"v2",predgePaidRiskGateD1);
    if(url.pathname==="/v1/store/risk-gate")
      return storeRiskGateD1(request,env);
    if(url.pathname==="/v1/store/risk-gate-usdc")
      return storeRiskGateUsdcD1(request,env);
    if(url.pathname==="/v1/store/usdc-pack-activate")
      return storeUsdcPackActivate(request,env);
    if(url.pathname==="/v1/store/base-usdc-attribution")
      return baseUsdcAttributionHandler(request,env);
    if(url.pathname==="/v1/store/dodo-webhook")
      return storeDodoWebhook(request,env);
    if(url.pathname==="/v2/partner/predge/verify-verdict")
      return verifyPredgePaidVerdictD1(request,env);
    if(url.pathname==="/v1/risk-gate/unified/evaluate")
      return unifiedRiskGateEvaluate(request,env);
    if(url.pathname==="/v1/risk-gate/commercial/evaluate")
      return commercialRiskGateEvaluate(request,env);
    if(url.pathname==="/v1/risk-gate/tiered/evaluate")
      return controlledRiskGateEvaluate(request,env);
    if(request.method==="GET"&&url.pathname==="/v1/risk-gate/tiered/daily")
      return getDailyRiskGate(env,url,request);
    if (request.method === "GET" && url.pathname === "/v1/public/website-derived-news-html" && !url.search) {
      // Reuse the SAME source-neutral page-0 cache as immediate JSON. An HTML
      // cache miss must not force a second 250+ row D1 read when JSON is hot.
      // Preserve the original headers: auth/no-cache readbacks must BYPASS
      // both caches; failure falls back to actual D1, never synthetic news.
      const pageUrl=new URL(request.url);
      pageUrl.pathname="/v1/public/website-derived-news-immediate";
      const pageRequest=new Request(pageUrl.toString(),{
        method:"GET",headers:request.headers
      });
      return publicReadCache(()=>renderDerivedStoriesHtml(env,Date.now(),
        ()=>readPublicFreeD1Cached(pageRequest,async()=>
          await readPublicNewsR2Snapshot(pageRequest,env) ??
          await readDerivedStories(env,Date.now(),0,0,
            eligiblePublicFreeD1CacheRequest(pageRequest)||env?.GEOMACRO_D1_READ_HOTSPOT_V2==="1"),{
            cache:typeof caches!=="undefined"?caches.default:null,
            waitUntil:typeof ctx?.waitUntil==="function"?task=>ctx.waitUntil(task):null,
            swr:env?.GEOMACRO_D1_READ_HOTSPOT_V2==="1",
          })));
    }
    if(request.method==="GET"&&url.pathname==="/v1/public/geomacro-certified-news-severity-gri"&&!url.search){
      // Reuse the exact immediate journal pages consumed by /intelligence;
      // the report calculation is memory-only and never reads retained D1 state.
      const source=async(_runtimeEnv,now)=>readCachedImmediateJournal(now);
      return withPublicEtag(request,await publicReadCache(()=>
        serveSelfCertifiedNewsSeverityGri(env,{now:Date.now(),source})));
    }
    if(request.method==="GET"&&url.pathname==="/v1/public/geomacro-news-severity-risk-indices"&&!url.search){
      // Same immediate journal pages as /intelligence; no D1 continuity read
      // or write is performed when calculating/signing these indicators.
      const source=async(_runtimeEnv,now)=>readCachedImmediateJournal(now);
      return withPublicEtag(request,await publicReadCache(()=>
        serveSnapshotNewsSeverityGri(env,{now:Date.now(),source})));
    }
    if(request.method==="GET"&&url.pathname==="/v1/public/website-derived-news-bundle"&&!url.search)
      return withPublicEtag(request,await publicReadCache(async()=>await readPublicNewsR2Snapshot(request,env) ??
        await readDerivedStoriesBundle(env,Date.now(),
          eligiblePublicFreeD1CacheRequest(request)||env?.GEOMACRO_D1_READ_HOTSPOT_V2==="1")),{
            cacheControl:"public, max-age=60, stale-while-revalidate=300"});
    if(request.method==="GET"&&url.pathname==="/v1/risk-stream/public-teasers"&&!url.search)
      return withPublicEtag(request,await publicReadCache(()=>
        readRiskStreamPublicTeasers(env,Date.now())),{
          cacheControl:"public, max-age=30, stale-while-revalidate=60"});
    // Retired: this public URL exposed private original-page verdicts,
    // source-review clocks and issuer envelopes. Neither browsers, agents
    // nor PREDGE may read internal qualification state.
    if(url.pathname==='/v1/public/intelligence-publications')
      return json({ok:false,error:"NOT_FOUND"},404);
    if(url.pathname==='/v1/internal/intelligence-publications'){
      if(request.method!=='GET')return json({ok:false,error:"NOT_FOUND"},404);
      const newsAuth=await authorizePrivateNewsProof(request,env);
      if(!newsAuth.ok)return json({ok:false,error:newsAuth.error},newsAuth.status);
      return publicSignedNews(env,url.searchParams);
    }
    if (request.method === "GET" && ["/v1/public/website-derived-news","/v1/public/website-derived-news-immediate"].includes(url.pathname)) {
      // Same D1 journal, no additional publisher/storage. Preserve the old
      // envelope and filter for already published browsers during rollout.
      const legacyDelay=url.pathname==="/v1/public/website-derived-news"?15:0;
      // Only deterministic 250-row read pages of the existing 600-row D1
      // journal. No arbitrary SQL offsets or raw publisher payloads.
      const q=url.searchParams;
      const allowMaterialized=eligiblePublicFreeD1MaterializedNewsPageRequest(request)||env?.GEOMACRO_D1_READ_HOTSPOT_V2==="1";
      const allowR2Snapshot=eligiblePublicFreeD1CacheRequest(request);
      if(q.size===0)return withPublicEtag(request,await publicReadCache(async()=>
        (allowR2Snapshot?await readPublicNewsR2Snapshot(request,env):null) ??
        await readDerivedStories(env,Date.now(),0,legacyDelay,
          allowMaterialized)),{
            cacheControl:allowR2Snapshot?"public, max-age=60, stale-while-revalidate=300":"no-store"});
      if(q.size!==1||q.getAll("offset").length!==1||
         !["250","500"].includes(q.get("offset")))
        return json({ok:false,error:"DERIVED_NEWS_PAGE_INVALID",chargeable:false},400);
      return withPublicEtag(request,await publicReadCache(async()=>
        (allowR2Snapshot?await readPublicNewsR2Snapshot(request,env):null) ??
        await readDerivedStories(env,Date.now(),Number(q.get("offset")),legacyDelay,
          allowMaterialized)));
    }
    if (request.method === "GET" && url.pathname === "/v1/public/source-pulse-30m") {
      return publicReadCache(()=>getPublicThreeDomain30MinSourcePulse(env));
    }
    if (request.method === "GET" && url.pathname === "/v1/public/intelligence-overlay") {
      return publicReadCache(()=>getPublicIntelligenceOverlay(env));
    }
    if(request.method==="GET" &&
       url.pathname==="/v1/public/website-lagged-global-risk" && !url.search){
      return getWebsiteLaggedGriHistory(env);
    }
    if (request.method === "GET" && url.pathname === "/v1/public/historical-continuity/global-risk") {
      return getHistoricalGlobalRiskContinuity(env);
    }
    if (request.method === "GET" && url.pathname === "/v1/public/historical-continuity/risk-indices") {
      return getHistoricalRiskIndicesContinuity(env);
    }
    if (request.method === "GET" && parts[0] === "v1" && parts[1] === "public" && parts[2] === "hot-snapshot" && parts.length === 4) {
      return getPublicHotSnapshot(env, decodeURIComponent(parts[3]));
    }

    // Dedicated capability token: this reviewer cannot use the admin writer,
    // partner delivery or paid/hot publication routes with this credential.
    if(url.pathname==='/v1/internal/private-osint-15m')return handlePrivateOsint15m(request,env);
    if(url.pathname==='/v1/internal/low-source-reviews')return handleLowSourceReviews(request,env);
    if(url.pathname==='/v1/internal/source-handoffs')return handlePrivateSourceHandoffs(request,env);
    const auth = authorized(request, env);
    if (!auth.ok) return json({ ok: false, error: auth.error }, auth.status);
    if(request.method==="GET"&&url.pathname==="/v1/internal/risk-gate/predge-daily-ledger")
      return predgeDailyLedgerSummary(env,url);
    if(url.pathname==="/v1/internal/risk-stream/runtime"&&request.method==="GET")
      return json(riskStreamRuntimeStatus(env));
    if(url.pathname==="/v1/internal/risk-stream/readback"&&request.method==="POST")
      return readRiskStreamEventReadback(env,await readJson(request,16_384));
    // Owner-only, signed and signature-verified today-news GRO feed.
    // No public/Predge route or payment can read this private evidence ledger.
    if(url.pathname==="/v1/internal/risk-stream/daily-news-gros"&&
       request.method==="GET")return readDailyNewsGros(request,env);
    // Owner-only review of first-stage Hot50 GROs; the response is unsigned
    // research and cannot authorize a paid delivery or execution.
    if(url.pathname==="/v1/internal/risk-stream/unsigned-news-gros"&&
       request.method==="GET")return readUnsignedDailyNewsGros(request,env);
    if(url.pathname==='/v1/internal/risk-stream/attest'&&request.method==='POST'&&!url.search)
      return attestRiskStreamOriginal(request,env);
    // Private event stream producer; root-admin authenticates BEFORE Queue
    // send. Only the independently signed originals may reach GRO signing.
    if(url.pathname==='/v1/internal/risk-stream/events'&&
       request.method==='POST'&&!url.search){
      const packet=await readJson(request,1024000);
      return enqueueRiskStreamEvents(env,packet);
    }
    // Canonical root-admin authorization applies before either P0-B route.
    // Keep this first among protected handlers for cold-start smoke contract.
    if(url.pathname==='/v1/internal/p0b/status'&&request.method==='GET'){
      // Costly bundle/queue cross-joins are only an explicit root-admin deep
      // parity audit. Default health must not consume repeated D1 scan rows.
      if([...url.searchParams.keys()].some(k=>k!=='deep')||
         (url.searchParams.has('deep')&&url.searchParams.get('deep')!=='1'))
        return json({ok:false,error:'P0B_STATUS_QUERY_INVALID'},400);
      return getP0bIngestionStatus(env,{deep:url.searchParams.get('deep')==='1'});
    }
    if(url.pathname==='/v1/internal/p0b/verify-latest'&&request.method==='POST')
      return verifyLatestP0bCommitted(env);
    if(url.pathname==='/v1/internal/p1/source-health'&&request.method==='GET')
      return p1SourceCoverageHealth(env);
    if(url.pathname==='/v1/internal/p1/source-cell-map'&&request.method==='PUT'){
      try{
        const text=await request.text();
        if(text.length>16000)return json({ok:false,error:"P1_MAPPING_TOO_LARGE"},413);
        return p1UpsertSourceCellMap(env,JSON.parse(text));
      }catch{return json({ok:false,error:"P1_MAPPING_REQUEST_INVALID"},400)}
    }
    if(url.pathname.startsWith('/v1/internal/p0a/'))return handleP0aAdmin(request,env);
    // Owner-only bounded recovery. Existing CAS leases, SHA identities,
    // quota governor and independent B2 readback remain authoritative.
    // This is NOT an unbounded queue flush and never certifies indices.
    if(request.method==="POST"&&url.pathname==="/v1/internal/activation/redrive"&&!url.search){
      const outbox=await drainP0bArchiveOutbox(env,{limit:2});
      const fifo=await drainBacklog(env,{limit:100});
      const r2=await drainR2Fallback(env,{limit:2});
      const acceptable=new Set(["P0B_OUTBOX_REPLAY_OK","P0B_OUTBOX_B2_CIRCUIT_HELD"]);
      return Response.json({ok:acceptable.has(outbox.status)&&
        !["DRAIN_CONFIG_UNAVAILABLE","D1_QUOTA_STATUS_UNAVAILABLE","D1_BACKLOG_READ_UNAVAILABLE","DRAIN_PARTIAL"].includes(fifo.status),
        schema:"geomacro.activation-bounded-redrive.v1",
        outbox:{status:outbox.status,selected:outbox.selected??0,
          archived:outbox.archived??0,failed:outbox.failed??0},
        fifo:{status:fifo.status,selected:fifo.selected??0,
          queued:fifo.count??0,failed:fifo.failed??0},
        r2:{status:r2.status,selected:r2.selected??0,verified:r2.verified??0},
        empty_queue_not_assumed:true,do_not_count_duplicate_dispatches:true,
        no_funds:true},{headers:{"Cache-Control":"private, no-store",
          "X-Content-Type-Options":"nosniff"}});
    }
    if(request.method==="GET"&&url.pathname==="/v1/internal/activation/hot50-census")
      return readHot50ActivationCensus(env);
    if(request.method==="GET"&&url.pathname==="/v1/internal/p0b/parity-manifest")
      return readP0bParityManifest(env,url);

    try {
      // Root-admin-only intake. The payload accepts structured facts, never
      // publisher article bodies, snippets, headlines or HTML.
      if(request.method==="POST"&&url.pathname==="/v1/internal/risk-gate/progressive-facts"&&!url.search){
        const body=await readJson(request,24000);
        if(!body||body.schema!=="geomacro.progressive-fact-batch.v1"||
          !Array.isArray(body.facts)||Object.keys(body).some(k=>!["schema","facts"].includes(k)))
          return json({ok:false,error:"PROGRESSIVE_FACT_BATCH_INVALID"},400);
        try{return json(await admitProgressiveRiskFacts(env,body.facts))}
        catch{return json({ok:false,error:"PROGRESSIVE_FACT_BATCH_REJECTED"},422)}
      }
      if(request.method==="POST"&&url.pathname==="/v1/internal/risk-gate/progressive-observations"&&!url.search){
        const body=await readJson(request,50000);
        if(!body||body.schema!=="geomacro.progressive-observation-projection-request.v1"||
          !Array.isArray(body.observations)||
          Object.keys(body).some(k=>!["schema","observations"].includes(k)))
          return json({ok:false,error:"PROGRESSIVE_OBSERVATION_BATCH_INVALID"},400);
        try{return json(await projectUnverifiedProgressiveObservations(env,body.observations))}
        catch{return json({ok:false,error:"PROGRESSIVE_OBSERVATION_BATCH_REJECTED"},422)}
      }
      // Owner-only GRO evidence status: readiness is NOT a paid/signed object.
      if(request.method==="GET"&&url.pathname==="/v1/internal/gro-evidence/status"&&!url.search)
        return groEvidenceStatus(env);
      // Root-admin-only, noncommercial metadata discovery. Never customer,
      // PREDGE or paid delivery. All lanes come from existing ingested D1 rows.
      if(url.pathname==="/v1/internal/risk-gate/derived-discovery")
        return handleDerivedRiskGateDiscovery(request,env);
      // Owner-only replay of retained, HMAC-verified daily snapshots into 7-day tables.
      if(request.method==="POST"&&url.pathname==="/v1/internal/risk-gate/7d-rollup"&&!url.search){
        let body;
        try{
          const raw=await request.text();
          if(raw.length>64)throw Error("INVALID_SIZE");
          body=JSON.parse(raw||"{}");
        }catch{return json({ok:false,error:"RISK_GATE_7D_ROLLUP_INVALID_REQUEST"},400);}
        if(!body||typeof body!=="object"||Array.isArray(body)||
          Object.keys(body).some(k=>k!=="mode")||
          !["DAILY","BACKFILL"].includes(body.mode??"BACKFILL"))
          return json({ok:false,error:"RISK_GATE_7D_ROLLUP_INVALID_MODE"},400);
        const mode=body.mode??"BACKFILL";
        const receipt=await runUnifiedRiskSevenDayRollup(env,{mode});
        return json({schema:"geomacro.risk-gate-7d-rollup.v1",
          ...receipt,no_funds:true,commercial_activation:false},
          receipt.ok?200:503);
      }
      // Owner-only, strictly bounded current-day canonical reconciliation.
      // Page is the sole permitted input: 18 immutable ID-ordered pages
      // of 12/last 3 real records. No arbitrary target, day, source fetch,
      // payment, signed GRO promotion, private URLs, or HMAC key disclosure.
      if(request.method==="POST"&&
        url.pathname==="/v1/internal/risk-gate/unified-reconcile-page"&&!url.search){
        let body;
        try{
          const raw=await request.text();
          if(raw.length>96)throw Error("INVALID_SIZE");
          body=JSON.parse(raw);
        }catch{return json({ok:false,error:"UNIFIED_RECONCILE_INVALID_REQUEST"},400);}
        if(!body||typeof body!=="object"||Array.isArray(body)||
          Object.keys(body).length!==1||!Number.isInteger(body.page)||
          body.page<0||body.page>17)
          return json({ok:false,error:"UNIFIED_RECONCILE_INVALID_PAGE"},400);
        const receipt=await syncUnifiedRiskSupabase(env,{scope:"CANONICAL_PAGE",page:body.page});
        return json({schema:"geomacro.unified-risk-reconcile-page.v1",
          ok:receipt.ok===true,page:body.page,
          receipt_count:receipt.canonical_page_count??0,
          remote_rows_repaired:receipt.remote_rows_repaired??0,
          remote_hash_readback_verified:receipt.hash_readback_verified===true,
          error:receipt.ok?null:receipt.error,
          no_funds:true,commercial_activation:false},receipt.ok?200:503);
      }
      if(request.method==="GET"&&url.pathname==="/v1/internal/risk-gate/signing-automation"&&!url.search){
        const status=await readGroAutoSigningHealth(env);
        return json(status,status.ok?200:503);
      }
      // Owner-admin-only daily census; no article metadata or customer IDs.
      if(request.method==="GET"&&url.pathname==="/v1/internal/risk-gate/unified-census"&&!url.search){
        const day_utc=new Date().toISOString().slice(0,10);
        const rows=(await env.DB.prepare("SELECT entity_type,COUNT(DISTINCT entity_id) AS entities,SUM(CASE WHEN supabase_synced_at IS NOT NULL THEN 1 ELSE 0 END) AS synced FROM unified_risk_snapshots WHERE day_utc=? AND (entity_type='CORRIDOR' OR entity_id<>'TWN') GROUP BY entity_type").bind(day_utc).all())?.results??[];
        const countries=rows.find(x=>x.entity_type==="COUNTRY");
        const corridors=rows.find(x=>x.entity_type==="CORRIDOR");
        const country_count=Number(countries?.entities??0),corridor_count=Number(corridors?.entities??0);
        const country_synced=Number(countries?.synced??0),corridor_synced=Number(corridors?.synced??0);
        // Owner-only current-day diagnostics: distinguish genuine source
        // generation misses from delayed Supabase SHA synchronisation.
        const attempts=await env.DB.prepare(
          "SELECT COUNT(*) AS attempted_targets, "+
          "SUM(CASE WHEN a.attempt_count>=3 AND NOT EXISTS ("+
          "SELECT 1 FROM unified_risk_snapshots s WHERE s.day_utc=a.day_utc "+
          "AND s.entity_type=a.entity_type AND s.entity_id=a.entity_id) "+
          "THEN 1 ELSE 0 END) AS exhausted_missing "+
          "FROM unified_risk_generation_attempts a WHERE a.day_utc=?"
        ).bind(day_utc).first();
        const pendingIndex=await env.DB.prepare(
          "SELECT COUNT(*) AS pending FROM phase2h_private_raw_news "+
          "INDEXED BY idx_phase2h_risk_country_unindexed_recent "+
          "WHERE risk_country_iso3 IS NULL AND first_ingested_at>=?"
        ).bind(new Date(Date.now()-72*60*60*1000).toISOString()).first();
        // Metadata-only readiness, not proof of Ed25519 signature validity.
        // The per-target Risk Gate must separately verify the pinned signer,
        // exact archive-qualified object hash, current age and all categories.
        const nowIso=new Date().toISOString();
        const [countryHot,corridorHot]=await Promise.all([
          env.DB.prepare(
            "SELECT COUNT(*) AS n FROM country_gro_verified_hot "+
            "WHERE schema_version='gro-1.1' AND generated_at<=? "+
            "AND expires_at>? AND archive_write_acknowledged=1"
          ).bind(nowIso,nowIso).first(),
          env.DB.prepare(
            "SELECT COUNT(*) AS n FROM corridor_gro_verified_hot "+
            "WHERE schema_version='gro-1.1' AND generated_at<=? "+
            "AND expires_at>? AND archive_write_acknowledged=1"
          ).bind(nowIso,nowIso).first(),
        ]);
        const local_complete=country_count===195&&corridor_count===12&&
          country_synced===195&&corridor_synced===12;
        // Never turn yesterday's Supabase sync flag into today's green receipt.
        // Make one bounded fresh remote exact-ID/hash readback only when all
        // local canonical rows already exist; return counts, never private data.
        const remote=local_complete?
          await verifyUnifiedRiskDailyRemoteCensus(env,day_utc):
          {ok:false,error:"UNIFIED_CENSUS_LOCAL_INCOMPLETE"};
        const complete=local_complete&&remote.ok===true&&
          remote.remote_count===207&&remote.remote_hash_matches===207;
        return json({schema:"geomacro.unified-risk-census.v1",ok:true,day_utc,
          country_count,corridor_count,country_synced,corridor_synced,
          d1_generation_missing:Math.max(0,207-country_count-corridor_count),
          supabase_hash_sync_backlog:Math.max(0,
            country_count+corridor_count-country_synced-corridor_synced),
          attempted_targets:Number(attempts?.attempted_targets??0),
          retry_budget_exhausted_missing:Number(attempts?.exhausted_missing??0),
          recent_original_country_index_pending:Number(pendingIndex?.pending??0),
          current_hot_country_gro_candidate_count:Number(countryHot?.n??0),
          current_hot_corridor_gro_candidate_count:Number(corridorHot?.n??0),
          hot_gro_counts_are_crypto_verified:false,
          scoring_requires_pinned_current_ed25519_gro:true,
          expected:{country:195,corridor:12,total:207},
          supabase_live_readback_verified:complete,
          remote_count:remote.ok===true?remote.remote_count:0,
          remote_hash_matches:remote.ok===true?remote.remote_hash_matches:0,
          remote_readback_status:remote.ok===true?"MATCHED":"INCOMPLETE_OR_UNAVAILABLE",
          complete,commercial_activation:false});
      }
      // Owner-admin-only, exact three-target production acceptance.
      // Not a customer route, no credits/payments or original article bodies.
      // Idempotent one-snapshot-per-target/day prevents repeated provider pulls.
      if(request.method==="POST"&&url.pathname==="/v1/internal/risk-gate/unified-acceptance"&&!url.search){
        const targets=[{type:"COUNTRY",id:"TWN"},{type:"COUNTRY",id:"CHN"},
          {type:"CORRIDOR",id:"bab-el-mandeb"}];
        const receipts=[];
        for(const target of targets){
          try{
            const r=await generateUnifiedSnapshot(env,target);
            receipts.push({target,ok:true,day_utc:r.snapshot.day_utc,
              categories_present:Object.keys(r.snapshot.categories).length===3,
              risk_unverified_safe:r.snapshot.tiers.core.gate_decision==="GATE_INSUFFICIENT_EVIDENCE"||
                r.snapshot.tiers.core.gate_decision==="GATE_HOLD",
              snapshot_integrity_verified:true,existing:r.existing});
          }catch(error){
            const rawCode=String(error?.message??"");
            const errorCode=/^[A-Z][A-Z0-9_]{2,80}$/.test(rawCode)
              ?rawCode:"UNIFIED_CANARY_TARGET_FAILED";
            receipts.push({target,ok:false,error:errorCode});
          }
        }
        // Protect acceptance against a large unrelated daily D1 backlog:
        // upsert and independently remote-SHA-verify THESE 3 real HMAC
        // snapshots, even if the D1 synced flag already exists. General
        // backlog stays bounded in the regular five-minute sync lane.
        const sync=await syncUnifiedRiskSupabase(env,{scope:"CANARY_EXACT"});
        // Re-read the exact target rows after remote hash verification.
        // No source fetch occurs on an existing valid daily snapshot.
        for(const row of receipts.filter(x=>x.ok)){
          try{
            const check=await generateUnifiedSnapshot(env,row.target);
            row.supabase_synced=check.supabase_synced===true;
            row.snapshot_integrity_verified=!!check.audit_proof;
          }catch(error){
            const rawCode=String(error?.message??"");
            row.ok=false;row.supabase_synced=false;
            row.error=/^[A-Z][A-Z0-9_]{2,80}$/.test(rawCode)
              ?rawCode:"UNIFIED_CANARY_TARGET_READBACK_FAILED";
          }
        }
        // Exercise the production customer route handler with the existing
        // private tiered credential, without transmitting it over the network.
        let authenticated_unified_api_200=false;
        let authenticated_unified_api_error=null;
        const privateToken=String(env.RISK_GATE_TIERED_TOKEN??"");
        if(/^[a-f0-9]{64}$/.test(privateToken)){
          try{
            const inProcess=new Request(new URL("/v1/risk-gate/unified/evaluate",request.url),{
              method:"POST",headers:{"Authorization":"Bearer "+privateToken,
                "Content-Type":"application/json"},
              body:JSON.stringify({target_type:"COUNTRY",target_id:env.RISK_GATE_COUNTRY_SCOPE==="HOT50"?"CHN":"TWN",
                client_policy:"STRICT"})});
            const probe=await unifiedRiskGateEvaluate(inProcess,env);
            const body=await probe.json();
            const code=String(body?.error??"");
            if(/^[A-Z0-9_]{1,100}$/.test(code))authenticated_unified_api_error=code;
            authenticated_unified_api_200=probe.status===200&&body.ok===true&&
              body.execution_authorized===false&&
              ["GATE_INSUFFICIENT_EVIDENCE","GATE_HOLD","GATE_PASS","GATE_BLOCKED"].includes(body?.tiers?.core?.gate_decision)&&
              Object.keys(body.categories??{}).length===3&&
              /^hmac_sha256:[a-f0-9]{64}$/.test(body?.audit_proof?.signature??"");
          }catch{/* no successful proof */}
        }
        const ok=receipts.every(x=>x.ok&&x.categories_present&&
          x.snapshot_integrity_verified&&x.supabase_synced)&&
          sync.ok&&authenticated_unified_api_200;
        return json({ok,schema:"geomacro.unified-risk-production-acceptance.v1",
          authenticated_unified_api_200,
          authenticated_unified_api_error,
          checked_targets:receipts,protected_supabase_sync:{
            ok:sync.ok,synced:sync.synced??0,error:sync.error??null,
            hash_readback_verified:sync.hash_readback_verified===true||
              sync.ok&&sync.synced===0&&receipts.every(x=>x.supabase_synced)},
          no_funds:true,commercial_activation:false},ok?200:503);
      }
      // Canonical admin-only original observation intake. No public, partner,
      // PREDGE, scoring, signing or x402 route is modified or reused.
      // Same root-admin auth as private raw news. Never public or paid.
      if(request.method==="GET"&&
         url.pathname==="/v1/internal/phase2h-raw-archive-export-v2")
        return phase2hPrivateRawArchiveExportV2(env,url.searchParams);
      if(request.method==="POST"&&!url.search&&
         url.pathname==="/v1/internal/phase2h-raw-object-ref/batch")
        return phase2hPrivateRawObjectReferencesBatchGet(
         env,await readJson(request,4096));
      // Admin-authenticated exact-ID proof of one private R2 pointer or a
      // not-yet-migrated legacy D1 row. Never publicly addressable.
      if(request.method==="GET"&&
         url.pathname==="/v1/internal/phase2h-raw-object-ref")
        return phase2hPrivateRawObjectReferenceGet(env,url.searchParams);
      if(url.pathname==="/v1/internal/phase2h-raw-news"){
        if(request.method==="GET")return phase2hPrivateRawGet(env,url.searchParams);
        if(request.method==="PUT"&&!url.search){
          const body=await readJson(request,240000);
          if(body.schema==="geomacro.phase2h.private-raw-batch.v1")
            return phase2hPrivateRawPut(env,body);
          if(body.schema==="geomacro.phase2h.b2-archive-ack.v1"||
             body.schema==="geomacro.phase2h.b2-first-archive-ack.v2")
            return phase2hPrivateRawMarkArchived(env,body);
        }
        return json({ok:false,error:"PRIVATE_RAW_METHOD_INVALID"},405);
      }
      if(request.method==="PUT"&&url.pathname==="/v1/internal/unified-events"&&!url.search){
        const body=await readJson(request,1048576);
        return putUnifiedEvents(env,body);
      }
      if(request.method==="GET"&&url.pathname==="/v1/internal/unified-events/archive"){
        const limit=Number(url.searchParams.get("limit")||"500");
        return exportUnifiedEvents(env,limit);
      }
      if(request.method==="POST"&&url.pathname==="/v1/internal/unified-events/archive-slot"&&!url.search){
        return reserveUnifiedEventArchiveSlot(env,await readJson(request,1024));
      }
      if(request.method==="POST"&&url.pathname==="/v1/internal/unified-events/archive-verify"&&!url.search){
        return verifyUnifiedB2Archive(env,await readJson(request,2048));
      }
      if(request.method==="PUT"&&url.pathname==="/v1/internal/unified-events/archive-ack"&&!url.search){
        const body=await readJson(request,64000);
        return ackUnifiedEventsArchive(env,body);
      }
      if(request.method==='GET'&&url.pathname==='/v1/internal/website-derived-news-bundle'&&!url.search){
        const direct=await readDerivedStoriesBundle(env,Date.now(),false);
        const headers=new Headers(direct.headers);
        headers.set('Cache-Control','private, no-store');
        headers.set('X-GeoMacro-Origin-Readback','d1-canonical');
        return new Response(direct.body,{status:direct.status,headers});
      }
      if(url.pathname==='/v1/internal/news-intake-policy'&&!url.search){
        if(request.method==='GET')return readNewsIntakePolicy(env);
        if(request.method==='PUT')return storeNewsIntakePolicy(env,await readJson(request,1024));
      }
      if(url.pathname==="/v1/internal/macro-fastlane"&&!url.search){
        if(request.method==="GET")return json({ok:true,state:await loadMacroState(env)});
        if(request.method==="PUT")return storeMacroState(env,await readJson(request,MACRO_FASTLANE_BODY_MAX_BYTES));
      }
      if(request.method==="PUT"&&url.pathname==="/v1/public-news-r2-snapshot"&&!url.search)
        return publishPublicNewsR2Snapshot(env,await readJson(request,PUBLIC_NEWS_R2_MAX_BYTES));
      if(request.method==='GET'&&url.pathname==='/v1/internal/corridor-pipeline-health'&&!url.search)
        return corridorWatchRead(env);
      if(request.method==='GET'&&url.pathname==='/v1/internal/corridor-7d-cache-status'&&!url.search)
        return corridorSevenDayStatus(env);
      if(request.method==='GET'&&url.pathname==='/v1/internal/news-product-factory')
        return readNewsProductFactory(env,url.searchParams);
      // Separate, authenticated native-link corridor ledger; intentionally no
      // public/website, PREDGE, private OSINT, x402 or signed-risk exposure.
      if(url.pathname==="/v1/internal/corridor-native-news"){
        if(request.method==="PUT"&&!url.search)
          return putPrivateCorridorNativeNews(env,await readJson(request,112*1024));
        if(request.method==="GET")
          return readPrivateCorridorNativeNews(env,url.searchParams);
        return json({ok:false,error:"CORRIDOR_NATIVE_METHOD_INVALID",chargeable:false},405);
      }
      // CryptoCompare individual indexed links and five-part metadata research;
      // existing admin authorization above, never a public/Risk Gate endpoint.
      if(url.pathname==="/v1/internal/corridor-crypto-individual-research"){
        if(request.method==="PUT"&&!url.search)
          return putPrivateCryptoNewsResearch(env,await readJson(request,100*1024));
        if(request.method==="GET")
          return readPrivateCryptoNewsResearch(env,url.searchParams);
        return json({ok:false,error:"CRYPTO_NEWS_PRIVATE_METHOD_INVALID",
          chargeable:false},405);
      }
      // Non-commercial pricing-variant Risk Gate evidence only. This endpoint
      // remains BEHIND existing internal admin authentication. Never used as
      // paid Risk Gate or for partner PREDGE inference.
      // D1-native corridor-first strategic polling + authenticated, no-credit
      // JIT evidence preflight. Not a customer charge or GRO signature.
      // Separate GDELT event-index signal intake (auth-protected);
      // CAMEO/index data never becomes a verified event or paid Risk Gate.
      if(url.pathname==="/v1/internal/risk-gate/gdelt-continuity"){
        if(request.method==="GET")
          return readPrivateRiskGateGdeltContinuity(env);
        return json({ok:false,error:"RG_GDELT_CONTINUITY_METHOD_INVALID"},405);
      }
      if(url.pathname==="/v1/internal/risk-gate/gdelt-batch-receipt"){
        if(request.method==="GET")
          return readPrivateRiskGateGdeltBatchReceipt(env,url.searchParams);
        return json({ok:false,error:"RG_GDELT_BATCH_RECEIPT_METHOD_INVALID"},405);
      }
      if(url.pathname==="/v1/internal/risk-gate/gdelt-event-index"){
        if(request.method==="PUT"&&!url.search)
          return putPrivateRiskGateGdelt(env,await readJson(request,32*1024));
        if(request.method==="GET")
          return readPrivateRiskGateGdelt(env,url.searchParams);
        return json({ok:false,error:"RG_GDELT_PRIVATE_METHOD_INVALID",chargeable:false},405);
      }
      if(url.pathname==="/v1/internal/risk-gate/corridor-first-tick"){
        if(request.method==="POST"&&!url.search)
          return tickPrivateStrategicRiskGate(env);
        return json({ok:false,error:"RG_STRATEGIC_METHOD_INVALID",chargeable:false},405);
      }
      if(url.pathname==="/v1/internal/risk-gate/jit"){
        if(request.method==="GET")
          return readPrivateRiskGateJit(env,url.searchParams);
        return json({ok:false,error:"RG_JIT_METHOD_INVALID",chargeable:false},405);
      }
      if(url.pathname==="/v1/internal/corridor-risk-gate-source-pack"){
        if(request.method==="POST"&&!url.search)
          return materializeCanonicalRiskGateSourcePack(env);
        if(request.method==="PUT"&&!url.search)
          return putPrivateRiskGateSourcePack(env,await readJson(request,32*1024));
        if(request.method==="GET")
          return readPrivateRiskGateSourcePack(env,url.searchParams);
        return json({ok:false,error:"RG_SOURCE_PACK_METHOD_INVALID",chargeable:false},405);
      }
      if(url.pathname==="/v1/internal/corridor-official-reference"){
        if(request.method==="PUT"&&!url.search)
          return putOfficialCorridorReference(env,await readJson(request,96*1024));
        if(request.method==="GET")
          return readOfficialCorridorReference(env,url.searchParams);
        return json({ok:false,error:"CORRIDOR_OFFICIAL_REFERENCE_METHOD_INVALID",chargeable:false},405);
      }
      // Private evidence-backed research, only after existing admin authorization.
      if(url.pathname==="/v1/internal/corridor-private-research"){
        if(request.method==="PUT"&&!url.search)
          return putPrivateCorridorResearch(env,await readJson(request,100*1024));
        if(request.method==="GET")
          return getPrivateCorridorResearch(env,url.searchParams);
        return json({ok:false,error:"CORRIDOR_PRIVATE_RESEARCH_METHOD_INVALID",chargeable:false},405);
      }
      if(request.method==="PUT"&&url.pathname==="/v1/reusable-source-news"&&!url.search)
        return publishReusableSourceNews(env,await readJson(request,96*1024));
      if(request.method==="PUT"&&url.pathname==="/v1/internal/telegram-export-derived-json"&&!url.search)
        return writeOwnerTelegramExportJson(env,await readJson(request,50_000));
      if(request.method==="GET"&&url.pathname==="/v1/internal/telegram-export-derived-json")
        return privateOwnerTelegramExportJson(env,url.searchParams);
      if(request.method==="GET"&&url.pathname==="/v1/internal/telegram-research-json")
        return readPrivateTelegramResearchJson(env,url.searchParams);
      if(request.method==="GET"&&url.pathname==="/v1/internal/telegram-free-live-research-json")
        return readPrivateTelegramFreeLiveJson(env,url.searchParams);
      if(url.pathname==='/v1/intelligence-inputs/automated'){
        if(request.method==='GET')return getAutomatedInputs(env,url.searchParams);
        if(request.method==='PUT'&&!url.search)return putAutomatedInputs(env,await readJson(request,300_000));
      }
      // Private, strong control-plane bearer only: signed automated research
      // triage scores never appear on public, x402, PREDGE or website routes.
      if(url.pathname==='/v1/internal/signed-news-scores'){
        if(request.method==='GET')return getInternalNewsScores(env,url.searchParams);
        if(request.method==='PUT'&&!url.search)return putInternalNewsScores(env,await readJson(request,300_000));
      }
      // Inherits existing strong CONTROL_PLANE_TOKEN auth; deliberately
      // excluded from all public and partner routes.
      if(request.method==="GET"&&url.pathname==="/v1/internal/source-directory" )
        return getPrivateLegacySourceDirectory(env,url.searchParams);
      if(request.method==="GET"&&url.pathname==="/v1/internal/source-directory-coverage")
        return getPrivateLegacySourceDirectoryCoverage(env,url.searchParams);
      if(request.method==='POST'&&url.pathname==='/v1/security/budget'&&!url.search){
        const receipt=await consumeCentralSecurityBudget(env.DB,await readJson(request,256));
        return json(receipt,receipt.allowed?200:429);
      }
      if(request.method==="PUT"&&url.pathname==="/v1/automated-finds"&&!url.search)
        return putAutomatedFinds(env,await readJson(request,300_000));
      if (
        request.method === "GET" &&
        parts[0] === "v1" &&
        parts[1] === "country-gro-hot" &&
        parts.length === 3
      ) return getCountryGroVerifiedHot(env, parts[2].toUpperCase(), url);
      if (
        request.method === "GET" &&
        parts[0] === "v1" &&
        parts[1] === "hot-snapshot-anchor" &&
        parts[2] === "global-risk" &&
        parts.length === 3
      ) return getGlobalRiskB2Anchor(env);
      if (request.method === "GET" && url.pathname === "/v1/b2-quota/status") {
        return json(await readB2AccountQuota(env.DB));
      }
      if (request.method === "POST" && url.pathname === "/v1/b2-quota/reserve") {
        const body = await readJson(request, 1024);
        const receipt = await reserveB2AccountQuota(env.DB, body);
        return json(receipt, receipt.ok ? 200 : 429);
      }
      if(request.method==="GET"&&url.pathname==="/v1/internal/website-derived-news-origin"){
        // Authenticated direct canonical D1, NOT public Cache API, R2,
        // materialized pages or CDN-key aliases. Protected acceptance alone.
        const q=url.searchParams;
        if(q.size!==1||q.getAll("offset").length!==1||
           q.get("offset")!=="500"||url.search!=="?offset=500")
          return json({ok:false,error:"CANONICAL_READBACK_OFFSET_INVALID"},400);
        const direct=await readDerivedStories(env,Date.now(),500,0,false);
        if(direct.headers.has("X-GeoMacro-Public-Offload"))
          return json({ok:false,error:"CANONICAL_READBACK_OFFLOAD_FORBIDDEN"},503);
        const headers=new Headers(direct.headers);
        headers.set("Cache-Control","no-store");
        headers.set("X-GeoMacro-Origin-Readback","d1-canonical");
        return new Response(direct.body,{status:direct.status,headers});
      }
      if(request.method==="PUT"&&url.pathname==="/v1/internal/public-news-page-refresh"&&!url.search){
        // Owner authenticated, public-only, no new publisher source fetch
        // or D1 event write. Output is metadata-only, no raw/source data.
        try{
          const receipt=await refreshMaterializedNewsPages(env,Date.now());
          const accepted=["MATERIALIZED_ALREADY_CURRENT","MATERIALIZED_COMMIT_VERIFIED"]
            .includes(receipt.status);
          return json({ok:accepted,
            schema:"geomacro.public-derived-materialization-refresh.v1",
            state:receipt.status,pages:receipt.pages,
            read_queries:receipt.producer_read_queries,
            canonical_count:receipt.canonical_rows,
            publisher_sources_polled:0,publisher_events_inserted:0,
            b2_requests:0,signed_products_created:0},accepted?200:409);
        }catch(error){
          return json({ok:false,error:error?.message==="MATERIALIZED_JOURNAL_OVER_CAP_OR_INVALID"?
            "MATERIALIZED_JOURNAL_OVER_CAP":"MATERIALIZED_REFRESH_UNAVAILABLE",
            publisher_sources_polled:0,publisher_events_inserted:0,b2_requests:0},503);
        }
      }
      if (request.method === "PUT" && url.pathname === "/v1/website-derived-news" && !url.search) {
        const batch = await readJson(request, 64 * 1024);
        return publishDerivedStories(env, batch);
      }
      if (request.method !== "PUT") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
      if (parts[0] === "v1" && parts[1] === "hot-snapshot" && parts.length === 3) {
        const body = await readJson(request, MAX_HOT_SNAPSHOT_BODY_BYTES);
        return await putPublicHotSnapshot(env, decodeURIComponent(parts[2]), body);
      }
      const body = await readJson(request);

      if (parts[0] === "v1" && parts[1] === "control" && parts.length === 3) {
        return putControl(env, decodeURIComponent(parts[2]), body);
      }
      if (parts[0] === "v1" && parts[1] === "source" && parts.length === 3) {
        return putSource(env, decodeURIComponent(parts[2]), body);
      }
      if (parts[0] === "v1" && parts[1] === "country-domain" && parts.length === 4) {
        return putCountryDomain(env, parts[2].toUpperCase(), parts[3].toLowerCase(), body);
      }
      if (parts[0] === "v1" && parts[1] === "gro-index" && parts.length === 3) {
        return putRiskIndex(env, decodeURIComponent(parts[2]), body);
      }
      if (parts[0] === "v1" && parts[1] === "checkpoint" && parts.length === 4) {
        return putCheckpoint(env, decodeURIComponent(parts[2]), decodeURIComponent(parts[3]), body);
      }
      return json({ ok: false, error: "NOT_FOUND" }, 404);
    } catch (error) {
      const code = error instanceof Error ? error.message : "CONTROL_PLANE_FAILURE";
      const clientError = /^(BODY_|INVALID_|MISSING_|VALUE_|METADATA_|DURABLE_|HOT_SNAPSHOT_|B2_QUOTA_KIND_|B2_QUOTA_WORKFLOW_)/.test(code);
      if (!clientError) console.error("[control-plane] request failed", code);
      return json({ ok: false, error: clientError ? code : "CONTROL_PLANE_FAILURE" }, clientError ? 400 : 500);
    }
  },
};
