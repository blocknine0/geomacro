import { useEffect, useState } from "react";
import { Loader2, Wallet, Copy, Check } from "lucide-react";

type Category = "GEOPOLITICS" | "MACRO_FX" | "CRITICAL_MINERALS";
type Tier = "FOCUSED" | "STANDARD" | "COMPLEX";
type PayNetwork = "eip155:8453" | "eip155:137";

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
}

interface X402Accept {
  scheme: string;
  network: string;
  amount: string;
  payTo: string;
  maxTimeoutSeconds?: number;
  asset: string;
  extra?: { name?: string; version?: string };
}

interface X402PaymentRequired {
  x402Version: number;
  resource?: unknown;
  accepts: X402Accept[];
}

const TIER_PRICES: Record<Tier, string> = {
  FOCUSED: "$0.05",
  STANDARD: "$0.15",
  COMPLEX: "$0.25",
};

const NETWORK_META: Record<PayNetwork, { label: string; chainId: number; hex: string; note: string }> = {
  "eip155:8453": {
    label: "Base Mainnet (gasless via Coinbase CDP)",
    chainId: 8453,
    hex: "0x2105",
    note: "No ETH gas needed on Base. Only USDC amount is signed.",
  },
  "eip155:137": {
    label: "Polygon PoS Mainnet (native USDC)",
    chainId: 137,
    hex: "0x89",
    note: "Uses EIP-3009 TransferWithAuthorization on Polygon PoS.",
  },
};

const PINNED_RECIPIENT = "0x95ba71d21c41bda8bba9533f96d25f793e4137b5";
const PINNED_USDC_CONTRACTS: Record<PayNetwork, string> = {
  "eip155:8453": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
  "eip155:137": "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359",
};
const PINNED_MAX_ATOMIC: Record<Tier, bigint> = {
  FOCUSED: 50000n,
  STANDARD: 150000n,
  COMPLEX: 250000n,
};

function randomNonceHex(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function decodeBase64Json<T>(raw: string): T {
  const binary = atob(raw.trim());
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

function encodeBase64Json(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function WalletPayPerCall({ compact = false }: { compact?: boolean }) {
  const [country, setCountry] = useState("IND");
  const [category, setCategory] = useState<Category>("GEOPOLITICS");
  const [tier, setTier] = useState<Tier>("FOCUSED");
  const [network, setNetwork] = useState<PayNetwork>("eip155:8453");
  const [address, setAddress] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [copied, setCopied] = useState(false);

  const getProvider = (): Eip1193Provider | null => {
    if (typeof window === "undefined") return null;
    const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
    return eth ?? null;
  };

  useEffect(() => {
    const provider = getProvider();
    if (!provider?.on) return;
    const handleAccountsChanged = (raw: unknown) => {
      const accounts = Array.isArray(raw)
        ? raw.filter((a): a is string => typeof a === "string" && a.length > 0)
        : [];
      if (accounts.length === 0) {
        setAddress("");
        setStatus("Wallet disconnected.");
      } else {
        setAddress(accounts[0]);
      }
    };
    const handleDisconnect = () => {
      setAddress("");
      setStatus("Wallet disconnected.");
    };
    provider.on("accountsChanged", handleAccountsChanged);
    provider.on("disconnect", handleDisconnect);
    return () => {
      provider.removeListener?.("accountsChanged", handleAccountsChanged);
      provider.removeListener?.("disconnect", handleDisconnect);
    };
  }, []);

  const connectWallet = async () => {
    setError("");
    const provider = getProvider();
    if (!provider) {
      setError("No EVM browser wallet found. Install or enable Rabby, MetaMask, or Coinbase Wallet.");
      return;
    }
    const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
    const selected = accounts?.[0];
    if (!selected) {
      setError("Wallet did not return an account.");
      return;
    }
    setAddress(selected);
    setStatus("Wallet connected.");
  };

  const disconnectWallet = async () => {
    setError("");
    const provider = getProvider();
    if (provider) {
      try {
        await provider.request({
          method: "wallet_revokePermissions",
          params: [{ eth_accounts: {} }],
        });
      } catch {
        // Not all wallets support EIP-2255 permission revocation.
      }
    }
    setAddress("");
    setStatus("Wallet disconnected.");
  };

  const runPaidCall = async () => {
    setError("");
    setResult(null);
    setBusy(true);
    try {
      const iso3 = country.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(iso3)) {
        throw new Error("Enter a valid 3-letter ISO3 country code (for example, IND, USA, UKR).");
      }

      const provider = getProvider();
      if (!provider) {
        throw new Error("No EVM browser wallet found. Install or enable Rabby, MetaMask, or Coinbase Wallet.");
      }

      let activeAddr = address;
      if (!activeAddr) {
        const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
        if (!accounts?.[0]) throw new Error("Wallet did not return an account.");
        activeAddr = accounts[0];
        setAddress(activeAddr);
      }

      const netName = network === "eip155:8453" ? "base" : "polygon";
      const bodyStr = JSON.stringify({ country_iso3: iso3, category, tier, network: netName });
      setStatus("Requesting live 402 price quote...");
      const quoteRes = await fetch("/api/v1/payments/usdc-risk-gate", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: bodyStr,
      });

      if (quoteRes.status !== 402) {
        const data = (await quoteRes.json().catch(() => ({}))) as { error?: string; message?: string };
        throw new Error(data.message || data.error || `Expected HTTP 402 quote, got ${quoteRes.status}.`);
      }

      const requiredHeader = quoteRes.headers.get("payment-required");
      if (!requiredHeader) {
        throw new Error("Server did not return a PAYMENT-REQUIRED header.");
      }

      const paymentRequired = decodeBase64Json<X402PaymentRequired>(requiredHeader);
      const accept = paymentRequired.accepts?.find((a) => a.network === network);
      if (!accept) {
        throw new Error(`Network ${network} is not offered in this 402 quote.`);
      }
      if (accept.scheme !== "exact") {
        throw new Error("Unsupported payment scheme returned by server.");
      }
      if (String(accept.payTo || "").toLowerCase() !== PINNED_RECIPIENT) {
        throw new Error("Security check failed: unexpected payment recipient.");
      }
      if (String(accept.asset || "").toLowerCase() !== PINNED_USDC_CONTRACTS[network]) {
        throw new Error("Security check failed: unexpected USDC token contract.");
      }
      if (!/^\d+$/.test(String(accept.amount || ""))) {
        throw new Error("Security check failed: invalid payment amount format.");
      }
      const quotedAtomic = BigInt(accept.amount);
      if (quotedAtomic <= 0n || quotedAtomic > PINNED_MAX_ATOMIC[tier]) {
        throw new Error("Security check failed: quoted amount exceeds tier maximum.");
      }

      const netMeta = NETWORK_META[network];
      const currentChain = (await provider.request({ method: "eth_chainId" })) as string;
      if (currentChain?.toLowerCase() !== netMeta.hex.toLowerCase()) {
        setStatus(`Switching wallet to ${netMeta.label}...`);
        await provider.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: netMeta.hex }],
        });
      }

      const now = Math.floor(Date.now() / 1000);
      const authorization = {
        from: activeAddr,
        to: accept.payTo,
        value: accept.amount,
        validAfter: String(now - 600),
        validBefore: String(now + (accept.maxTimeoutSeconds ?? 120)),
        nonce: randomNonceHex(),
      };

      const typedData = {
        types: {
          EIP712Domain: [
            { name: "name", type: "string" },
            { name: "version", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" },
          ],
          TransferWithAuthorization: [
            { name: "from", type: "address" },
            { name: "to", type: "address" },
            { name: "value", type: "uint256" },
            { name: "validAfter", type: "uint256" },
            { name: "validBefore", type: "uint256" },
            { name: "nonce", type: "bytes32" },
          ],
        },
        domain: {
          name: accept.extra?.name || "USD Coin",
          version: accept.extra?.version || "2",
          chainId: netMeta.chainId,
          verifyingContract: accept.asset,
        },
        primaryType: "TransferWithAuthorization",
        message: authorization,
      };

      setStatus(`Waiting for EIP-3009 signature (${TIER_PRICES[tier]} USDC)...`);
      const signature = (await provider.request({
        method: "eth_signTypedData_v4",
        params: [activeAddr, JSON.stringify(typedData)],
      })) as string;

      const paymentPayload = {
        x402Version: 2,
        ...(paymentRequired.resource ? { resource: paymentRequired.resource } : {}),
        accepted: accept,
        payload: {
          signature,
          authorization,
        },
      };

      setStatus("Verifying signature and settling live Risk Gate call...");
      const paidRes = await fetch("/api/v1/payments/usdc-risk-gate", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "PAYMENT-SIGNATURE": encodeBase64Json(paymentPayload),
        },
        body: bodyStr,
      });

      const paidData = (await paidRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (!paidRes.ok) {
        const msg = typeof paidData.message === "string" ? paidData.message : typeof paidData.error === "string" ? paidData.error : `Payment call failed (${paidRes.status}).`;
        throw new Error(msg);
      }

      setResult(paidData);
      setStatus("Settled and delivered.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pay-per-call failed.");
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  const copyJson = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const proof = (result?.usdc_payment_proof ?? null) as Record<string, unknown> | null;

  return (
    <div className={compact ? "space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4" : "space-y-4 rounded-xl border border-primary/30 bg-card p-5 sm:p-6"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className={compact ? "text-sm font-semibold" : "text-lg font-semibold"}>
            Pay-per-call directly with your wallet ($0.05 / $0.15 / $0.25)
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            No $15 pack or account required. Sign one EIP-3009 USDC authorization and receive a signed Risk Gate response instantly. {NETWORK_META[network].note}
          </p>
        </div>
        {address ? (
          <div className="inline-flex items-center gap-2">
            <span className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs text-emerald-500">
              {address.slice(0, 6)}...{address.slice(-4)}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void disconnectWallet()}
              className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:border-destructive/50 hover:text-destructive disabled:opacity-50"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void connectWallet()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/10"
          >
            <Wallet className="h-3.5 w-3.5" aria-hidden />
            Connect Wallet
          </button>
        )}
      </div>

      <div className={compact ? "grid gap-3 sm:grid-cols-2" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
        <label className="block text-xs font-medium">
          Country (ISO3)
          <input
            value={country}
            onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 3))}
            placeholder="IND"
            maxLength={3}
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs uppercase"
          />
        </label>
        <label className="block text-xs font-medium">
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-xs"
          >
            <option value="GEOPOLITICS">GEOPOLITICS</option>
            <option value="MACRO_FX">MACRO_FX</option>
            <option value="CRITICAL_MINERALS">CRITICAL_MINERALS</option>
          </select>
        </label>
        <label className="block text-xs font-medium">
          Tier
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value as Tier)}
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-xs"
          >
            <option value="FOCUSED">FOCUSED ($0.05)</option>
            <option value="STANDARD">STANDARD ($0.15)</option>
            <option value="COMPLEX">COMPLEX ($0.25)</option>
          </select>
        </label>
        <label className="block text-xs font-medium">
          Mainnet
          <select
            value={network}
            onChange={(e) => setNetwork(e.target.value as PayNetwork)}
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-xs"
          >
            <option value="eip155:8453">Base Mainnet</option>
            <option value="eip155:137">Polygon PoS</option>
          </select>
        </label>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => void runPaidCall()}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {busy ? "Processing..." : `Pay ${TIER_PRICES[tier]} USDC and run Risk Gate`}
      </button>

      {status && !error && (
        <p role="status" className="rounded-md border border-border bg-background/80 px-3 py-2 text-xs text-muted-foreground">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-2 rounded-lg border border-emerald-500/40 bg-background p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-emerald-500">Live signed Risk Gate response</p>
            <button
              type="button"
              onClick={() => void copyJson()}
              className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted"
            >
              {copied ? <Check className="h-3 w-3" aria-hidden /> : <Copy className="h-3 w-3" aria-hidden />}
              {copied ? "Copied" : "Copy JSON"}
            </button>
          </div>
          {proof && (
            <div className="space-y-1 font-mono text-[11px] text-muted-foreground">
              <p className="break-all">tx_hash: {String(proof.tx_hash ?? "")}</p>
              <p className="break-all">settled_via: {String(proof.settled_via ?? "")}</p>
            </div>
          )}
          <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/40 p-2 font-mono text-[11px]">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
