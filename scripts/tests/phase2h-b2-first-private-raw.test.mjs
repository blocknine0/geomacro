import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {B2_DAILY_LIMITS} from "../../workers/control-plane/src/b2-account-quota.mjs";
import {buildPhase2hPrivateRawRecords} from "../lib/phase2h-raw-original-records.mjs";
import {
 assertB2FirstSourceEnv,stageB2FirstPrivateOriginals,acknowledgeB2FirstD1
} from "../ops/phase2h-b2-first-private-raw.mjs";
import {verifyPhase2hB2Lifecycle}
 from "../ops/phase2h-verify-b2-72h-lifecycle.mjs";
const now=new Date("2026-11-03T19:50:00.000Z");
const env={
 GITHUB_ACTIONS:"true",GITHUB_REPOSITORY:"blocknine0/geomacro",
 GITHUB_REF:"refs/heads/main",
 B2_ACCOUNT_QUOTA_REQUIRED:"1",B2_ACCOUNT_QUOTA_WORKFLOW_ID:"registered_original_archive",
 B2_REQUEST_BUDGET:"12",PHASE2H_PROVIDER_MAINTENANCE:"true",
 CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),
 D1_DATABASE_ID:"00000000-0000-4000-8000-000000000001",
 CLOUDFLARE_API_TOKEN:"token-".repeat(8),
 B2_KEY_ID:"b2-write-key-id",B2_APPLICATION_KEY:"b2-write-key-secret",
};
const rows=buildPhase2hPrivateRawRecords([{
 category:"macro",title:"Central bank announces new inflation and monetary policy framework",
 sourceId:"centralbank",articleUrl:"https://centralbank.example.org/news/monetary-policy",
 publishedAt:"2026-11-03T19:30:00.000Z",credit:null,
}],{now,derive:()=>[]}).records;
const sufficient={
 ok:true,used:{total:0,GET:0,PUT:0,HEAD:0,NATIVE_AUTH:0},
  limits:B2_DAILY_LIMITS,
};
const verifiedLifecycle={
 phase2h_raw_prefix_verified:true,auto_deletion_paused:true,no_bucket_mutation:true,
};
const governorFactory=()=>({status:async()=>sufficient});
const lifecycleVerifier=async()=>verifiedLifecycle;
const digest=x=>createHash("sha256").update(x).digest("hex");

test("B2 first private original requires protected main, original metadata and atomic governor",()=>{
 assert.equal(assertB2FirstSourceEnv(env),true);
 for(const override of [{B2_ACCOUNT_QUOTA_REQUIRED:"0"},
  {GITHUB_REF:"refs/heads/untrusted"},{PHASE2H_PROVIDER_MAINTENANCE:"false"},
  {B2_ACCOUNT_QUOTA_WORKFLOW_ID:"unsafe"}]){
  assert.throws(()=>assertB2FirstSourceEnv({...env,...override}),
   /PHASE2H_B2_FIRST_PROTECTED_QUOTA_CONFIG_REQUIRED/u);
 }
});
test("genuine gzip object has two GET/SHA proofs before D1 write/ack",async()=>{
 const stages=[],bytes=[];
 const receipt=await stageB2FirstPrivateOriginals({
  rows,now,env,governorFactory,lifecycleVerifier,
  b2Factory:()=>({
   putWithMetadataVerification:async(key,compressed,{verifyRestored})=>{
    stages.push("PUT_GET");assert.match(key,/private\/phase2h-raw-news\/2026\/11\/03\/.*\.json\.gz$/u);
    await verifyRestored(compressed);bytes.push(Buffer.from(compressed));
    return {full_body_readback_verified:true,sha256:digest(compressed),bytes:compressed.length};
   },
   get:async(key)=>{
    stages.push("SECOND_GET");assert.match(key,/phase2h-raw-news/u);return bytes[0];
   },
  }),
 });
 assert.deepEqual(stages,["PUT_GET","SECOND_GET"]);
 assert.equal(receipt.record_count,1);
 assert.equal(receipt.storage_confirmed,true);
 assert.equal(receipt.d1_receipt_pending,true);
 assert.equal(receipt.paid_eligible,false);
 let calls=0;
 const ack=await acknowledgeB2FirstD1({
  receipt,postResult:{stored:1,duplicate:0,rejected_conflicts:0,readback_verified:true,
   per_original_readback_verified:true,verified_originals:1,
   verified_record_ids:[rows[0].record_id],quarantined_record_ids:[]},
  endpoint:"https://geomacro-control-plane.daspallab202391.workers.dev",
  token:"a".repeat(64),
  fetchImpl:async(url,opts)=>{
   calls++;const b=JSON.parse(opts.body);
   assert.match(url,/\/v1\/internal\/phase2h-raw-news$/u);
   assert.equal(opts.method,"PUT");
   assert.equal(b.object_sha256,receipt.object_sha256);
   assert.equal(b.schema,"geomacro.phase2h.b2-first-archive-ack.v2");
   assert.equal(b.items[0].raw_json,JSON.stringify(rows[0]));
   assert.equal(b.items.length,1);
   assert.equal(b.items[0].record_id,rows[0].record_id);
   return Response.json({ok:true,archived:1,
    independent_d1_archive_ack_verified:true,
    d1_atomic_one_statement_returning_verified:true,
    b2_first_exact_raw_json_d1_verified:true,
    rights_verified:false,payments:0});
  },
 });
 assert.equal(calls,1);
 assert.equal(ack.b2_verified,true);
 assert.equal(ack.d1_ack_verified,true);
 assert.equal(ack.archived,1);
 assert.equal(ack.paid_eligible,false);
});
test("quota hold cannot PUT B2 or manufacture verified storage",async()=>{
 let calls=0;
 const receipt=await stageB2FirstPrivateOriginals({
  rows,now,env,
  governorFactory:()=>({status:async()=>({...sufficient,used:{total:7540,GET:2400,PUT:5000,HEAD:100,NATIVE_AUTH:40}})}),
  b2Factory:()=>{calls++;throw Error("UNEXPECTED_B2");},
 });
 assert.equal(receipt.storage_confirmed,false);
 assert.equal(calls,0);
 assert.equal(receipt.status,"B2_SHARED_ACCOUNT_HEADROOM_HELD");
});
test("provider lifecycle unverified blocks B2 PUT, not paid-gate bypass",async()=>{
 let puts=0;
 await assert.rejects(
  stageB2FirstPrivateOriginals({rows,now,env,governorFactory,
   lifecycleVerifier:async()=>({...verifiedLifecycle,auto_deletion_paused:false}),
   b2Factory:()=>{puts++;throw Error("UNREACHABLE");},
  }),/PHASE2H_B2_FIRST_PROVIDER_LIFECYCLE_NOT_ACCEPTED/u);
 assert.equal(puts,0);
});
test("historic immutable duplicates do not get bogus B2 archived metadata",async()=>{
 let calls=0;
 const result=await acknowledgeB2FirstD1({
  receipt:{storage_confirmed:true,rows,record_count:1,object_sha256:"e".repeat(64)},
  postResult:{stored:0,duplicate:1,rejected_conflicts:0},
  fetchImpl:async()=>{calls++;throw Error("MUST_NOT_CALL");},
 });
 assert.equal(result.archived,0);
 assert.equal(calls,0);
 assert.equal(result.status,"B2_FIRST_D1_HISTORIC_IDENTITY_NEEDS_RECOVERY");
});
test("false Worker ACK cannot be counted as B2-first D1 parity",async()=>{
 const result=await acknowledgeB2FirstD1({
  receipt:{storage_confirmed:true,rows,record_count:1,object_sha256:"e".repeat(64)},
  postResult:{stored:1,duplicate:0,rejected_conflicts:0,readback_verified:true,
   per_original_readback_verified:true,verified_originals:1,
   verified_record_ids:[rows[0].record_id],quarantined_record_ids:[]},
  endpoint:"https://geomacro-control-plane.daspallab202391.workers.dev",
  token:"a".repeat(64),
  fetchImpl:async()=>Response.json({ok:true,archived:1,
   independent_d1_archive_ack_verified:false,rights_verified:false,payments:0}),
 });
 assert.equal(result.archived,0);
 assert.equal(result.deferred,1);
 assert.equal(result.d1_ack_verified,false);
 assert.equal(result.all_selected_originals_archived,false);
});
test("one duplicate cannot block a genuine fresh B2/D1 ACK in the same original batch",async()=>{
 const r2=buildPhase2hPrivateRawRecords([{
  category:"geopolitics",
  title:"Government announces new regional border security measures",
  sourceId:"government",articleUrl:"https://government.example.org/border",
  publishedAt:"2026-11-03T19:35:00.000Z",credit:null,
 }],{now,derive:()=>[]}).records[0];
 const selected=[...rows,r2],calls=[];
 const receipt={storage_confirmed:true,rows:selected,record_count:2,
  object_sha256:"e".repeat(64)};
 const result=await acknowledgeB2FirstD1({
  receipt,postResult:{stored:1,duplicate:1,rejected_conflicts:0,
   verified_originals:2,readback_verified:true,
   per_original_readback_verified:true,
   verified_record_ids:selected.map(r=>r.record_id),quarantined_record_ids:[]},
  endpoint:"https://geomacro-control-plane.daspallab202391.workers.dev",
  token:"a".repeat(64),
  fetchImpl:async(url,opts)=>{
   const body=JSON.parse(opts.body);
   assert.equal(body.items.length,1);
   const id=body.items[0].record_id;
   calls.push(id);
   return id===r2.record_id?
    Response.json({ok:false,error:"PRIVATE_ARCHIVE_ACK_READBACK_UNVERIFIED"},{status:503}):
    Response.json({ok:true,archived:1,independent_d1_archive_ack_verified:true,
     d1_atomic_one_statement_returning_verified:true,
     b2_first_exact_raw_json_d1_verified:true,
     rights_verified:false,payments:0});
  },
 });
 assert.deepEqual(calls,selected.map(r=>r.record_id));
 assert.equal(result.archived,1);
 assert.equal(result.deferred,1);
 assert.equal(result.status,"B2_FIRST_PARTIAL_D1_ACK_VERIFIED");
 assert.equal(result.d1_ack_verified,true);
 assert.equal(result.all_selected_originals_archived,false);
});


test("real 20-original B2 PUT/GET proof ACKs 19 readback-verified siblings, never one quarantined collision",async()=>{
 const selected=Array.from({length:20},(_,i)=>({
  record_id:i.toString(16).padStart(64,"0"),
  raw_sha256:(i+20).toString(16).padStart(64,"0"),
  category:["geopolitics","macro","rare_earth"][i%3]
 }));
 const quarantine=selected[9].record_id;
 const accepted=selected.filter(r=>r.record_id!==quarantine);
 const calls=[];
 const receipt={storage_confirmed:true,rows:selected,record_count:20,
  object_sha256:"e".repeat(64)};
 const result=await acknowledgeB2FirstD1({
  receipt,postResult:{stored:18,duplicate:1,rejected_conflicts:1,
   verified_originals:19,readback_verified:true,
   per_original_readback_verified:true,
   verified_record_ids:accepted.map(r=>r.record_id),
   quarantined_record_ids:[quarantine]},
  endpoint:"https://geomacro-control-plane.daspallab202391.workers.dev",
  token:"a".repeat(64),
  fetchImpl:async(url,opts)=>{
   const request=JSON.parse(opts.body);
   calls.push(request.items[0].record_id);
   assert.equal(request.object_sha256,receipt.object_sha256);
   assert.equal(request.items.length,1);
   assert.equal(request.items[0].raw_sha256,
    selected.find(x=>x.record_id===request.items[0].record_id).raw_sha256);
   return Response.json({ok:true,archived:1,
    independent_d1_archive_ack_verified:true,
    d1_atomic_one_statement_returning_verified:true,
    b2_first_exact_raw_json_d1_verified:true,
    rights_verified:false,payments:0});
  }
 });
 assert.equal(result.status,"B2_FIRST_PARTIAL_D1_ACK_VERIFIED");
 assert.equal(result.archived,19);
 assert.equal(result.deferred,1);
 assert.equal(result.independently_verified_id_count,19);
 assert.equal(result.quarantined_immutable_collision_count,1);
 assert.equal(result.d1_ack_verified,true);
 assert.equal(result.all_selected_originals_archived,false);
 assert.deepEqual(calls,accepted.map(r=>r.record_id));
 assert(!calls.includes(quarantine));
});
test("incomplete, duplicate or forged per-record proofs NEVER authorize B2 ACK network writes",async()=>{
 const selected=[...rows],receipt={storage_confirmed:true,
  rows:selected,record_count:1,object_sha256:"e".repeat(64)};
 const base={stored:1,duplicate:0,rejected_conflicts:0,
  verified_originals:1,readback_verified:true,
  per_original_readback_verified:true,verified_record_ids:[rows[0].record_id],
  quarantined_record_ids:[]};
 for(const mutant of [
  {...base,verified_record_ids:[]},
  {...base,verified_record_ids:["f".repeat(64)]},
  {...base,quarantined_record_ids:[rows[0].record_id]},
  {...base,per_original_readback_verified:false},
  {...base,verified_originals:0},
  {...base,rejected_conflicts:1},
 ]){
  let calls=0;
  const result=await acknowledgeB2FirstD1({receipt,postResult:mutant,
   fetchImpl:async()=>{calls++;throw Error("UNAUTHORIZED_NETWORK");}});
  assert.equal(result.archived,0);
  assert.equal(result.d1_ack_verified??false,false);
  assert.equal(calls,0);
 }
});
test("known provider-native lifecycle rejection remains a redacted actionable error",async()=>{
 let puts=0;
 await assert.rejects(stageB2FirstPrivateOriginals({
  rows,now,env,governorFactory,
  lifecycleVerifier:async()=>{throw Error("PHASE2H_B2_72H_AUTOMATIC_DELETION_STILL_ENABLED");},
  b2Factory:()=>{puts++;throw Error("UNREACHABLE");},
 }),/PHASE2H_B2_FIRST_AUTOMATIC_DELETION_STILL_ENABLED/u);
 assert.equal(puts,0);
});
test("untrusted raw lifecycle error strings can never disclose provider details",async()=>{
 await assert.rejects(stageB2FirstPrivateOriginals({
  rows,now,env,governorFactory,
  lifecycleVerifier:async()=>{throw Error("SECRET native raw HTTP bearer");},
 }),/^Error: PHASE2H_B2_FIRST_PROVIDER_LIFECYCLE_UNVERIFIED$/u);
});

test("lifecycle 403 with archive-read credentials retries the distinct primary pair with a fresh reservation",async()=>{
 const reservations=[],credentials=[];
 const lifecycleEnv={...env,
  B2_ARCHIVE_READ_KEY_ID:"archive-read-key-id",
  B2_ARCHIVE_READ_APPLICATION_KEY:"archive-read-application-secret",
 };
 const result=await verifyPhase2hB2Lifecycle({env:lifecycleEnv,
  governor:{reserve:async kind=>{reservations.push(kind);}},
  fetchImpl:async(_url,init)=>{
   const credential=init.headers.Authorization.match(/Credential=([^/]+)/u)?.[1];
   credentials.push(credential);
   return credentials.length===1
    ?new Response("<Error><Code>AccessDenied</Code></Error>",{status:403})
    :new Response("<LifecycleConfiguration></LifecycleConfiguration>",{status:200});
  },
 });
 assert.deepEqual(credentials,["archive-read-key-id",env.B2_KEY_ID]);
 assert.deepEqual(reservations,["GET","GET"]);
 assert.equal(result.provider_lifecycle_readback_verified,true);
 assert.equal(result.no_bucket_mutation,true);
 const deniedReservations=[];
 await assert.rejects(verifyPhase2hB2Lifecycle({env:lifecycleEnv,
  governor:{reserve:async kind=>{deniedReservations.push(kind);}},
  fetchImpl:async()=>new Response("<Error><Code>AccessDenied</Code></Error>",{status:403}),
 }),error=>error.message==="PHASE2H_B2_72H_PROVIDER_LIFECYCLE_HTTP_403");
 assert.deepEqual(deniedReservations,["GET","GET"]);
});

test("lifecycle failures preserve exact HTTP and shared quota reason codes",async()=>{
 const reasons=[
  ["PHASE2H_B2_72H_PROVIDER_LIFECYCLE_HTTP_403",
   "PHASE2H_B2_FIRST_PROVIDER_LIFECYCLE_HTTP_403"],
  ["B2_GLOBAL_DAILY_QUOTA_EXHAUSTED",
   "PHASE2H_B2_FIRST_B2_GLOBAL_DAILY_QUOTA_EXHAUSTED"],
  ["B2_ACCOUNT_GLOBAL_QUOTA_D1_NETWORK_FAILED",
   "PHASE2H_B2_FIRST_B2_ACCOUNT_GLOBAL_QUOTA_D1_NETWORK_FAILED"],
 ];
 for(const [input,expected] of reasons){
  let puts=0;
  await assert.rejects(stageB2FirstPrivateOriginals({
   rows,now,env,governorFactory,
   lifecycleVerifier:async()=>{throw Error(input);},
   b2Factory:()=>{puts++;throw Error("UNEXPECTED_B2");},
  }),error=>error.message===expected);
  assert.equal(puts,0);
 }
});

test("known provider-native lifecycle rejection remains a redacted actionable error",async()=>{
 let puts=0;
 await assert.rejects(stageB2FirstPrivateOriginals({
  rows,now,env,governorFactory,
  lifecycleVerifier:async()=>{throw Error("PHASE2H_B2_72H_AUTOMATIC_DELETION_STILL_ENABLED");},
  b2Factory:()=>{puts++;throw Error("UNREACHABLE");},
 }),/PHASE2H_B2_FIRST_AUTOMATIC_DELETION_STILL_ENABLED/u);
 assert.equal(puts,0);
});
test("untrusted raw lifecycle error strings can never disclose provider details",async()=>{
 await assert.rejects(stageB2FirstPrivateOriginals({
  rows,now,env,governorFactory,
  lifecycleVerifier:async()=>{throw Error("SECRET native raw HTTP bearer");},
 }),/^Error: PHASE2H_B2_FIRST_PROVIDER_LIFECYCLE_UNVERIFIED$/u);
});
