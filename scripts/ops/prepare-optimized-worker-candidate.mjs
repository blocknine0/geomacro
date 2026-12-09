#!/usr/bin/env node
/** Build an immutable exact-main candidate, inheriting every production binding.
 * Never deploy traffic, change secrets/routes/consumers, issue D1 SQL or activate funds.
 */
import {mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {checkD1PaidMonthlyHeadroom}
 from '../lib/d1-workers-paid-monthly-governor.mjs';
import {REVIEWABLE_ADDITIVE_SECRETS,reviewedHot50CandidateVars,
 assessReviewedHot50BindingParity,diagnoseReviewedHot50BindingDelta}
 from '../lib/canary-additive-binding-parity.mjs';
import {assessWorkerPromotion} from './verify-protected-worker-promotion.mjs';
const UUID=/^[a-f0-9-]{36}$/i,SHA=/^[a-f0-9]{40}$/;
const NAME='geomacro-control-plane';
const CANDIDATE_GET_ATTEMPTS=4;
const CANDIDATE_GET_BACKOFF_MS=250;
const CANDIDATE_VERSION_404_RETRY_ATTEMPTS=6;
const CANDIDATE_VERSION_404_BACKOFF_MS=[1000,2000,4000,6000,8000];
const getSleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const providerErrorSuffix=value=>{
 if(Number.isInteger(value)&&value>=0)return String(value);
 if(typeof value==='string'&&/^[a-z0-9_-]{1,48}$/i.test(value))
  return value.toUpperCase().replaceAll('-','_');
 return null;
};
const unavailable=code=>Error('CANDIDATE_PROVIDER_UNAVAILABLE_'+code);
function providerFailureCode(response,body,error,parseFailed=false){
 const status=response?.status;
 if(Number.isInteger(status)&&status>=100&&status<=599&&!response.ok)
  return 'HTTP_'+status;
 const providerCode=providerErrorSuffix(body?.errors?.[0]?.code);
 if(providerCode)return 'CF_CODE_'+providerCode;
 if(parseFailed)return 'NON_JSON_RESPONSE';
 const networkCode=providerErrorSuffix(error?.code??error?.cause?.code);
 if(networkCode)return 'NETWORK_'+networkCode;
 if(error?.name==='TimeoutError'||error?.name==='AbortError')
  return 'NETWORK_TIMEOUT';
 if(error)return 'NETWORK_ERROR';
 if(response?.status>=200&&response?.status<300)return 'INVALID_RESPONSE';
 return Number.isInteger(status)?'HTTP_'+status:'HTTP_STATUS_UNKNOWN';
}
const isTransientStatus=status=>status===429||
 Number.isInteger(status)&&status>=500&&status<=599;
export async function getCandidateProviderJSON({root,path,token,fetchImpl=fetch,
 sleep=getSleep,retry404=false}={}){
 let lastCode='NETWORK_ERROR',normalRetryAttempt=0,notFoundRetryAttempt=0;
 const attempts=retry404?CANDIDATE_VERSION_404_RETRY_ATTEMPTS:CANDIDATE_GET_ATTEMPTS;
 for(let attempt=0;attempt<attempts;attempt++){
  let response,body,parseFailed=false,networkError=null;
  try{
   response=await fetchImpl(root+path,{headers:{Authorization:'Bearer '+token},
    redirect:'error',signal:AbortSignal.timeout(20000)});
  }catch(error){networkError=error;}
  if(response){
   try{body=await response.json();}
   catch{parseFailed=true;}
  }
  lastCode=providerFailureCode(response,body,networkError,parseFailed);
  const retryable404=retry404&&response?.status===404;
  const transient=networkError!==null||parseFailed||isTransientStatus(response?.status);
  if(retryable404&&notFoundRetryAttempt<CANDIDATE_VERSION_404_BACKOFF_MS.length&&
     attempt<attempts-1){
   await sleep(CANDIDATE_VERSION_404_BACKOFF_MS[notFoundRetryAttempt++]);continue;
  }
  if(transient){
   if(normalRetryAttempt<CANDIDATE_GET_ATTEMPTS-1&&attempt<attempts-1){
    await sleep(CANDIDATE_GET_BACKOFF_MS*2**normalRetryAttempt++);continue;
   }
   throw unavailable(lastCode);
  }
  if(!response.ok||body?.success!==true||!body.result)
   throw unavailable(lastCode);
  return body.result;
 }
 throw unavailable(lastCode);
}
export function candidateConfig(version,sha,reviewedSecretNames=[],predgeRuntimeVars={}){
 const bindings=version?.resources?.bindings,runtime=version?.resources?.script_runtime;
 if(!SHA.test(sha)||!Array.isArray(bindings)||!bindings.length||
    !/^\d{4}-\d{2}-\d{2}$/.test(runtime?.compatibility_date??''))
  throw Error('CANDIDATE_BASELINE_UNREADABLE');
 const names=new Set();
 for(const binding of bindings){
  if(typeof binding.name!=='string'||!binding.name||!binding.type||names.has(binding.name))
   throw Error('CANDIDATE_BASELINE_BINDING_INVALID');
  names.add(binding.name);
 }
 if(!names.has('DB')||!names.has('CONTROL_PLANE_TOKEN'))
  throw Error('CANDIDATE_PROTECTED_BINDING_MISSING');
 if(!Array.isArray(reviewedSecretNames)||
    new Set(reviewedSecretNames).size!==reviewedSecretNames.length||
    reviewedSecretNames.some(name=>!REVIEWABLE_ADDITIVE_SECRETS.includes(name)||
     names.has(name)))
  throw Error('CANDIDATE_REVIEWED_SECRET_NOT_ADDITIVE');
 if(runtime.containers?.length)throw Error('CANDIDATE_CONTAINER_REVIEW_REQUIRED');
 const vars=reviewedHot50CandidateVars(sha,predgeRuntimeVars);
 // STREAM_MODE is the one Hot50 runtime binding that can be absent from an
 // older live version. Keep it explicit in the upload config so Wrangler
 // creates the reviewed plain-text binding instead of silently inheriting
 // an absent baseline binding.
 if(!Object.hasOwn(vars,'STREAM_MODE')||
    !['DISABLED','PRODUCTION'].includes(vars.STREAM_MODE))
  throw Error('CANDIDATE_STREAM_MODE_BINDING_REQUIRED');
 for(const name of ['GEOMACRO_COMMERCIAL_STREAM_RELEASE',
  'RISK_STREAM_CANARY_HOLD_CLEARED','RISK_STREAM_SEVEN_DAY_ARCHIVE_APPROVED']){
  const old=bindings.find(x=>x.name===name);
  if(old&&old.type!=='plain_text')throw Error('CANDIDATE_RELEASE_FLAG_TYPE_INVALID');
  if(name==='RISK_STREAM_CANARY_HOLD_CLEARED'&&old&&old.text!=='0'&&old.value!=='0')
   throw Error('CANDIDATE_BASELINE_RELEASE_HOLD_UNVERIFIED');
 }
 const reviewerService=predgeRuntimeVars.GEOMACRO_RELEASE_REVIEWER_SERVICE??'';
 const oldReviewer=bindings.find(x=>x.name==='GEOMACRO_RELEASE_REVIEWER');
 if(reviewerService&&oldReviewer&&
    (oldReviewer.type!=='service'||oldReviewer.service!==reviewerService))
  throw Error('CANDIDATE_REVIEWER_SERVICE_BINDING_MISMATCH');
 if(vars.GEOMACRO_COMMERCIAL_STREAM_RELEASE==='1'&&!reviewerService)
  throw Error('CANDIDATE_REVIEWER_SERVICE_REQUIRED');
 const {STREAM_MODE,...wranglerVars}=vars;
 const inheritedBindings=bindings.filter(x=>
  !Object.hasOwn(vars,x.name)&&!reviewedSecretNames.includes(x.name))
  .map(x=>({name:x.name,type:'inherit'}));
 // Wrangler 4.136.3's normal vars serialization omitted STREAM_MODE from the
 // real uploaded version despite it being present in `vars`. Its unsafe
 // bindings are passed to upload metadata verbatim, so encode this one
 // plain-text binding there and keep it out of vars to avoid duplicate names.
 inheritedBindings.push({name:'STREAM_MODE',type:'plain_text',text:STREAM_MODE});
 if(reviewerService&&!oldReviewer)
  inheritedBindings.push({name:'GEOMACRO_RELEASE_REVIEWER',type:'service',
   service:reviewerService});
 const attachRiskQueues=predgeRuntimeVars.GEOMACRO_RISK_STREAM_QUEUES_BIND==='1';
 if(attachRiskQueues&&!names.has('RISK_STREAM_QUEUE'))
  inheritedBindings.push({name:'RISK_STREAM_QUEUE',type:'queue',queue_name:'geomacro-risk-stream'});
 if(attachRiskQueues&&!names.has('RISK_STREAM_DELIVERY_QUEUE'))
  inheritedBindings.push({name:'RISK_STREAM_DELIVERY_QUEUE',type:'queue',queue_name:'geomacro-risk-stream-delivery'});
 if(attachRiskQueues){
  const existing=bindings.find(binding=>binding.name==='RISK_STREAM_PRIVATE_R2');
  if(existing&&(existing.type!=='r2_bucket'||
     existing.bucket_name!=='geomacro-risk-stream-private'))
   throw Error('CANDIDATE_RISK_STREAM_ARCHIVE_R2_BINDING_MISMATCH');
  if(!existing)inheritedBindings.push({name:'RISK_STREAM_PRIVATE_R2',type:'r2_bucket',
   bucket_name:'geomacro-risk-stream-private'});
 }
 const riskStreamAttesters=[
  {name:'RISK_STREAM_FACTS_ATTESTER',service:'geomacro-risk-stream-facts-attester'},
  {name:'RISK_STREAM_RIGHTS_ATTESTER',service:'geomacro-risk-stream-rights-attester'}
 ];
 if(attachRiskQueues)
  for(const {name,service} of riskStreamAttesters){
   const existing=bindings.find(binding=>binding.name===name);
   if(existing&&(existing.type!=='service'||existing.service!==service))
    throw Error('CANDIDATE_RISK_STREAM_ATTESTER_SERVICE_BINDING_MISMATCH_'+name);
   if(!existing)inheritedBindings.push({name,type:'service',service});
  }
 return {name:NAME,main:'src/index.mjs',
  compatibility_date:runtime.compatibility_date,
  compatibility_flags:runtime.compatibility_flags??[],
  ...(runtime.limits?{limits:runtime.limits}:{}),
  ...(runtime.cache_options?{cache:runtime.cache_options}:{}),
  vars:wranglerVars,
  // Carry existing secret versions intact. Newly reviewed secret names
  // have no baseline to inherit and belong in this SAME code-version upload.
  unsafe:{bindings:inheritedBindings}};
}
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
export function verifyCandidateBindings(baseline,candidate,sha,reviewedSecrets=[],predgeRuntimeVars={}){
 const before=baseline?.resources?.bindings,after=candidate?.resources?.bindings;
 if(!Array.isArray(before)||!Array.isArray(after))
  throw Error('CANDIDATE_BINDINGS_UNREADABLE');
 if(after.length!==new Set(after.map(x=>x.name)).size)
  throw Error('CANDIDATE_BINDING_COUNT_CHANGED');
 try{assessReviewedHot50BindingParity(baseline,candidate,sha,reviewedSecrets,predgeRuntimeVars);}
 catch(error){throw Error('CANDIDATE_BINDING_RESOURCE_OR_VALUE_CHANGED_'+error.message);}
 if(canonical(baseline.resources.script_runtime)!==canonical(candidate.resources.script_runtime))
  throw Error('CANDIDATE_SCRIPT_RUNTIME_CHANGED');
 return true;
}
export function assertBaselineRiskStreamSigningBindings(baseline,reviewedSecrets=[],env=process.env){
 const required=['RISK_STREAM_GRO_SIGN_PKCS8_B64','RISK_STREAM_GRO_VERIFY_SPKI_B64',
  'RISK_STREAM_MACHINE_FACTS_SPKI_B64','RISK_STREAM_MACHINE_RIGHTS_SPKI_B64'];
 const rows=baseline?.resources?.bindings;
 if(!Array.isArray(rows))throw Error('CANDIDATE_BASELINE_BINDINGS_UNREADABLE');
 if(!Array.isArray(reviewedSecrets))throw Error('CANDIDATE_REVIEWED_ADDITIVE_SECRET_NAMES_INVALID');
 const byName=new Map(rows.map(row=>[row.name,row]));
 const missing=required.filter(name=>{
  const existing=byName.get(name);
  if(existing)return existing.type!=='secret_text';
  return !(reviewedSecrets.includes(name)&&typeof env[name]==='string'&&env[name].trim().length>0);
 });
 if(missing.length)
  throw Error('CANDIDATE_RISK_STREAM_SIGNING_SECRETS_MISSING_'+missing.join('_'));
 return true;
}
export function assertRiskStreamAttesterBearerBindings(baseline,reviewedSecrets=[],env=process.env){
 const required=['RISK_STREAM_FACTS_ATTESTER_BEARER_TOKEN',
  'RISK_STREAM_RIGHTS_ATTESTER_BEARER_TOKEN'];
 const rows=baseline?.resources?.bindings;
 if(!Array.isArray(rows))throw Error('CANDIDATE_BASELINE_BINDINGS_UNREADABLE');
 if(!Array.isArray(reviewedSecrets))throw Error('CANDIDATE_REVIEWED_ADDITIVE_SECRET_NAMES_INVALID');
 const byName=new Map(rows.map(row=>[row.name,row]));
 const missing=required.filter(name=>{
  const existing=byName.get(name);
  if(existing)return existing.type!=='secret_text';
  return !(reviewedSecrets.includes(name)&&
   /^[A-Za-z0-9+/_=-]{32,256}$/.test(String(env[name]??'')));
 });
 if(missing.length)
  throw Error('CANDIDATE_RISK_STREAM_ATTESTER_BEARERS_MISSING_'+missing.join('_'));
 return true;
}
/**
 * Wrangler's structured machine output identifies the ONE version created
 * by THIS upload. A historical SHA match or "latest" page is never enough:
 * those are ambiguous across retries and concurrent CI workflows.
 */
export function uploadedVersionIdFromWranglerEvents(ndjson){
 if(typeof ndjson!=='string'||ndjson.length>100000)
  throw Error('CANDIDATE_WRANGLER_UPLOAD_RECEIPT_INVALID');
 let entries;
 try{
  entries=ndjson.trim().split('\n').map(line=>JSON.parse(line));
 }catch{throw Error('CANDIDATE_WRANGLER_UPLOAD_RECEIPT_INVALID')}
 const uploads=entries.filter(x=>x?.type==='version-upload');
 if(uploads.length!==1)
  throw Error('CANDIDATE_WRANGLER_UPLOAD_RECEIPT_MISSING_OR_AMBIGUOUS');
 const uploaded=uploads[0];
 if(uploaded.worker_name!==NAME||!UUID.test(uploaded.version_id??''))
  throw Error('CANDIDATE_WRANGLER_UPLOAD_IDENTITY_INVALID');
 return uploaded.version_id;
}
export async function prepareCandidate({env=process.env,fetchImpl=fetch,run=execFileSync}={}){
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!=='blocknine0/geomacro'||
    env.GITHUB_REF!=='refs/heads/main'||!SHA.test(env.GITHUB_SHA??'')||
    env.GEOMACRO_HOT50_CANDIDATE_REVIEWED!=='ENABLE_HOT50_RESEARCH_NO_FUNDS'||
    !/^[a-f0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID??'')||
    (env.CLOUDFLARE_API_TOKEN??'').length<20)
  throw Error('CANDIDATE_PROTECTED_MAIN_REQUIRED');
 const head=run('git',['ls-remote','https://github.com/blocknine0/geomacro.git','refs/heads/main'],{encoding:'utf8'}).trim().split(/\s/)[0];
 if(head!==env.GITHUB_SHA)throw Error('CANDIDATE_MAIN_MOVED');
 const root='https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/workers/scripts/'+NAME;
 const get=(path,options={})=>getCandidateProviderJSON({root,path,
  token:env.CLOUDFLARE_API_TOKEN,fetchImpl,retry404:options.retry404??false});
 const deployment=await get('/deployments?per_page=1');
 const versions=deployment.deployments?.[0]?.versions;
 if(!Array.isArray(versions)||versions.length!==1||Number(versions[0].percentage)!==100||
    !UUID.test(versions[0].version_id??''))throw Error('CANDIDATE_BASELINE_NOT_100_PERCENT');
 const baselineId=versions[0].version_id,baseline=await get('/versions/'+baselineId);
 const requested=String(env.CANDIDATE_REVIEWED_ADDITIVE_SECRET_NAMES??"");
 const reviewedSecrets=requested===""?[]:requested.split(",");
 if(reviewedSecrets.some(name=>name!==name.trim())||
    new Set(reviewedSecrets).size!==reviewedSecrets.length||
    reviewedSecrets.some(name=>!REVIEWABLE_ADDITIVE_SECRETS.includes(name)||
     baseline.resources.bindings.some(row=>row.name===name)))
  throw Error('CANDIDATE_REVIEWED_ADDITIVE_SECRET_NAMES_INVALID');
 const secretValues=Object.fromEntries(reviewedSecrets.map(name=>[name,env[name]]));
 if(Object.values(secretValues).some(v=>typeof v!=='string'||!v.trim()))
  throw Error('CANDIDATE_REVIEWED_SECRET_VALUES_REQUIRED');
 const requiredRiskSigningSecrets=['RISK_STREAM_GRO_SIGN_PKCS8_B64',
  'RISK_STREAM_GRO_VERIFY_SPKI_B64','RISK_STREAM_MACHINE_FACTS_SPKI_B64',
  'RISK_STREAM_MACHINE_RIGHTS_SPKI_B64'];
 const baselineBindingByName=new Map((baseline.resources.bindings??[]).map(x=>[x.name,x]));
 const candidateHasSigningSecret=name=>baselineBindingByName.get(name)?.type==='secret_text'||
  (reviewedSecrets.includes(name)&&typeof env[name]==='string'&&env[name].trim().length>0);
 const missingRiskSigningSecrets=requiredRiskSigningSecrets.filter(name=>!candidateHasSigningSecret(name));
 const reviewerService=env.GEOMACRO_RELEASE_REVIEWER_SERVICE??'';
 const researchOn=env.RISK_STREAM_ACTIVE==='1'&&
  env.STREAM_INGESTION_ENABLED==='true'&&env.STREAM_MODE==='PRODUCTION'&&
  env.RISK_STREAM_HOT50_AUTONOMOUS_ENABLED==='1';
 if(researchOn)assertRiskStreamAttesterBearerBindings(baseline,reviewedSecrets,env);
 const issuerSecretNames=['GEOMACRO_LICENSE_ED25519_PRIVATE_KEY_PKCS8_B64',
  'GEOMACRO_LICENSE_ED25519_PUBLIC_KEY_SPKI_B64',
  'GEOMACRO_RELEASE_REVIEW_PUBLIC_KEY_SPKI_B64','RISK_STREAM_GRO_SIGN_PKCS8_B64',
  'RISK_STREAM_GRO_VERIFY_SPKI_B64','RISK_STREAM_COMMERCIAL_RELEASE_RECEIPT_SHA256'];
 const missingIssuerSecretNames=issuerSecretNames.filter(name=>
  baselineBindingByName.get(name)?.type!=='secret_text');
 mkdirSync('artifacts/protected-canary',{recursive:true});
 writeFileSync('artifacts/protected-canary/release-dependency-readiness.json',
  JSON.stringify({schema:'geomacro.held-canary-release-dependencies.v1',
   source_sha:env.GITHUB_SHA,baseline_id:baselineId,
   signed_gro_signing_bindings_present:missingRiskSigningSecrets.length===0,
   missing_signed_gro_binding_names:missingRiskSigningSecrets,
   signed_gro_runtime_signature_checks_remain_required:true,
   commercial_issuer_readiness:'HELD_NO_FUNDS_CANDIDATE',
   candidate_commercial_release_enabled:false,
   candidate_commercial_canary_hold_cleared:false,
   reviewer_service_binding_configured:Boolean(reviewerService),
   missing_issuer_secret_binding_names:missingIssuerSecretNames,
   reviewer_service_name_logged:false,
   license_issuance_prerequisites:[
    'RISK_STREAM_ACTIVE=1_AND_STREAM_INGESTION_ENABLED=true',
    'GEOMACRO_COMMERCIAL_STREAM_RELEASE=1',
    'RISK_STREAM_CANARY_HOLD_CLEARED=1',
    'VALID_SIGNED_COMMERCIAL_RELEASE_RECEIPT',
    'GEOMACRO_RELEASE_REVIEWER_SERVICE_BINDING',
    'LICENSE_AND_GRO_ED25519_BINDINGS',
    'CURRENT_DUAL_SOURCE_RIGHTS_AND_CUSTOMER_ENTITLEMENT'],
   commercial_license_prerequisite:
    'CANDIDATE_RELEASE_FLAG_IS_HELD_AT_ZERO',
   traffic_promoted:false,payments:0},null,2)+'\n');
 // Signed Risk Gates require an independent machine attestation pair and the
 // stream signer pair. Secret values remain hidden; runtime verification is
 // still authoritative.
 assertBaselineRiskStreamSigningBindings(baseline,reviewedSecrets,env);
 // No candidate version upload with a Free-plan or stale UTC-day quota.
 // Require the same physical monthly provider gate as the protected promoter.
 const quota=await checkD1PaidMonthlyHeadroom({env,fetchImpl,
  now:new Date(),lane:'canary'});
 mkdirSync('artifacts/protected-canary',{recursive:true});
 writeFileSync('artifacts/protected-canary/candidate-paid-monthly-headroom.json',
  JSON.stringify({schema:'geomacro.optimized-worker-candidate-paid-monthly-headroom.v1',
   status:quota.status,code:quota.code,reason:quota.reason,
   provider_subscription_verified:quota.provider_subscription_verified===true,
   cycle_start_utc:quota.cycle_start_utc,cycle_end_exclusive_utc:quota.cycle_end_exclusive_utc,
   observed_rows_read:quota.observed_rows_read,
   observed_rows_written:quota.observed_rows_written,
   monthly_read_headroom:quota.remaining_rows_read,
   monthly_write_headroom:quota.remaining_rows_written,
   reserve_pct:quota.reserve_pct,provider_metrics_delayed:true,
   version_uploaded:false,traffic_promoted:false,payments:0},null,2)+'\n',
  {mode:0o600});
 if(quota.status!=='PASS'||quota.provider_subscription_verified!==true||
    quota.lane!=='canary')throw Error('CANDIDATE_PAID_MONTHLY_PROVIDER_HEADROOM_HOLD');
 const quotaSummary={checked_at:quota.checked_at_utc,day_utc:quota.day_utc,
  state:quota.status,monthly_cycle_start_utc:quota.cycle_start_utc,
  monthly_cycle_end_exclusive_utc:quota.cycle_end_exclusive_utc,
  observed_rows_read:quota.observed_rows_read,
  observed_rows_written:quota.observed_rows_written,
  monthly_read_headroom:quota.remaining_rows_read,
  monthly_write_headroom:quota.remaining_rows_written,
  normal_budget_held:quota.status!=='PASS',provider_metrics_delayed:true};
 const config=candidateConfig(baseline,env.GITHUB_SHA,reviewedSecrets,env);
 writeFileSync('workers/control-plane/wrangler.optimized-candidate.jsonc',JSON.stringify(config),{mode:0o600});
 // No inherited binding values are copied to disk or printed. Inherit strictly
 // on Cloudflare. Wrangler's NDJSON receipt pins the version this invocation
 // just uploaded, even if older versions share the same source SHA.
 const wranglerOutput=resolve('artifacts/protected-canary/.wrangler-upload.ndjson');
 const secretFile=resolve(env.RUNNER_TEMP||'artifacts/protected-canary',
  '.geomacro-reviewed-hot50-secrets-'+env.GITHUB_RUN_ID+'.json');
 rmSync(wranglerOutput,{force:true});
 try{
  const args=['-y','wrangler@4.136.3','versions','upload','--config',
   'workers/control-plane/wrangler.optimized-candidate.jsonc'];
  if(reviewedSecrets.length){
   writeFileSync(secretFile,JSON.stringify(secretValues),{mode:0o600,flag:'wx'});
   args.push('--secrets-file',secretFile);
  }
  args.push('--message','geomacro-main:'+env.GITHUB_SHA);
  run('npx',args,{encoding:'utf8',stdio:'pipe',timeout:240000,
   env:{...env,WRANGLER_OUTPUT_FILE_PATH:wranglerOutput}});
 }catch(error){
  const output=String(error?.stdout??'')+String(error?.stderr??'');
  const codes=[...output.matchAll(/\[code:\s*(\d+)\]/g)].map(x=>x[1]);
  throw Error('CANDIDATE_UPLOAD_FAILED'+(codes.length?'_PROVIDER_'+codes.join('_'):''));
 }finally{rmSync(secretFile,{force:true});}
 let uploadedId;
 try{uploadedId=uploadedVersionIdFromWranglerEvents(
  readFileSync(wranglerOutput,'utf8'));}
 finally{rmSync(wranglerOutput,{force:true});}
 const candidate=await get('/versions/'+uploadedId,{retry404:true});
 if(candidate.id!==uploadedId)
  throw Error('CANDIDATE_PROVIDER_VERSION_ID_MISMATCH');
 // Preserve a safe provider receipt even when parity rejects a version.
 // Runtime metadata contains execution settings, never binding credentials.
 const runtimeFields=['compatibility_date','compatibility_flags','usage_model','limits','cache_options'];
 const runtimeSummary=v=>Object.fromEntries(runtimeFields.filter(k=>
  Object.hasOwn(v.resources?.script_runtime??{},k)).map(k=>[k,v.resources.script_runtime[k]]));
 const runtimeKeys=new Set([...Object.keys(baseline.resources.script_runtime??{}),
  ...Object.keys(candidate.resources.script_runtime??{})]);
 const changedRuntimeKeys=[...runtimeKeys].filter(k=>
  canonical(baseline.resources.script_runtime?.[k])!==canonical(candidate.resources.script_runtime?.[k]));
 mkdirSync('artifacts/protected-canary',{recursive:true});
 writeFileSync('artifacts/protected-canary/optimized-worker-candidate.json',JSON.stringify({
  schema:'geomacro.optimized-worker-candidate.v1',status:'PARITY_VERIFICATION_PENDING',
  source_sha:env.GITHUB_SHA,baseline_id:baselineId,candidate_id:candidate.id,
  baseline_runtime:runtimeSummary(baseline),candidate_runtime:runtimeSummary(candidate),
  owner_quota:quotaSummary,runtime_flags:Object.fromEntries(baseline.resources.bindings.filter(x=>
   ['GEOMACRO_D1_READ_HOTSPOT_V2','GEOMACRO_P1_FANOUT_ENABLED','GEOMACRO_P1_BUNDLED_LEASES_ENABLED',
    'GEOMACRO_P0B_ADMISSION_ACTIVE','RISK_GATE_COUNTRY_SCOPE'].includes(x.name)).map(x=>[x.name,x.text??null])),
  changed_runtime_keys:changedRuntimeKeys,d1_sql_queries:0,traffic_promoted:false,payments:0
 },null,2)+'\n');
 // Metadata-only, available even if the strict parity check rejects upload.
 const bindingDelta=diagnoseReviewedHot50BindingDelta(baseline,candidate,
  env.GITHUB_SHA,reviewedSecrets,env);
 writeFileSync('artifacts/protected-canary/candidate-binding-delta.json',
  JSON.stringify(bindingDelta,null,2)+'\n',{mode:0o600});
 verifyCandidateBindings(baseline,candidate,env.GITHUB_SHA,reviewedSecrets,env);
 const final=await get('/deployments?per_page=1');
 if(canonical(final.deployments?.[0]?.versions)!==canonical(versions))
  throw Error('CANDIDATE_PRODUCTION_DEPLOYMENT_CHANGED');
 const promotion=assessWorkerPromotion({deployment:final,baselineVersion:baseline,
  candidateVersion:candidate,baselineId,candidateId:candidate.id,targetPercent:0,
  sourceSha:env.GITHUB_SHA,quota,now:new Date(),
  reviewedAdditiveSecretNames:reviewedSecrets});
 writeFileSync('artifacts/protected-canary/worker-promotion-preflight.json',JSON.stringify(promotion,null,2)+'\n');
 const knownFlags=['GEOMACRO_D1_READ_HOTSPOT_V2' ,'GEOMACRO_P1_FANOUT_ENABLED',
  'GEOMACRO_P1_BUNDLED_LEASES_ENABLED','GEOMACRO_P0B_ADMISSION_ACTIVE','RISK_GATE_COUNTRY_SCOPE',
  'RISK_STREAM_HOT50_AUTONOMOUS_ENABLED','RISK_STREAM_HOT100_ENABLED'];
 const result={schema:'geomacro.optimized-worker-candidate.v1',status:'CANDIDATE_UPLOADED_NOT_DEPLOYED',
  source_sha:env.GITHUB_SHA,baseline_id:baselineId,candidate_id:candidate.id,
  reviewed_additive_secret_names:reviewedSecrets,
  reviewed_hot50_runtime_vars:reviewedHot50CandidateVars(env.GITHUB_SHA,env),
  binding_resource_and_value_parity_verified:true,runtime_parity_verified:true,
  promotion_eligible:promotion.eligible,promotion_reason:promotion.reason,
  runtime_flags:Object.fromEntries(baseline.resources.bindings.filter(x=>knownFlags.includes(x.name))
   .map(x=>[x.name,x.text??null])),
  production_split_unchanged:true,owner_quota:quotaSummary,d1_sql_queries:0,traffic_promoted:false,payments:0};
 mkdirSync('artifacts/protected-canary',{recursive:true});
 writeFileSync('artifacts/protected-canary/optimized-worker-candidate.json',JSON.stringify(result,null,2)+'\n');
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{console.log(JSON.stringify(await prepareCandidate()));}
 catch(error){console.error(JSON.stringify({status:'HOLD',code:/^CANDIDATE_[A-Z0-9_]+$/.test(error.message)?
  error.message:'CANDIDATE_PREPARATION_UNAVAILABLE',traffic_promoted:false,payments:0}));process.exitCode=2;}
}
