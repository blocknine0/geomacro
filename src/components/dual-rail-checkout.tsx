import { WalletPayPerCall } from "@/components/wallet-pay-per-call";
import { useEffect, useState } from "react";
import { GEOMACRO_USDC_NATIVE_RAILS } from "@/lib/usdc-native-rail-identities";
import { encodeUsdcPackTransferCalldata, USDC_PACK_RECIPIENT } from "@/lib/usdc-pack-checkout";
import { Bot, CreditCard, ShieldCheck, Wallet } from "lucide-react";
import { GEOMACRO_AGENT_MICROPAYMENT } from "@/lib/low-barrier-pricing";

export type CheckoutSelection = {
  id: string;
  name: string;
  amountUsd: number;
  credits: number;
  kind: "monthly_plan" | "one_time_pack";
};

type Eip1193Provider = { request(args:{method:string;params?:unknown[]|object}):Promise<unknown> };
type WalletProvider = { name:string; rdns:string; provider:Eip1193Provider };

const QUICK_PACKS: CheckoutSelection[] = [
  { id: "risk-gate-small", name: "Small Risk Gate Pack", amountUsd: 15, credits: 1_800, kind: "monthly_plan" },
  { id: "risk-gate-standard", name: "Standard Risk Gate Pack", amountUsd: 30, credits: 4_000, kind: "monthly_plan" },
  { id: "risk-gate-best", name: "Best Risk Gate Pack", amountUsd: 60, credits: 9_000, kind: "monthly_plan" },
];
const RAILS={
  base:{...GEOMACRO_USDC_NATIVE_RAILS.base,chainName:"Base Mainnet",rpc:"https://mainnet.base.org",nativeCurrency:{name:"Ether",symbol:"ETH",decimals:18}},
  polygon:{...GEOMACRO_USDC_NATIVE_RAILS.polygon,chainName:"Polygon PoS Mainnet",rpc:"https://polygon-bor-rpc.publicnode.com",nativeCurrency:{name:"POL",symbol:"POL",decimals:18}},
  arc:{...GEOMACRO_USDC_NATIVE_RAILS.arc,chainName:"Arc Mainnet",rpc:"https://rpc.mainnet.arc.io",nativeCurrency:{name:"USDC",symbol:"USDC",decimals:6}},
} as const;
type Network=keyof typeof RAILS;
type ApiResult={ok?:boolean;code?:string;error?:string;checkout_enabled?:boolean;user?:{email:string};api_key?:string;credits_funded?:number;receipt_id?:string;payment_funded?:boolean};

function errorCode(value:unknown){return value instanceof Error?value.message:"REQUEST_FAILED";}
/** Mainnet-only, customer-authenticated USDC checkout. The server readiness
 * gate must pass before a send button or manual transfer instructions appear. */
export function LockedDualRailCheckout({ selection }: { selection: CheckoutSelection }) {
  const [activeSelection,setActiveSelection]=useState<CheckoutSelection>(selection);
  useEffect(()=>{setActiveSelection(selection);},[selection]);
  const [rail,setRail]=useState<"paypal"|"usdc"|"agent_x402">("paypal");
  const [network,setNetwork]=useState<Network>("base");
  const [wallets,setWallets]=useState<WalletProvider[]>([]);
  const [walletIndex,setWalletIndex]=useState(0);
  const [walletAddress,setWalletAddress]=useState("");
  const [email,setEmail]=useState("");
  const [otp,setOtp]=useState("");
  const [user,setUser]=useState("");
  const [checkoutEnabled,setCheckoutEnabled]=useState(false);
  const [statusMessage,setStatusMessage]=useState("Checking secure payment readiness…");
  const [busy,setBusy]=useState(false);
  const [txHash,setTxHash]=useState("");
  const [apiKey,setApiKey]=useState("");
  const [notice,setNotice]=useState("");
  const [emailNotice,setEmailNotice]=useState("");
  const chain=RAILS[network];
  const connectedProvider=wallets[walletIndex]?.provider;

  useEffect(()=>{
    let active=true;
    void fetch("/api/v1/payments/usdc-pack-activate",{cache:"no-store",credentials:"same-origin"})
      .then(async response=>({response,value:await response.json() as ApiResult}))
      .then(({response,value})=>{
        if(!active)return;
        const ready=response.ok&&value.ok===true&&value.checkout_enabled===true;
        setCheckoutEnabled(ready);
        setStatusMessage(ready?"Mainnet USDC checkout is ready.":"Checkout is paused until the production ledger acceptance gates are enabled.");
      }).catch(()=>{if(active){setCheckoutEnabled(false);setStatusMessage("Live payment readiness check did not complete in this view. Refresh before sending funds, or use x402 v2 API discovery.");}});
    return ()=>{active=false;};
  },[]);

  useEffect(()=>{
    const found=new Map<string,WalletProvider>();
    const injected=(window as unknown as {ethereum?:Eip1193Provider}).ethereum;
    const add=(name:string,rdns:string,provider:Eip1193Provider)=>{
      const key=rdns||name;
      if(!found.has(key))found.set(key,{name:name||"EVM wallet",rdns:key,provider});
      setWallets([...found.values()]);
    };
    const announce=(event:Event)=>{
      const detail=(event as CustomEvent<{info?:{name?:string;rdns?:string};provider?:Eip1193Provider}>).detail;
      if(detail?.provider)add(detail.info?.name??"EVM wallet",detail.info?.rdns??"injected",detail.provider);
    };
    window.addEventListener("eip6963:announceProvider",announce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    if(injected)add("Browser wallet","injected",injected);
    return ()=>window.removeEventListener("eip6963:announceProvider",announce);
  },[]);

  useEffect(()=>{
    let active=true;
    void fetch("/api/v1/customer/auth",{cache:"no-store",credentials:"same-origin"})
      .then(async response=>({response,value:await response.json() as ApiResult}))
      .then(({response,value})=>{if(active&&response.ok&&value.user?.email){setUser(value.user.email);setEmail(value.user.email);}})
      .catch(()=>{});
    return ()=>{active=false;};
  },[]);

  async function customerAction(payload:Record<string,string>){
    const response=await fetch("/api/v1/customer/auth",{method:"POST",credentials:"same-origin",
      headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
    const value=await response.json() as ApiResult;
    if(!response.ok||value.ok!==true)throw Error(value.code??"CUSTOMER_REQUEST_FAILED");
    return value;
  }
  async function startEmailVerification(){
    const target=email.trim().toLowerCase();
    if(!target){const msg="Enter your email address first.";setEmailNotice(msg);setNotice(msg);return;}
    setBusy(true);setNotice("");setEmailNotice("Sending verification code…");
    try{await customerAction({action:"start",email:target});const msg="Check your email for the six-digit verification code.";setEmailNotice(msg);setNotice(msg);}
    catch(error){const msg=errorCode(error);setEmailNotice(msg);setNotice(msg);}finally{setBusy(false);}
  }
  async function verifyEmail(){
    setBusy(true);setNotice("");setEmailNotice("Verifying code…");
    try{const result=await customerAction({action:"verify",email:email.trim().toLowerCase(),otp:otp.trim()});
      const verifiedEmail=result.user?.email??email.trim().toLowerCase();setUser(verifiedEmail);setEmail(verifiedEmail);
      const msg="Email verified. Connect and sign with your self-custody wallet to bind it to this account.";setEmailNotice(msg);setNotice(msg);}
    catch(error){const msg=errorCode(error);setEmailNotice(msg);setNotice(msg);}finally{setBusy(false);}
  }
  async function switchToSelectedChain(provider:Eip1193Provider){
    const chainId="0x"+chain.chain_id.toString(16);
    try{await provider.request({method:"wallet_switchEthereumChain",params:[{chainId}]});}
    catch(error){
      if((error as {code?:number})?.code!==4902)throw error;
      await provider.request({method:"wallet_addEthereumChain",params:[{chainId,chainName:chain.chainName,
        nativeCurrency:RAILS[network].nativeCurrency,rpcUrls:[RAILS[network].rpc],blockExplorerUrls:[]} ]});
      await provider.request({method:"wallet_switchEthereumChain",params:[{chainId}]});
    }
  }
  async function connectAndBindWallet(){
    if(!connectedProvider)throw Error("EVM_WALLET_NOT_FOUND");
    if(!user)throw Error("VERIFY_EMAIL_BEFORE_BINDING_WALLET");
    await switchToSelectedChain(connectedProvider);
    const accounts=await connectedProvider.request({method:"eth_requestAccounts"});
    if(!Array.isArray(accounts)||typeof accounts[0]!=="string"||!/^0x[0-9a-f]{40}$/i.test(accounts[0]))throw Error("WALLET_ACCOUNT_UNAVAILABLE");
    const address=accounts[0].toLowerCase(),nonce=crypto.randomUUID(),issuedAt=new Date().toISOString();
    const message=`GeoMacro wallet link v1\nEmail: ${user.toLowerCase()}\nWallet: ${address}\nNonce: ${nonce}\nIssued At: ${issuedAt}`;
    const signature=await connectedProvider.request({method:"personal_sign",params:[`0x${Array.from(new TextEncoder().encode(message),b=>b.toString(16).padStart(2,"0")).join("")}`,address]});
    if(typeof signature!=="string")throw Error("WALLET_SIGNATURE_UNAVAILABLE");
    await customerAction({action:"wallet-bind",wallet_address:address,signature,nonce,issued_at:issuedAt});
    setWalletAddress(address);setNotice(`Wallet ${address} is verified and linked to ${user}.`);
  }
  async function submitTransferHash(hash=txHash){
    if(!user||!walletAddress)throw Error("VERIFY_EMAIL_AND_BIND_WALLET_FIRST");
    if(!/^0x[0-9a-f]{64}$/i.test(hash.trim()))throw Error("TRANSACTION_HASH_INVALID");
    const response=await fetch("/api/v1/payments/usdc-pack-activate",{method:"POST",credentials:"same-origin",
      headers:{"content-type":"application/json"},body:JSON.stringify({network,sku:activeSelection.id,tx_hash:hash.trim().toLowerCase()})});
    const value=await response.json() as ApiResult;
    if(!response.ok||value.ok!==true)throw Error(value.error??value.code??"USDC_PACK_ACTIVATION_FAILED");
    if(value.api_key){setApiKey(value.api_key);setNotice(`Payment verified. ${value.credits_funded?.toLocaleString("en-US")} credits were added. Copy your API key now; it is shown once.`);}
    else setNotice(`Payment verified and ${value.credits_funded?.toLocaleString("en-US")} credits were added. API key activation is pending. Retry verification or open your customer dashboard.`);
  }
  async function sendUsdc(){
    if(!connectedProvider||!walletAddress)throw Error("CONNECT_AND_BIND_WALLET_FIRST");
    await switchToSelectedChain(connectedProvider);
    const result=await connectedProvider.request({method:"eth_sendTransaction",params:[{from:walletAddress,to:chain.asset,
      data:encodeUsdcPackTransferCalldata(activeSelection.amountUsd),value:"0x0"}]});
    if(typeof result!=="string"||!/^0x[0-9a-f]{64}$/i.test(result))throw Error("WALLET_TRANSACTION_HASH_INVALID");
    setTxHash(result);await submitTransferHash(result);
  }
  async function safely(run:()=>Promise<void>){setBusy(true);setNotice("");try{await run();}catch(error){setNotice(errorCode(error));}finally{setBusy(false);}}
  async function startPayPalCheckout(){
    if(!user)throw Error("VERIFY_EMAIL_BEFORE_PAYPAL");
    const response=await fetch("/api/v1/payments/paypal/create-order",{method:"POST",credentials:"same-origin",
      headers:{"content-type":"application/json"},body:JSON.stringify({sku:activeSelection.id})});
    const value=await response.json() as {ok?:boolean;code?:string;error?:string;approval_url?:string;order_id?:string};
    if(!response.ok||value.ok!==true||!value.approval_url)throw Error(value.error??value.code??"PAYPAL_CREATE_ORDER_FAILED");
    window.location.assign(value.approval_url);
  }
  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    const token=params.get("token")?.trim()||"";
    const payerId=params.get("PayerID")?.trim()||"";
    if(!token||!payerId||!/^[A-Z0-9]{8,32}$/.test(token))return;
    let active=true;
    setNotice("Verifying approved PayPal payment…");
    void fetch("/api/v1/payments/paypal/capture-order",{method:"POST",credentials:"same-origin",
      headers:{"content-type":"application/json"},body:JSON.stringify({order_id:token})})
      .then(async response=>({response,value:await response.json() as ApiResult}))
      .then(({response,value})=>{
        if(!active)return;
        if(response.ok&&value.ok===true){
          setNotice(`PayPal payment verified. ${Number(value.credits_funded??0).toLocaleString("en-US")} credits added to your account.`);
          const url=new URL(window.location.href);url.searchParams.delete("token");url.searchParams.delete("PayerID");
          window.history.replaceState({},"",url.toString());
        }else{
          setNotice(value.error??value.code??"PAYPAL_CAPTURE_RECONCILIATION_REQUIRED");
        }
      }).catch(()=>{if(active)setNotice("PAYPAL_CAPTURE_RECONCILIATION_REQUIRED");});
    return ()=>{active=false;};
  },[]);

  return (
    <section id="payment-checkout" aria-labelledby="gm-checkout-heading" data-dual-rail-checkout="mainnet-usdc"
      className="scroll-mt-40 rounded-2xl border border-primary/30 bg-primary/5 p-5 sm:p-7">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3"><div>
        <p className="gm-eyebrow">Mainnet USDC & International USD</p>
        <h2 id="gm-checkout-heading" className="mt-2 text-2xl font-semibold tracking-tight">Complete your pack checkout</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Pay instantly with native USDC on Base, Polygon PoS, or Arc. International buyers can also pay in USD with PayPal Business (cross-border only).
        </p>
      </div></div>
      <div className={`grid gap-5 ${rail === "agent_x402" ? "lg:grid-cols-1" : "lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]"}`}>
        <aside hidden={rail === "agent_x402"} aria-label="Selected pricing product" className="self-start rounded-xl border border-border bg-background p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Selected product</p>
          <h3 className="mt-3 text-lg font-semibold">{activeSelection.name}</h3>
          <p className="mt-3 text-4xl font-semibold">{"$"}{activeSelection.amountUsd}<span className="ml-2 text-sm font-normal text-muted-foreground">USD / USDC</span></p>
          <p className="mt-3 font-medium">{activeSelection.credits.toLocaleString("en-US")} credits</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">One-time pack purchase. Unused credits do not expire and roll over.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {QUICK_PACKS.map(p => (
              <button key={p.id} type="button" onClick={() => setActiveSelection(p)}
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${activeSelection.id === p.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                {"$"}{p.amountUsd} ({p.name.split(" ")[0]})
              </button>
            ))}
          </div>
          <a href="#plans" onClick={e => { e.preventDefault(); window.dispatchEvent(new CustomEvent("geomacro:change-pack")); }} className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4">Change pack</a>
          <div className="mt-5 border-t border-border pt-4">
            {user && rail === "paypal" ? (
              <>
                <button type="button" disabled={busy} onClick={()=>void safely(startPayPalCheckout)}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#0070ba] px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#005ea6] disabled:opacity-50">
                  Pay {"$"}{activeSelection.amountUsd} USD with PayPal
                </button>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  Cross-border international USD buyers only (India domestic payments are not supported by PayPal).
                </p>
              </>
            ) : !user ? (
              <p className="rounded-lg border border-dashed border-border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">
                Step 1: Sign in with your email to unlock PayPal USD (international) and Mainnet USDC pack checkout.
              </p>
            ) : null}
          </div>
        </aside>
        <div className="rounded-xl border border-border bg-background p-4 sm:p-5">
          <div role="tablist" aria-label="Payment method" className="grid grid-cols-1 gap-2 rounded-xl bg-muted p-1.5 sm:grid-cols-3">
            <button id="gm-paypal-tab" type="button" role="tab" aria-controls="gm-paypal-panel" aria-selected={rail==="paypal"} tabIndex={rail==="paypal"?0:-1}
              onClick={()=>setRail("paypal")} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${rail==="paypal"?"bg-background text-foreground shadow-sm":"text-muted-foreground hover:text-foreground"}`}>
              <CreditCard className="h-4 w-4" aria-hidden/>PayPal USD
            </button>
            <button id="gm-usdc-tab" type="button" role="tab" aria-controls="gm-usdc-panel" aria-selected={rail==="usdc"} tabIndex={rail==="usdc"?0:-1}
              onClick={()=>setRail("usdc")} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${rail==="usdc"?"bg-background text-foreground shadow-sm":"text-muted-foreground hover:text-foreground"}`}>
              <Wallet className="h-4 w-4" aria-hidden/>Crypto USDC
            </button>
            <button id="gm-agent-x402-tab" type="button" role="tab" aria-controls="gm-agent-x402-panel" aria-selected={rail==="agent_x402"} tabIndex={rail==="agent_x402"?0:-1}
              onClick={()=>setRail("agent_x402")} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${rail==="agent_x402"?"bg-background text-foreground shadow-sm":"text-muted-foreground hover:text-foreground"}`}>
              <Bot className="h-4 w-4" aria-hidden/>Pay-Per-Call ($0.05)
            </button>
          </div>
          <section id="gm-paypal-panel" role="tabpanel" aria-labelledby="gm-paypal-tab" hidden={rail!=="paypal"} className="mt-5 space-y-4">
            <div className="rounded-lg border border-border p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">PayPal Business (International USD)</h3>
                {user && <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">Ready</span>}
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                One-time USD pack checkout via PayPal Business for cross-border international buyers. India domestic payments are not supported by PayPal.
              </p>
              {!user ? (
                <div className="space-y-3">
                  <label className="block text-sm">Email ID<input type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={e=>setEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2"/></label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={()=>void safely(startEmailVerification)}
                      className="rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary disabled:opacity-50">Send verification code</button>
                    <input aria-label="Email verification code" placeholder="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value)}
                      className="w-36 rounded-lg border border-input bg-background px-3 py-2"/>
                    <button type="button" disabled={busy||otp.length!==6} onClick={()=>void safely(verifyEmail)}
                      className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Verify email</button>
                  </div>
                  {emailNotice&&!walletAddress&&<p role="status" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-foreground">{emailNotice}</p>}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-emerald-500">Signed in as {user}</p>
                  <button type="button" disabled={busy} onClick={()=>void safely(startPayPalCheckout)}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#0070ba] px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#005ea6] disabled:opacity-50">
                    Pay {"$"}{activeSelection.amountUsd} USD with PayPal
                  </button>
                </div>
              )}
            </div>
          </section>
          <section id="gm-usdc-panel" role="tabpanel" aria-labelledby="gm-usdc-tab" hidden={rail!=="usdc"} className="mt-5 space-y-4">
            <div className="rounded-lg border border-border p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">Step 1 · Sign in with your email</h3>
                {user && <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">Verified</span>}
              </div>
              <p className="text-xs text-muted-foreground">Link your email to receive your API key and credit balance across USDC and PayPal USD payments.</p>
              {!user && <label className="block text-sm">Email ID<input type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={e=>setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2"/></label>}
              {!user?<div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={()=>void safely(startEmailVerification)}
                className="rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary disabled:opacity-50">Send verification code</button>
                <input aria-label="Email verification code" placeholder="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value)}
                  className="w-36 rounded-lg border border-input bg-background px-3 py-2"/>
                <button type="button" disabled={busy||otp.length!==6} onClick={()=>void safely(verifyEmail)}
                  className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Verify email</button></div>
                :<p className="text-sm font-medium text-emerald-500">Signed in as {user}</p>}
              {emailNotice&&<p role="status" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-foreground">{emailNotice}</p>}
            </div>
            {user ? (<>
            <div>
              <label htmlFor="gm-usdc-network" className="block text-sm font-medium">Step 2 · Choose mainnet for Crypto USDC</label>
              <select id="gm-usdc-network" value={network} onChange={event=>setNetwork(event.target.value as Network)}
                className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-3 text-sm">
                <option value="base">Base Mainnet</option><option value="polygon">Polygon PoS Mainnet</option><option value="arc">Arc Mainnet</option>
              </select>
            </div>
            <div className="rounded-lg border border-border p-3 text-sm">
              <p><span className="font-medium">Exact amount:</span> {activeSelection.amountUsd.toFixed(2)} USDC</p>
              <p className="mt-1"><span className="font-medium">Recipient:</span> <code className="break-all">{USDC_PACK_RECIPIENT}</code></p>
              <p className="mt-1"><span className="font-medium">Chain ID:</span> {chain.chain_id} ({chain.caip2})</p>
              <p className="mt-1 break-all font-mono text-xs text-muted-foreground">Native USDC contract: {chain.asset}</p>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">Send exactly this amount of native USDC on the selected mainnet and keep a small amount of native gas token (for example, ETH on Base or POL on Polygon PoS). Unsupported tokens and testnets are not credited.</p>
            </div>
            <div className="rounded-lg border border-border p-4 space-y-3">
              <h3 className="font-semibold">Connect and bind your wallet</h3>
              {!user&&<p className="text-xs text-muted-foreground">Verify your email first.</p>}
              {wallets.length>1&&<label className="block text-sm">Wallet provider<select value={walletIndex} onChange={e=>setWalletIndex(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2">{wallets.map((w,i)=><option key={w.rdns} value={i}>{w.name}</option>)}</select></label>}
              {wallets.length===0&&<p className="text-xs text-muted-foreground">No EIP-6963 or injected EVM wallet found. Install or enable a wallet extension.</p>}
              <button type="button" disabled={busy||!checkoutEnabled||!user||!connectedProvider} onClick={()=>void safely(connectAndBindWallet)}
                className="rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary disabled:opacity-50">{walletAddress?"Wallet verified · reconnect":"Connect wallet and verify ownership"}</button>
              {walletAddress&&<p className="break-all font-mono text-xs">Bound wallet: {walletAddress}</p>}
            </div>
            {checkoutEnabled&&walletAddress&&user&&<div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
              <button type="button" disabled={busy} onClick={()=>void safely(sendUsdc)}
                className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">Send {activeSelection.amountUsd.toFixed(2)} USDC from connected wallet</button>
              <p className="text-center text-xs text-muted-foreground">Or transfer manually to the recipient above, then paste the transaction hash.</p>
              <label className="block text-sm">Mainnet transaction hash<input value={txHash} onChange={e=>setTxHash(e.target.value)} placeholder="0x…" spellCheck={false}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs"/></label>
              <button type="button" disabled={busy||!txHash.trim()} onClick={()=>void safely(()=>submitTransferHash())}
                className="w-full rounded-lg border border-primary px-4 py-3 text-sm font-semibold text-primary disabled:opacity-50">Verify transfer and activate credits</button>
              {apiKey&&<div className="rounded-lg border border-emerald-600/30 bg-emerald-50 p-3"><p className="font-semibold text-emerald-900">API key, shown once</p>
                <code className="mt-2 block break-all text-xs">{apiKey}</code><button type="button" onClick={()=>void navigator.clipboard.writeText(apiKey)} className="mt-2 text-sm font-semibold underline">Copy API key</button></div>}
            </div>}
            </>) : (
              <div className="rounded-lg border border-dashed border-border p-4 text-xs leading-5 text-muted-foreground">
                Step 2 · Payment options (Mainnet USDC) will appear right here after email verification.
              </div>
            )}
          </section>
          <section id="gm-agent-x402-panel" role="tabpanel" aria-labelledby="gm-agent-x402-tab" hidden={rail!=="agent_x402"} className="mt-5 space-y-4">
            <h3 className="font-semibold">AI Agents Keyless Pay-Per-Call USDC</h3>
            <WalletPayPerCall compact />
            <p className="text-sm leading-6 text-muted-foreground">Agent payments use the keyless pay-per-call USDC route across Base, Polygon, Arc, X Layer, and BNB Smart Chain. Pack checkout and per-call settlement are separate.</p>
            <p className="text-sm">Risk Gate tiers: FOCUSED $0.05, STANDARD $0.15, COMPLEX $0.25 per eligible delivery.</p>
            <a href="/api/v1/payments/usdc-risk-gate" className="break-all font-mono text-sm text-primary underline">/api/v1/payments/usdc-risk-gate</a>
            <p className="text-xs leading-5 text-muted-foreground">Risk Gate responses remain subject to evidence, signature, and execution-authorization checks.</p>
            <span className="text-xs text-muted-foreground">Base payment discovery: {GEOMACRO_AGENT_MICROPAYMENT.network}</span>
          </section>
        </div>
      </div>
      <p role="status" className="mt-5 flex items-start gap-2 rounded-lg border border-border bg-background/80 p-3 text-xs leading-5 text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden/>{statusMessage} No private key leaves your wallet.
      </p>
      {notice&&<p role="status" className="mt-3 break-words rounded-lg border border-border bg-background p-3 text-sm">{notice}</p>}
      {txHash&&!apiKey&&<p className="mt-2 break-all font-mono text-xs text-muted-foreground">Transaction: {txHash}</p>}
      <p className="mt-3 text-xs text-muted-foreground">Pack checkout settles native USDC on Base, Polygon PoS, and Arc. Direct x402 v2 pay-per-call supports Base, Polygon, Arc, X Layer, and BNB Smart Chain.</p>
    </section>
  );
}
