/** Authenticated-only, 72h D1 ledger for native corridor article metadata.
 * No headlines, article bodies, website news, PREDGE, signing or paid output.
 */
export const CORRIDOR_NATIVE_D1_SCHEMA="geomacro.corridor-native-news-d1-batch.v1";
const AGE=72*3600000,MAX=40,HEX=/^[0-9a-f]{64}$/u;
const PUBLISHERS=Object.freeze({
 boj_releases:["https://www.boj.or.jp/en/rss/whatsnew.xml",["macro"]],
 boe_news:["https://www.bankofengland.co.uk/rss/news",["macro"]],
 federal_reserve:["https://www.federalreserve.gov/feeds/press_all.xml",["macro"]],
 bank_of_canada:["https://www.bankofcanada.ca/content_type/press-releases/feed/",["macro"]],
 coindesk_rss:["https://www.coindesk.com/arc/outboundfeeds/rss/",["geopolitics","macro"]],
 cointelegraph_rss:["https://cointelegraph.com/rss",["geopolitics","macro"]],
 wto_official_news:["https://www.wto.org/library/rss/latest_news_e.xml",["geopolitics","macro"]],
 usgs_official_minerals_news:["https://www.usgs.gov/news/minerals/feed",["rare_earth"]],
 doe_official_critical_materials_news:["https://www.energy.gov/rss/energygov/2193718",["rare_earth"]],
 rbi_official_press_releases:["https://www.rbi.org.in/pressreleases_rss.xml",["macro"]],
 aus_rba_official_speeches:["https://www.rba.gov.au/rss/rss-cb-speeches.xml",["macro"]],
 bel_nbb_official_news:["https://www.nbb.be/en/news_rss.xml",["macro"]],
 ecb_official_press_releases:["https://www.ecb.europa.eu/rss/press.html",["macro"]],
 sarb_official_publications:["https://www.resbank.co.za/bin/sarb/solr/publications/rss",["macro"]],
 esp_bde_official_news:["https://www.bde.es/wbe/en/inicio/rss/rss-noticias/",["macro"]],
 esp_bde_official_studies_publications:["https://www.bde.es/wbe/en/inicio/rss/rss-estudios-publicaciones/",["macro"]],
 swe_riksbank_official_press_releases:["https://www.riksbank.se/en-gb/rss/press-releases/",["macro"]],
 nor_norges_bank_official_press_releases:["https://www.norges-bank.no/en/rss-feeds/Press-releases---Norges-Bank/",["macro"]],
 bis_central_bank_speeches:["https://www.bis.org/doclist/cbspeeches.rss",["macro"]],
 bis_official_press_releases:["https://www.bis.org/doclist/all_pressrels.rss",["macro"]],
 us_cbp_official_trade_tariffs:["https://www.cbp.gov/rss/trade",["geopolitics","macro"]],
 ita_bancaditalia_official_news:["https://www.bancaditalia.it/util/index.rss.html",["macro"]],
 eu_commission_official_press_releases:["https://ec.europa.eu/commission/presscorner/api/rss",["geopolitics","macro"]],
 decrypt_crypto_macro_news:["https://decrypt.co/feed",["macro"]]
});
const ROUTES=new Set(["strait_of_hormuz","bab_el_mandeb","suez_canal","panama_canal",
 "strait_of_malacca","singapore_strait","south_china_sea","taiwan_strait","red_sea",
 "gulf_of_aden_somali_basin","gulf_of_guinea","black_sea_grain_kerch"]);
const KEYS=["id","source_id","original_publisher_url","article_url","published_at",
 "source_title_sha256","categories","source_region_refs","candidate_corridor_ids",
 "attribution","source_time_is_not_event_time","corridor_impact_verified",
 "original_article_verified","independent_corroboration_verified",
 "article_content_acquired","commercial_rights_verified","customer_delivery_enabled"];
const reply=(data,status=200)=>Response.json(data,{status,headers:{
 "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const date=x=>typeof x==="string"&&
 /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u.test(x)&&
 Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
function invalid(){throw Error("CORRIDOR_PRIVATE_ITEM_INVALID")}
function pinned(url,expected,article=false){
 let u,b;try{u=new URL(url);b=new URL(expected)}catch{return false}
 const host=x=>x.hostname.toLowerCase().replace(/^www\./u,"");
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||
    host(u)!==host(b)||u.href.length>1024)return false;
 if(!article)return !u.search&&u.href===expected;
 if(!u.search)return true;
 // Never accept arbitrary query parameters. Preserve exactly one numeric
 // RBI press-release ID for the one reviewed official RSS publisher.
 return b.hostname==="www.rbi.org.in"&&
   /^\/scripts\/BS_PressReleaseDisplay\.aspx$/iu.test(u.pathname)&&
   /^\?prid=[0-9]{1,9}$/u.test(u.search);
}
function item(x,now){
 if(!x||typeof x!=="object"||Array.isArray(x)||
    Object.keys(x).length!==KEYS.length||KEYS.some(k=>!Object.hasOwn(x,k)))invalid();
 const p=PUBLISHERS[x.source_id];
 // The only alternate source in this contract is the Federal Reserve's
 // first-party monetary RSS. Neither a mirror nor a forged fallback endpoint
 // can be substituted. The exact feed actually observed must be supplied.
 const fedMonetaryFallback=x.source_id==="federal_reserve"&&
   x.original_publisher_url==="https://www.federalreserve.gov/feeds/press_monetary.xml";
 if(!p||!HEX.test(x.id)||!HEX.test(x.source_title_sha256)||
    !(x.original_publisher_url===p[0]||fedMonetaryFallback)||
    !pinned(x.original_publisher_url,x.original_publisher_url)||
    !pinned(x.article_url,p[0],true)||!date(x.published_at)||
    Date.parse(x.published_at)>now||now-Date.parse(x.published_at)>AGE||
    !Array.isArray(x.categories)||x.categories.length!==p[1].length||
    x.categories.some(c=>!p[1].includes(c))||
    !Array.isArray(x.source_region_refs)||x.source_region_refs.length<1||
    x.source_region_refs.length>4||
    x.source_region_refs.some(c=>typeof c!=="string"||!/^[a-z-]{2,30}$/u.test(c))||
    !Array.isArray(x.candidate_corridor_ids)||x.candidate_corridor_ids.length>12||
    x.candidate_corridor_ids.some(c=>!ROUTES.has(c))||
    new Set(x.candidate_corridor_ids).size!==x.candidate_corridor_ids.length||
    x.attribution!=="FIRST_PARTY_NATIVE_FEED_METADATA"||
    x.source_time_is_not_event_time!==true||
    [x.corridor_impact_verified,x.original_article_verified,
     x.independent_corroboration_verified,x.article_content_acquired,
     x.commercial_rights_verified,x.customer_delivery_enabled].some(v=>v!==false))
   invalid();
 return [x.id,x.source_id,x.published_at,x.article_url,x.source_title_sha256,
  JSON.stringify(x.source_region_refs),JSON.stringify(x.candidate_corridor_ids),
  JSON.stringify(x.categories)];
}
export function validateCorridorNativeNewsBatch(batch,now=Date.now()){
 if(!Number.isFinite(now)||!batch||typeof batch!=="object"||
   Object.keys(batch).sort().join("|")!==[
    "schema","channel","checked_at","items","website_intelligence_enabled",
    "commercial_rights_verified"].sort().join("|")||
   batch.schema!==CORRIDOR_NATIVE_D1_SCHEMA||batch.channel!=="CORRIDOR_ONLY"||
   batch.website_intelligence_enabled!==false||batch.commercial_rights_verified!==false||
   !date(batch.checked_at)||Math.abs(now-Date.parse(batch.checked_at))>15*60000||
   !Array.isArray(batch.items)||batch.items.length>MAX)invalid();
 const normalized=batch.items.map(x=>item(x,now));
 if(new Set(normalized.map(x=>x[0])).size!==normalized.length||
    new Set(normalized.map(x=>x[3])).size!==normalized.length)invalid();
 return normalized;
}
// Immutable article identity is source+article URL+source-native publication time.
// Headline hashes and corridor hints can legitimately change on later RSS polls.
// Only update mutable hashes/hints when the immutable identity matches exactly.
const SQL_INSERT="INSERT INTO corridor_native_news_candidates "+
 "(candidate_id,source_id,native_published_at,article_url,source_title_sha256,"+
 "source_region_refs_json,candidate_corridor_ids_json,categories_json,first_ingested_at) "+
 "VALUES (?,?,?,?,?,?,?,?,?) "+
 "ON CONFLICT(candidate_id) DO UPDATE SET "+
 "source_title_sha256=excluded.source_title_sha256,"+
 "source_region_refs_json=excluded.source_region_refs_json,"+
 "candidate_corridor_ids_json=excluded.candidate_corridor_ids_json,"+
 "categories_json=excluded.categories_json "+
 "WHERE corridor_native_news_candidates.source_id=excluded.source_id "+
 "AND corridor_native_news_candidates.native_published_at=excluded.native_published_at "+
 "AND corridor_native_news_candidates.article_url=excluded.article_url "+
 "AND (corridor_native_news_candidates.source_title_sha256 IS NOT excluded.source_title_sha256 "+
 "OR corridor_native_news_candidates.source_region_refs_json IS NOT excluded.source_region_refs_json "+
 "OR corridor_native_news_candidates.candidate_corridor_ids_json IS NOT excluded.candidate_corridor_ids_json "+
 "OR corridor_native_news_candidates.categories_json IS NOT excluded.categories_json) "+
 "ON CONFLICT(article_url) DO NOTHING";
export async function putPrivateCorridorNativeNews(env,batch,now=Date.now()){
 let records;try{records=validateCorridorNativeNewsBatch(batch,now)}
 catch{return reply({ok:false,error:"CORRIDOR_PRIVATE_ITEM_INVALID",chargeable:false},422)}
 // Recompute the immutable article identity before trusting a submitted ID.
 // The source-title hash is evidence-free metadata, not authority to publish.
 for(const row of records){
   const canonical=row[1]+"\x1f"+row[3]+"\x1f"+row[2];
   const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical));
   const exact=[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,"0")).join("");
   if(exact!==row[0])return reply({ok:false,error:"CORRIDOR_NATIVE_ID_MISMATCH",chargeable:false},422);
 }
 if(!env?.DB?.prepare||!env?.DB?.batch)
   return reply({ok:false,error:"CORRIDOR_PRIVATE_D1_UNAVAILABLE",chargeable:false},503);
 const checked=new Date(now).toISOString(),cutoff=new Date(now-AGE).toISOString();
 try{
  // Expire first: a native date revision must not collide with an old
  // record which is no longer inside the hard 72-hour retention window.
  await env.DB.prepare("DELETE FROM corridor_native_news_candidates "+
    "WHERE native_published_at < ?").bind(cutoff).run();
  if(records.length)
   await env.DB.batch(records.map(x=>env.DB.prepare(SQL_INSERT).bind(...x,checked)));
  let found=0,duplicates=0;
  if(records.length){
   const placeholders=records.map(()=>"?").join(",");
   // Durable article identity is the original HTTPS permalink, not the RSS
   // feed ID or an edited pubDate. A second feed/date does not corroborate
   // the event and must not create another stored candidate.
   const rows=await env.DB.prepare("SELECT candidate_id,source_id,native_published_at,article_url,source_title_sha256,"+
    "source_region_refs_json,candidate_corridor_ids_json,categories_json "+
    "FROM corridor_native_news_candidates WHERE article_url IN ("+
    placeholders+") AND native_published_at >= ?")
     .bind(...records.map(x=>x[3]),cutoff).all();
   const existing=new Map((rows?.results??[]).map(x=>[x.article_url,x]));
   for(const x of records){
     const r=existing.get(x[3]);
     if(!r)continue;
     if(r.candidate_id!==x[0]){
       // The original article is already recorded. Keep its first observed
       // native timestamp and source rather than inventing a new occurrence.
       // Each existing row was admitted through the signed-origin validator.
       duplicates++;
       found++;
       continue;
     }
     if(r.source_id===x[1]&&r.native_published_at===x[2]&&
        r.article_url===x[3]&&r.source_title_sha256===x[4]&&
        r.source_region_refs_json===x[5]&&
        r.candidate_corridor_ids_json===x[6]&&r.categories_json===x[7])
       found++;
   }
  }
  if(found!==records.length)
    return reply({ok:false,error:"CORRIDOR_NATIVE_D1_READBACK_MISMATCH",
      expected:records.length,verified:found,chargeable:false},503);
  return reply({ok:true,schema:"geomacro.corridor-native-news-d1-receipt.v1",
   checked_at:checked,channel:"CORRIDOR_ONLY",submitted:records.length,verified:found,
   deduplicated_existing_original_urls:duplicates,
   d1_readback_verified:true,retention_hours:72,website_intelligence_writes:0,
   publisher_title_stored:false,raw_upstream_stored:false,
   paid_publication_authorized:false,signed_gro_generated:false,chargeable:false});
 }catch{return reply({ok:false,error:"CORRIDOR_PRIVATE_D1_WRITE_UNAVAILABLE",chargeable:false},503)}
}
export async function readPrivateCorridorNativeNews(env,params=new URLSearchParams(),now=Date.now()){
 if(!env?.DB?.prepare)return reply({ok:false,error:"CORRIDOR_PRIVATE_D1_UNAVAILABLE",chargeable:false},503);
 const count=params.get("limit")??"25";
 if(!/^(?:[1-9]|[1-4]\d|50)$/u.test(count))
   return reply({ok:false,error:"CORRIDOR_PRIVATE_READ_LIMIT_INVALID",chargeable:false},400);
 try{
  const rows=await env.DB.prepare(
   "SELECT candidate_id,source_id,native_published_at,article_url,candidate_corridor_ids_json "+
   "FROM corridor_native_news_candidates WHERE native_published_at >= ? "+
   "ORDER BY native_published_at DESC LIMIT ?"
  ).bind(new Date(now-AGE).toISOString(),Number(count)).all();
  return reply({ok:true,schema:"geomacro.corridor-native-news-private-read.v1",
   channel:"CORRIDOR_ONLY",checked_at:new Date(now).toISOString(),
   count:(rows?.results??[]).length,candidates:(rows?.results??[]).map(r=>({
    id:r.candidate_id,source_id:r.source_id,published_at:r.native_published_at,
    article_url:r.article_url,candidate_corridor_ids:JSON.parse(r.candidate_corridor_ids_json)
   })),raw_publisher_content:false,verified_events:false,commercial_eligible:false,
   website_intelligence_enabled:false,chargeable:false});
 }catch{return reply({ok:false,error:"CORRIDOR_PRIVATE_D1_READ_UNAVAILABLE",chargeable:false},503)}
}
export async function purgeExpiredCorridorNativeNews(env,now=Date.now()){
 if(!env?.DB?.prepare)return {ok:false};
 try{
  await env.DB.prepare("DELETE FROM corridor_native_news_candidates "+
   "WHERE native_published_at < ?").bind(new Date(now-AGE).toISOString()).run();
  return {ok:true};
 }catch{return {ok:false}}
}
