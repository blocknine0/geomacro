import test from "node:test";
import assert from "node:assert/strict";
import {
  loadVerifiedJsonRegistry,
  fetchVerifiedJsonSource,
  validateSourceDefinition,
} from "../lib/verified-json-sources.mjs";

function makeResponse(body, { status = 200, headers = {} } = {}) {
  return {
    status,
    headers: { get: (k) => headers[String(k).toLowerCase()] ?? null },
    text: async () => body,
  };
}

test("registry schema is strictly valid and uses HTTPS + ISO3", () => {
  const reg = loadVerifiedJsonRegistry();
  assert.equal(reg.schema, "geomacro.hot100.verified_json_sources.v1");
  assert.ok(reg.sources.length >= 2);
  for (const s of reg.sources) {
    const u = validateSourceDefinition(s);
    assert.equal(u.protocol, "https:");
    assert.equal(s.commercial_rights_verified, false);
  }
});

test("validateSourceDefinition rejects non-HTTPS URLs", () => {
  assert.throws(
    () =>
      validateSourceDefinition({
        source_id: "bad_http",
        owner_country_iso3: "USA",
        category: "MACRO_FX",
        feed_url: "http://example.com/feed.json",
        format: "json",
        parser: "imf_datamapper_v1",
      }),
    /NON_HTTPS_URL/,
  );
});

test("fetchVerifiedJsonSource normalizes Federal Register critical minerals JSON with SHA-256", async () => {
  const source = {
    source_id: "us_fed_reg_critical_minerals_json",
    owner_country_iso3: "USA",
    category: "CRITICAL_MINERALS",
    feed_url: "https://www.federalregister.gov/api/v1/documents.json?conditions[term]=critical+minerals&per_page=2",
    format: "json",
    parser: "federal_register_documents_v1",
    max_bytes: 65536,
    commercial_rights_verified: false,
  };
  const body = JSON.stringify({
    results: [
      {
        document_number: "2026-12345",
        title: "Critical Minerals Supply Chain Notice",
        abstract: "Notice regarding domestic processing.",
        publication_date: "2026-12-20",
        html_url: "https://www.federalregister.gov/d/2026-12345",
        agencies: [{ name: "Department of Energy" }],
      },
      {
        document_number: "2026-BAD",
        title: "Should be skipped non-https",
        html_url: "http://insecure.example.com/doc",
      },
    ],
  });
  const res = await fetchVerifiedJsonSource(source, {
    fetcher: async () => makeResponse(body),
    now: () => "2026-12-22T05:00:00.000Z",
  });
  assert.equal(res.ok, true);
  assert.equal(res.record_count, 1);
  assert.equal(res.commercial_rights_verified, false);
  assert.match(res.payload_sha256, /^[0-9a-f]{64}$/);
  assert.equal(res.records[0].country_iso3, "USA");
  assert.equal(res.records[0].agencies[0], "Department of Energy");
});

test("fetchVerifiedJsonSource normalizes IMF DataMapper JSON and skips invalid keys", async () => {
  const source = {
    source_id: "imf_datamapper_pcpipch_json",
    owner_country_iso3: "USA",
    category: "MACRO_FX",
    feed_url: "https://www.imf.org/external/datamapper/api/v1/PCPIPCH",
    format: "json",
    parser: "imf_datamapper_v1",
    indicator: "PCPIPCH",
    max_bytes: 65536,
    commercial_rights_verified: false,
  };
  const body = JSON.stringify({
    values: {
      PCPIPCH: {
        IND: { "2025": 4.2, "2026": 4.0 },
        USA: { "2025": 2.4, "2026": null },
        REGION_BAD: { "2026": 3.1 },
      },
    },
  });
  const res = await fetchVerifiedJsonSource(source, {
    fetcher: async () => makeResponse(body),
  });
  assert.equal(res.ok, true);
  assert.equal(res.record_count, 2);
  const ind = res.records.find((r) => r.country_iso3 === "IND");
  const usa = res.records.find((r) => r.country_iso3 === "USA");
  assert.equal(ind.year, 2026);
  assert.equal(ind.value, 4.0);
  assert.equal(usa.year, 2025);
  assert.equal(usa.value, 2.4);
});

test("fetchVerifiedJsonSource fails closed on non-200, invalid JSON, and oversize payloads", async () => {
  const source = loadVerifiedJsonRegistry().sources[0];
  const non200 = await fetchVerifiedJsonSource(source, {
    fetcher: async () => makeResponse("err", { status: 503 }),
  });
  assert.equal(non200.ok, false);
  assert.equal(non200.status, "HTTP_NON_200");

  const badJson = await fetchVerifiedJsonSource(source, {
    fetcher: async () => makeResponse("not-json"),
  });
  assert.equal(badJson.ok, false);
  assert.equal(badJson.status, "INVALID_JSON");

  const oversize = await fetchVerifiedJsonSource(
    { ...source, max_bytes: 10 },
    { fetcher: async () => makeResponse('{"results":[]}') },
  );
  assert.equal(oversize.ok, false);
  assert.equal(oversize.status, "PAYLOAD_OVERSIZE");
});
