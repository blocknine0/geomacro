import test from 'node:test';
import assert from 'node:assert/strict';
import {candidateConfig,verifyCandidateBindings,prepareCandidate,getCandidateProviderJSON,
 uploadedVersionIdFromWranglerEvents,
 assertBaselineRiskStreamSigningBindings,assertRiskStreamAttesterBearerBindings}
 from '../ops/prepare-optimized-worker-candidate.mjs';
import {reviewedHot50CandidateVars,REVIEWABLE_ADDITIVE_SECRETS}
 from '../lib/canary-additive-binding-parity.mjs';
const sha='a'.repeat(40);
const researchRuntime={RISK_STREAM_ACTIVE:'1',STREAM_INGESTION_ENABLED:'true',
 STREAM_MODE:'PRODUCTION',RISK_STREAM_HOT50_AUTONOMOUS_ENABLED:'1'};
const baseline={resources:{script_runtime:{compatibility_date:'2026-10-03',compatibility_flags:[]},bindings:[
 {name:'DB',type:'d1',id:'canonical-db'},
 {name:'CONTROL_PLANE_TOKEN',type:'secret_text'},
 {name:'PAYMENT_ENABLED',type:'plain_text',text:'0'},
 {name:'GEOMACRO_SOURCE_SHA',type:'plain_text',text:'b'.repeat(40)}]}};
const candidate=()=>{const v=structuredClone(baseline);
 for(const [name,text] of Object.entries(reviewedHot50CandidateVars(sha,researchRuntime))){
  const row=v.resources.bindings.find(x=>x.name===name);
  if(row)row.text=text;
  else v.resources.bindings.push({name,type:'plain_text',text});
 }
 return v;
};
test('candidate inherits all production secrets/resources/flags without copying values',()=>{
 const config=candidateConfig(baseline,sha,[],researchRuntime);
 const {STREAM_MODE,...normalVars}=reviewedHot50CandidateVars(sha,researchRuntime);
 assert.deepEqual(config.vars,normalVars);
 assert.deepEqual(config.unsafe.bindings,[{name:'DB',type:'inherit'},
  {name:'CONTROL_PLANE_TOKEN',type:'inherit'},{name:'PAYMENT_ENABLED',type:'inherit'},
  {name:'STREAM_MODE',type:'plain_text',text:STREAM_MODE}]);
 assert.doesNotMatch(JSON.stringify(config),/canonical-db|secret_text/);
 assert.equal(config.vars.RISK_STREAM_ACTIVE,'1');
 assert.equal(config.vars.STREAM_INGESTION_ENABLED,'true');
 assert.equal(config.unsafe.bindings.find(x=>x.name==='STREAM_MODE').text,'PRODUCTION');
 assert.equal(config.vars.RISK_STREAM_HOT50_AUTONOMOUS_ENABLED,'1');
 assert.equal(config.vars.GEOMACRO_COMMERCIAL_STREAM_RELEASE,'0');
 assert.equal(config.vars.RISK_STREAM_CANARY_HOLD_CLEARED,'0');
 assert.equal(config.vars.RISK_STREAM_SEVEN_DAY_ARCHIVE_APPROVED,'0');
 const serialized=JSON.parse(JSON.stringify(config));
 assert.equal(Object.hasOwn(serialized.vars,'STREAM_MODE'),false);
 assert.deepEqual(serialized.unsafe.bindings.find(x=>x.name==='STREAM_MODE'),
  {name:'STREAM_MODE',type:'plain_text',text:'PRODUCTION'});
 assert.equal(verifyCandidateBindings(baseline,candidate(),sha,[],researchRuntime),true);
});

test('HOT100 candidate flag requires a separate no-funds owner confirmation',()=>{
 const runtime={...researchRuntime,RISK_STREAM_HOT100_ENABLED:'1',
  HOT100_RUNTIME_CONFIRMATION:'ENABLE_HOT100_RESEARCH_NO_FUNDS'};
 const config=candidateConfig(baseline,sha,[],runtime);
 assert.equal(config.vars.RISK_STREAM_HOT100_ENABLED,'1');
 assert.throws(()=>candidateConfig(baseline,sha,[],{
  ...researchRuntime,RISK_STREAM_HOT100_ENABLED:'1'}),
  /HOT100_EXPLICIT_NO_FUNDS_APPROVAL_REQUIRED/);
});

test('candidate config materializes STREAM_MODE when the live baseline omits it',()=>{
 const live=structuredClone(baseline);
 live.resources.bindings=live.resources.bindings.filter(x=>x.name!=='STREAM_MODE');
 const config=candidateConfig(live,sha);
 assert.equal(Object.hasOwn(config.vars,'STREAM_MODE'),false);
 assert.deepEqual(config.unsafe.bindings.find(x=>x.name==='STREAM_MODE'),
  {name:'STREAM_MODE',type:'plain_text',text:'DISABLED'});
 const uploaded={resources:{...live.resources,bindings:[
  ...Object.entries(config.vars).map(([name,text])=>({name,type:'plain_text',text})),
  ...config.unsafe.bindings.map(x=>x.type==='inherit'?
   structuredClone(live.resources.bindings.find(row=>row.name===x.name)):
   ({name:x.name,type:x.type,text:x.text}))
 ]}};
 assert.equal(uploaded.resources.bindings.find(x=>x.name==='STREAM_MODE').text,'DISABLED');
 assert.equal(verifyCandidateBindings(live,uploaded,sha),true);
 const omitted=structuredClone(uploaded);
 omitted.resources.bindings=omitted.resources.bindings.filter(x=>x.name!=='STREAM_MODE');
 assert.throws(()=>verifyCandidateBindings(live,omitted,sha),/RESOURCE_OR_VALUE_CHANGED/);
});
test('same binding names cannot conceal resource changes or payment activation',()=>{
 for(const [name,field,value] of [['DB','id','other-db'],['PAYMENT_ENABLED','text','1']]){
  const changed=candidate();changed.resources.bindings.find(x=>x.name===name)[field]=value;
  assert.throws(()=>verifyCandidateBindings(baseline,changed,sha,[],researchRuntime),/RESOURCE_OR_VALUE_CHANGED/);
 }
 const changed=candidate();changed.resources.script_runtime.compatibility_date='2026-11-07';
 assert.throws(()=>verifyCandidateBindings(baseline,changed,sha,[],researchRuntime),/SCRIPT_RUNTIME_CHANGED/);
 const duplicate=candidate();duplicate.resources.bindings.push(duplicate.resources.bindings[0]);
 assert.throws(()=>verifyCandidateBindings(baseline,duplicate,sha,[],researchRuntime),/COUNT_CHANGED/);
});
test('candidate cannot upload from unprotected branch before provider access',async()=>{
 let calls=0;
 await assert.rejects(prepareCandidate({env:{},fetchImpl:async()=>{calls++}}),/PROTECTED_MAIN_REQUIRED/);
 assert.equal(calls,0);
});

test('candidate provider GET retries transient HTTP and network failures with bounded backoff',async()=>{
 let calls=0;const delays=[];
 const result=await getCandidateProviderJSON({root:'https://api.example.test',
  path:'/versions/abc',token:'secret',sleep:async ms=>delays.push(ms),
  fetchImpl:async()=>{
   calls++;
   if(calls===1)throw Object.assign(new TypeError('network unavailable'),
    {cause:Object.assign(new Error('timeout'),{code:'ETIMEDOUT'})});
   if(calls===2)return {ok:false,status:503,json:async()=>({success:false})};
   if(calls===3)return {ok:false,status:429,json:async()=>({success:false})};
   return {ok:true,status:200,json:async()=>({success:true,result:{id:'ready'}})};
  }});
 assert.deepEqual(result,{id:'ready'});
 assert.equal(calls,4);assert.deepEqual(delays,[250,500,1000]);
});

test('uploaded Worker version readback retries 404 and ordinary 404 fails immediately',async()=>{
 let calls=0;const delays=[];
 const result=await getCandidateProviderJSON({root:'https://api.example.test',
  path:'/versions/uploaded-version',token:'secret',retry404:true,
  sleep:async ms=>delays.push(ms),fetchImpl:async()=>{
   calls++;
   if(calls<3)return {ok:false,status:404,json:async()=>({success:false})};
   return {ok:true,status:200,json:async()=>({success:true,result:{id:'uploaded-version'}})};
  }});
 assert.deepEqual(result,{id:'uploaded-version'});
 assert.equal(calls,3);assert.deepEqual(delays,[1000,2000]);

 calls=0;delays.length=0;
 await assert.rejects(getCandidateProviderJSON({root:'https://api.example.test',
  path:'/versions/baseline-version',token:'secret',sleep:async ms=>delays.push(ms),
  fetchImpl:async()=>{calls++;return {ok:false,status:404,
   json:async()=>({success:false})};}}),error=>{
    assert.equal(error.message,'CANDIDATE_PROVIDER_UNAVAILABLE_HTTP_404');return true;
   });
 assert.equal(calls,1);assert.deepEqual(delays,[]);

 calls=0;delays.length=0;
 await assert.rejects(getCandidateProviderJSON({root:'https://api.example.test',
  path:'/versions/not-yet-visible',token:'secret',retry404:true,
  sleep:async ms=>delays.push(ms),fetchImpl:async()=>{
   calls++;return {ok:false,status:404,json:async()=>({success:false})};
  }}),error=>{
    assert.equal(error.message,'CANDIDATE_PROVIDER_UNAVAILABLE_HTTP_404');return true;
   });
 assert.equal(calls,6);
 assert.deepEqual(delays,[1000,2000,4000,6000,8000]);
});

test('candidate provider GET surfaces final HTTP, Cloudflare, and non-JSON failures',async()=>{
 let calls=0;const delays=[];
 await assert.rejects(getCandidateProviderJSON({root:'https://api.example.test',
  path:'/versions/abc',token:'secret',sleep:async ms=>delays.push(ms),
  fetchImpl:async()=>{calls++;return {ok:false,status:503,
   json:async()=>({success:false})};}}),error=>{
    assert.equal(error.message,'CANDIDATE_PROVIDER_UNAVAILABLE_HTTP_503');
    assert.match(error.message,/^CANDIDATE_[A-Z0-9_]+$/u);return true;
   });
 assert.equal(calls,4);assert.deepEqual(delays,[250,500,1000]);
 await assert.rejects(getCandidateProviderJSON({root:'https://api.example.test',
  path:'/versions/abc',token:'secret',sleep:async()=>{},
  fetchImpl:async()=>({ok:true,status:200,json:async()=>({success:false,
   errors:[{code:1003,message:'private details'}]})})}),error=>{
    assert.equal(error.message,'CANDIDATE_PROVIDER_UNAVAILABLE_CF_CODE_1003');
    assert.match(error.message,/^CANDIDATE_[A-Z0-9_]+$/u);return true;
   });
 calls=0;delays.length=0;
 await assert.rejects(getCandidateProviderJSON({root:'https://api.example.test',
  path:'/versions/abc',token:'secret',sleep:async ms=>delays.push(ms),
  fetchImpl:async()=>{calls++;return {ok:true,status:200,
   json:async()=>{throw new SyntaxError('not JSON')}};}}),error=>{
    assert.equal(error.message,'CANDIDATE_PROVIDER_UNAVAILABLE_NON_JSON_RESPONSE');
    assert.match(error.message,/^CANDIDATE_[A-Z0-9_]+$/u);return true;
   });
 assert.equal(calls,4);assert.deepEqual(delays,[250,500,1000]);
});

test('candidate preserves enabled production cache and cross-version isolation',()=>{
 const live=structuredClone(baseline);
 live.resources.script_runtime.cache_options={enabled:true,cross_version_cache:false};
 const config=candidateConfig(live,sha,[],researchRuntime);
 assert.deepEqual(config.cache,{enabled:true,cross_version_cache:false});
 const wrong=candidate();
 assert.throws(()=>verifyCandidateBindings(live,wrong,sha,[],researchRuntime),/SCRIPT_RUNTIME_CHANGED/);
 const correct=candidate();correct.resources.script_runtime.cache_options=structuredClone(config.cache);
 assert.equal(verifyCandidateBindings(live,correct,sha,[],researchRuntime),true);
});

test('protected candidate receives existing independent read-only Billing token',async()=>{
 const {readFileSync}=await import('node:fs');
 const flow=readFileSync(new URL('../../.github/workflows/geomacro-optimized-worker-candidate.yml',import.meta.url),'utf8');
 const proof=readFileSync(new URL('../lib/cloudflare-workers-paid-plan-proof.mjs',import.meta.url),'utf8');
 const candidate=flow.split('  candidate:')[1];
 assert.ok(candidate);
 assert.match(candidate,/environment: production/u);
 assert.match(candidate,/CLOUDFLARE_BILLING_READ_TOKEN: \$\{\{ secrets\.CLOUDFLARE_BILLING_READ_TOKEN \}\}/u);
 assert.match(proof,/const billingToken=env\.CLOUDFLARE_BILLING_READ_TOKEN/u);
 assert.match(proof,/const apiToken=env\.CLOUDFLARE_API_TOKEN/u);
 assert.match(proof,/new Set\(\[billingToken,apiToken\]/u);
 assert.match(proof,/for\(const token of tokens\)/u);
 assert.match(proof,/method:"GET"/u);
 assert.match(proof,/\/subscriptions/u);
 assert.doesNotMatch(candidate,/npm run release:hold|--promote|deployments.*POST/u);
});


test('manual exact-main candidate upload is opt-in and never deploys traffic',async()=>{
 const {readFileSync}=await import('node:fs');
 const y=readFileSync(new URL('../../.github/workflows/geomacro-optimized-worker-candidate.yml',import.meta.url),'utf8');
 const cand=y.split('  candidate:')[1];
 assert.match(y,/workflow_dispatch:/u);
 assert.match(y,/UPLOAD_EXACT_MAIN_ZERO_TRAFFIC_NO_FUNDS/u);
 assert.match(cand,/github\.ref == 'refs\/heads\/main'/u);
 assert.match(cand,/github\.event_name == 'workflow_dispatch'/u);
 assert.match(cand,/inputs\.approval == 'UPLOAD_EXACT_MAIN_ZERO_TRAFFIC_NO_FUNDS'/u);
 assert.match(cand,/test -f config\/d1-hotspot-v2-canary\.hold/u);
 assert.match(cand,/node scripts\/ops\/prepare-optimized-worker-candidate\.mjs/u);
 assert.doesNotMatch(cand,/canary-promoter|wrangler deploy|versions deploy|--release-hold/u);
});

test('fresh Wrangler structured version-upload event pins the immutable candidate UUID',()=>{
 const id='12345678-1234-4123-8123-123456789abc';
 const lines=[
  {type:'wrangler-session',version:1,command_line_args:['versions','upload']},
  {type:'version-upload',worker_name:'geomacro-control-plane',
   version_id:id,timestamp:'2026-11-11T05:44:22Z'}
 ].map(x=>JSON.stringify(x)).join('\n')+'\n';
 assert.equal(uploadedVersionIdFromWranglerEvents(lines),id);
});
test('ambiguous, stale or cross-worker upload receipts are rejected',()=>{
 const upload={type:'version-upload',worker_name:'geomacro-control-plane',
  version_id:'12345678-1234-4123-8123-123456789abc'};
 const run=events=>events.map(x=>JSON.stringify(x)).join('\n');
 assert.throws(()=>uploadedVersionIdFromWranglerEvents(run([upload,upload])),
  /RECEIPT_MISSING_OR_AMBIGUOUS/);
 assert.throws(()=>uploadedVersionIdFromWranglerEvents(run([{type:'deploy'}])),
  /RECEIPT_MISSING_OR_AMBIGUOUS/);
 assert.throws(()=>uploadedVersionIdFromWranglerEvents(run([{...upload,worker_name:'other-worker'}])),
  /UPLOAD_IDENTITY_INVALID/);
 assert.throws(()=>uploadedVersionIdFromWranglerEvents(run([{...upload,version_id:'invalid'}])),
  /UPLOAD_IDENTITY_INVALID/);
 assert.throws(()=>uploadedVersionIdFromWranglerEvents('not-json'),
  /RECEIPT_INVALID/);
});
test('candidate selection never guesses from previous versions sharing a SHA',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../ops/prepare-optimized-worker-candidate.mjs',import.meta.url),'utf8');
 assert.match(source,/WRANGLER_OUTPUT_FILE_PATH/u);
 assert.match(source,/uploadedVersionIdFromWranglerEvents/u);
 assert.ok(source.includes("const candidate=await get('/versions/'+uploadedId,{retry404:true});"));
 assert.doesNotMatch(source,/versions\?deployable=true/u);
});

test('signed Risk Gate secrets may be inherited or introduced as reviewed non-empty additions',()=>{
 const names=['RISK_STREAM_GRO_SIGN_PKCS8_B64','RISK_STREAM_GRO_VERIFY_SPKI_B64',
  'RISK_STREAM_MACHINE_FACTS_SPKI_B64','RISK_STREAM_MACHINE_RIGHTS_SPKI_B64'];
 const signed={resources:{bindings:names.map(name=>({name,type:'secret_text'}))}};
 assert.equal(assertBaselineRiskStreamSigningBindings(signed),true);
 const oldBaseline={resources:{bindings:[{name:'DB',type:'d1'}]}};
 const reviewedEnv=Object.fromEntries(names.map(name=>[name,'non-empty-secret-material']));
 assert.equal(assertBaselineRiskStreamSigningBindings(oldBaseline,names,reviewedEnv),true);
 for(const name of names){
  const missing={resources:{bindings:oldBaseline.resources.bindings}};
  assert.throws(()=>assertBaselineRiskStreamSigningBindings(missing,names.filter(x=>x!==name),reviewedEnv),
   new RegExp('CANDIDATE_RISK_STREAM_SIGNING_SECRETS_MISSING_'+name));
  assert.throws(()=>assertBaselineRiskStreamSigningBindings(missing,names,
   {...reviewedEnv,[name]:'   '}),
   new RegExp('CANDIDATE_RISK_STREAM_SIGNING_SECRETS_MISSING_'+name));
 }
 const wrong={resources:{bindings:names.map(name=>({name,type:'plain_text',text:'x'}))}};
 assert.throws(()=>assertBaselineRiskStreamSigningBindings(wrong,names,reviewedEnv),
  /CANDIDATE_RISK_STREAM_SIGNING_SECRETS_MISSING/);
});

test('production research candidate requires both reviewed attester bridge bearer secrets',()=>{
 const names=['RISK_STREAM_FACTS_ATTESTER_BEARER_TOKEN',
  'RISK_STREAM_RIGHTS_ATTESTER_BEARER_TOKEN'];
 const empty={resources:{bindings:[{name:'DB',type:'d1'}]}};
 const env=Object.fromEntries(names.map(name=>[name,'x'.repeat(48)]));
 assert.equal(assertRiskStreamAttesterBearerBindings(empty,names,env),true);
 for(const name of names){
  assert.throws(()=>assertRiskStreamAttesterBearerBindings(empty,names.filter(x=>x!==name),env),
   new RegExp('CANDIDATE_RISK_STREAM_ATTESTER_BEARERS_MISSING_'+name));
  assert.throws(()=>assertRiskStreamAttesterBearerBindings(empty,names,{...env,[name]:'short'}),
   new RegExp('CANDIDATE_RISK_STREAM_ATTESTER_BEARERS_MISSING_'+name));
 }
 assert.equal(assertRiskStreamAttesterBearerBindings({resources:{bindings:
  names.map(name=>({name,type:'secret_text'}))}}),true);
});

// The new version must carry real new secrets in the SAME immutable code upload.
test('reviewed additive secret set is exact and no unauthorized binding can appear',()=>{
 const enabled=candidate();
 for(const name of REVIEWABLE_ADDITIVE_SECRETS)
  enabled.resources.bindings.push({name,type:'secret_text'});
 assert.equal(verifyCandidateBindings(baseline,enabled,sha,
  REVIEWABLE_ADDITIVE_SECRETS,researchRuntime),true);
 assert.throws(()=>verifyCandidateBindings(baseline,enabled,sha,[],researchRuntime),
  /UNREVIEWED_ADDITION/);
 const bad=structuredClone(enabled);
 bad.resources.bindings.push({name:'PAYMENT_OVERRIDE',type:'plain_text',text:'1'});
 assert.throws(()=>verifyCandidateBindings(baseline,bad,sha,
  REVIEWABLE_ADDITIVE_SECRETS,researchRuntime),/UNREVIEWED_ADDITION/);
 for(const [name,value] of [['RISK_STREAM_ACTIVE','0'],
  ['STREAM_INGESTION_ENABLED','false'],
  ['GEOMACRO_COMMERCIAL_STREAM_RELEASE','1']]){
  const mutated=structuredClone(enabled);
  mutated.resources.bindings.find(b=>b.name===name).text=value;
  assert.throws(()=>verifyCandidateBindings(baseline,mutated,sha,
   REVIEWABLE_ADDITIVE_SECRETS,researchRuntime),/REVIEWED_FLAG_NOT_VERIFIED|CANARY_NO_FUNDS/);
 }
});
test('zero-traffic candidate requires explicit separate Hot50 review and secrets-file upload',async()=>{
 const {readFileSync}=await import('node:fs');
 const src=readFileSync(new URL('../ops/prepare-optimized-worker-candidate.mjs',import.meta.url),'utf8');
 const flow=readFileSync(new URL('../../.github/workflows/geomacro-optimized-worker-candidate.yml',import.meta.url),'utf8');
 assert.match(src,/ENABLE_HOT50_RESEARCH_NO_FUNDS/);
 assert.match(src,/--secrets-file/);
 assert.match(src,/rmSync\(secretFile,\{force:true\}\)/);
 assert.match(flow,/reviewed_hot50_runtime:/);
 assert.match(flow,/reviewed_hot100_runtime:/);
 assert.match(flow,/RISK_STREAM_HOT100_ENABLED/);
 assert.match(flow,/ENABLE_HOT100_RESEARCH_NO_FUNDS/);
 assert.match(flow,/GEOMACRO_LICENSE_ED25519_PRIVATE_KEY_PKCS8_B64/);
 assert.match(flow,/RISK_STREAM_INDEX_LEAD_BEARER/);
});

test('already-provisioned secret inherits unchanged and cannot be re-reviewed as additive',()=>{
 const live=structuredClone(baseline);
 live.resources.bindings.push({name:REVIEWABLE_ADDITIVE_SECRETS[0],type:'secret_text'});
 const config=candidateConfig(live,sha);
 assert.equal(config.unsafe.bindings.some(x=>
  x.name===REVIEWABLE_ADDITIVE_SECRETS[0]),true);
 assert.throws(()=>candidateConfig(live,sha,[REVIEWABLE_ADDITIVE_SECRETS[0]]),
  /REVIEWED_SECRET_NOT_ADDITIVE/);
 assert.equal(config.unsafe.bindings.some(x=>x.name==='DB'),true);
});

test('candidate carries Predge vars fail-closed and adds the paid token only when explicitly reviewed',async()=>{
 const {readFileSync}=await import('node:fs');
 const code=readFileSync(new URL('../ops/prepare-optimized-worker-candidate.mjs',import.meta.url),'utf8');
 const flow=readFileSync(new URL('../../.github/workflows/deploy-d1-control-plane.yml',import.meta.url),'utf8');
 assert.match(code,/CANDIDATE_REVIEWED_ADDITIVE_SECRET_NAMES_INVALID/);
 for(const name of ['PREDGE_PAID_RISK_GATE_TOKEN','PREDGE_PAID_TRAFFIC_ENABLED',
  'PREDGE_PAID_GO_LIVE_CROSSCHECK','PREDGE_MUTUAL_TRIAL_STARTED_AT',
  'GEOMACRO_STORE_CHECKOUT_ENABLED'])
  assert.match(flow,new RegExp(name));
 const defaults=candidateConfig(baseline,sha);
 assert.equal(defaults.unsafe.bindings.find(x=>x.name==='STREAM_MODE').text,'DISABLED');
 assert.equal(defaults.vars.PREDGE_PAID_TRAFFIC_ENABLED,'NO');
 assert.equal(defaults.vars.PREDGE_PAID_GO_LIVE_CROSSCHECK,'');
 assert.equal(defaults.vars.PREDGE_MUTUAL_TRIAL_STARTED_AT,'');
 assert.equal(Object.hasOwn(defaults.vars,'GEOMACRO_STORE_CHECKOUT_ENABLED'),false);
 const trial=candidateConfig(baseline,sha,[],{PREDGE_PAID_TRAFFIC_ENABLED:'YES',
  PREDGE_PAID_GO_LIVE_CROSSCHECK:'',PREDGE_MUTUAL_TRIAL_STARTED_AT:'2026-11-13T10:00:00Z'});
 assert.equal(trial.vars.PREDGE_PAID_TRAFFIC_ENABLED,'YES');
 assert.equal(trial.vars.PREDGE_MUTUAL_TRIAL_STARTED_AT,'2026-11-13T10:00:00Z');
 const store=candidateConfig(baseline,sha,[],{GEOMACRO_STORE_CHECKOUT_ENABLED:'YES'});
 assert.equal(store.vars.GEOMACRO_STORE_CHECKOUT_ENABLED,'YES');
 assert.throws(()=>candidateConfig(baseline,sha,[],{PREDGE_PAID_TRAFFIC_ENABLED:'1'}),
  /PREDGE_TRIAL_RUNTIME_VAR_INVALID/);
 const token='PREDGE_PAID_RISK_GATE_TOKEN';
 assert.equal(candidateConfig(baseline,sha,[token]).vars.PREDGE_PAID_TRAFFIC_ENABLED,'NO');
 assert.throws(()=>candidateConfig(baseline,sha,['UNKNOWN_SECRET']),
  /REVIEWED_SECRET_NOT_ADDITIVE/);
});

test('candidate attaches both exact attester services only with the reviewed queue flag',()=>{
 const archive={name:'RISK_STREAM_PRIVATE_R2',type:'r2_bucket',
  bucket_name:'geomacro-risk-stream-private'};
 const services=[
  {name:'RISK_STREAM_FACTS_ATTESTER',type:'service',
   service:'geomacro-risk-stream-facts-attester'},
  {name:'RISK_STREAM_RIGHTS_ATTESTER',type:'service',
   service:'geomacro-risk-stream-rights-attester'}
 ];
 const runtime={...researchRuntime,GEOMACRO_RISK_STREAM_QUEUES_BIND:'1'};
 const config=candidateConfig(baseline,sha,[],runtime);
 assert.ok(config.unsafe.bindings.some(row=>JSON.stringify(row)===JSON.stringify(archive)));
 assert.deepEqual(config.unsafe.bindings.filter(row=>
  services.some(service=>service.name===row.name)),services);

 const uploaded={resources:{...baseline.resources,bindings:[
  ...Object.entries(config.vars).map(([name,text])=>({name,type:'plain_text',text})),
  ...config.unsafe.bindings.map(row=>row.type==='inherit'?
   structuredClone(baseline.resources.bindings.find(binding=>binding.name===row.name)):
   structuredClone(row))
 ]}};
 assert.equal(verifyCandidateBindings(baseline,uploaded,sha,[],runtime),true);

 const disabled=candidateConfig(baseline,sha,[],researchRuntime);
 assert.equal(disabled.unsafe.bindings.some(row=>row.name===archive.name),false);
 assert.equal(disabled.unsafe.bindings.some(row=>
  services.some(service=>service.name===row.name)),false);
 const unflagged=structuredClone(candidate());
 unflagged.resources.bindings.push(...structuredClone(services));
 assert.throws(()=>verifyCandidateBindings(baseline,unflagged,sha,[],researchRuntime),
  /RISK_STREAM_ATTESTER_BINDING_UNREVIEWED_RISK_STREAM_FACTS_ATTESTER/u);

 const unflaggedArchive=structuredClone(candidate());
 unflaggedArchive.resources.bindings.push(structuredClone(archive));
 assert.throws(()=>verifyCandidateBindings(baseline,unflaggedArchive,sha,[],researchRuntime),
  /RISK_STREAM_ARCHIVE_R2_BINDING_UNREVIEWED/u);

 for(const mismatch of [
  {...services[0],type:'queue'},
  {...services[0],service:'wrong-attester'}
 ]){
  const live=structuredClone(baseline);
  live.resources.bindings.push(mismatch);
  assert.throws(()=>candidateConfig(live,sha,[],runtime),
   /CANDIDATE_RISK_STREAM_ATTESTER_SERVICE_BINDING_MISMATCH_RISK_STREAM_FACTS_ATTESTER/u);
 }
 for(const mismatch of [
  {...archive,type:'queue'},
  {...archive,bucket_name:'wrong-bucket'}
 ]){
  const live=structuredClone(baseline);
  live.resources.bindings.push(mismatch);
  assert.throws(()=>candidateConfig(live,sha,[],runtime),
   /CANDIDATE_RISK_STREAM_ARCHIVE_R2_BINDING_MISMATCH/u);
 }
});
