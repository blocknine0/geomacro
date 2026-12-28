/**
 * Public, source-safe, single-read rolling 72h Website Intelligence cohort.
 * This is a materialized derivative of the EXISTING Website archive, not an
 * additional D1/PREDGE ingest, licensed dataset, risk score or paid product.
 */
import {createHash} from "node:crypto";
import {isPermanentArchiveSignal,CATEGORIES} from "../ops/publish-permanent-derived-news-archive.mjs";

export const WEBSITE_PILOT_SNAPSHOT_SCHEMA="geomacro.website-intelligence-three-category-72h.v1";
export const WEBSITE_PILOT_MAX_ROWS=600;
const err=code=>{throw Error("WEBSITE_PILOT_SNAPSHOT_"+code)};
const tally=rows=>Object.fromEntries(CATEGORIES.map(category=>[
 category,rows.filter(row=>row.category===category).length,
]));
const idDigest=rows=>createHash("sha256")
 .update(rows.map(row=>row.id).sort().join("\n")).digest("hex");

const byRecency=(a,b)=>b.published_at.localeCompare(a.published_at)||a.id.localeCompare(b.id);

export function selectBalanced72hCohort(rows,maxRows=WEBSITE_PILOT_MAX_ROWS){
 if(!Array.isArray(rows)||!Number.isInteger(maxRows)||maxRows<0)err("INPUT_INVALID");
 const sorted=[...rows].sort(byRecency);
 if(sorted.length<=maxRows)return {selected:sorted,dropped_count:0,eligible_count:sorted.length};
 const buckets=CATEGORIES.map(category=>sorted.filter(row=>row.category===category));
 const selected=[];
 const cursors=buckets.map(()=>0);
 while(selected.length<maxRows){
  let progressed=false;
  for(let i=0;i<buckets.length&&selected.length<maxRows;i++){
   if(cursors[i]<buckets[i].length){
    selected.push(buckets[i][cursors[i]++]);
    progressed=true;
   }
  }
  if(!progressed)break;
 }
 selected.sort(byRecency);
 return {
  selected,
  eligible_count:sorted.length,
  dropped_count:sorted.length-selected.length,
 };
}

export function buildWebsitePilotSnapshot(archiveRows,now=Date.now(),options={}){
 if(!Array.isArray(archiveRows)||!Number.isFinite(now))err("INPUT_INVALID");
 const overflowStrategy=options?.overflowStrategy??"fail_closed";
 const deduplicateExact=options?.deduplicateExact===true;
 const records=[],ids=new Map();
 let deduplicatedExactCount=0;
 for(const row of archiveRows){
  if(!isPermanentArchiveSignal(row,now,{allowHistorical:true}))
   err("INVALID_ARCHIVE_ROW");
  if(!isPermanentArchiveSignal(row,now,{allowHistorical:false}))continue;
  if(ids.has(row.id)){
   if(JSON.stringify(ids.get(row.id))!==JSON.stringify(row))
    err("CONFLICTING_SOURCE_NATIVE_ID");
   if(deduplicateExact){
    deduplicatedExactCount++;
    continue;
   }
   err("DUPLICATE_SOURCE_NATIVE_ID");
  }
  ids.set(row.id,row);
  records.push(row);
 }
 let selected=records;
 let complete=true;
 let eligibleCount=records.length;
 let droppedCount=0;
 if(records.length>WEBSITE_PILOT_MAX_ROWS){
  if(overflowStrategy!=="balanced_recency")err("CAPACITY_OVER_600_FAIL_CLOSED");
  const retention=selectBalanced72hCohort(records,WEBSITE_PILOT_MAX_ROWS);
  selected=retention.selected;
  eligibleCount=retention.eligible_count;
  droppedCount=retention.dropped_count;
  complete=false;
 } else {
  selected=[...records].sort(byRecency);
 }
 const counts=tally(selected);
 const base={
  schema:WEBSITE_PILOT_SNAPSHOT_SCHEMA,ok:true,
  checked_at:new Date(now).toISOString(),
  source:"GEOMACRO_PUBLIC_WEBSITE_INTELLIGENCE_ARCHIVE",
  categories:[...CATEGORIES],
  original_release_delay_minutes:0,
  retention_hours:72,
  complete,max_items:WEBSITE_PILOT_MAX_ROWS,
  item_count:selected.length,counts,
  source_native_ids_sha256:idDigest(selected),
  free_website_only:true,attributed_research_only:true,
  scored:false,signed:false,chargeable:false,
  upstream_source_rights_automatically_granted:false,
  unverified_osint_remains_unverified:true,
  raw_upstream_delivered:false,payments:0,
  signals:selected,
 };
 if(droppedCount>0||deduplicatedExactCount>0){
  base.retention_diagnostics=Object.freeze({
   overflow_strategy:overflowStrategy,
   eligible_count:eligibleCount,
   dropped_count:droppedCount,
   deduplicated_exact_count:deduplicatedExactCount,
  });
 }
 return Object.freeze(base);
}

/**
 * Independent no-D1 public static readback. All original IDs, payloads and
 * attribution must match; only deployment observation clock may drift.
 */
export function verifyWebsitePilotStaticReadback(expected,actual,now=Date.now()){
 if(!Number.isFinite(now)||!expected||!actual||
    actual.schema!==WEBSITE_PILOT_SNAPSHOT_SCHEMA||
    actual.complete!==expected.complete||(actual.complete!==true&&actual.retention_diagnostics?.overflow_strategy!=="balanced_recency")||actual.free_website_only!==true||
    actual.attributed_research_only!==true||
    actual.raw_upstream_delivered!==false||actual.signed!==false||
    actual.chargeable!==false||
    actual.unverified_osint_remains_unverified!==true||
    actual.retention_hours!==72||actual.original_release_delay_minutes!==0||
    actual.max_items!==WEBSITE_PILOT_MAX_ROWS||
    !Array.isArray(actual.signals)||actual.signals.length!==actual.item_count||
    actual.signals.length>WEBSITE_PILOT_MAX_ROWS)
  err("LIVE_CONTRACT_INVALID");
 const actualAt=Date.parse(actual.checked_at);
 const expectedAt=Date.parse(expected.checked_at);
 if(!Number.isFinite(actualAt)||!Number.isFinite(expectedAt)||
    actualAt>now+60_000||expectedAt>now+60_000||
    now-actualAt>6*60*60_000||now-expectedAt>6*60*60_000)
  err("STALE_OR_FUTURE_DEPLOYMENT");
 const withoutClock=(obj)=>{const {checked_at,...rest}=obj;return JSON.stringify(rest);};
 if(withoutClock(expected)!==withoutClock(actual))
  err("EXACT_ID_PAYLOAD_ATTRIBUTION_MISMATCH");
 if(idDigest(actual.signals)!==actual.source_native_ids_sha256||
    JSON.stringify(tally(actual.signals))!==JSON.stringify(actual.counts))
  err("ID_DIGEST_OR_CATEGORY_COUNTS_MISMATCH");
 return Object.freeze({
  schema:"geomacro.website-predge-static-source-readback.v1",
  same_website_archive_source_native_ids_verified:true,
  exact_72h_native_clock_and_attribution_verified:true,
  counts:actual.counts,
  source_native_ids_sha256:actual.source_native_ids_sha256,
  recent_rows:actual.item_count,retention_hours:72,
  d1_reads:0,predge_gets:0,payments:0,
 });
}
