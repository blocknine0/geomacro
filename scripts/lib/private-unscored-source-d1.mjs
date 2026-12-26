/** Source metadata -> canonical, deduplicated, private D1 observation.
 * An absent LLM must never prevent original-source intake. This helper does
 * not score, certify copyright, corroborate or publish any paid intelligence.
 */
import {buildPhase2hPrivateRawRecords,postPhase2hPrivateRawRecords,
  postPhase2hCollisionIsolated} from "./phase2h-raw-original-records.mjs";

export const PRIVATE_SOURCE_D1_ROOT="https://geomacro-control-plane.daspallab202391.workers.dev";
const HOURS_72=72*60*60*1000;
const CATEGORY_PREFIXES=Object.freeze([
  ["GEOPOLITICS","geopolitics"],
  ["MACRO","macro"],
  ["CRITICAL_MINERALS","rare_earth"],
  ["RARE_EARTH","rare_earth"],
]);
const TITLE_TOPICS=Object.freeze([
  ["rare_earth",/\b(?:critical minerals?|rare[- ]earths?|lithium|cobalt|nickel|graphite|gallium|germanium|copper mine|tungsten|mineral processing|mineral export|mine production)\b/iu],
  ["macro",/\b(?:central bank|federal reserve|FOMC|interest rates?|inflation|GDP|exchange rates?|currency|monetary policy|bond yields?|trade deficit|employment figures|sovereign debt|recession)\b/iu],
  ["geopolitics",/\b(?:ceasefire|sanctions?|armed conflict|airstrikes?|military|border clashes?|coup|invasion|security council|peacekeeping|humanitarian crisis|displacement|missile strikes?|territorial dispute)\b/iu],
]);

// Third-party mining RSS is broad (gold equities, general commodities, etc.).
// Admission into the Critical Minerals lane needs a substantive named mineral,
// materials-processing topic, or a known rare-earth producer in the headline.
// This controls PRIVATE, UNSCORED intake only; it is not a rights grant.
const MINING_INDUSTRY_MINERALS_TITLE =
  /\b(?:critical minerals?|critical materials?|strategic minerals?|rare[- ]earths?|lithium|cobalt|nickel|graphite|copper|gallium|germanium|tungsten|antimony|manganese|vanadium|niobium|tantalum|bauxite|alumina|potash|phosphate|tin|titanium|uranium|fluorspar|lynas|mp materials|mineral processing|ore processing|battery metals?|permanent magnets?|mineral offtake|copper mine)\b/iu;
/** Regex is an intake topic hint only, never a numerical risk classifier. */
export function privateTitleTopicHint(title) {
  if(typeof title!=="string")return null;
  for(const [category,pattern] of TITLE_TOPICS)
    if(pattern.test(title))return category;
  return null;
}

export function rssSourceCategory(payload) {
  // Never promote a generic gold-mine or mining-stock headline to
  // critical-minerals evidence just because it came from MINING.com's feed.
  if(payload?.source_id==="mining_com_critical_minerals_rss" &&
     !MINING_INDUSTRY_MINERALS_TITLE.test(String(payload?.headline??"")))
    return null;
  const type=String(payload?.event_type??"").toUpperCase();
  for(const [prefix,category] of CATEGORY_PREFIXES)
    if(type.startsWith(prefix+"_"))return {category,basis:"publisher_source_event_type"};
  const hinted=privateTitleTopicHint(payload?.headline);
  return hinted?{category:hinted,basis:"title_regex_unscored"}:null;
}

const RFC2822_MONTHS = Object.freeze({
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
});

function isValidCalendarDate(year, month1Based, day) {
  if (month1Based < 1 || month1Based > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month1Based - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month1Based - 1 &&
    d.getUTCDate() === day
  );
}

function classifyWindow(publishedMs, nowMs) {
  if (!Number.isFinite(publishedMs)) return "invalid";
  if (publishedMs > nowMs) return "future";
  if (nowMs - publishedMs > HOURS_72) return "stale";
  return null;
}

export function parseNativeSourceClock(raw, now = new Date()) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    return { value: null, reason: "invalid_now", precision: null };
  }
  if (typeof raw !== "string" || !raw.trim()) {
    return { value: null, reason: "missing", precision: null };
  }
  const value = raw.trim();
  const nowMs = now.getTime();

  // Day-precision ISO date (preserves date without fabricating an hour).
  const dateOnly = /^(20\d{2})-(\d{2})-(\d{2})$/u.exec(value);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    const year = Number(y), month = Number(m), day = Number(d);
    if (!isValidCalendarDate(year, month, day)) {
      return { value: null, reason: "invalid", precision: null };
    }
    const publishedMs = Date.UTC(year, month - 1, day);
    const reason = classifyWindow(publishedMs, nowMs);
    return reason
      ? { value: null, reason, precision: null }
      : { value, reason: null, precision: "date" };
  }

  // Timezone-bearing ISO 8601 (supports compact +0000 and up to 9 fractional digits).
  const iso = /^(20\d{2})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:?\d{2})$/u.exec(value);
  if (iso) {
    const [, y, m, d, hh, mm, ss, frac = "", tz] = iso;
    const year = Number(y), month = Number(m), day = Number(d);
    const hour = Number(hh), minute = Number(mm), second = Number(ss);
    if (!isValidCalendarDate(year, month, day) || hour > 23 || minute > 59 || second > 59) {
      return { value: null, reason: "invalid", precision: null };
    }
    let offsetMinutes = 0;
    if (tz !== "Z") {
      const sign = tz[0] === "-" ? -1 : 1;
      const cleanTz = tz.slice(1).replace(":", "");
      const tzH = Number(cleanTz.slice(0, 2));
      const tzM = Number(cleanTz.slice(2, 4));
      if (tzH > 23 || tzM > 59) {
        return { value: null, reason: "invalid", precision: null };
      }
      offsetMinutes = sign * (tzH * 60 + tzM);
    }
    const millis = frac ? Number(frac.slice(0, 3).padEnd(3, "0")) : 0;
    const publishedMs = Date.UTC(year, month - 1, day, hour, minute, second, millis) - offsetMinutes * 60000;
    const reason = classifyWindow(publishedMs, nowMs);
    return reason
      ? { value: null, reason, precision: null }
      : { value: new Date(publishedMs).toISOString(), reason: null, precision: "datetime" };
  }

  // RFC 2822 / RSS pubDate with explicit timezone.
  const rfc = /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+)?(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(20\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?\s+(GMT|UTC|UT|Z|[+-]\d{4})$/u.exec(value);
  if (rfc) {
    const [, d, mon, y, hh, mm, ss = "00", tz] = rfc;
    const year = Number(y), monthIdx = RFC2822_MONTHS[mon.toLowerCase()], day = Number(d);
    const hour = Number(hh), minute = Number(mm), second = Number(ss);
    if (!isValidCalendarDate(year, monthIdx + 1, day) || hour > 23 || minute > 59 || second > 59) {
      return { value: null, reason: "invalid", precision: null };
    }
    let offsetMinutes = 0;
    if (/^[+-]\d{4}$/u.test(tz)) {
      const sign = tz[0] === "-" ? -1 : 1;
      const tzH = Number(tz.slice(1, 3));
      const tzM = Number(tz.slice(3, 5));
      if (tzH > 23 || tzM > 59) {
        return { value: null, reason: "invalid", precision: null };
      }
      offsetMinutes = sign * (tzH * 60 + tzM);
    }
    const publishedMs = Date.UTC(year, monthIdx, day, hour, minute, second) - offsetMinutes * 60000;
    const reason = classifyWindow(publishedMs, nowMs);
    return reason
      ? { value: null, reason, precision: null }
      : { value: new Date(publishedMs).toISOString(), reason: null, precision: "datetime" };
  }

  return { value: null, reason: "invalid", precision: null };
}

export function nativeSourceClock(raw, now = new Date()) {
  return parseNativeSourceClock(raw, now).value;
}

function originalHttps(raw,hostRequired=null) {
  try{
    const u=new URL(String(raw??""));
    if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||u.href.length>=1800)return null;
    if(hostRequired && !(u.hostname===hostRequired||u.hostname.endsWith("."+hostRequired)))return null;
    if(/^(?:localhost|127\.|10\.|192\.168\.|169\.254\.)/u.test(u.hostname))return null;
    return u.href;
  }catch{return null}
}

function safeHeadline(raw) {
  if(typeof raw!=="string")return null;
  const title=raw.replace(/\s+/gu," ").trim();
  return title.length>0&&title.length<=260&&!/[<>]/u.test(title)?title:null;
}

function initSourceDiag() {
  return {
    seen: 0,
    accepted: 0,
    invalid: 0,
    missing_category: 0,
    missing_native_publication: 0,
    invalid_or_stale_publication: 0,
    invalid_publication_timestamp: 0,
    stale_publication_72h: 0,
    future_publication_timestamp: 0,
    updated_or_modified_only: 0,
    duplicate_source_identity: 0,
    invalid_headline: 0,
    invalid_source_url: 0,
    invalid_source_id: 0,
  };
}

function sanitizeSourceKey(sourceId) {
  if (!sourceId || sourceId.length > 110) return "invalid_source_id";
  return /^[a-zA-Z0-9._:-]+$/u.test(sourceId) ? sourceId : "invalid_source_id";
}

export function rssSpoolPrivateCandidates(payloads, now = new Date()) {
  if (!Array.isArray(payloads)) throw Error("RSS_PRIVATE_D1_PAYLOADS_INVALID");
  const diagnostics = {
    seen: payloads.length,
    accepted: 0,
    invalid: 0,
    regex_only: 0,
    missing_category: 0,
    missing_native_publication: 0,
    invalid_or_stale_publication: 0,
    invalid_publication_timestamp: 0,
    stale_publication_72h: 0,
    future_publication_timestamp: 0,
    updated_or_modified_only: 0,
    duplicate_source_identity: 0,
    invalid_headline: 0,
    invalid_source_url: 0,
    invalid_source_id: 0,
    by_source: {},
  };
  const seenIdentities = new Set();
  const result = [];

  for (const row of payloads) {
    const sourceId = String(row?.source_id ?? "").trim();
    const invalidSourceId = !sourceId || sourceId.length > 110;
    const sourceKey = sanitizeSourceKey(sourceId);
    const sourceDiag = (diagnostics.by_source[sourceKey] ??= initSourceDiag());
    sourceDiag.seen++;

    const topic = rssSourceCategory(row);
    const clock = parseNativeSourceClock(row?.published_at, now);
    const publishedAt = clock.value;
    const title = safeHeadline(row?.headline);
    const articleUrl = originalHttps(row?.source_url);
    const hasUpdatedOnly =
      clock.reason === "missing" &&
      ((typeof row?.updated_at === "string" && row.updated_at.trim().length > 0) ||
        (typeof row?.modified_at === "string" && row.modified_at.trim().length > 0) ||
        (typeof row?.updated === "string" && row.updated.trim().length > 0));

    const recordId = String(row?.source_record_id ?? articleUrl ?? "").trim();
    const identityKey = !invalidSourceId && recordId ? `${sourceId}::${recordId}` : null;
    const isDuplicate = identityKey !== null && seenIdentities.has(identityKey);

    if (!topic || !publishedAt || !title || !articleUrl || invalidSourceId || isDuplicate) {
      diagnostics.invalid++;
      sourceDiag.invalid++;
      if (!topic) {
        diagnostics.missing_category++;
        sourceDiag.missing_category++;
      }
      if (!publishedAt) {
        if (clock.reason === "missing") {
          diagnostics.missing_native_publication++;
          sourceDiag.missing_native_publication++;
          if (hasUpdatedOnly) {
            diagnostics.updated_or_modified_only++;
            sourceDiag.updated_or_modified_only++;
          }
        } else {
          diagnostics.invalid_or_stale_publication++;
          sourceDiag.invalid_or_stale_publication++;
          if (clock.reason === "stale") {
            diagnostics.stale_publication_72h++;
            sourceDiag.stale_publication_72h++;
          } else if (clock.reason === "future") {
            diagnostics.future_publication_timestamp++;
            sourceDiag.future_publication_timestamp++;
          } else {
            diagnostics.invalid_publication_timestamp++;
            sourceDiag.invalid_publication_timestamp++;
          }
        }
      }
      if (!title) {
        diagnostics.invalid_headline++;
        sourceDiag.invalid_headline++;
      }
      if (!articleUrl) {
        diagnostics.invalid_source_url++;
        sourceDiag.invalid_source_url++;
      }
      if (invalidSourceId) {
        diagnostics.invalid_source_id++;
        sourceDiag.invalid_source_id++;
      }
      if (isDuplicate) {
        diagnostics.duplicate_source_identity++;
        sourceDiag.duplicate_source_identity++;
      }
      continue;
    }

    if (identityKey !== null) seenIdentities.add(identityKey);
    if (topic.basis === "title_regex_unscored") diagnostics.regex_only++;
    sourceDiag.accepted++;
    result.push({ category: topic.category, sourceId, title, articleUrl, publishedAt, credit: null });
  }
  diagnostics.accepted = result.length;
  return { candidates: result, diagnostics };
}

/** ReliefWeb is a report *catalogue*, not a rights grant for partner bodies.
 * Use the native original publication clock only, never catalogue ingestion
 * or last-modified time as a source publication surrogate.
 */
export function reliefwebPrivateCandidates(reports, now = new Date()) {
  if (!Array.isArray(reports)) throw Error("RELIEFWEB_PRIVATE_D1_REPORTS_INVALID");
  const result = [];
  const diagnostics = {
    seen: reports.length,
    accepted: 0,
    invalid: 0,
    missing_native_publication: 0,
    invalid_publication_timestamp: 0,
    stale_publication_72h: 0,
    future_publication_timestamp: 0,
  };
  for (const row of reports) {
    const field = row?.fields ?? {};
    const title = safeHeadline(field.title);
    const clock = parseNativeSourceClock(field?.date?.original, now);
    const publishedAt = clock.value;
    const articleUrl =
      originalHttps(field.url_alias, "reliefweb.int") ??
      originalHttps(field.url, "reliefweb.int");
    const id = String(row?.id ?? "").trim();
    if (!title || !publishedAt || !articleUrl || !id) {
      diagnostics.invalid++;
      if (!publishedAt) {
        if (clock.reason === "missing") diagnostics.missing_native_publication++;
        else if (clock.reason === "stale") diagnostics.stale_publication_72h++;
        else if (clock.reason === "future") diagnostics.future_publication_timestamp++;
        else diagnostics.invalid_publication_timestamp++;
      }
      continue;
    }
    result.push({
      category: "geopolitics",
      sourceId: "reliefweb_v2_report_metadata",
      title,
      articleUrl,
      publishedAt,
      credit: null,
    });
  }
  diagnostics.accepted = result.length;
  return { candidates: result, diagnostics };
}

export async function persistUnscoredSourceCandidatesD1(candidates,{
  now=new Date(),token=process.env.GEOMACRO_COMMERCE_LEDGER_TOKEN,
  fetchImpl=fetch,post=postPhase2hCollisionIsolated,
}={}) {
  const plan=buildPhase2hPrivateRawRecords(candidates,{now,derive:()=>[]});
  // Existing canonical collision isolator quarantines conflicting IDs
  // without withholding unrelated original observations from D1.
  const receipt=await (plan.records.length?post:postPhase2hPrivateRawRecords)({
    records:plan.records,controlPlaneRoot:PRIVATE_SOURCE_D1_ROOT,token,fetchImpl,
  });
  if(receipt.readback_verified!==true||
     receipt.per_original_readback_verified!==true||
     receipt.verified_originals+(receipt.rejected_conflicts??0)!==plan.records.length)
    throw Error("PRIVATE_SOURCE_D1_EXACT_READBACK_UNVERIFIED");
  return Object.freeze({
    schema:"geomacro.part2.source-private-d1-receipt.v1",
    proposed:plan.records.length,
    persisted:receipt.stored,unchanged:receipt.duplicate,
    rejected_invalid:plan.discarded_invalid,
    identity_conflicts_quarantined:plan.identity_conflicts_quarantined+
      (receipt.rejected_conflicts??0),
    existing_identity_conflicts_quarantined:receipt.rejected_conflicts??0,
    category_counts:plan.counts,
    d1_exact_readback_verified:true,
    per_original_readback_verified:receipt.per_original_readback_verified===true,
    unscored:true,commercial_rights_verified:false,
    paid_eligible:false,source_body_stored:false,
  });
}
