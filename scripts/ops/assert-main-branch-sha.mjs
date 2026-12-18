/**
 * Verify that the caller's expected SHA is still the exact public main branch head.
 * Uses the authenticated GitHub REST API and never executes downloaded content.
 */
const expected = process.argv[2] ?? "";
const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? "";

if (!/^[a-f0-9]{40}$/i.test(expected)) {
  throw new Error("EXPECTED_MAIN_SHA_INVALID");
}
if (!token) {
  throw new Error("GITHUB_READ_TOKEN_REQUIRED");
}

const response = await fetch(
  "https://api.github.com/repos/blocknine0/geomacro/branches/main",
  {
    method: "GET",
    redirect: "error",
    cache: "no-store",
    headers: {
      authorization: "Bearer " + token,
      accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "geomacro-main-branch-sha-verifier",
    },
    signal: AbortSignal.timeout(15000),
  },
);

if (!response.ok) {
  throw new Error("GITHUB_MAIN_BRANCH_READ_HTTP_" + response.status);
}
const payload = await response.json();
const actual = payload?.commit?.sha;
if (!/^[a-f0-9]{40}$/i.test(actual ?? "")) {
  throw new Error("GITHUB_MAIN_BRANCH_SHA_RESPONSE_INVALID");
}
if (actual.toLowerCase() !== expected.toLowerCase()) {
  throw new Error("EXPECTED_MAIN_SHA_MISMATCH");
}
process.stdout.write("MAIN_BRANCH_SHA_VERIFIED " + actual + "\n");
