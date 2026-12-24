import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const deploy=readFileSync(new URL("../../.github/workflows/deploy-d1-control-plane.yml",import.meta.url),"utf8");
const promotion=readFileSync(new URL("../canary-promoter.ts",import.meta.url),"utf8");
const parity=readFileSync(new URL("../lib/canary-additive-binding-parity.mjs",import.meta.url),"utf8");

test("held rollout review carries Predge vars and allows only exact additive paid token",()=>{
 for(const name of ["PREDGE_PAID_RISK_GATE_TOKEN","PREDGE_PAID_TRAFFIC_ENABLED","PREDGE_PAID_GO_LIVE_CROSSCHECK","PREDGE_MUTUAL_TRIAL_STARTED_AT"])
  assert.ok(deploy.includes(name),`missing held rollout binding: ${name}`);
 assert.match(deploy,/PREDGE_PAID_TRAFFIC_ENABLED: \$\{\{ vars\.PREDGE_PAID_TRAFFIC_ENABLED \|\| 'NO' \}\}/u);
 assert.match(deploy,/PREDGE_PAID_GO_LIVE_CROSSCHECK: \$\{\{ vars\.PREDGE_PAID_GO_LIVE_CROSSCHECK \|\| '' \}\}/u);
 assert.match(deploy,/PREDGE_MUTUAL_TRIAL_STARTED_AT: \$\{\{ vars\.PREDGE_MUTUAL_TRIAL_STARTED_AT \|\| '' \}\}/u);
 assert.match(parity,/PREDGE_PAID_RISK_GATE_TOKEN/u);
 assert.ok(parity.includes('PREDGE_PAID_TRAFFIC_ENABLED:"NO"'));
 assert.match(parity,/PREDGE_TRIAL_RUNTIME_VAR_INVALID/u);
 assert.match(promotion,/review\.reviewed_predge_runtime_vars/u);
});
