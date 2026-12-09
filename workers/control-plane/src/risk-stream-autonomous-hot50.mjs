/**
 * Continuously rotating Hot50 x 3-category census, with separately gated NEXT50 expansion.
 * Reuses five existing non-commercial D1 lanes, real stream originals and
 * Google News global discovery index. An index is NEVER an original publisher,
 * a licence, a verified independent event or a paid/signed GRO.
 * The existing stream Queue and dual-attester pipeline alone sign original GROs.
 */
import {RISK_GATE_HOT50,RISK_GATE_NEXT50,RISK_GATE_HOT100,hot50RiskGateEnabled} from "./risk-gate-hot50-scope.mjs";
import {phase2hCountry} from "../../../scripts/lib/phase2h-country-originals-195.mjs";
import {riskPublisherSearchPlan} from "./risk-gate-global-news-search.mjs";
import {issueDailyNewsBatch} from "./risk-stream-news-gro.mjs";
import {issueUnsignedDailyNewsBatch,pruneUnsignedDailyNewsGros} from "./risk-stream-unsigned-gro.mjs";
import {parseGoogleRiskRss} from "./daily-risk-gate-generator.mjs";
import {verifyGeoMacroSevenDayHistory} from "./risk-stream-seven-day-chain.mjs";
import {isHot50RiskGateWatchCell} from "./hot50-telegram-watch-filter.mjs";
import {resignExpiredRiskStreamGro} from "./risk-stream-gro-resigner.mjs";

export const HOT50_STREAM_CATEGORIES=Object.freeze([
 "GEOPOLITICS","MACRO_FX","CRITICAL_MINERALS"]);
const LEGACY=Object.freeze({geopolitics:"GEOPOLITICS",macro:"MACRO_FX",
 rare_earth:"CRITICAL_MINERALS"});
const ROLES=Object.freeze({GEOPOLITICS:["GOVERNMENT_WIRE","INDEPENDENT_REGIONAL"],
 MACRO_FX:["OFFICIAL_STATISTICS","MARKET_PRICE"],
 CRITICAL_MINERALS:["TRADE_CUSTOMS","INDEPENDENT_INDUSTRY"]});
const WINDOW=48*3600000,MAX_ROWS=400;
const RETRYABLE_D1=/(?:\b503\b|\b429\b|SQLITE_BUSY|D1_ERROR|OVERLOADED|TIMEOUT|UNAVAILABLE)/iu;
export const hot50ResearchTickStatus=dailyNewsState=>
 dailyNewsState==="GRO_SIGNING_OR_D1_READBACK_HELD"?
  "HOT50_RESEARCH_TICK_PARTIAL_HOLD":"HOT50_RESEARCH_TICK_D1_READBACK_PASS";
async function retryD1(operation){
 for(let attempt=0;attempt<4;attempt++){
  try{return await operation()}catch(error){
   if(attempt===3||!RETRYABLE_D1.test(String(error?.message??"")))throw error;
   await new Promise(resolve=>setTimeout(resolve,100*2**attempt));
  }
 }
 fail("D1_RETRY_EXHAUSTED");
}
const encode=s=>new TextEncoder().encode(s);
const hash=async s=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",encode(s)))]
 .map(b=>b.toString(16).padStart(2,"0")).join("");
const iso=n=>new Date(n).toISOString();
const HEX64=/^[a-f0-9]{64}$/u;
const decodeB64=s=>{
 if(typeof s!=="string"||!/^[A-Za-z0-9+/]+={0,2}$/u.test(s))return null;
 try{
  const result=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  return btoa(String.fromCharCode(...result))===s?result:null;
 }catch{return null}
};
/**
 * Independent projection readback: the existence of a D1 GRO row is not a
 * cryptographic signature proof. Never give a Standard-ready reference to a
 * tampered/mismatched/unpinned/expired GRO.
 */
export async function verifyHot50SignedGroReadbacks(rows,env,now=Date.now()){
 if(!Array.isArray(rows)||rows.length>MAX_ROWS||!Number.isFinite(now))
  fail("SIGNED_ROWS_INVALID");
 if(!rows.length)return [];
 const keyBytes=decodeB64(env?.RISK_STREAM_GRO_VERIFY_SPKI_B64);
 if(keyBytes?.length!==44)return [];
 let publicKey;
 try{
  publicKey=await crypto.subtle.importKey("spki",keyBytes,
    {name:"Ed25519"},false,["verify"]);
 }catch{return []}
 const results=[];
 for(const row of rows){
  if(!HEX64.test(row?.gro_id??"")||!HEX64.test(row?.payload_sha256??"")||
     !HEX64.test(row?.event_fingerprint??"")||
     typeof row?.payload_json!=="string"||row.payload_json.length>18000)
    continue;
  if(await hash(row.payload_json)!==row.payload_sha256)continue;
  let p;
  try{p=JSON.parse(row.payload_json)}catch{continue}
  const originalIds=p.source_originals;
  const standardGroId=Array.isArray(originalIds)?await hash(JSON.stringify(originalIds)):null;
  const resignedGroId=HEX64.test(p.supersedes_gro_id??"")?
   await hash("geomacro.risk-stream-resigned-gro.v1\n"+p.supersedes_gro_id+
    "\n"+row.payload_sha256):null;
  if(p.schema!=="geomacro.event-stream-gro.v1"||
     p.subject?.type!=="COUNTRY"||p.subject.id!==row.country_iso3||
     p.category!==row.category||p.event_fingerprint!==row.event_fingerprint||
     p.expires_at!==row.expires_at||
     !Array.isArray(originalIds)||originalIds.length<2||
     originalIds.some(x=>!HEX64.test(x))||
     originalIds[0]>=originalIds[1]||
     (standardGroId!==row.gro_id&&resignedGroId!==row.gro_id)||
     p.customer_delivery_authorized!==false||p.charged!==false||
     p.execution_authorized!==false||p.certified_risk_index!==false||
     Number(p.evidence_and_confidence?.corroborated_originals??0)<2||
     Number(p.evidence_and_confidence?.independent_parent_entities??0)<2||
     p.evidence_and_confidence?.source_rights_and_origins!=="DUAL_MACHINE_ATTESTED"||
     p.evidence_and_confidence?.raw_sources_not_republished!==true||
     !Number.isFinite(Date.parse(p.generated_at))||
     Date.parse(p.generated_at)>now+60000||
     !Number.isFinite(Date.parse(p.expires_at))||Date.parse(p.expires_at)<=now)
    continue;
  const signature=decodeB64(row.signature_b64);
  if(signature?.length!==64)continue;
  let verified=false;
  try{verified=await crypto.subtle.verify("Ed25519",
    publicKey,signature,encode(row.payload_json))}catch{/* HOLD */}
  if(verified)results.push({...row,source_originals:originalIds,
    signature_verified:true});
 }
 return results;
}
const fail=code=>{throw Error("RISK_STREAM_HOT50_"+code)};
const key=x=>x.country_iso3+"|"+x.category;
const validRoot=h=>typeof h==="string"&&/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/u.test(h);
const recent=(v,now)=>Number.isFinite(Date.parse(v))&&
 Date.parse(v)<=now+60000&&now-Date.parse(v)<=WINDOW;
export const HOT50_STREAM_TARGETS=Object.freeze(RISK_GATE_HOT50.flatMap(country_iso3=>
 HOT50_STREAM_CATEGORIES.map(category=>Object.freeze({
  country_iso3,category,name:phase2hCountry(country_iso3)?.name
 }))));
if(HOT50_STREAM_TARGETS.length!==150||HOT50_STREAM_TARGETS.some(x=>!x.name))
 fail("COUNTRY_REGISTRY_DRIFT");
export const NEXT50_STREAM_TARGETS=Object.freeze(RISK_GATE_NEXT50.flatMap(country_iso3=>
 HOT50_STREAM_CATEGORIES.map(category=>Object.freeze({
  country_iso3,category,name:phase2hCountry(country_iso3)?.name
 }))));
export function planNext50StreamCells(now=Date.now(),perTick=3){
 if(!Number.isFinite(now)||!Number.isInteger(perTick)||perTick<1||perTick>5)
  fail("SCAN_PACE_INVALID");
 const start=((Math.floor(now/60000)*perTick)%NEXT50_STREAM_TARGETS.length+NEXT50_STREAM_TARGETS.length)%NEXT50_STREAM_TARGETS.length;
 return Array.from({length:perTick},(_,i)=>NEXT50_STREAM_TARGETS[(start+i)%NEXT50_STREAM_TARGETS.length]);
}

/** Consecutive cron-minute rotation: each slot visited within 75 minutes at
 * default 2 cells/min, with no long-running timer or manual dispatch. */
export function planHot50StreamCells(now=Date.now(),perTick=5){
 if(!Number.isFinite(now)||!Number.isInteger(perTick)||perTick<1||perTick>5)
  fail("SCAN_PACE_INVALID");
 const start=((Math.floor(now/60000)*perTick)%150+150)%150;
 return Array.from({length:perTick},(_,i)=>HOT50_STREAM_TARGETS[(start+i)%150]);
}
function sameEventOriginalPair(rows,category,now,signed=[]){
 const trusted=rows.filter(r=>r.category===category&&r.original_verified===1&&
   r.enabled===1&&r.commercial_rights_approved===1&&
   recent(r.published_at,now)&&
   (Number.isFinite(Date.parse(r.rights_expire_at))&&
    Date.parse(r.rights_expire_at)>now));
 trusted.sort((a,b)=>Date.parse(a.published_at)-Date.parse(b.published_at));
 let first=null;
 for(let i=0;i<trusted.length;i++)for(let j=i+1;j<trusted.length;j++){
  const a=trusted[i],b=trusted[j];
  if(Date.parse(b.published_at)-Date.parse(a.published_at)>WINDOW)break;
  if(a.event_fingerprint!==b.event_fingerprint||
     a.source_id===b.source_id||a.publisher_root_domain===b.publisher_root_domain||
     a.parent_media_entity===b.parent_media_entity||
     !validRoot(a.publisher_root_domain)||!validRoot(b.publisher_root_domain)||
     !ROLES[category].includes(a.source_role)||!ROLES[category].includes(b.source_role))
    continue;
  const candidate={event_fingerprint:a.event_fingerprint,domains:2,
   observation_ids:[a.observation_id,b.observation_id].sort()};
  if(!first)first=candidate;
  // A cell may contain several valid events. Choose the pair for which an
  // independently verified signed GRO actually exists, rather than the
  // oldest pair that may not yet have completed the signing queue.
  if(signed.some(g=>g.signature_verified===true&&
    g.event_fingerprint===candidate.event_fingerprint&&
    JSON.stringify(g.source_originals)===JSON.stringify(candidate.observation_ids)))
   return candidate;
 }
 return first;
}
/** An unverified lead counts toward Basic research, NEVER paid Standard.
 * Search publisher domains are hints even if distinct; two search hits do
 * not satisfy independent same-event originals. */
export function projectHot50StreamCell(target,{
 discovery=[],evidence=[],search=[],signed=[],telegramTriggers=[]
}={},now=Date.now()){
 if(!RISK_GATE_HOT100.includes(target?.country_iso3)||
   !HOT50_STREAM_CATEGORIES.includes(target?.category))fail("CELL_SCOPE_INVALID");
 const match=r=>r.country_iso3===target.country_iso3&&
  (LEGACY[r.category]??r.category)===target.category;
 const d=discovery.filter(r=>match(r)&&recent(r.source_clock_at,now));
 const e=evidence.filter(r=>match(r)&&recent(r.published_at,now));
 const s=search.filter(r=>match(r)&&recent(r.published_at,now));
 const searchTopicTags=[...new Set(s.flatMap(row=>{
  try{
   const tags=JSON.parse(row.topic_tags_json??"[]");
   return Array.isArray(tags)?tags.filter(x=>typeof x==="string"&&/^[a-z0-9_]{2,48}$/u.test(x)).slice(0,16):[];
  }catch{return []}
 }))].sort().slice(0,24);
 const searchTopicBuckets=[...new Set(s.map(row=>row.topic_bucket_id)
  .filter(x=>typeof x==="string"&&/^[a-z0-9_]{2,48}$/u.test(x)))].sort().slice(0,8);
 const searchAffectedAssets=[...new Set(s.flatMap(row=>{
  try{
   const assets=JSON.parse(row.affected_assets_json??"[]");
   return Array.isArray(assets)?assets.filter(x=>typeof x==="string"&&/^[a-z0-9_]{2,48}$/u.test(x)).slice(0,8):[];
  }catch{return []}
 }))].sort().slice(0,24);
 // Telegram is a watch-only trigger. These rows only prioritize an
 // independent search; they never enter the evidence/GRO signal pool.
 const telegram=telegramTriggers.filter(r=>match(r)&&recent(r.published_at,now));
 const pool=new Set([
  ...d.map(x=>"discovery:"+x.signal_id),
  ...e.map(x=>"stream:"+x.observation_id),
  ...s.map(x=>"search:"+x.lead_id)
 ]);
 const pair=sameEventOriginalPair(e,target.category,now,signed.filter(match));
 const gro=signed.find(x=>match(x)&&pair&&x.signature_verified===true&&
  x.event_fingerprint===pair.event_fingerprint&&
  JSON.stringify(x.source_originals)===JSON.stringify(pair.observation_ids)&&
  Date.parse(x.expires_at)>now);
 const domains=new Set(e.filter(x=>x.original_verified===1&&
   x.enabled===1&&x.commercial_rights_approved===1&&recent(x.published_at,now)&&
   Number.isFinite(Date.parse(x.rights_expire_at))&&Date.parse(x.rights_expire_at)>now)
   .map(x=>x.publisher_root_domain)).size;
 const lanes=[...new Set([
  ...d.map(x=>x.lane),
  ...e.map(x=>x.original_verified===1?"verified_original":"unverified_stream"),
  ...s.map(()=>"global_search")
 ])].sort();
 return {
  signal_count:pool.size,original_domains:domains,original_same_event_pair:!!pair,
  source_lanes:lanes,global_search_topic_tags:searchTopicTags,
  global_search_topic_buckets:searchTopicBuckets,
  global_search_affected_assets:searchAffectedAssets,
  basic_status:pool.size?"BASIC_RESEARCH_AUTOPUBLISHED":"NO_SIGNALS",
  standard_status:gro?"SIGNED_INTERNAL_GRO_AVAILABLE":"HOLD_SAME_EVENT_ATTESTED_ORIGINALS",
  complex_status:"HOLD_SEVEN_DAY_PROVIDER_PROOF",
  source_gro_id:gro?.gro_id??null,
  // Recheck signed GRO and source rights in the independent commercial issuer.
  qualified_for_automatic_commercial_release:false,
  telegram_watch_trigger_count:telegram.length,
  needs_search:!pair||telegram.length>0,original_publisher_text_included:false
 };
}
async function boundedRead(db,sql,args){
 const response=await retryD1(()=>db.prepare(sql).bind(...args).all());
 if(!Array.isArray(response?.results)||response.results.length>MAX_ROWS)
  fail("PROVIDER_D1_READBACK_LIMIT");
 return response.results;
}
async function loadPulse(db,targets,now,telegramTriggers=[]){
 const countries=JSON.stringify([...new Set(targets.map(x=>x.country_iso3))]);
 const cutoff=iso(now-WINDOW),until=iso(now);
 const [discovery,evidence,search,signed,snapshot]=await Promise.all([
  boundedRead(db,"SELECT signal_id,lane,category,country_iso3,source_clock_at "+
   "FROM derived_risk_gate_all_discovery_signals WHERE country_iso3 IN "+
   "(SELECT value FROM json_each(?)) AND source_clock_at>=? "+
   "AND source_clock_at<=? LIMIT 401",[countries,cutoff,until]),
  boundedRead(db,"SELECT e.observation_id,e.country_iso3,e.category,e.event_fingerprint,"+
   "e.source_id,e.publisher_root_domain,e.parent_media_entity,e.source_role,"+
   "e.original_verified,e.published_at,e.derived_json,s.enabled,s.commercial_rights_approved,"+
   "s.rights_expire_at FROM risk_stream_evidence e "+
   "LEFT JOIN risk_stream_sources s ON e.source_id=s.source_id "+
   "WHERE e.country_iso3 IN (SELECT value FROM json_each(?)) "+
   "AND e.published_at>=? AND e.published_at<=? LIMIT 401",
   [countries,cutoff,until]),
  boundedRead(db,"SELECT lead_id,country_iso3,category,published_at,"+
   "publisher_root_domain,topic_bucket_id,topic_tags_json FROM risk_stream_global_search_leads WHERE "+
   "country_iso3 IN (SELECT value FROM json_each(?)) "+
   "AND published_at>=? AND published_at<=? LIMIT 401",[countries,cutoff,until]),
  boundedRead(db,"SELECT gro_id,country_iso3,category,event_fingerprint,expires_at,"+
   "payload_json,payload_sha256,signature_b64,created_at "+
   "FROM risk_stream_signed_gro WHERE country_iso3 IN "+
   "(SELECT value FROM json_each(?)) AND (expires_at>? OR created_at>=?) "+
   "ORDER BY expires_at DESC LIMIT 401",[countries,iso(now),iso(now-WINDOW)]),
  boundedRead(db,"SELECT country_iso3,category,next_search_at "+
   "FROM risk_stream_hot50_cell_snapshots WHERE country_iso3 IN "+
   "(SELECT value FROM json_each(?)) LIMIT 151",[countries])
 ]);
 return {discovery,evidence,search,signed,telegramTriggers,prior:new Map(snapshot.map(r=>[key(r),r]))};
}
/** One restricted Google News metadata-only search. No automatic publisher
 * full-text fetch, no unlicensed text copying and no synthetic event claims. */
export async function probeHot50GlobalSearch(target,{now=Date.now(),fetcher=fetch}={}){
 const hot50Index=HOT50_STREAM_TARGETS.findIndex(x=>
  x.country_iso3===target.country_iso3&&x.category===target.category);
 const next50Index=NEXT50_STREAM_TARGETS.findIndex(x=>
  x.country_iso3===target.country_iso3&&x.category===target.category);
 const rotationIndex=hot50Index>=0?hot50Index:
  next50Index>=0?HOT50_STREAM_TARGETS.length+next50Index:-1;
 if(rotationIndex<0)return {status:"SEARCH_CELL_UNAVAILABLE",leads:[]};
 const plan=riskPublisherSearchPlan({name:target.name,category:target.category},now,rotationIndex);
 const url=new URL(plan.url);
 // Two-day discovery is the maximum event-corroboration window.
 url.searchParams.set("q",url.searchParams.get("q").replace(/when:24h$/u,"when:2d"));
 let response;
 try{
  response=await fetcher(url.href,{method:"GET",redirect:"manual",
   headers:{"Accept":"application/rss+xml,application/xml;q=0.9"},
   signal:AbortSignal.timeout(8000)});
 }catch{return {status:"SEARCH_NETWORK_UNAVAILABLE",leads:[]};}
 if(response?.status===429)return {status:"SEARCH_RATE_LIMITED",leads:[]};
 if(response?.status!==200||response.redirected||
   response.url&&new URL(response.url).hostname!=="news.google.com"||
   Number(response.headers?.get("content-length")??0)>250000)
  return {status:"SEARCH_PROVIDER_UNAVAILABLE",leads:[]};
 let text;try{text=await response.text()}catch{
  return {status:"SEARCH_NETWORK_UNAVAILABLE",leads:[]};
 }
 if(encode(text).length>250000)return {status:"SEARCH_RESPONSE_OVERSIZE",leads:[]};
 const rows=await parseGoogleRiskRss(text,now),leads=[],seen=new Set();
 for(const r of rows){
  const domain=r.publisher_host?.replace(/^www\./u,"");
  if(!validRoot(domain)||!recent(r.published_at,now)||
     !/^[0-9a-f]{64}$/u.test(r.title_hash??"")||seen.has(domain))continue;
  seen.add(domain);
  leads.push({lead_id:await hash("hot50-search\n"+target.country_iso3+"\n"+
    target.category+"\n"+r.id),country_iso3:target.country_iso3,
   category:target.category,publisher_root_domain:domain,
   index_record_sha256:r.id,index_link_sha256:await hash(r.url),
   title_sha256:r.title_hash,published_at:r.published_at,
   topic_bucket_id:plan.topic_bucket_id,topic_tags:plan.topic_tags,
   affected_assets:plan.affected_assets});
  if(leads.length===7)break;
 }
 return {status:leads.length?"SEARCH_INDEX_LEADS_FOUND":"SEARCH_NO_INDEX_LEADS",
  leads,topic_bucket_id:plan.topic_bucket_id,topic_tags:plan.topic_tags,
  originals_verified:0,independent_same_event_verified:false,
  commercial_rights_verified:false};
}
async function persistCell(db,target,projection,probe,now){
 const stamp=iso(now),next=iso(now+(probe.status==="SEARCH_RATE_LIMITED"?3600000:
  probe.status==="SEARCH_NETWORK_UNAVAILABLE"||probe.status==="SEARCH_PROVIDER_UNAVAILABLE"?
   20*60000:15*60000));
 const statements=[];
 if(probe.leads.length){
  const placeholders=probe.leads.map(()=>
   "(?,?,?,?,?,?,?,?,?,?,?,?,0,0)").join(",");
  const bindings=probe.leads.flatMap(x=>[
   x.lead_id,x.country_iso3,x.category,x.publisher_root_domain,
   x.index_record_sha256,x.index_link_sha256,x.title_sha256,x.published_at,stamp,
   x.topic_bucket_id,JSON.stringify(x.topic_tags),
   JSON.stringify(x.affected_assets)
  ]);
  if(bindings.length>90)fail("D1_PARAMETER_CAP");
  statements.push(db.prepare("INSERT OR IGNORE INTO risk_stream_global_search_leads "+
   "(lead_id,country_iso3,category,publisher_root_domain,index_record_sha256,"+
   "index_link_sha256,title_sha256,published_at,first_seen_at,topic_bucket_id,"+
   "topic_tags_json,affected_assets_json,original_verified,commercial_rights_approved) "+
   "VALUES "+placeholders).bind(...bindings));
 }
 // Basic is an unverified research projection, not a customer licence.
 // Search leads become Basic only AFTER the atomic D1 commit/readback.
 const count=projection.signal_count+probe.leads.filter(x=>
  !projection.existing_search_ids?.includes(x.lead_id)).length;
 statements.push(db.prepare(
  "INSERT INTO risk_stream_hot50_cell_snapshots(country_iso3,category,refreshed_at,"+
  "signal_count,original_domains,original_same_event_pair,source_lanes_json,"+
  "basic_status,standard_status,complex_status,source_gro_id,last_search_status,"+
  "next_search_at,original_publisher_text_included,commercial_release_authorized) "+
  "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0,0) "+
  "ON CONFLICT(country_iso3,category) DO UPDATE SET "+
  "refreshed_at=excluded.refreshed_at,signal_count=excluded.signal_count,"+
  "original_domains=excluded.original_domains,"+
  "original_same_event_pair=excluded.original_same_event_pair,"+
  "source_lanes_json=excluded.source_lanes_json,basic_status=excluded.basic_status,"+
  "standard_status=excluded.standard_status,complex_status=excluded.complex_status,"+
  "source_gro_id=excluded.source_gro_id,last_search_status=excluded.last_search_status,"+
  "next_search_at=excluded.next_search_at "+
  "WHERE excluded.refreshed_at>=risk_stream_hot50_cell_snapshots.refreshed_at"
 ).bind(target.country_iso3,target.category,stamp,count,projection.original_domains,
  projection.original_same_event_pair?1:0,
  JSON.stringify([...new Set([...projection.source_lanes,
   ...(probe.leads.length?["global_search"]:[])])].sort()),
  count?"BASIC_RESEARCH_AUTOPUBLISHED":"NO_SIGNALS",projection.standard_status,
  projection.complex_status,projection.source_gro_id,probe.status,next));
 const applied=await retryD1(()=>db.batch(statements));
 if(!Array.isArray(applied)||applied.length!==statements.length||
   applied.some(r=>r?.success!==true))fail("D1_ATOMIC_WRITE_UNVERIFIED");
 const saved=await retryD1(()=>db.prepare(
  "SELECT signal_count,last_search_status,basic_status,standard_status,"+
  "commercial_release_authorized,original_publisher_text_included "+
  "FROM risk_stream_hot50_cell_snapshots WHERE country_iso3=? AND category=?"
 ).bind(target.country_iso3,target.category).first());
 if(saved?.signal_count!==count||saved.last_search_status!==probe.status||
   saved.basic_status!==(count?"BASIC_RESEARCH_AUTOPUBLISHED":"NO_SIGNALS")||
   saved.standard_status!==projection.standard_status||
   saved.commercial_release_authorized!==0||
   saved.original_publisher_text_included!==0)
  fail("D1_CELL_READBACK_INVALID");
 return count;
}
/**
 * Complex status is granted only after the existing actual 7-day Ed25519 +
 * private R2 verifier passes. Cheap day census prevents seven R2 GETs on
 * cells that cannot possibly qualify.
 */
export async function verifyHot50ComplexCell(env,target,{currentGroId,now=Date.now()}={}){
 if(!currentGroId||env?.GEOMACRO_COMMERCIAL_STREAM_RELEASE!=="1"||
   env?.RISK_STREAM_CANARY_HOLD_CLEARED!=="1"||
   env?.RISK_STREAM_SEVEN_DAY_ARCHIVE_APPROVED!=="1")
  return "HOLD_SEVEN_DAY_PROVIDER_PROOF";
 const day=iso(now-7*86400000),end=iso(now);
 const count=await retryD1(()=>env.DB.prepare(
  "SELECT COUNT(DISTINCT day_utc) AS days FROM risk_stream_commercial_risk_chain "+
  "WHERE country_iso3=? AND category=? AND observed_at>=? AND observed_at<=?"
 ).bind(target.country_iso3,target.category,day,end).first());
 if(!Number.isSafeInteger(Number(count?.days))||Number(count?.days)<7)
  return "HOLD_SEVEN_DAY_PROVIDER_PROOF";
 try{
  const proof=await verifyGeoMacroSevenDayHistory(env,{
   country_iso3:target.country_iso3,category:target.category,now});
  return proof.status==="PROVIDER_BACKED_SEVEN_DAY_SIGNED_CHAIN_PASS"&&
   proof.verified_days===7&&proof.private_r2_readback_verified===true?
   proof.status:"HOLD_SEVEN_DAY_PROVIDER_PROOF";
 }catch{return "HOLD_SEVEN_DAY_PROVIDER_PROOF"}
}
/** Only today's real news signals can create a daily assessment. Nothing is
 * rolled over from prior UTC dates. Hashes identify events, not publisher URLs. */
export async function hot50DailySignalInputs(target,pool,now=Date.now()){
 const today=iso(now).slice(0,10);
 const same=r=>r.country_iso3===target.country_iso3&&
  (LEGACY[r.category]??r.category)===target.category;
 const current=at=>typeof at==="string"&&at.slice(0,10)===today&&
  Number.isFinite(Date.parse(at))&&Date.parse(at)<=now+60000;
 const inputs=[];
 for(const r of pool.discovery??[]){
  if(!same(r)||!current(r.source_clock_at))continue;
  inputs.push({country_iso3:target.country_iso3,category:target.category,
   event_fingerprint:await hash("discovery\n"+r.signal_id),
   published_at:r.source_clock_at,original_verified:false,
   signal_kind:"DISCOVERY_LANE_SIGNAL"});
 }
 for(const r of pool.search??[]){
  if(!same(r)||!current(r.published_at))continue;
  inputs.push({country_iso3:target.country_iso3,category:target.category,
   event_fingerprint:await hash("search\n"+r.lead_id),
   published_at:r.published_at,original_verified:false,
   signal_kind:"GLOBAL_SEARCH_INDEX_LEAD"});
 }
 for(const r of pool.evidence??[]){
  if(!same(r)||!current(r.published_at))continue;
  let derived=null;
  try{derived=JSON.parse(r.derived_json??"null")}catch{/* private fallback */}
  const eligibleOriginal=r.original_verified===1&&r.enabled===1&&
   r.commercial_rights_approved===1&&
   Number.isFinite(Date.parse(r.rights_expire_at))&&
   Date.parse(r.rights_expire_at)>now;
  const signed=(pool.signed??[]).some(x=>x.signature_verified===true&&
   x.country_iso3===target.country_iso3&&x.category===target.category&&
   x.event_fingerprint===r.event_fingerprint);
  inputs.push({country_iso3:target.country_iso3,category:target.category,
   event_fingerprint:r.event_fingerprint,published_at:r.published_at,
   original_verified:eligibleOriginal,corroborated_signed_original:eligibleOriginal&&signed,
   signal_kind:"CANONICAL_DERIVED_ANALYSIS",derived});
 }
 // The caller uses the immutable signed-D1 completion census to choose
 // pending events. A clock-derived modulo can starve specific event hashes.
 return [...new Map(inputs.sort((a,b)=>
  a.event_fingerprint.localeCompare(b.event_fingerprint))
  .map(x=>[x.event_fingerprint+"|"+
   (x.corroborated_signed_original?"CORROBORATED_INTERNAL_GRO":
    x.original_verified?"DUAL_ATTESTED_ORIGINAL":"UNVERIFIED_SIGNAL"),x])).values()];
}

export async function runHot50AutonomousStreamTick(env,{
 now=Date.now(),fetcher=fetch,perTick=2
}={}){
 if(env?.RISK_STREAM_HOT50_AUTONOMOUS_ENABLED!=="1"||
   env.RISK_STREAM_ACTIVE!=="1"||env.STREAM_INGESTION_ENABLED!=="true"||
   !hot50RiskGateEnabled(env)||!env.DB?.prepare||!env.DB?.batch)
  return {status:"HOLD_AUTONOMOUS_STREAM_DISABLED",cells_checked:0};
 let unsignedPrunedRows=0,unsignedPruneState="NOT_DUE";
 try{
  unsignedPrunedRows=await pruneUnsignedDailyNewsGros(env,now);
  if(new Date(now).getUTCHours()===0&&new Date(now).getUTCMinutes()===5)
   unsignedPruneState="UNSIGNED_GRO_RETENTION_READBACK_PASS";
 }catch{
  unsignedPruneState="UNSIGNED_GRO_RETENTION_HOLD";
  console.error("HOT50_UNSIGNED_GRO_RETENTION_HELD");
 }
 const regular=planHot50StreamCells(now,perTick);
 const hot100On=env?.RISK_STREAM_HOT100_ENABLED==="1";
 const countries=JSON.stringify(hot100On?RISK_GATE_HOT100:RISK_GATE_HOT50);
 const telegramTriggers=await boundedRead(env.DB,
  "SELECT country_iso3,category,published_at FROM telegram_research_json "+
  "WHERE country_iso3 IN (SELECT value FROM json_each(?)) "+
  "AND published_at>=? AND published_at<=? ORDER BY published_at DESC LIMIT 401",
  [countries,iso(now-WINDOW),iso(now)]);
 const scopedTelegramTriggers=telegramTriggers.filter(row=>
  isHot50RiskGateWatchCell(row.country_iso3,row.category));
 const triggerTarget=scopedTelegramTriggers.map(r=>({country_iso3:r.country_iso3,
  category:({geopolitics:"GEOPOLITICS",macro:"MACRO_FX",rare_earth:"CRITICAL_MINERALS",
   critical_minerals:"CRITICAL_MINERALS"})[r.category]})).find(t=>
    t.category&&(HOT50_STREAM_TARGETS.some(x=>key(x)===key(t))||(hot100On&&NEXT50_STREAM_TARGETS.some(x=>key(x)===key(t)))));
 const baseTargets=triggerTarget&&!regular.some(x=>key(x)===key(triggerTarget))&&regular.length>1?
  [regular[0],triggerTarget,...regular.slice(2)]:regular;
 const targets=hot100On?[...baseTargets,...planNext50StreamCells(now,5)]:baseTargets;
 const pool=await loadPulse(env.DB,targets,now,scopedTelegramTriggers);
 const storedGroRows=pool.signed.length;
 const refreshedGroIds=new Set(),refreshedRows=[];
 for(const row of pool.signed.filter(x=>Date.parse(x.expires_at)<=now)){
  try{
   const refreshed=await resignExpiredRiskStreamGro(env,row.gro_id,{now,row});
   if(refreshed.status==="GRO_RESIGNED_WITH_CURRENT_EVIDENCE"||
      refreshed.status==="GRO_ALREADY_RESIGNED"){
    refreshedGroIds.add(row.gro_id);refreshedRows.push(refreshed.row);
   }
  }catch{/* expired evidence stays rejected by the normal signature/freshness verifier */}
 }
 pool.signed=[...pool.signed.filter(x=>!refreshedGroIds.has(x.gro_id)),...refreshedRows];
 pool.signed=await verifyHot50SignedGroReadbacks(pool.signed,env,now);
 let basic=0,internalStandard=0,searches=0,leads=0,held=0,complexReady=0;
 let dailyNewsSigned=0,dailyNewsState="GRO_SIGNING_PENDING";
 let unsignedNewsCreated=0,unsignedNewsIdempotent=0,unsignedNewsState="UNSIGNED_GRO_PENDING";
 for(const target of targets){
  const projection=projectHot50StreamCell(target,pool,now);
  const earlier=pool.prior.get(key(target));
  const due=projection.needs_search&&
   (!earlier||Date.parse(earlier.next_search_at)<=now);
  const probe=due?await probeHot50GlobalSearch(target,{now,fetcher}):
   {status:projection.needs_search?"SEARCH_COOLDOWN":"ATTESTED_INTERNAL_GRO",leads:[]};
  searches+=Number(due);
  leads+=probe.leads.length;
  const complex=await verifyHot50ComplexCell(env,target,{
   currentGroId:projection.source_gro_id,now});
  const signalCount=await persistCell(env.DB,target,{
   ...projection,complex_status:complex,existing_search_ids:pool.search.map(x=>x.lead_id)
  },probe,now);
  complexReady+=Number(complex==="PROVIDER_BACKED_SEVEN_DAY_SIGNED_CHAIN_PASS");
  basic+=Number(signalCount>0);
  internalStandard+=Number(projection.source_gro_id!==null);
  held+=Number(projection.standard_status.startsWith("HOLD_"));
  // Continuous 1-minute bounded recovery across all five discovery lanes,
  // the event Queue and global-search leads. News GROs never authorize funds.
  try{
   const candidates=await hot50DailySignalInputs(target,pool,now);
   let events=[];
   if(candidates.length){
    const complete=await retryD1(()=>env.DB.prepare(
     "SELECT event_fingerprint,evidence_status,COUNT(DISTINCT tier) AS tier_count "+
     "FROM risk_stream_daily_news_gro WHERE country_iso3=? AND category=? "+
     "AND day_utc=? GROUP BY event_fingerprint,evidence_status "+
     "HAVING COUNT(DISTINCT tier)=3 LIMIT 401"
    ).bind(target.country_iso3,target.category,iso(now).slice(0,10)).all());
    if(!Array.isArray(complete?.results)||complete.results.length>400)
     fail("DAILY_COMPLETION_CENSUS_INVALID");
    const completed=new Set(complete.results.map(x=>
     x.event_fingerprint+"|"+x.evidence_status));
    events=candidates.filter(x=>!completed.has(x.event_fingerprint+"|"+
     (x.corroborated_signed_original?"CORROBORATED_INTERNAL_GRO":
      x.original_verified?"DUAL_ATTESTED_ORIGINAL":"UNVERIFIED_SIGNAL"))).slice(0,6);
   }
   try{
    const unsignedReceipt=await issueUnsignedDailyNewsBatch(env,events,{now,limit:6});
    unsignedNewsCreated+=unsignedReceipt.created;
    unsignedNewsIdempotent+=unsignedReceipt.idempotent;
    unsignedNewsState=unsignedReceipt.status;
   }catch{
    unsignedNewsState="UNSIGNED_GRO_D1_READBACK_HELD";
    console.error("HOT50_UNSIGNED_NEWS_GRO_RECOVERY_HELD");
   }
   const receipt=await issueDailyNewsBatch(env,events,{now,limit:6});
   dailyNewsSigned+=receipt.signed;
   dailyNewsState=receipt.status;
  }catch{
   dailyNewsState="GRO_SIGNING_OR_D1_READBACK_HELD";
   console.error("HOT50_DAILY_NEWS_GRO_RECOVERY_HELD");
  }
 }
 return {status:hot50ResearchTickStatus(dailyNewsState),
  cells_checked:targets.length,total_cells:hot100On?300:150,categories:HOT50_STREAM_CATEGORIES,
  basic_research_cells:basic,internal_signed_standard_cells:internalStandard,
  standard_hold_cells:held,complex_verified_cells:complexReady,
  rejected_unsigned_or_tampered_gro_rows:storedGroRows-pool.signed.length,
  internal_gros_resigned:refreshedRows.length,
  global_search_probes:searches,index_leads_saved:leads,
  unsigned_news_gro_created:unsignedNewsCreated,
  unsigned_news_gro_idempotent:unsignedNewsIdempotent,
  unsigned_news_gro_state:unsignedNewsState,
  unsigned_news_gro_pruned_rows:unsignedPrunedRows,
  unsigned_news_gro_retention_state:unsignedPruneState,
  unsigned_news_gro_signature_created:false,
  daily_news_gro_signed:dailyNewsSigned,daily_news_gro_state:dailyNewsState,
  licensed_deliveries_performed:0,commercial_release_unchanged:true,
  certification_from_index_hits:false,raw_publisher_text_stored:false};
}
