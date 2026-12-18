/**
 * Safe diagnostics for all currently open GitHub Code Scanning alerts.
 * Prints alert metadata only: IDs, rules, severity, public source paths,
 * line numbers and short finding messages. Never prints tokens or source code.
 */
const REPO = "blocknine0/geomacro";
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

if (process.env.GITHUB_REPOSITORY !== REPO || !process.env.GH_TOKEN) {
  throw new Error("CODEQL_DIAGNOSTIC_SCOPE_INVALID");
}

const headers = {
  authorization: "Bearer " + process.env.GH_TOKEN,
  accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "geomacro-code-scanning-alert-inventory",
};

let total = 0;
let complete = false;

for (let page = 1; page <= MAX_PAGES; page += 1) {
  const url = new URL(
    "https://api.github.com/repos/" + REPO + "/code-scanning/alerts",
  );
  url.searchParams.set("state", "open");
  url.searchParams.set("per_page", String(PAGE_SIZE));
  url.searchParams.set("page", String(page));

  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error("CODEQL_ALERT_INVENTORY_REQUEST_FAILED_PAGE_" + page);
  }

  if (response.status !== 200) {
    throw new Error("CODEQL_ALERT_INVENTORY_HTTP_" + response.status);
  }

  let alerts;
  try {
    alerts = await response.json();
  } catch {
    throw new Error("CODEQL_ALERT_INVENTORY_JSON_INVALID_PAGE_" + page);
  }
  if (!Array.isArray(alerts)) {
    throw new Error("CODEQL_ALERT_INVENTORY_SCHEMA_INVALID_PAGE_" + page);
  }

  for (const alert of alerts) {
    const instance = alert.most_recent_instance ?? {};
    const location = instance.location ?? {};
    const summary = {
      number: alert.number ?? null,
      state: alert.state ?? null,
      tool: alert.tool?.name ?? null,
      rule: alert.rule?.id ?? null,
      severity:
        alert.rule?.security_severity_level ?? alert.rule?.severity ?? null,
      path: location.path ?? null,
      start_line: location.start_line ?? null,
      end_line: location.end_line ?? null,
      message: String(
        instance.message?.text ?? alert.rule?.description ?? "",
      ).slice(0, 300),
    };
    process.stdout.write("OPEN_CODE_SCANNING_ALERT " + JSON.stringify(summary) + "\\n");
    total += 1;
  }

  if (alerts.length < PAGE_SIZE) {
    complete = true;
    break;
  }
}

if (!complete) {
  throw new Error("CODEQL_ALERT_INVENTORY_PAGINATION_LIMIT_REACHED");
}

process.stdout.write("OPEN_CODE_SCANNING_ALERT_COUNT " + total + "\\n");
