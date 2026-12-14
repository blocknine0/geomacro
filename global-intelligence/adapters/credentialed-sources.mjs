import {getJson, observation} from "./http.mjs";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required credential: ${name}`);
  return value;
}

// Only WTO's exact registered data operation may canonicalize one trailing
// slash on its own HTTPS origin. Credentials/scope cannot move to another
// host, port, path or query. Every denial and second redirect stays closed.
export async function fetchWtoCanonical(url,init,fetchImpl=fetch,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  const from=new URL(url);
  const names=[...from.searchParams.keys()];
  if(from.protocol!=='https:'||from.hostname!=='api.wto.org'||from.port||from.username||from.password||from.hash||
     from.pathname!=='/timeseries/v1/data'||names.length!==4||new Set(names).size!==4||
     !['i','r','ps','subscription-key'].every(k=>names.includes(k))||
     from.searchParams.get('i')!=='ITS_MTV_AX'||from.searchParams.get('r')!=='000'||from.searchParams.get('ps')!=='2024')
    throw Error('WTO_CANONICAL_SCOPE_INVALID');
  const attemptFetch=async(targetUrl,opts)=>{
    try{return await fetchImpl(targetUrl,opts);}
    catch(err){
      if(fetchImpl!==fetch)throw err;
      await wait(1100);
      const https=await import('node:https');
      return await new Promise((resolve,reject)=>{
        const req=https.request(targetUrl,{method:opts?.method||'GET',headers:opts?.headers||{},family:4},res=>{
          const chunks=[];
          res.on('data',c=>chunks.push(c));
          res.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode||502,headers:res.headers})));
        });
        req.on('error',reject);
        if(opts?.signal){
          if(opts.signal.aborted){req.destroy(opts.signal.reason||new Error('Aborted'));return;}
          opts.signal.addEventListener('abort',()=>req.destroy(opts.signal.reason||new Error('Aborted')),{once:true});
        }
        req.end();
      });
    }
  };
  const first=await attemptFetch(from.href,{...init,redirect:'manual'});
  if(![301,302,307,308].includes(first.status))return first;
  const location=first.headers.get('location');
  let target;try{target=new URL(location??'',from);}catch{}
  const expected=new URL(from);expected.pathname+='/';
  if(!location||!target||target.origin!==from.origin||target.username||target.password||target.port||target.hash||
     target.pathname!==expected.pathname||(target.search!==''&&target.search!==from.search)){
    await first.body?.cancel();throw Error('WTO_CANONICAL_REDIRECT_REFUSED');
  }
  await first.body?.cancel();
  // WTO's documented limit is one call/second; share the original deadline.
  await wait(1100);
  return attemptFetch(expected.href,{...init,redirect:'error'});
}

export async function probeCredentialedSource(sourceId) {
  const configs = {
    bls: {
      category: "MACRO", countryIso3: "USA", env: "BLS_API_KEY",
      build: key => `https://api.bls.gov/publicAPI/v2/timeseries/data/LNS14000000?startyear=2025&endyear=2026&registrationkey=${encodeURIComponent(key)}`,
      validate: x => Array.isArray(x?.Results?.series) && x.Results.series.some(s => Array.isArray(s?.data) && s.data.length > 0)
    },
    bea: {
      category: "MACRO", countryIso3: "USA", env: "BEA_API_KEY",
      build: key => `https://apps.bea.gov/api/data?UserID=${encodeURIComponent(key)}&method=GetDataSetList&ResultFormat=JSON`,
      validate: x => Array.isArray(x?.BEAAPI?.Results?.Dataset)
    },
    alpha_vantage: {
      category: "MACRO", countryIso3: "USA", env: "ALPHA_VANTAGE_API_KEY",
      build: key => `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=IBM&outputsize=compact&apikey=${encodeURIComponent(key)}`,
      validate: x => Boolean(x?.["Time Series (Daily)"] && Object.keys(x["Time Series (Daily)"]).length > 0)
    },
    eia_api_v2: {
      // EIA electricity retail-price measurement is MACRO energy-cost
      // context. It is NOT a direct critical-mineral reserve or supply event.
      category: "MACRO", countryIso3: "USA", env: "EIA_API_KEY",
      build: key => `https://api.eia.gov/v2/electricity/retail-sales/data/?api_key=${encodeURIComponent(key)}&frequency=monthly&data[]=price&facets[stateid][]=CO&sort[0][column]=period&sort[0][direction]=desc&length=1`,
      validate: x => Array.isArray(x?.response?.data) && x.response.data.length===1 &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(x.response.data[0]?.period??"") &&
        x.response.data[0]?.stateid==="CO" &&
        Number.isFinite(Number(x.response.data[0]?.price)) &&
        x.response.data[0]?.price!==null &&
        x.response.data[0]?.price!==undefined &&
        String(x.response.data[0]?.price).trim()!==""
    },
    noaa_ncei: {
      category: "GEOPOLITICS", countryIso3: "USA", env: "NOAA_NCEI_TOKEN",
      build: () => "https://www.ncei.noaa.gov/cdo-web/api/v2/datasets?limit=1",
      headers: key => ({token:key}),
      validate: x => Array.isArray(x?.results) && x.results.length > 0
    },
    wto_timeseries: {
      category: "MACRO", countryIso3: null, env: "WTO_API_KEY",
      build: key => `https://api.wto.org/timeseries/v1/data?i=ITS_MTV_AX&r=000&ps=2024&subscription-key=${encodeURIComponent(key)}`,
      validate: x => Array.isArray(x?.Dataset) || Array.isArray(x?.data) || Array.isArray(x?.dataset)
    },
    ucdp_ged: {
      category: "GEOPOLITICS", countryIso3: null, env: "UCDP_API_TOKEN",
      // Officially documented stable release. Dataset edition and event days
      // remain historical context, never original current news clocks.
      // Pin the documented single event too: pagesize alone still requests
      // a count over the entire historical release. No country-wide fanout.
      build: () => "https://ucdpapi.pcr.uu.se/api/gedevents/26.1?pagesize=1&page=1&Id=4",
      headers: key => ({"x-ucdp-access-token":key}),
      validate: x => Array.isArray(x?.Result) && x.Result.length<=1 &&
        Number.isSafeInteger(x.TotalCount) && x.TotalCount>=x.Result.length &&
        x.Result.every(r=>Number.isSafeInteger(r?.id)&&r.id>0)
    },
    opensanctions: {
      category: "GEOPOLITICS", countryIso3: null, env: "OPENSANCTIONS_API_KEY",
      build: () => "https://api.opensanctions.org/search/default?q=United%20States",
      headers: key => ({Authorization:`ApiKey ${key}`}),
      validate: x => Array.isArray(x?.results) || Array.isArray(x?.responses)
    }
  };

  const config = configs[sourceId];
  if (!config) throw new Error(`Unsupported credentialed source: ${sourceId}`);
  const key = required(config.env);
  const url = config.build(key);
  // Production BEA metadata probe #38125780711 hit the generic 15-second
  // HTTP deadline, even with the official JSON method. The low-frequency
  // six-hour status probe permits ONE 30s BEA/UCDP request without retries,
  // quotas/paid data change, or extra query fanout.
  const timeoutMs=["bea","ucdp_ged","eia_api_v2","wto_timeseries"].includes(sourceId)?30000:15000;
  const raw = await getJson(url, {headers: config.headers?.(key) || {},timeoutMs,maxBytes:256*1024,redirect:"error",fetchImpl:sourceId==="wto_timeseries"?fetchWtoCanonical:fetch});
  if (!config.validate(raw)) throw new Error(`Unexpected response shape for ${sourceId}`);

  return {
    source_id: sourceId,
    category: config.category,
    country_iso3: config.countryIso3,
    title: `${sourceId} runtime observation`,
    summary: "Credentialed source returned a valid bounded machine-readable response.",
    observed_at: new Date().toISOString(),
    confidence: 0.85,
    raw
  };
}

export async function fetchCredentialedObservation(sourceId) {
  const row=await probeCredentialedSource(sourceId);
  // probeCredentialedSource uses snake_case while the canonical observation
  // constructor accepts camelCase. Explicit mapping prevents silently lost
  // source ID, native country and observed_at in downstream evidence.
  // Provider fetch time remains observed_at, NEVER original published_at.
  return observation({
    sourceId:row.source_id,category:row.category,
    countryIso3:row.country_iso3,
    observedAt:row.observed_at,publishedAt:null,
    title:row.title,summary:row.summary,
    confidence:row.confidence,raw:row.raw,
  });
}
