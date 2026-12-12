import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {REVIEWABLE_ADDITIVE_SECRETS} from "../lib/canary-additive-binding-parity.mjs";

const workflow=readFileSync(new URL("../../.github/workflows/deploy-d1-control-plane.yml",import.meta.url),"utf8");
const candidateWorkflow=readFileSync(new URL("../../.github/workflows/geomacro-optimized-worker-candidate.yml",import.meta.url),"utf8");
const candidateBuilder=readFileSync(new URL("../ops/prepare-optimized-worker-candidate.mjs",import.meta.url),"utf8");
const parity=readFileSync(new URL("../lib/canary-additive-binding-parity.mjs",import.meta.url),"utf8");
const example=readFileSync(new URL("../../workers/control-plane/wrangler.example.jsonc",import.meta.url),"utf8");
const issuer=readFileSync(new URL("../../workers/control-plane/src/risk-stream-commercial-issuer.mjs",import.meta.url),"utf8");
const reviewer=readFileSync(new URL("../../workers/geomacro-release-reviewer/src/index.mjs",import.meta.url),"utf8");
const reviewerDeploy=readFileSync(new URL("../../.github/workflows/deploy-risk-stream-attesters-reviewer.yml",import.meta.url),"utf8");
const rightsAttesterConfig=readFileSync(new URL("../../workers/risk-stream-rights-attester/wrangler.jsonc",import.meta.url),"utf8");

test("stream activation is read from protected production vars in both deployment paths",()=>{
 for(const name of ["RISK_STREAM_ACTIVE","STREAM_INGESTION_ENABLED","STREAM_MODE",
  "RISK_STREAM_HOT50_AUTONOMOUS_ENABLED","RISK_STREAM_HOT100_ENABLED",
  "GEOMACRO_COMMERCIAL_STREAM_RELEASE",
  "RISK_STREAM_CANARY_HOLD_CLEARED","RISK_STREAM_SEVEN_DAY_ARCHIVE_APPROVED"]){
  assert.match(workflow,new RegExp(`${name}: \\$\\{\\{ vars\\.${name} \\|\\|`));
  assert.match(workflow,new RegExp(`process\\.env\\.${name}`));
 }
 assert.match(workflow,/RISK_STREAM_ACTIVE: \$\{\{ vars\.RISK_STREAM_ACTIVE \|\| '0' \}\}/);
 assert.match(workflow,/STREAM_INGESTION_ENABLED: \$\{\{ vars\.STREAM_INGESTION_ENABLED \|\| 'false' \}\}/);
 assert.match(workflow,/STREAM_MODE: \$\{\{ vars\.STREAM_MODE \|\| 'DISABLED' \}\}/);
 assert.match(candidateWorkflow,/STREAM_MODE: \$\{\{ vars\.STREAM_MODE \|\| 'DISABLED' \}\}/);
 assert.match(candidateBuilder,/inheritedBindings\.push\(\{name:'STREAM_MODE',type:'plain_text',text:STREAM_MODE\}\)/);
 assert.match(candidateBuilder,/vars:wranglerVars/);
 assert.match(workflow,/Object\.assign\(config\.vars, streamVars\)/);
 assert.match(workflow,/STREAM_MODE_CANDIDATE_CONFIG_BINDING_MISSING/);
 assert.match(example,/"RISK_STREAM_ACTIVE": "0"/);
 assert.match(example,/"STREAM_INGESTION_ENABLED": "false"/);
 assert.match(example,/"STREAM_MODE": "DISABLED"/);
 assert.match(example,/"GEOMACRO_COMMERCIAL_STREAM_RELEASE": "0"/);
 assert.match(example,/"RISK_STREAM_CANARY_HOLD_CLEARED": "0"/);
 assert.match(example,/"RISK_STREAM_HOT50_AUTONOMOUS_ENABLED": "0"/);
 assert.match(example,/"RISK_STREAM_HOT100_ENABLED": "0"/);
 assert.match(example,/"RISK_STREAM_SEVEN_DAY_ARCHIVE_APPROVED": "0"/);
});

test("production deployment validates signer keypair, distinct attestations and archive key",()=>{
 for(const name of ["RISK_STREAM_GRO_SIGN_PKCS8_B64","RISK_STREAM_GRO_VERIFY_SPKI_B64",
  "RISK_STREAM_MACHINE_FACTS_SPKI_B64","RISK_STREAM_MACHINE_RIGHTS_SPKI_B64",
  "RISK_STREAM_AES256_KEY_B64"])
  assert.match(workflow,new RegExp(`${name}: \\$\\{\\{ secrets\\.${name} \\}\\}`));
 assert.match(workflow,/RISK_STREAM_GRO_SIGNING_KEYPAIR_MISMATCH/);
 assert.match(workflow,/RISK_STREAM_DUAL_ATTESTERS_MUST_BE_DISTINCT/);
 assert.match(workflow,/RISK_STREAM_ARCHIVE_AES256_KEY_INVALID/);
 assert.match(workflow,/RISK_STREAM_SIGNER_DUAL_ATTESTER_AND_ARCHIVE_SECRETS_INSTALLED=true/);
 for(const name of ["RISK_STREAM_FACTS_ATTESTER_BEARER_TOKEN","RISK_STREAM_RIGHTS_ATTESTER_BEARER_TOKEN"])
  assert.match(workflow,new RegExp(`${name}: \\$\\{\\{ secrets\\.${name} \\}\\}`));
 assert.match(workflow,/RISK_STREAM_ATTESTER_BEARER_REQUIRED_/);
 assert.match(candidateBuilder,/CANDIDATE_RISK_STREAM_ATTESTER_BEARERS_MISSING_/);
});

test("candidate signing secrets may be added through the reviewed upload path",()=>{
 const names=["RISK_STREAM_GRO_SIGN_PKCS8_B64","RISK_STREAM_GRO_VERIFY_SPKI_B64",
  "RISK_STREAM_MACHINE_FACTS_SPKI_B64","RISK_STREAM_MACHINE_RIGHTS_SPKI_B64"];
 for(const name of names){
  assert.match(parity,new RegExp(`"${name}"`));
  assert.match(workflow,new RegExp(`${name}: \\$\\{\\{ secrets\\.${name} \\}\\}`));
 }
 for(const name of ["RISK_STREAM_FACTS_ATTESTER_BEARER_TOKEN","RISK_STREAM_RIGHTS_ATTESTER_BEARER_TOKEN"]){
  assert.ok(REVIEWABLE_ADDITIVE_SECRETS.includes(name));
  assert.match(workflow,new RegExp(`${name}: \\$\\{\\{ secrets\\.${name} \\}\\}`));
 }
 assert.match(candidateBuilder,/assertBaselineRiskStreamSigningBindings\(baseline,reviewedSecrets,env\)/);
 assert.match(candidateBuilder,/CANDIDATE_REVIEWED_ADDITIVE_SECRET_NAMES_INVALID/);
 assert.match(candidateBuilder,/CANDIDATE_REVIEWED_SECRET_VALUES_REQUIRED/);
 assert.match(workflow,/CANDIDATE_REVIEWED_ADDITIVE_SECRET_NAMES: \$\{\{ inputs\.reviewed_additive_secret_names \}\}/);
 assert.match(candidateBuilder,/--secrets-file/);
 const attest=workflow.slice(workflow.indexOf("      - name: Sign explicit reviewed candidate bindings and Hot50 flags"),
  workflow.indexOf("      - name: Promote only through canonical signed six-stage"));
 assert.match(attest,/CANARY_OWNER_REVIEWED_HOT50_RUNTIME: \$\{\{ inputs\.hot50_runtime_confirmation \}\}/);
});

test("commercial reviewer binding is dynamic, independently keyed and fail-closed",()=>{
 assert.match(workflow,/GEOMACRO_RELEASE_REVIEWER_SERVICE: \$\{\{ vars\.GEOMACRO_RELEASE_REVIEWER_SERVICE \|\| '' \}\}/);
 assert.match(workflow,/GEOMACRO_RELEASE_REVIEWER_SERVICE_REQUIRED/);
 assert.match(workflow,/config\.services\.push\(\{binding:'GEOMACRO_RELEASE_REVIEWER',service:reviewerService\}\)/);
 assert.match(workflow,/GEOMACRO_RELEASE_REVIEWER_KEY_NOT_INDEPENDENT/);
 assert.match(issuer,/export function commercialIssuerEnabled\(env\)/);
 assert.match(issuer,/typeof env\.GEOMACRO_RELEASE_REVIEWER\?\.fetch==="function"/);
 assert.doesNotMatch(example,/"binding": "GEOMACRO_RELEASE_REVIEWER"/);
 assert.match(reviewer,/geomacro\.commercial-independent-release-review\.v1/);
 assert.match(reviewer,/GEOMACRO_RELEASE_REVIEW_PRIVATE_PKCS8_B64/);
 assert.match(reviewer,/PREDGE_PAID_CUSTOMER_ENTITLEMENT_VERIFIED==="1"/);
 assert.match(reviewer,/RISK_STREAM_SEVEN_DAY_ARCHIVE_APPROVED==="1"/);
 assert.match(reviewer,/FROM risk_stream_commercial_subscriptions/);
 assert.match(reviewer,/FROM risk_stream_evidence/);
 assert.match(reviewerDeploy,/workers\/risk-stream-facts-attester\/wrangler\.jsonc/);
 assert.match(reviewerDeploy,/workers\/risk-stream-rights-attester\/wrangler\.jsonc/);
 assert.match(reviewerDeploy,/workers\/geomacro-release-reviewer\/wrangler\.runtime\.json/);
 assert.match(reviewerDeploy,/vars\.PREDGE_PAID_GO_LIVE_APPROVED \|\| '0'/);
 assert.match(rightsAttesterConfig,/"database_id": "db057ca9-9f6e-4957-ac28-144f3b798f9b"/);
});

test("held canary retains the exact binding-delta receipt and preflights zone SLO identity",()=>{
 const held=workflow.slice(workflow.indexOf("  held-versioned-canary-rollout:"),
  workflow.indexOf("  p0-1-offline-regression:"));
 assert.doesNotMatch(held,/CANARY_ZONE_ID_REQUIRED_BEFORE_CANDIDATE_UPLOAD/);
 assert.match(candidateBuilder,/commercial_issuer_readiness/);
 assert.match(held,/candidate-binding-delta\.json/);
 assert.match(held,/optimized-worker-candidate\.json/);
 assert.match(held,/release-dependency-readiness\.json/);
 assert.match(candidateBuilder,/commercial_license_prerequisite/);
 assert.match(candidateBuilder,/CANDIDATE_RELEASE_FLAG_IS_HELD_AT_ZERO/);
 assert.match(candidateBuilder,/GEOMACRO_RELEASE_REVIEWER_SERVICE_BINDING/);
 assert.match(held,/if: always\(\)/);
 assert.match(parity,/UNREVIEWED_ADDITION_ACTUAL_/);
 assert.match(parity,/EXPECTED_MISSING_/);
});

test("deployment wiring keeps Store checkout default off",()=>{
 assert.match(workflow,/GEOMACRO_STORE_CHECKOUT_ENABLED: \$\{\{ vars\.GEOMACRO_STORE_CHECKOUT_ENABLED \|\| '' \}\}/);
 assert.doesNotMatch(example,/"GEOMACRO_STORE_CHECKOUT_ENABLED": "YES"/);
});

test("production deployment cannot pass until its live Risk Stream runtime is accepted",()=>{
 const deploy=workflow.indexOf("      - name: Deploy D1 control-plane Worker with pinned Wrangler");
 const origin=workflow.indexOf("      - name: Require HTTPS deployment origin",deploy);
 const runtime=workflow.indexOf("      - name: Require live Risk Stream runtime to match this deployment",origin);
 const progressive=workflow.indexOf("      - name: Verify real progressive Risk Gate Ed25519",runtime);
 assert.ok(deploy>=0&&origin>deploy&&runtime>origin&&progressive>runtime);
 const gate=workflow.slice(runtime,progressive);
 assert.match(gate,/CONTROL_PLANE_URL: \$\{\{ steps\.origin\.outputs\.url \}\}/);
 assert.match(gate,/verify-risk-stream-runtime-live\.mjs/);
 assert.doesNotMatch(gate,/continue-on-error/);
});
