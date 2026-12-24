/**
 * Predge Risk Gate on existing Cloudflare D1. No Supabase, no x402 charges.
 * Separate purpose-scoped bearer, bounded request, D1 atomic quota, idempotent
 * audit and genuine signed GRO verified against owner-provisioned trust keys.
 */
// Load the canonical TS engine lazily only after signed GRO acceptance.\n// The D1 Worker is also imported by Node ESM ops tests without TS extension resolution.

import {readCachedSignedGro} from "./signed-gro-read-cache.mjs";
import {persistRiskGateAuditReceipt} from "./risk-gate-audit-receipt.mjs";
import {readIntradayFlashOverride,applyIntradayFlashDecision} from "./risk-gate-flash-override.mjs";
import {readProgressiveFacts,generateProgressiveRiskGateDecision,sevenDayRollupIsReady,signProgressiveDecision} from "./progressive-risk-gate.mjs";
import {predgePaidRiskGateTerms,predgeSingleEndBuyerBinding,
 PREDGE_SINGLE_END_BUYER_LICENSE,predgePaidTrafficMode,usdcFromCents}
 from "./predge-paid-risk-gate-contract.mjs";
import {canonicalLicensedJson,licensedSha,verifyGeoMacroCommercialLicense}
 from "./risk-stream-commercial-license.mjs";
import {buildRiskStreamDualAudience,validRiskStreamDualAudience}
 from "./risk-stream-dual-audience.mjs";

const HASH=/^[a-f0-9]{64}$/;
const ISO3=/^[A-Z]{3}$/;
const KEY_ID=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DRIVER=new Set(["conflict","sanctions","political_instability","trade_policy",
  "monetary_policy","inflation","labor_market","currency_fx","macro_stress",
  "rare_earth_supply","critical_minerals","shipping_logistics","other"]);
const encoder=new TextEncoder();
const MAX_BYTES=65536;
// Compile-time trust pin matches src/lib/risk-object-public-registry.ts.
// An environment variable alone may not authorize a new signing key.
const ACTIVE_KEY_ID="geomacro-risk-2026-03";
const ACTIVE_KEY_SPKI="MCowBQYDK2VwAyEAeMsePxig7TEUR3fykcx9wcBqomj9KBuJ/TXTX2QSN2k=";
const DEFAULT_AUTHORITY=Object.freeze({key_id:ACTIVE_KEY_ID,public_key_spki_b64:ACTIVE_KEY_SPKI});
const DAY_LIMIT=100;
const HARD_CEILING=500;
const PREDGE_PULL_CLIENT_ID="predge-paid-risk-gate-addendum-v2";
const headers={"Cache-Control":"private, no-store","Vary":"Authorization",
 "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
 "X-GeoMacro-Publisher":"https://geomacro.live"};
const DECISION_SUPPORT_NOTICE="Decision support only. GeoMacro does not initiate, authorize, approve, or execute any payment, trade, or transaction. All execution decisions, actions, and resulting outcomes remain the sole responsibility of the user or AI agent.";
function fail(error,status=503,extra={}){
 return Response.json({ok:false,error,channel:"predge_b2b",verdict_id:null,
  tier:null,structure_type:null,customer_price_usdc:"0.00",
  geomacro_fee_usdc:"0.00",billable:false,
  entry_status:"UNDELIVERED",
  advisory_decision:"PAUSE",execution_authorized:false,decision_support_notice:DECISION_SUPPORT_NOTICE,...extra},{status,headers});
}
function constantEqual(a,b){
 const left=encoder.encode(String(a??"")),right=encoder.encode(String(b??""));
 if(left.length!==right.length||left.length<32)return false;
 let v=0;for(let i=0;i<left.length;i++)v|=left[i]^right[i];
 return v===0;
}
function keysOnly(obj,allowed){
 return Object.keys(obj).every(k=>allowed.includes(k));
}
function record(v){return v!==null&&typeof v==="object"&&!Array.isArray(v);}
function canonical(v){
 if(v===null||typeof v==="string"||typeof v==="boolean")return JSON.stringify(v);
 if(typeof v==="number"){if(!Number.isFinite(v))throw Error("NONFINITE");return JSON.stringify(v);}
 if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
 if(record(v))return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
 throw Error("NON_JSON");
}
async function digest(text){
 const bytes=await crypto.subtle.digest("SHA-256",encoder.encode(text));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
}
function b64bytes(v){
 if(typeof v!=="string"||!v||v.length>2048||!/^[A-Za-z0-9+/]+={0,2}$/.test(v))throw Error("INVALID_BASE64");
 const binary=atob(v), bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
 let round="";for(const n of bytes)round+=String.fromCharCode(n);
 if(btoa(round)!==v)throw Error("NONCANONICAL_BASE64");
 return bytes;
}
function trustRecord(env,id,generatedAt,authority=DEFAULT_AUTHORITY){
 if(!KEY_ID.test(id)||id!==authority.key_id)return null;
 const protectedRegistry=String(env?.RISK_GATE_VERIFY_KEYS_JSON??"").trim();
 let ent;
 if(!protectedRegistry){
   // The production Ed25519 PUBLIC key is already pinned in reviewed code.
   // Absence of a duplicate secret must not disable genuine verification.
   ent={status:"active",public_key_spki_b64:authority.public_key_spki_b64};
 }else{
   let registry;
   try{registry=JSON.parse(protectedRegistry)}catch{return null;}
   if(!record(registry))return null;
   ent=registry[id];
 }
 if(!record(ent)||ent.status!=="active"||ent.public_key_spki_b64!==authority.public_key_spki_b64)return null;
 const n=Date.parse(generatedAt);
 if(ent.not_before&&n<Date.parse(ent.not_before))return null;
 if(ent.not_after&&n>Date.parse(ent.not_after))return null;
 return ent;
}
export async function verifyHotGRO(row,env,subject,now=Date.now(),authority=DEFAULT_AUTHORITY){
 if(!record(row)||row.archive_write_acknowledged!==1||
     row.schema_version!=="gro-1.1"||!HASH.test(String(row.record_sha256))||
     !HASH.test(String(row.payload_hash))||typeof row.object_json!=="string"||
     encoder.encode(row.object_json).byteLength>MAX_BYTES*8)return null;
 if(await digest(row.object_json)!==row.record_sha256)return null;
 let obj;try{obj=JSON.parse(row.object_json)}catch{return null;}
 if(!record(obj)||obj.schema_version!=="gro-1.1"||
     obj.subject?.type!==subject.type||obj.subject?.id!==subject.id||
     obj.object_id!==row.object_id||obj.generated_at!==row.generated_at||
     obj.expires_at!==row.expires_at||
     obj.issuer!=="Geomacro"||!record(obj.integrity)||
     obj.integrity.payload_hash!==row.payload_hash||
     obj.integrity.signing_key_id!==row.signing_key_id||
     obj.integrity.signature_scheme!=="Ed25519"||
     obj.integrity.canonicalization!=="geomacro-canonical-json-v1"||
     obj.verification?.status!=="VERIFIED"||
     obj.commercial_eligibility?.status!=="VERIFIED"||
     obj.decision_readiness?.status==="UNREADY"||
     !Number.isFinite(obj.risk?.score)||obj.risk.score<0||obj.risk.score>100||
     !Number.isFinite(obj.confidence)||obj.confidence<0||obj.confidence>1||
     !Array.isArray(obj.attribution)||!Array.isArray(obj.evidence)||
     obj.evidence.length===0||obj.evidence_summary?.independent_source_count<1||
     !["country-risk-v0.1.0-pilot","corridor-endpoint-max-v0.1.0-pilot"].includes(obj.methodology_version))
     return null;
 for(const k of ["input_hash","data_hash","calculation_hash","payload_hash"]){
   if(!HASH.test(String(obj.integrity[k]??"")))return null;
 }
 const generated=Date.parse(obj.generated_at),expires=Date.parse(obj.expires_at);
 if(!Number.isFinite(generated)||!Number.isFinite(expires)||
     generated>now+300000||generated>now||expires<=now||
     expires<=generated||expires-generated>3*60*60*1000+300000)return null;
 const ent=trustRecord(env,row.signing_key_id,obj.generated_at,authority);
 if(!ent)return null;
 const signable={...obj,integrity:{...obj.integrity,payload_hash:null,signature:null}};
 const bytes=encoder.encode(canonical(signable));
 if(await digest(new TextDecoder().decode(bytes))!==obj.integrity.payload_hash)return null;
 try{
   const pub=await crypto.subtle.importKey("spki",b64bytes(ent.public_key_spki_b64),
     {name:"Ed25519"},false,["verify"]);
   if(!await crypto.subtle.verify({name:"Ed25519"},pub,
     b64bytes(obj.integrity.signature),bytes))return null;
 }catch{return null;}
 return obj;
}
function finite(v,min,max){return typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;}
export function parseRequest(obj,now=Date.now()){
 if(!record(obj)||!keysOnly(obj,["request_id","country_iso3","subject","policy","evaluated_at","action_context","tier","category"]))
   return null;
 if(typeof obj.request_id!=="string"||obj.request_id.length<1||obj.request_id.length>256)return null;
 if(!["basic_focused","standard","complex_full"].includes(obj.tier))return null;
 const categoryMap={geopolitics:"geopolitics",macro:"macro",macro_fx:"macro",
   critical_minerals:"critical_minerals",rare_earth:"critical_minerals"};
 const category=obj.category===undefined?null:
   typeof obj.category==="string"?categoryMap[obj.category.toLowerCase()]:null;
 if(obj.category!==undefined&&!category)return null;
 let subject;
 if(obj.subject!==undefined){
   if(obj.country_iso3!==undefined||!record(obj.subject))return null;
   const s=obj.subject;
   if(s.type==="country"&&keysOnly(s,["type","country_iso3"])&&ISO3.test(s.country_iso3))
     subject={type:"country",id:s.country_iso3};
   else if(s.type==="corridor"&&
     keysOnly(s,["type","origin_country_iso3","destination_country_iso3"])&&
     ISO3.test(s.origin_country_iso3)&&ISO3.test(s.destination_country_iso3)&&
     s.origin_country_iso3!==s.destination_country_iso3)
     subject={type:"corridor",id:s.origin_country_iso3+">"+s.destination_country_iso3};
   else return null;
 }else{
   if(!ISO3.test(obj.country_iso3))return null;
   subject={type:"country",id:obj.country_iso3};
 }
 if(obj.evaluated_at!==undefined){
   const t=Date.parse(obj.evaluated_at);
   if(typeof obj.evaluated_at!=="string"||!Number.isFinite(t)||Math.abs(t-now)>300000)return null;
 }
 const p=obj.policy;
 if(!record(p)||!keysOnly(p,["policy_id","policy_version","continue_max_score",
   "reduce_limit_max_score","require_approval_max_score",
   "minimum_confidence_for_auto_continue","require_commercial_verification_for_continue",
   "max_positive_delta_for_auto_continue","hard_stop_driver_contributions"]))return null;
 if(typeof p.policy_id!=="string"||!p.policy_id||p.policy_id.length>256||
    typeof p.policy_version!=="string"||!p.policy_version||p.policy_version.length>128||
    !finite(p.continue_max_score,0,100)||!finite(p.reduce_limit_max_score,0,100)||
    !finite(p.require_approval_max_score,0,100)||
    !(p.continue_max_score<p.reduce_limit_max_score&&p.reduce_limit_max_score<p.require_approval_max_score)||
    !finite(p.minimum_confidence_for_auto_continue,0,1)||
    typeof p.require_commercial_verification_for_continue!=="boolean")return null;
 if(p.max_positive_delta_for_auto_continue!==undefined&&
    !finite(p.max_positive_delta_for_auto_continue,0,100))return null;
 if(p.hard_stop_driver_contributions!==undefined){
   if(!record(p.hard_stop_driver_contributions))return null;
   for(const [k,v] of Object.entries(p.hard_stop_driver_contributions)){
     if(!DRIVER.has(k)||!finite(v,0,100))return null;
   }
 }
 if(obj.action_context!==undefined){
   const a=obj.action_context;
   if(!record(a)||!keysOnly(a,["action_type","amount","currency","destination","metadata"])||
      (a.amount!==undefined&&!finite(a.amount,0,Number.MAX_SAFE_INTEGER))||
      (a.action_type!==undefined&&(typeof a.action_type!=="string"||a.action_type.length>128))||
      (a.currency!==undefined&&(typeof a.currency!=="string"||a.currency.length>32))||
      (a.destination!==undefined&&(typeof a.destination!=="string"||a.destination.length>256))||
      (a.metadata!==undefined&&!record(a.metadata)))return null;
 }
 return {request_id:obj.request_id,subject,policy:p,action_context:obj.action_context,tier:obj.tier,category};
}
