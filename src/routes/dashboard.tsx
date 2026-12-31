import {createFileRoute,Link} from "@tanstack/react-router";
import {useCallback,useEffect,useRef,useState} from "react";
import {KeyRound,ShieldCheck,Copy,LogOut,RefreshCw} from "lucide-react";
import {customerDashboardAccess,revokeCustomerSession} from "../lib/customer-dashboard-session";
export const Route=createFileRoute("/dashboard")({
 head:()=>({meta:[{title:"Customer dashboard | Geomacro"},
  {name:"robots",content:"noindex,nofollow"}]}),
 component:CustomerDashboard,
});
const QUICKSTART_CURL = 'curl -sS -X POST https://geomacro.live/api/v1/payments/usdc-risk-gate -H "Content-Type: application/json" -d \'{"country_iso3":"USA","category":"GEOPOLITICS","tier":"FOCUSED"}\'';
type KeyMeta={key_id:string;enabled:boolean;scopes:string[];created_at:string;expires_at:string|null;revoked_at:string|null;last_used_at:string|null};
type WalletMeta={wallet_address:string;created_at:string};
type PaymentMeta={receipt_id:string;provider:string;environment:string;sku:string;amount_minor_units:number;currency:string;settled_at:string;network?:string|null;tx_hash?:string|null;wallet_address?:string|null};
type UsageMeta={request_id:string;key_id:string;item:string;amount_cents?:number;credits?:number;occurred_at:string;kind:string};
type Account={ok:boolean;code?:string;user?:{email:string};principal_ready?:boolean;
 credits?:{tier:string;allocated:number;used:number;remaining:number;period_ends_at:string;status:string}|null;
 wallets?:WalletMeta[];payments?:PaymentMeta[];usage?:UsageMeta[];
 keys?:KeyMeta[]};
function CustomerDashboard(){
 const [account,setAccount]=useState<Account|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [secret,setSecret]=useState("");
 const [signedOut,setSignedOut]=useState(false);
 const loadGeneration=useRef(0);
 const load=useCallback(async()=>{
  const generation=++loadGeneration.current;
  setLoading(true);setError("");
  try{
   const response=await fetch("/api/v1/customer/account",{credentials:"same-origin",cache:"no-store"});
   const result=await response.json() as Account;
   if(!response.ok||!result.ok)throw Error(result.code??"Account unavailable");
   if(loadGeneration.current===generation){setAccount(result);setSignedOut(false);}
  }catch(e){
   if(loadGeneration.current===generation){
    setError(e instanceof Error?e.message:"Unable to load account");
    setAccount(null);
   }
  }finally{if(loadGeneration.current===generation)setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 async function createKey(){
  setBusy(true);setError("");setSecret("");
  try{
   const response=await fetch("/api/v1/customer/keys",{method:"POST",credentials:"same-origin"});
   const result=await response.json() as {ok?:boolean;api_key?:string;code?:string};
   if(!response.ok||!result.ok||!result.api_key)throw Error(result.code??"Key unavailable");
   setSecret(result.api_key);await load();
  }catch(e){setError(e instanceof Error?e.message:"Key issuance unavailable");}
  finally{setBusy(false);}
 }
 async function revokeKey(keyId:string){
  if(!window.confirm("Revoke this API key? Existing integrations using it will stop working."))return;
  setBusy(true);setError("");setSecret("");
  try{
   const response=await fetch("/api/v1/customer/keys",{
    method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({key_id:keyId}),
   });
   const result=await response.json() as {ok?:boolean;code?:string};
   if(!response.ok||!result.ok)throw Error(result.code??"Revoke unavailable");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"Revocation unavailable");}
  finally{setBusy(false);}
 }
 async function logout(){
  if(busy||!account?.ok||signedOut)return;
  setBusy(true);setError("");
  try{
   await revokeCustomerSession();
   // Invalidate all in-flight account reads before clearing private UI state.
   loadGeneration.current++;
   setLoading(false);setSignedOut(true);setAccount(null);setSecret("");
  }catch(e){
   // Never claim logout happened if the server did not confirm revocation.
   setError("Sign out not confirmed: "+(e instanceof Error?e.message:"CUSTOMER_LOGOUT_NOT_CONFIRMED"));
  }finally{setBusy(false);}
 }
 const access=customerDashboardAccess(account?.ok===true,loading,signedOut);
 const funded=access==="authenticated"&&account?.credits?.status==="active"&&(account.credits?.remaining??0)>0;
 return <main className="gm-container py-10 sm:py-14">
  <div className="mb-9 flex flex-wrap items-center justify-between gap-4">
   <div><p className="gm-eyebrow">Private customer portal</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Your Geomacro dashboard</h1>
    <p className="mt-2 text-sm text-muted-foreground">Real balances and active API credentials only. No demo credits.</p></div>
   <div className="flex items-center gap-2">
    {access==="authenticated"?<>
     <button type="button" onClick={()=>void load()} disabled={loading||busy}
      className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm"><RefreshCw className="h-4 w-4"/>Refresh</button>
     <button type="button" onClick={()=>void logout()} disabled={busy}
      className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm"><LogOut className="h-4 w-4"/>Sign out</button>
    </>:access==="anonymous"?<Link to="/auth"
     className="rounded-lg border border-border px-4 py-2 text-sm font-medium">Sign in</Link>:null}
   </div>
  </div>
  {loading&&<p role="status" className="text-muted-foreground">Checking your verified account and credit ledger…</p>}
  {error&&<div role="alert" className="rounded-xl border border-border p-5 text-sm text-destructive">{error}
   {(error.includes("SESSION")||signedOut)&&<p className="mt-3"><Link to="/auth" className="underline">Sign in to continue</Link></p>}</div>}
  {signedOut&&<p role="status"><Link to="/auth" className="text-primary underline">You are signed out. Sign in again</Link></p>}
  {access==="authenticated"&&account&&<div className="space-y-8">
   <p className="text-sm text-muted-foreground">Signed in as <strong className="text-foreground">{account.user?.email}</strong></p>
   <section className="rounded-xl border border-border p-6">
    <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary"/><h2 className="text-xl font-semibold">Verified credit balance</h2></div>
    {account.credits?<div className="mt-5">
     <p className="text-3xl font-semibold tabular-nums">{account.credits.remaining.toLocaleString()} <span className="text-base font-normal text-muted-foreground">credits remaining</span></p>
     <p className="mt-3 text-sm text-muted-foreground">Plan: {account.credits.tier} · Allocated: {account.credits.allocated.toLocaleString()} · Used: {account.credits.used.toLocaleString()}</p>
     <p className="mt-1 text-sm text-muted-foreground">Status: {account.credits.status} · Period ends: {new Date(account.credits.period_ends_at).toLocaleDateString()}</p>
    </div>:<p className="mt-4 text-sm text-muted-foreground">No payment-funded credit allocation is linked to this account. Signing in never creates paid credits.</p>}
    <div className="mt-5 flex flex-wrap items-center gap-3">
     <Link to="/pricing" className={funded?"inline-flex items-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted":"inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"}>
      {funded?"Top up credit pack":"Get $15 One-Time Pack (1,800 credits)"}
     </Link>
     <Link to="/risk-gate" className="text-sm font-medium text-primary underline underline-offset-4">Try 3 free live checks/day</Link>
    </div>
   </section>
   <section className="rounded-xl border border-border p-6">
    <div className="flex flex-wrap justify-between gap-4">
     <div><div className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary"/><h2 className="text-xl font-semibold">Personal API keys</h2></div>
      <p className="mt-2 max-w-xl text-sm text-muted-foreground">Create up to three active keys after payment settlement. Keys expire at the funded period boundary and can be revoked at any time.</p></div>
     <button type="button" disabled={!funded||busy} onClick={()=>void createKey()}
      className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">Generate API key</button>
    </div>
    {!funded&&<p className="mt-4 text-sm text-muted-foreground">API key generation is unavailable until an active verified entitlement and positive credit balance exist.</p>}
    {secret&&<div className="mt-6 rounded-lg border border-primary/30 p-4">
     <p className="text-sm font-semibold">Copy this key now. It will not be shown again.</p>
     <code className="mt-3 block break-all rounded bg-muted p-3 text-xs">{secret}</code>
     <button type="button" onClick={()=>void navigator.clipboard.writeText(secret)} className="mt-3 flex items-center gap-2 text-sm text-primary"><Copy className="h-4 w-4"/>Copy key</button>
    </div>}
    <div className="mt-6 divide-y divide-border">
     {account.keys?.length?account.keys.map(key=><div key={key.key_id} className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0"><code className="text-sm">{key.key_id}</code>
       <p className="mt-1 text-xs text-muted-foreground">Created {new Date(key.created_at).toLocaleDateString()} · {key.enabled&&!key.revoked_at?"Active":"Revoked"}{key.last_used_at?` · Last used ${new Date(key.last_used_at).toLocaleString()}`:""}</p></div>
      {key.enabled&&!key.revoked_at&&<button type="button" disabled={busy} onClick={()=>void revokeKey(key.key_id)} className="rounded-lg border border-border px-4 py-2 text-sm text-destructive">Revoke</button>}
     </div>):<p className="py-4 text-sm text-muted-foreground">No API keys issued yet.</p>}
     </div>
    </section>
    <section className="rounded-xl border border-border p-6">
     <h2 className="text-xl font-semibold">1-minute quickstart (MCP &amp; API)</h2>
     <p className="mt-1 text-sm text-muted-foreground">Copy and run directly in Claude, Cursor, Windsurf, or your terminal. Unused pack credits never expire.</p>
     <div className="mt-4 space-y-3">
      <div className="rounded-lg bg-muted p-3">
       <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">MCP Server (stdio)</span>
        <button type="button" onClick={()=>void navigator.clipboard.writeText("npx -y geomacro-risk-gate-mcp")} className="flex items-center gap-1 text-xs font-medium text-primary"><Copy className="h-3.5 w-3.5"/>Copy</button>
       </div>
       <code className="mt-1 block break-all text-xs">npx -y geomacro-risk-gate-mcp</code>
      </div>
      <div className="rounded-lg bg-muted p-3">
       <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Remote MCP Endpoint (HTTP)</span>
        <button type="button" onClick={()=>void navigator.clipboard.writeText("https://geomacro.live/api/mcp")} className="flex items-center gap-1 text-xs font-medium text-primary"><Copy className="h-3.5 w-3.5"/>Copy</button>
       </div>
       <code className="mt-1 block break-all text-xs">https://geomacro.live/api/mcp</code>
      </div>
      <div className="rounded-lg bg-muted p-3">
       <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Risk Gate API (cURL)</span>
        <button type="button" onClick={()=>void navigator.clipboard.writeText(QUICKSTART_CURL)} className="flex items-center gap-1 text-xs font-medium text-primary"><Copy className="h-3.5 w-3.5"/>Copy</button>
       </div>
       <code className="mt-1 block break-all text-xs">{QUICKSTART_CURL}</code>
      </div>
       <code className="mt-1 block break-all text-xs">curl -sS -X POST https://geomacro.live/api/v1/payments/usdc-risk-gate -H &apos;Content-Type: application/json&apos; -d &apos;&#123;&quot;country_iso3&quot;:&quot;USA&quot;,&quot;category&quot;:&quot;GEOPOLITICS&quot;,&quot;tier&quot;:&quot;FOCUSED&quot;&#125;&apos;</code>
      </div>
     </div>
    </section>
    <section className="rounded-xl border border-border p-6">
     <h2 className="text-xl font-semibold">Linked self-custody wallets</h2>
     <p className="mt-1 text-sm text-muted-foreground">Verified EVM addresses bound to your email account.</p>
     <div className="mt-4 divide-y divide-border">
      {account.wallets?.length?account.wallets.map(w=><div key={w.wallet_address} className="flex flex-wrap items-center justify-between gap-2 py-3">
       <code className="break-all text-xs sm:text-sm">{w.wallet_address}</code>
       <span className="text-xs text-muted-foreground">Linked {new Date(w.created_at).toLocaleDateString()}</span>
      </div>):<p className="py-3 text-sm text-muted-foreground">No wallet bound yet. <Link to="/pricing" className="text-primary underline underline-offset-4">Bind a wallet on Pricing</Link></p>}
     </div>
    </section>
    <section className="rounded-xl border border-border p-6">
     <h2 className="text-xl font-semibold">Verified payments &amp; USDC receipts</h2>
     <p className="mt-1 text-sm text-muted-foreground">On-chain transfers and settled pack receipts credited to your ledger.</p>
     <div className="mt-4 divide-y divide-border">
      {account.payments?.length?account.payments.map(p=><div key={p.receipt_id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
       <div className="min-w-0">
        <p className="font-medium">{p.sku} · {(p.amount_minor_units/100).toFixed(2)} {p.currency}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{p.network??p.provider} · {new Date(p.settled_at).toLocaleString()}</p>
        {p.tx_hash&&<code className="mt-1 block break-all text-xs text-muted-foreground">{p.tx_hash}</code>}
       </div>
       <span className="rounded-full border border-border px-2.5 py-0.5 text-xs font-medium">Verified</span>
      </div>):<p className="py-3 text-sm text-muted-foreground">No verified payments recorded yet.</p>}
     </div>
    </section>
    <section className="rounded-xl border border-border p-6">
     <h2 className="text-xl font-semibold">API &amp; Risk Gate usage history</h2>
     <p className="mt-1 text-sm text-muted-foreground">Transparent per-call charges and credit deductions across your API keys.</p>
     <div className="mt-4 divide-y divide-border">
      {account.usage?.length?account.usage.map(u=><div key={u.request_id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
       <div className="min-w-0">
        <p className="font-medium">{u.item} <span className="text-xs font-normal text-muted-foreground">({u.kind==="risk_gate"?"Risk Gate":"API"})</span></p>
        <p className="mt-0.5 text-xs text-muted-foreground">{new Date(u.occurred_at).toLocaleString()} · Key {u.key_id}</p>
       </div>
       <span className="font-mono text-xs font-medium">{typeof u.amount_cents==="number"?`${(u.amount_cents/100).toFixed(2)}`:`-${u.credits??0} cr`}</span>
      </div>):<p className="py-3 text-sm text-muted-foreground">No API or Risk Gate usage recorded yet.</p>}
     </div>
    </section>
  </div>}
 </main>;
}
