/**
 * Fetch and validate the public Risk Indices response in-process.
 * No shell pipeline and no downloaded response is executed as code.
 */
const endpoint =
  "https://geomacro-control-plane.daspallab202391.workers.dev/v1/public/hot-snapshot/risk-indices";

const response = await fetch(endpoint, {
  method: "GET",
  redirect: "error",
  cache: "no-store",
  headers: { accept: "application/json" },
  signal: AbortSignal.timeout(20000),
});
if (!response.ok) {
  throw new Error("RISK_INDICES_PUBLIC_HTTP_" + response.status);
}
let payload;
try {
  payload = await response.json();
} catch {
  throw new Error("RISK_INDICES_PUBLIC_JSON_INVALID");
}
if (
  payload?.ok !== true ||
  payload?.proof_schema !== "geomacro.public-risk-indices-live-proof.v1"
) {
  throw new Error("RISK_INDICES_PUBLIC_PROOF_SCHEMA_MISMATCH");
}
process.stdout.write("Verified current risk-indices D1 response\n");
