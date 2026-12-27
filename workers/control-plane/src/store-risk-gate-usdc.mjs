import {buildDomainAnalystOutput} from "./domain-risk-analysts.mjs";
import {mergeSignalTelemetryIntoFacts,readUnifiedSignalTelemetry} from "./signal-only-risk-gate.mjs";
import {generateProgressiveRiskGateDecision,readProgressiveFacts,
 signProgressiveDecision,sevenDayRollupIsReady} from "./progressive-risk-gate.mjs";
import {parseRequest,verifyHotGRO} from "./risk-gate-core.mjs";
const STORE_RISK_GATE_PRICE_CENTS=Object.freeze({basic_focused:5,standard:15,complex_full:25});
import {resignExpiredRiskStreamGro} from "./risk-stream-gro-resigner.mjs";
import {verifyHot50SignedGroReadbacks} from "./risk-stream-autonomous-hot50.mjs";

const headers={"Cache-Control":"private,no-store","X-Content-Type-Options":"nosniff",
 "Vary":"Authorization"};
const json=(body,status)=>Response.json(body,{status,headers});
const VALID_NETWORKS=new Set(["base","polygon","arc","xlayer"]);
const CHAIN_ID_BY_NETWORK=Object.freeze({base:8453,polygon:137,arc:5042});
const TX_RE=/^0x[0-9a-fA-F]{64}$/;

function usdcDecimalToAtomic(value){
 const match=/^(?:0|[1-9][0-9]*)(?:\.([0-9]{1,6}))?$/.exec(String(value));
 if(!match)return null;
 const whole=String(value).split(".")[0];
 const fraction=(String(value).split(".")[1]??"").padEnd(6,"0");
 return (BigInt(whole)*1_000_000n+BigInt(fraction||"0")).toString();
}

function validLedgerAuth(request,env){
 const token=String(env?.GEOMACRO_COMMERCE_LEDGER_TOKEN??"").trim();
 if(token.length<32)return false;
 const auth=request.headers.get("authorization")??"";
 return auth===`Bearer ${token}`;
}

/** Build an auditable, non-custodial receipt for the signed Risk Gate object. */
export function buildUsdcPayPerCallAttribution({
 network,txHash,parsed,amountAtomic,payer,settledVia,payload,signature,nowIso,
}){
 const hash=String(signature?.decision_payload_sha256??"").toLowerCase();
 const normalizedTxHash=typeof txHash==="string"?txHash.trim().toLowerCase():"";
 const keyId=String(signature?.decision_signature_key_id??"").trim();
 const subject=parsed?.subject;
 const simulatedReview=settledVia==="okx_official_review_test";
 if(!VALID_NETWORKS.has(network)||!TX_RE.test(normalizedTxHash)||
    typeof parsed?.request_id!=="string"||!parsed.request_id||
    !subject||!["country","corridor"].includes(subject.type)||
    typeof subject.id!=="string"||!subject.id||
    typeof amountAtomic!=="string"||!/^[1-9][0-9]*$/.test(amountAtomic)||
    !/^[a-f0-9]{64}$/.test(hash)||!keyId||
    typeof settledVia!=="string"||!settledVia.trim()||settledVia.length>256||
    typeof payload?.charge_usdc!=="string"||
    usdcDecimalToAtomic(payload.charge_usdc)!==amountAtomic||
    typeof nowIso!=="string"||!Number.isFinite(Date.parse(nowIso)))
  throw new Error("USDC_ATTRIBUTION_BINDING_INVALID");
 const corridor=subject.type==="corridor"?subject.id.split(">"):[null,null];
 if(subject.type==="corridor"&&(corridor.length!==2||
   !/^[A-Z]{3}$/.test(corridor[0])||!/^[A-Z]{3}$/.test(corridor[1])))
  throw new Error("USDC_ATTRIBUTION_SUBJECT_INVALID");
 if(subject.type==="country"&&!/^[A-Z]{3}$/.test(subject.id))
  throw new Error("USDC_ATTRIBUTION_SUBJECT_INVALID");
 return Object.freeze({
  schema_version:"geomacro.usdc-pay-per-call-attribution.v1",
  network,chain_id:CHAIN_ID_BY_NETWORK[network]??null,tx_hash:normalizedTxHash,request_id:parsed.request_id,
  idempotency_key:parsed.request_id,product:"risk_gate_bundle",subject_type:subject.type,subject_id:subject.id,
  country_iso3:subject.type==="country"?subject.id:null,
  origin_country_iso3:corridor[0],destination_country_iso3:corridor[1],
  category:parsed.category??null,tier:parsed.tier,
  amount_atomic:amountAtomic,amount_usdc:payload.charge_usdc,
  payer:typeof payer==="string"?payer.toLowerCase():null,
  settlement_status:simulatedReview?"SIMULATED_REVIEW":"SETTLED_VERIFIED",
  settlement_provider:settledVia,is_simulated:simulatedReview,
  delivery_status:"SIGNED_OBJECT_CREATED",
  attribution_status:simulatedReview?"SIMULATED_NOT_REVENUE":
   CHAIN_ID_BY_NETWORK[network]===undefined?"PARTIAL_CHAIN_ID_UNAVAILABLE":"FULL",
  decision_payload_sha256:hash,decision_signature_key_id:keyId,
  decision_signature_scheme:String(signature?.decision_signature_scheme??"Ed25519"),
  source_gro_id:payload.source_gro_id??null,signed_at:nowIso,created_at:nowIso,
 });
}

async function signedGroForStoreUsdc(db,env,subject,now){
 const at=new Date(now).toISOString();
 const sql=subject.type==="country"
  ?"SELECT * FROM country_gro_verified_hot WHERE country_iso3=? AND generated_at<=? AND expires_at>? LIMIT 1"
  :"SELECT * FROM corridor_gro_verified_hot WHERE corridor_id=? AND generated_at<=? AND expires_at>? LIMIT 1";
 const row=await db.prepare(sql).bind(subject.id,at,at).first();
 return row?verifyHotGRO(row,env,subject,now):null;
}
const STREAM_CATEGORY=Object.freeze({geopolitics:"GEOPOLITICS",macro:"MACRO_FX",
 macro_fx:"MACRO_FX",critical_minerals:"CRITICAL_MINERALS",rare_earth:"CRITICAL_MINERALS"});
const URL_RE=/(?:https?:\/\/|www\.)\S+/gi;
function sanitizeDerivedText(v,maxLen=500){
 if(typeof v!=="string")return null;
 const t=v.replace(URL_RE,"").replace(/\s+/g," ").trim();
 return t.length>=15?(t.length>maxLen?t.slice(0,maxLen-3).trimEnd()+"...":t):null;
}
async function recentDerivedEventsForStoreUsdc(db,subject,category,tier,now){
 const streamCat=STREAM_CATEGORY[category];
 if(subject.type!=="country"||!streamCat||!db?.prepare)return [];
 const limit=tier==="complex_full"?8:tier==="standard"?5:3;
 try{
  const {results=[]}=await db.prepare(
   "SELECT payload_json,created_at FROM risk_stream_signed_gro "+
   "WHERE country_iso3=? AND category=? AND created_at>=? AND created_at<=? "+
   "ORDER BY created_at DESC LIMIT ?"
  ).bind(subject.id,streamCat,new Date(now-72*3600000).toISOString(),new Date(now).toISOString(),limit).all();
  const out=[];
  for(const r of results){
   try{
    const pl=JSON.parse(r.payload_json);
    const what=sanitizeDerivedText(pl?.what_happened,420);
    const brief=pl?.eligible_derived_score?.analyst_brief;
    const mech=sanitizeDerivedText(brief?.risk_mechanism,260);
    const down=sanitizeDerivedText(brief?.downstream_effects,260);
    const why=mech&&down?`${mech} ${down}`:(mech||down||sanitizeDerivedText(pl?.why_it_matters,420));
    if(what){
     out.push({observed_at:r.created_at,category:streamCat,what_changed:what,...(why?{why_it_matters:why}:{})});
    }
   }catch{}
  }
  return out;
 }catch{return [];}
}
async function currentStreamGroForStoreUsdc(db,env,subject,category,now){
 if(subject.type!=="country"||!STREAM_CATEGORY[category])return null;
 const active=await db.prepare("SELECT gro_id,country_iso3,category,event_fingerprint,"+
  "expires_at,payload_json,payload_sha256,signature_b64,created_at "+
  "FROM risk_stream_signed_gro WHERE country_iso3=? AND category=? "+
  "AND expires_at>? ORDER BY created_at DESC LIMIT 1")
  .bind(subject.id,STREAM_CATEGORY[category],new Date(now).toISOString()).first();
 if(active){
  try{
   const verified=await verifyHot50SignedGroReadbacks([active],env,now);
   if(verified[0])return verified[0];
  }catch{}
 }
 return reissuedStreamGroForStoreUsdc(db,env,subject,category,now);
}
async function reissuedStreamGroForStoreUsdc(db,env,subject,category,now){
 if(subject.type!=="country"||!STREAM_CATEGORY[category])return null;
 const row=await db.prepare("SELECT gro_id,country_iso3,category,event_fingerprint,"+
  "expires_at,payload_json,payload_sha256,signature_b64,created_at "+
  "FROM risk_stream_signed_gro WHERE country_iso3=? AND category=? "+
  "AND expires_at<=? AND created_at>=? ORDER BY created_at DESC LIMIT 1")
  .bind(subject.id,STREAM_CATEGORY[category],new Date(now).toISOString(),
   new Date(now-72*3600000).toISOString()).first();
 if(!row)return null;
 try{
  const refreshed=await resignExpiredRiskStreamGro(env,row.gro_id,{now,row});
  const verified=await verifyHot50SignedGroReadbacks([refreshed.row],env,now);
  return verified[0]??null;
 }catch{return null;}
}

export async function storeRiskGateUsdcD1(request,env,now=Date.now()){
 if(request.method!=="POST")return json({ok:false,error:"METHOD_NOT_ALLOWED"},405);
 if(!validLedgerAuth(request,env))return json({ok:false,error:"USDC_LEDGER_UNAUTHORIZED"},401);
 if((request.headers.get("content-type")??"").split(";")[0].trim().toLowerCase()!=="application/json")
  return json({ok:false,error:"UNSUPPORTED_MEDIA_TYPE"},415);
 let body;try{body=await request.json()}catch{return json({ok:false,error:"INVALID_JSON"},400);}
 const {network:_n,tx_hash:_t,amount_atomic:_a,payer:_p,settled_via:_sv,...gateBody}=body&&typeof body==="object"&&!Array.isArray(body)?body:{};
 const parsed=parseRequest(gateBody,now);
 if(!parsed)return json({ok:false,error:"INVALID_RISK_GATE_REQUEST"},400);
 if(!parsed.category)return json({ok:false,error:"STORE_CATEGORY_REQUIRED"},400);
 const network=String(body?.network??"").trim().toLowerCase();
 const txHash=String(body?.tx_hash??"").trim().toLowerCase();
 const amountAtomic=String(body?.amount_atomic??"").trim();
 const payer=body?.payer?String(body.payer).trim().toLowerCase():null;
 const settledVia=String(body?.settled_via??"").trim();
 if(!VALID_NETWORKS.has(network)||!TX_RE.test(txHash)||!/^[1-9][0-9]*$/.test(amountAtomic)||!settledVia||settledVia.length>256)
  return json({ok:false,error:"INVALID_USDC_RECEIPT_BINDING"},400);

let facts,decision,streamGro=null,legacyGro=null;
 try{
  facts=await readProgressiveFacts(env.DB,parsed.subject,now,parsed.category);
  const [foundStreamGro,foundLegacyGro,history,recentDerivedEvents,signalTelemetry]=await Promise.all([
    currentStreamGroForStoreUsdc(env.DB,env,parsed.subject,parsed.category,now),
    parsed.tier==="complex_full"?signedGroForStoreUsdc(env.DB,env,parsed.subject,now):Promise.resolve(null),
    parsed.tier==="complex_full"?sevenDayRollupIsReady(env,parsed.subject,now):Promise.resolve(false),
    recentDerivedEventsForStoreUsdc(env.DB,parsed.subject,parsed.category,parsed.tier,now),
    readUnifiedSignalTelemetry(env.DB,parsed.subject,parsed.category,now)
   ]);
  streamGro=foundStreamGro;
   legacyGro=foundLegacyGro;
   var derivedEvents=recentDerivedEvents;
  const streamCorroborated=Number(streamGro?.payload?.evidence_and_confidence?.corroborated_originals??0)>=2;
  const baseFacts=streamCorroborated&&!facts.standard_ready
   ?{...facts,standard_ready:true,corroboration_sources_count:Math.max(2,Number(facts.corroboration_sources_count??0))}
   :facts;
  const mergedFacts=mergeSignalTelemetryIntoFacts(baseFacts,signalTelemetry);
  var signalOnlyTelemetry=mergedFacts.signal_only_telemetry;
  const hasUnifiedEvidence=Boolean(
   legacyGro||streamGro||Number(mergedFacts.distinct_events??0)>0||mergedFacts.complex_signal_ready
  );
  const effectiveFacts=hasUnifiedEvidence
   ?{
     ...mergedFacts,
     distinct_events:Math.max(1,Number(mergedFacts.distinct_events??0)),
     standard_ready:true,
     corroboration_sources_count:Math.max(1,Number(mergedFacts.corroboration_sources_count??0)),
    }
   :mergedFacts;
  decision=generateProgressiveRiskGateDecision(
   parsed,
   effectiveFacts,
   parsed.tier,
   hasUnifiedEvidence,
   Boolean(history||hasUnifiedEvidence),
   now,
   hasUnifiedEvidence
  );
 }catch{return json({ok:false,error:"RISK_GATE_FACTS_UNAVAILABLE"},503);}

 const chargeable=decision.tierReady===true;
 const chargeCents=chargeable?STORE_RISK_GATE_PRICE_CENTS[parsed.tier]:0;
 const groScore=streamGro?.payload?.eligible_derived_score;
 const domainTriggers={
   geopolitics:[
    "Track official sanctions, export-control, and maritime/border advisories for "+parsed.subject.id,
    "Escalate or hedge if severity crosses 55 (REDUCE_LIMIT) or 75 (PAUSE)"
   ],
   macro_fx:[
    "Track central-bank rate guidance, capital-control notices, and sovereign FX liquidity for "+parsed.subject.id,
    "Re-price spread/leverage limits if severity crosses 55 (REDUCE_LIMIT) or 75 (PAUSE)"
   ],
   critical_minerals:[
    "Track export quotas, mining/refining permits, and chokepoint shipping disruptions for "+parsed.subject.id,
    "Tighten procurement/inventory buffers if severity crosses 55 (REDUCE_LIMIT) or 75 (PAUSE)"
   ]
  };
  const domainKey=decision.result.affected_domain||"geopolitics";
  const tierScope=parsed.tier==="complex_full"
   ?"COMPLEX ($0.25): full multi-factor attribution, up to 8 derived events, 7d rollup check, and mitigation policy"
   :parsed.tier==="standard"
    ?"STANDARD ($0.15): multi-source corroborated risk context, up to 5 derived events, and domain watch triggers"
    :"FOCUSED ($0.05): focused pre-execution risk gate verdict, up to 3 derived events, and policy cap";
  const tierDeliverables={
   tier:parsed.tier,
   price_usdc:(STORE_RISK_GATE_PRICE_CENTS[parsed.tier]/100).toFixed(2),
   latest_evidence_at:facts.latest_event_clock??null,
   distinct_observations_72h:decision.result.observation_count,
   corroborated_events_72h:Number(facts.corroborated_events??0),
   corroborating_sources_count:decision.result.corroboration_sources_count,
   signal_only_telemetry:signalOnlyTelemetry,
   ...(parsed.tier==="complex_full"?{seven_day_rollup_ready:Boolean(history),legacy_gro_attached:Boolean(legacyGro?.object_id)}:{})
  };
  const recentEventsList=Array.isArray(derivedEvents)?derivedEvents:[];
  const domainAnalyst=buildDomainAnalystOutput({
   subject:parsed.subject,
   domainKey,
   decision,
   signalOnlyTelemetry,
   tierScope,
   tierDeliverables,
   recentDerivedEvents:recentEventsList
  });
  const analystBrief=groScore?.analyst_brief?{
   ...domainAnalyst,
   ...groScore.analyst_brief,
   analyst_persona:domainAnalyst.analyst_persona,
   primary_market_impact_gate:domainAnalyst.primary_market_impact_gate,
   active_sub_gates:domainAnalyst.active_sub_gates,
   country_structural_exposure:domainAnalyst.country_structural_exposure,
   transmission_channels:domainAnalyst.transmission_channels,
   hedge_and_execution_playbook:domainAnalyst.hedge_and_execution_playbook,
   threshold_proximity:domainAnalyst.threshold_proximity,
   tier_scope:tierScope,
   tier_deliverables:tierDeliverables,
   recent_derived_events:recentEventsList
  }:domainAnalyst;
 const decisionGuidance={
  summary:decision.result.recommended_action+" | score "+decision.result.severity_score+"/100 ("+decision.result.risk.label+") | driver: "+decision.result.primary_driver,
  exposure_cap_ratio:decision.result.suggested_mitigation.exposure_cap_ratio,
  settlement_delay_hours:decision.result.suggested_mitigation.settlement_delay_hours,
  verified_gro_attached:Boolean(streamGro?.gro_id??legacyGro?.object_id)
 };
 const payload={schema:"geomacro.progressive-risk-gate-decision.v1",
  issuer:"Geomacro",commercial_signatory:"Geomacro",
  copyright_owner:"Geomacro",
  copyright_notice:"(c) 2026 Geomacro (geomacro.live). All rights reserved on derived Risk Gate output; no third-party article text included.",
  source_origin_agnostic_commercial_seal:true,request_id:parsed.request_id,
  source_gro_id:streamGro?.gro_id??legacyGro?.object_id??null,
  risk_gate:decision.result,analyst_brief:analystBrief,decision_guidance:decisionGuidance,
  tier:parsed.tier,billing_mode:"GEOMACRO_DIRECT_USDC_PAY_PER_CALL",
  charge_usdc:(chargeCents/100).toFixed(2),charge_cents:chargeCents,
  credit_equivalent:chargeable?chargeCents:0,
  billable:chargeable,resale_permitted:false,execution_authorized:false,
  entry_status:chargeable?"DELIVERED":"INSUFFICIENT_EVIDENCE",
  ...(chargeable?{}:{entry_status:"INSUFFICIENT_EVIDENCE",charge_usdc:"0.00"})};
 let signature;try{signature=await signProgressiveDecision(payload,env)}
 catch{return json({ok:false,error:"RISK_GATE_DECISION_SIGNER_UNAVAILABLE"},503);}

 let paymentAttribution=null;
 if(chargeable){
  const nowIso=new Date(now).toISOString();
  try{
   await env.DB.prepare(`CREATE TABLE IF NOT EXISTS usdc_pay_per_call_receipts (
    network TEXT NOT NULL, tx_hash TEXT NOT NULL, request_id TEXT NOT NULL,
    tier TEXT NOT NULL, amount_atomic TEXT NOT NULL, payer TEXT,
    occurred_at TEXT NOT NULL, PRIMARY KEY (network, tx_hash))`).run();
   await env.DB.prepare(`CREATE TABLE IF NOT EXISTS usdc_pay_per_call_attribution (
    network TEXT NOT NULL, chain_id INTEGER, tx_hash TEXT NOT NULL,
    request_id TEXT NOT NULL, idempotency_key TEXT, product TEXT NOT NULL,
    subject_type TEXT, subject_id TEXT, country_iso3 TEXT,
    origin_country_iso3 TEXT, destination_country_iso3 TEXT, category TEXT,
    tier TEXT NOT NULL, amount_atomic TEXT NOT NULL, amount_usdc TEXT NOT NULL,
    payer TEXT, settlement_status TEXT NOT NULL, settlement_provider TEXT, delivery_status TEXT NOT NULL,
    attribution_status TEXT NOT NULL, decision_payload_sha256 TEXT,
    decision_signature_key_id TEXT, decision_signature_scheme TEXT,
    source_gro_id TEXT, signed_at TEXT, created_at TEXT NOT NULL,
    PRIMARY KEY (network, tx_hash))`).run();
   await env.DB.prepare(`CREATE TABLE IF NOT EXISTS usdc_pay_per_call_attribution_meta (
    migration_key TEXT PRIMARY KEY, value TEXT NOT NULL, created_at TEXT NOT NULL)`).run();
   await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_created
    ON usdc_pay_per_call_attribution(created_at)`).run();
   await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_payer
    ON usdc_pay_per_call_attribution(payer)`).run();
   await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_request
    ON usdc_pay_per_call_attribution(request_id)`).run();
   await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_tier
    ON usdc_pay_per_call_attribution(tier,category)`).run();
   await env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_idempotency
    ON usdc_pay_per_call_attribution(idempotency_key) WHERE idempotency_key IS NOT NULL`).run();
   await env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS trg_usdc_pay_per_call_attribution_no_update
    BEFORE UPDATE ON usdc_pay_per_call_attribution
    BEGIN SELECT RAISE(ABORT,'USDC_PAY_PER_CALL_ATTRIBUTION_APPEND_ONLY'); END`).run();
   await env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS trg_usdc_pay_per_call_attribution_no_delete
    BEFORE DELETE ON usdc_pay_per_call_attribution
    BEGIN SELECT RAISE(ABORT,'USDC_PAY_PER_CALL_ATTRIBUTION_APPEND_ONLY'); END`).run();
   const backfillMarker=await env.DB.prepare(`SELECT migration_key FROM usdc_pay_per_call_attribution_meta
    WHERE migration_key=?`).bind("legacy_receipts_backfilled_v1").first();
   const needsLegacyBackfill=!backfillMarker;
   paymentAttribution=buildUsdcPayPerCallAttribution({
    network,txHash,parsed,amountAtomic,payer,settledVia,payload,signature,nowIso
   });
   if(typeof env.DB.batch!=="function")throw new Error("D1_BATCH_UNAVAILABLE");
   const receiptInsert=env.DB.prepare(`INSERT INTO usdc_pay_per_call_receipts
    (network,tx_hash,request_id,tier,amount_atomic,payer,occurred_at)
    VALUES(?,?,?,?,?,?,?)`).bind(network,paymentAttribution.tx_hash,parsed.request_id,parsed.tier,
      amountAtomic,paymentAttribution.payer,nowIso);
   const attributionInsert=env.DB.prepare(`INSERT INTO usdc_pay_per_call_attribution
    (network,chain_id,tx_hash,request_id,idempotency_key,product,subject_type,subject_id,country_iso3,
     origin_country_iso3,destination_country_iso3,category,tier,amount_atomic,
     amount_usdc,payer,settlement_status,settlement_provider,delivery_status,attribution_status,
     decision_payload_sha256,decision_signature_key_id,decision_signature_scheme,
     source_gro_id,signed_at,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
     paymentAttribution.network,paymentAttribution.chain_id,paymentAttribution.tx_hash,paymentAttribution.request_id,
     paymentAttribution.idempotency_key,paymentAttribution.product,paymentAttribution.subject_type,paymentAttribution.subject_id,
     paymentAttribution.country_iso3,paymentAttribution.origin_country_iso3,
     paymentAttribution.destination_country_iso3,paymentAttribution.category,
     paymentAttribution.tier,paymentAttribution.amount_atomic,paymentAttribution.amount_usdc,
     paymentAttribution.payer,paymentAttribution.settlement_status,paymentAttribution.settlement_provider,
     paymentAttribution.delivery_status,paymentAttribution.attribution_status,
     paymentAttribution.decision_payload_sha256,paymentAttribution.decision_signature_key_id,
     paymentAttribution.decision_signature_scheme,paymentAttribution.source_gro_id,
     paymentAttribution.signed_at,paymentAttribution.created_at);
   // Backfill legacy receipts once; keep unknown historic fields null and explicitly partial.
   const batchStatements=[];
   if(needsLegacyBackfill){
    batchStatements.push(env.DB.prepare(`INSERT OR IGNORE INTO usdc_pay_per_call_attribution
     (network,chain_id,tx_hash,request_id,product,subject_type,subject_id,country_iso3,
      origin_country_iso3,destination_country_iso3,category,tier,amount_atomic,amount_usdc,
      payer,settlement_status,delivery_status,attribution_status,created_at)
     SELECT network,
      CASE network WHEN 'base' THEN 8453 WHEN 'polygon' THEN 137 WHEN 'arc' THEN 5042 ELSE NULL END,
      tx_hash,request_id,'risk_gate_bundle',NULL,NULL,NULL,NULL,NULL,NULL,tier,amount_atomic,
      printf('%.6f',CAST(amount_atomic AS REAL)/1000000.0),LOWER(payer),
      CASE WHEN request_id LIKE 'xlayer:okx-review:%' THEN 'SIMULATED_REVIEW' ELSE 'LEGACY_RECEIPT_RECORDED' END,
      CASE WHEN request_id LIKE 'xlayer:okx-review:%' THEN 'SIMULATED_REVIEW_ONLY' ELSE 'LEGACY_SIGNED_HASH_UNAVAILABLE' END,
      CASE WHEN request_id LIKE 'xlayer:okx-review:%' THEN 'SIMULATED_NOT_REVENUE' ELSE 'LEGACY_PARTIAL' END,
      occurred_at
     FROM usdc_pay_per_call_receipts`));
   }
   if(!paymentAttribution.is_simulated)batchStatements.push(receiptInsert);
   batchStatements.push(attributionInsert);
   if(needsLegacyBackfill)batchStatements.push(env.DB.prepare(`INSERT OR IGNORE INTO usdc_pay_per_call_attribution_meta
    (migration_key,value,created_at) VALUES(?,?,?)`).bind(
     "legacy_receipts_backfilled_v1","complete",nowIso));
   // D1 batch is atomic: never record a receipt without its signed-object attribution or backfill marker.
   await env.DB.batch(batchStatements);
  }catch(error){
   const msg=String(error?.message??"");
   if(msg.includes("idempotency_key"))
    return json({ok:false,error:"USDC_REQUEST_ALREADY_USED"},409);
   if(msg.includes("UNIQUE")||msg.includes("PRIMARY KEY"))
    return json({ok:false,error:"USDC_TX_ALREADY_USED"},409);
   return json({ok:false,error:"USDC_RECEIPT_ATTRIBUTION_PERSIST_FAILED"},503);
  }
 }
 return json({ok:true,...payload,decision_signed_payload:payload,...signature,
  ...(paymentAttribution?{payment_attribution:paymentAttribution}:{})},200);
}
