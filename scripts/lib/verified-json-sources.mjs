import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const VERIFIED_JSON_SCHEMA = "geomacro.hot100.verified_json_sources.v1";
export const VALID_CATEGORIES = new Set(["GEOPOLITICS", "MACRO_FX", "CRITICAL_MINERALS"]);
export const VALID_PARSERS = new Set(["federal_register_documents_v1", "imf_datamapper_v1"]);

const DEFAULT_MAX_BYTES = 1048576;
const DEFAULT_TIMEOUT_MS = 10000;
const ISO3_RE = /^[A-Z]{3}$/;

export function sha256Hex(input) {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function loadVerifiedJsonRegistry(filePath = "config/hot100-verified-json-sources.v1.json") {
  const parsed = JSON.parse(readFileSync(filePath, "utf8"));
  if (parsed?.schema !== VERIFIED_JSON_SCHEMA || !Array.isArray(parsed?.sources)) {
    throw new Error("INVALID_JSON_REGISTRY_SCHEMA");
  }
  const seenIds = new Set();
  const seenUrls = new Set();
  for (const s of parsed.sources) {
    validateSourceDefinition(s);
    if (seenIds.has(s.source_id)) throw new Error(`DUPLICATE_SOURCE_ID:${s.source_id}`);
    if (seenUrls.has(s.feed_url)) throw new Error(`DUPLICATE_SOURCE_URL:${s.feed_url}`);
    seenIds.add(s.source_id);
    seenUrls.add(s.feed_url);
  }
  return parsed;
}

export function validateSourceDefinition(source) {
  if (!source || typeof source !== "object") throw new Error("INVALID_SOURCE_OBJECT");
  if (!source.source_id || typeof source.source_id !== "string") throw new Error("MISSING_SOURCE_ID");
  if (!ISO3_RE.test(String(source.owner_country_iso3 || ""))) {
    throw new Error(`INVALID_ISO3:${source.source_id}`);
  }
  if (!VALID_CATEGORIES.has(source.category)) {
    throw new Error(`INVALID_CATEGORY:${source.source_id}`);
  }
  if (source.format !== "json") throw new Error(`INVALID_FORMAT:${source.source_id}`);
  if (!VALID_PARSERS.has(source.parser)) throw new Error(`INVALID_PARSER:${source.source_id}`);
  let url;
  try {
    url = new URL(source.feed_url);
  } catch {
    throw new Error(`INVALID_URL:${source.source_id}`);
  }
  if (url.protocol !== "https:") throw new Error(`NON_HTTPS_URL:${source.source_id}`);
  if (source.max_bytes !== undefined && (!Number.isInteger(source.max_bytes) || source.max_bytes <= 0)) {
    throw new Error(`INVALID_MAX_BYTES:${source.source_id}`);
  }
  return url;
}

export function normalizeFederalRegisterDocuments(payload, source) {
  if (!payload || !Array.isArray(payload.results)) {
    throw new Error("INVALID_FEDERAL_REGISTER_PAYLOAD");
  }
  const records = [];
  for (const doc of payload.results) {
    const htmlUrl = typeof doc?.html_url === "string" ? doc.html_url : "";
    let safeUrl = null;
    try {
      const parsedUrl = new URL(htmlUrl);
      if (parsedUrl.protocol === "https:") safeUrl = parsedUrl.href;
    } catch {
      safeUrl = null;
    }
    const title = typeof doc?.title === "string" ? doc.title.trim() : "";
    const docNum = typeof doc?.document_number === "string" ? doc.document_number.trim() : "";
    if (!title || !docNum || !safeUrl) continue;
    const agencies = Array.isArray(doc?.agencies)
      ? doc.agencies.map((a) => String(a?.name || "").trim()).filter(Boolean)
      : [];
    records.push({
      record_id: `${source.source_id}:${docNum}`,
      country_iso3: source.owner_country_iso3,
      category: source.category,
      title,
      summary: typeof doc?.abstract === "string" ? doc.abstract.trim() : null,
      published_at: typeof doc?.publication_date === "string" ? doc.publication_date : null,
      canonical_url: safeUrl,
      agencies,
    });
  }
  return records;
}

export function normalizeImfDataMapper(payload, source, { targetYear = null } = {}) {
  const indicator = String(source.indicator || "PCPIPCH");
  const seriesMap = payload?.values?.[indicator];
  if (!seriesMap || typeof seriesMap !== "object") {
    throw new Error("INVALID_IMF_DATAMAPPER_PAYLOAD");
  }
  const records = [];
  for (const [iso3, yearly] of Object.entries(seriesMap)) {
    if (!ISO3_RE.test(iso3) || !yearly || typeof yearly !== "object") continue;
    const years = Object.keys(yearly)
      .filter((y) => /^\d{4}$/.test(y) && yearly[y] !== null && yearly[y] !== "" && typeof yearly[y] !== "boolean" && Number.isFinite(Number(yearly[y])))
      .sort();
    if (!years.length) continue;
    const chosenYear = targetYear && years.includes(String(targetYear))
      ? String(targetYear)
      : years[years.length - 1];
    records.push({
      record_id: `${source.source_id}:${indicator}:${iso3}:${chosenYear}`,
      country_iso3: iso3,
      category: source.category,
      indicator,
      year: Number(chosenYear),
      value: Number(yearly[chosenYear]),
      canonical_url: source.feed_url,
    });
  }
  return records;
}

export async function fetchVerifiedJsonSource(
  source,
  { fetcher = fetch, timeoutMs = DEFAULT_TIMEOUT_MS, now = () => new Date().toISOString(), targetYear = null } = {},
) {
  const validatedUrl = validateSourceDefinition(source);
  const maxBytes = source.max_bytes ?? DEFAULT_MAX_BYTES;
  let response;
  try {
    response = await fetcher(validatedUrl.href, {
      method: "GET",
      redirect: "error",
      headers: {
        Accept: "application/json",
        "User-Agent": "GeoMacro-VerifiedJsonAdapter/1.0 (+https://geomacro.live)",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    return {
      ok: false,
      status: "FETCH_ERROR",
      source_id: source.source_id,
      error: err?.name || "NETWORK_ERROR",
      records: [],
    };
  }
  if (response?.status !== 200) {
    return {
      ok: false,
      status: "HTTP_NON_200",
      http_status: response?.status ?? null,
      source_id: source.source_id,
      records: [],
    };
  }
  const declaredLength = Number(response.headers?.get?.("content-length") ?? 0);
  if (declaredLength > maxBytes) {
    return { ok: false, status: "PAYLOAD_OVERSIZE", source_id: source.source_id, records: [] };
  }
  let rawText;
  try {
    rawText = await response.text();
  } catch {
    return { ok: false, status: "READ_ERROR", source_id: source.source_id, records: [] };
  }
  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return { ok: false, status: "PAYLOAD_OVERSIZE", source_id: source.source_id, records: [] };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, status: "INVALID_JSON", source_id: source.source_id, records: [] };
  }
  let records;
  try {
    records =
      source.parser === "federal_register_documents_v1"
        ? normalizeFederalRegisterDocuments(parsed, source)
        : normalizeImfDataMapper(parsed, source, { targetYear });
  } catch (err) {
    return {
      ok: false,
      status: "NORMALIZATION_FAILED",
      source_id: source.source_id,
      error: err?.message || "NORMALIZATION_ERROR",
      records: [],
    };
  }
  return {
    ok: true,
    status: "OK",
    source_id: source.source_id,
    category: source.category,
    fetched_at: now(),
    feed_url: validatedUrl.href,
    payload_sha256: sha256Hex(rawText),
    commercial_rights_verified: false,
    record_count: records.length,
    records,
  };
}
