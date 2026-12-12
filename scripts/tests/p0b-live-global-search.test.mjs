import test from "node:test";
import assert from "node:assert/strict";
import {p0bHeadlineEvent,p0bProjectEvidenceBounded} from "../lib/p0b-event-grounded-projection.mjs";
import {p0bGlobalNewsFallback} from "../lib/p0b-live-global-search.mjs";
import {p0aAuditOriginal} from "../lib/p0a-evidence-quality.mjs";
import {buildPhase2hPrivateRawRecords} from "../lib/phase2h-raw-original-records.mjs";
const now=Date.parse("2026-10-30T09:00:00.000Z");
const gdeltManifest=()=>["export.CSV","mentions.CSV","gkg.csv"]
 .map(kind=>"1234 "+"a".repeat(32)+" https://data.gdeltproject.org/gdeltv2/20261030084500."+kind+".zip").join("\\n").replaceAll("\\n","\n");
test("all three category originals allow bounded event-specific fact and implication",()=>{
 for(const [category,title] of [
  ["geopolitics","United Nations announces sanctions on export shipments"],
  ["macro","India reports inflation data for October 2026"],
  ["rare_earth","India announces lithium recycling programme"]
 ]){
  const e=p0bHeadlineEvent(title,category);
  assert.ok(e,category);
  assert.notEqual(e.what,e.why);
  assert.ok(e.why.length>45);
 }
 assert.equal(p0bHeadlineEvent("A story about lithium","rare_earth"),null);
});
test("event-grounded projection recognizes high-signal actions across the full topic set",()=>{
 for(const [category,title] of [
  ["geopolitics","United Nations announces secondary sanctions on dual-use semiconductor exports"],
  ["geopolitics","Government announces naval blockade and airspace closure in the Red Sea"],
  ["macro","Central Bank announces emergency rate hike and quantitative tightening"],
  ["macro","Finance Ministry announces sovereign debt restructuring after a credit downgrade"],
  ["rare_earth","Chile imposes antimony export quota after a mine strike"],
  ["rare_earth","Mining company reports smelter outage affecting dysprosium and graphite output"],
 ]){
  const event=p0bHeadlineEvent(title,category);
  assert.ok(event,category+" "+title);
  assert.notEqual(event.what,event.why);
 }
});

test("canonical original SHA remains immutable through read-time projection",()=>{
 const item=buildPhase2hPrivateRawRecords([{
  category:"rare_earth",title:"India announces lithium recycling programme",
  publishedAt:"2026-10-30T08:00:00.000Z",sourceId:"gov_ind",
  articleUrl:"https://official.example.org/lithium",credit:null,
 }],{now:new Date(now),derive:()=>[]}).records[0];
 const old=JSON.stringify(item);
 const five=p0bProjectEvidenceBounded(item);
 assert.ok(five);
 assert.equal(p0aAuditOriginal({...item,analysis:five}).status,"PASS");
 assert.equal(JSON.stringify(item),old);
 assert.equal(five.evidence_and_confidence.paid_eligible,false);
});
test("latest world discovery is not substituted for original publisher proof",async()=>{
 const calls=[];
 const fetchImpl=async url=>{
  const u=new URL(url);calls.push(u.hostname+u.pathname);
  const data=u.hostname==="data.gdeltproject.org"?
   {articles:[{title:"Article",url:"https://example.org/world"}]}:
   u.pathname==="/api/search.json"?
   {results:[{link:"/government/news/india-lithium-recycling"}]}:
   {title:"India announces lithium recycling programme",
    first_published_at:"2026-10-30T08:00:00.000Z"};
  return {status:200,redirected:false,headers:{get:()=>"application/json"},
   text:async()=>u.hostname==="data.gdeltproject.org"?gdeltManifest():JSON.stringify(data)};
 };
 const r=await p0bGlobalNewsFallback({question:"India lithium recycling programme",
  countryIso3:"IND",category:"rare_earth",fetchImpl,now});
 assert.equal(r.attempted,true);
 assert.equal(r.first_party_matches.length,1);
 assert.equal(r.gdelt_discovery_count,0);
 assert.equal(r.first_party_matches[0].paid_eligible,false);
 assert.equal(r.exhaustive_global_search,false);
 assert.ok(calls.includes("www.gov.uk/api/content/government/news/india-lithium-recycling"));
});


test("real upstream failures expose bounded statuses, not publisher URLs or response data",async()=>{
 const fetchImpl=async url=>({
  status:new URL(url).hostname==="www.gov.uk"?403:429,
  redirected:false,headers:{get:()=> "application/json"},
  text:async()=> "untrusted upstream content"
 });
 const result=await p0bGlobalNewsFallback({
  question:"Ukraine sanctions update",countryIso3:"UKR",
  category:"geopolitics",now,fetchImpl
 });
 assert.equal(result.first_party_matches.length,0);
 assert.deepEqual(result.provider_diagnostics,{govuk:"HTTP_403",gdelt:"HTTP_429",rss:"FEED_UNAVAILABLE",reliefweb:"RELIEFWEB_APPNAME_UNAVAILABLE"});
 assert.equal(result.provider_errors,2);
 assert.equal(result.status,"GLOBAL_PROVIDER_UNAVAILABLE");
 assert.doesNotMatch(JSON.stringify(result),/untrusted upstream content|https?:\/\//u);
});


test("Workers-compatible manual redirects preserve fail-closed 3xx source policy",async()=>{
 const seen=[];
 const fetchImpl=async (_url,opts)=>{
  seen.push(opts?.redirect);
  return {status:302,redirected:false,headers:{get:()=> "text/html"},
   text:async()=> "redirect body must never become evidence"};
 };
 const r=await p0bGlobalNewsFallback({
  question:"Ukraine sanctions update",countryIso3:"UKR",
  category:"geopolitics",now,fetchImpl
 });
 assert.ok(seen.length>=3&&seen.every(x=>x==="manual"));
 assert.deepEqual(r.provider_diagnostics,{govuk:"REDIRECT_DENIED",gdelt:"REDIRECT_DENIED",rss:"FEED_UNAVAILABLE",reliefweb:"RELIEFWEB_APPNAME_UNAVAILABLE"});
 assert.equal(r.status,"GLOBAL_PROVIDER_UNAVAILABLE");
 assert.equal(r.first_party_matches.length,0);
 assert.doesNotMatch(JSON.stringify(r),/redirect body must never become evidence/u);
});


test("GOV.UK native first publication with timezone offset is original evidence",async()=>{
 const fetchImpl=async url=>{
  const u=new URL(url);
  const data=u.hostname==="www.gov.uk"&&u.pathname==="/api/search.json"?
   {results:[{link:"/government/news/india-announces-lithium-recycling-programme"}]}:
   u.hostname==="www.gov.uk"&&u.pathname.startsWith("/api/content/")?
   {title:"India announces lithium recycling programme",
    first_published_at:"2026-10-30T09:30:00+01:30"}:
   {articles:[]};
  const isFeed=u.hostname!=="www.gov.uk"&&u.hostname!=="api.gdeltproject.org";
  return {status:200,redirected:false,
   headers:{get:k=>k==="content-type"?(isFeed?"application/rss+xml":"application/json"):null},
   text:async()=>isFeed?"<?xml version=\"1.0\"?><rss></rss>":JSON.stringify(data)};
 };
 const r=await p0bGlobalNewsFallback({question:"India lithium recycling programme",
  countryIso3:"IND",category:"rare_earth",fetchImpl,now});
 assert.equal(r.first_party_matches.length,1);
 assert.equal(r.first_party_matches[0].original_published_at,"2026-10-30T08:00:00.000Z");
 assert.equal(r.first_party_matches[0].first_party_content_api_metadata_verified,true);
});


test("official call and statement headline speech acts produce factual, distinct geopolitical why",()=>{
 for(const title of [
  "Foreign Minister's call with the President of Ukraine: 28 October 2026",
  "Foreign Minister's statement on Ukraine security assistance"
 ]){
  const x=p0bHeadlineEvent(title,"geopolitics");
  assert.ok(x,title);
  assert.notEqual(x.what,x.why);
  assert.match(x.what,/Foreign Minister/u);
  assert.match(x.what,/Ukraine/u);
  assert.match(x.why,/unverified|not proof/u);
  assert.equal(/\b(?:agreement signed|ceasefire reached)\b/iu.test(x.what),false);
 }
 assert.equal(p0bHeadlineEvent("Foreign Minister's call with President of Ukraine",
  "macro"),null);
});

test("transient GDELT timeout gets one bounded discovery retry, never a verified GRO",async()=>{
 let gdeltCalls=0;const durations=[];
 const fetchImpl=async (url,options)=>{
  const host=new URL(url).hostname;
  if(host==="data.gdeltproject.org"){
   gdeltCalls++;durations.push(options.signal ? "bounded" : "unbounded");
   if(gdeltCalls===1)throw Object.assign(new Error("simulated provider timeout"),
     {name:"TimeoutError"});
   return {status:200,redirected:false,headers:{get:()=>"text/plain"},
    text:async()=>gdeltManifest()};
  }
  if(host==="www.gov.uk")return {status:200,redirected:false,
   headers:{get:()=>"application/json"},text:async()=>JSON.stringify({results:[]})};
  return {status:404,redirected:false,headers:{get:()=>"text/plain"},
    text:async()=>""};
 };
 const result=await p0bGlobalNewsFallback({question:"Ukraine sanctions update",
  countryIso3:"UKR",category:"geopolitics",now,fetchImpl});
 assert.equal(gdeltCalls,2);
 assert.deepEqual(durations,["bounded","bounded"]);
 assert.equal(result.gdelt_discovery_count,0);
 assert.equal(result.provider_diagnostics.gdelt,"OK");
 assert.equal(result.first_party_matches.length,0);
 assert.equal(result.status,"NO_VERIFIED_NEWS");
 assert.ok(!JSON.stringify(result).includes("Unverified discovery"));
});
test("permanent GDELT timeout retries at most twice and fails closed",async()=>{
 let gdeltCalls=0;
 const fetchImpl=async url=>{
  const host=new URL(url).hostname;
  if(host==="data.gdeltproject.org"){
   gdeltCalls++;
   throw Object.assign(new Error("simulated timeout"),{name:"TimeoutError"});
  }
  if(host==="www.gov.uk")return {status:200,redirected:false,
   headers:{get:()=>"application/json"},text:async()=>JSON.stringify({results:[]})};
  return {status:404,redirected:false,headers:{get:()=>"text/plain"},
   text:async()=>""};
 };
 const result=await p0bGlobalNewsFallback({question:"Latest Canada critical minerals news",
  countryIso3:"CAN",category:"rare_earth",now,fetchImpl});
 assert.equal(gdeltCalls,2);
 assert.equal(result.provider_diagnostics.gdelt,"UPSTREAM_TIMEOUT");
 assert.equal(result.first_party_matches.length,0);
 assert.equal(result.gdelt_discovery_count,0);
 assert.equal(result.exhaustive_global_search,false);
});


test("P0-B reuses one existing official search per tick while rotating fixed topic buckets",async()=>{
 const queries=[];
 const start=Date.parse("2026-11-06T00:00:00Z");
 const fetchImpl=async url=>{
  const u=new URL(url);
  if(u.hostname==="www.gov.uk"&&u.pathname==="/api/search.json"){
   queries.push(u.searchParams.get("q"));
   return {status:200,redirected:false,headers:{get:()=>"application/json"},
    text:async()=>JSON.stringify({results:[]})};
  }
  if(u.hostname==="data.gdeltproject.org")return {status:200,redirected:false,
   headers:{get:()=>"text/plain"},text:async()=>gdeltManifest()};
  return {status:404,redirected:false,headers:{get:()=>"text/plain"},text:async()=>""};
 };
 const first=await p0bGlobalNewsFallback({question:"Current central bank liquidity",
  countryIso3:"IND",category:"macro",fetchImpl,now:start});
 const next=await p0bGlobalNewsFallback({question:"Current central bank liquidity",
  countryIso3:"IND",category:"macro",fetchImpl,now:start+20*60000});
 assert.equal(queries.length,2);
 assert.notEqual(queries[0],queries[1]);
 assert.notEqual(first.topic_bucket_id,next.topic_bucket_id);
 assert.equal(first.topic_tags.length>0,true);
 assert.equal(first.affected_asset_hints.length<=8,true);
 assert.equal(first.first_party_matches.length,0);
});
