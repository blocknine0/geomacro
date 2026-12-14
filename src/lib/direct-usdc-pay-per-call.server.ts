const TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const TX_RE = /^0x[a-fA-F0-9]{64}$/u;

export const GEOMACRO_MAINNET_USDC_RECIPIENT =
  "0x95ba71d21c41bda8bba9533f96d25f793e4137b5" as const;

export const MAINNET_USDC_PAY_PER_CALL_CHAINS = Object.freeze({
  base: Object.freeze({
    id: "base" as const,
    name: "Base",
    chainId: 8453,
    caip2: "eip155:8453" as const,
    asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const,
    rpcUrl: "https://mainnet.base.org",
    freeFacilitator: "https://x402.dexter.cash",
  }),
  polygon: Object.freeze({
    id: "polygon" as const,
    name: "Polygon PoS",
    chainId: 137,
    caip2: "eip155:137" as const,
    asset: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359" as const,
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    freeFacilitator: "https://x402.dexter.cash",
  }),
  arc: Object.freeze({
    id: "arc" as const,
    name: "Arc",
    chainId: 5042,
    caip2: "eip155:5042" as const,
    asset: "0x3600000000000000000000000000000000000000" as const,
    rpcUrl: "https://rpc.drpc.mainnet.arc.io",
    fallbackRpcUrls: ["https://rpc.blockdaemon.mainnet.arc.io", "https://rpc.mainnet.arc.io"],
    freeFacilitator: null,
  }),
  xlayer: Object.freeze({
    id: "xlayer" as const,
    name: "X Layer",
    chainId: 196,
    caip2: "eip155:196" as const,
    asset: "0x779ded0c9e1022225f8e0630b35a9b54be713736" as const,
    alternateAssets: ["0x74b7F16337b8972027F6196A17a631aC6dE26d22"] as const,
    rpcUrl: "https://rpc.xlayer.tech",
    fallbackRpcUrls: ["https://xlayerrpc.okx.com"],
    freeFacilitator: "https://web3.okx.com/api/v6/pay/x402",
  }),
  bsc: Object.freeze({
    id: "bsc" as const,
    name: "BNB Smart Chain",
    chainId: 56,
    caip2: "eip155:56" as const,
    asset: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d" as const,
    alternateAssets: ["0x55d398326f99059fF775485246999027B3197955"] as const,
    decimals: 18,
    rpcUrl: "https://bsc-dataseed.binance.org",
    fallbackRpcUrls: ["https://bsc-rpc.publicnode.com"],
    freeFacilitator: "https://x402.dexter.cash",
  }),
  arbitrum: Object.freeze({
    id: "arbitrum" as const,
    name: "Arbitrum One",
    chainId: 42161,
    caip2: "eip155:42161" as const,
    asset: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" as const,
    rpcUrl: "https://arb1.arbitrum.io/rpc",
    fallbackRpcUrls: ["https://arbitrum-one-rpc.publicnode.com"],
    freeFacilitator: "https://x402.dexter.cash",
  }),
  optimism: Object.freeze({
    id: "optimism" as const,
    name: "OP Mainnet",
    chainId: 10,
    caip2: "eip155:10" as const,
    asset: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85" as const,
    rpcUrl: "https://mainnet.optimism.io",
    fallbackRpcUrls: ["https://optimism-rpc.publicnode.com"],
    freeFacilitator: "https://x402.dexter.cash",
  }),
} as const);

export type MainnetUsdcChainId = keyof typeof MAINNET_USDC_PAY_PER_CALL_CHAINS;

type RpcLog = { address?: string; topics?: string[]; data?: string };
type RpcReceipt = {
  transactionHash?: string;
  status?: string;
  blockNumber?: string;
  logs?: RpcLog[];
};

async function jsonRpc<T>(
  rpcUrl: string,
  method: string,
  params: unknown[],
  fetcher: typeof fetch,
): Promise<T> {
  const res = await fetcher(rpcUrl, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(7000),
  });
  if ((res.status >= 300 && res.status < 400) || res.type === "opaqueredirect" || res.redirected) throw new Error("UPSTREAM_REDIRECT_REJECTED");
  if (!res.ok) throw new Error(`RPC_HTTP_${res.status}`);
  const data = (await res.json()) as { result?: T; error?: { message?: string } };
  if (data.error || data.result === undefined) {
    throw new Error(data.error?.message || "RPC_EMPTY_RESULT");
  }
  return data.result;
}

export async function verifyMainnetUsdcTransferReceipt(input: {
  network: MainnetUsdcChainId;
  txHash: string;
  minAmountAtomic: string;
  rpcUrlOverride?: string;
  fetcher?: typeof fetch;
}) {
  const chain = MAINNET_USDC_PAY_PER_CALL_CHAINS[input.network];
  if (!chain || !TX_RE.test(input.txHash) || !/^[1-9][0-9]*$/u.test(input.minAmountAtomic)) {
    throw new Error("INVALID_USDC_PROOF_INPUT");
  }
  const rpcUrls = input.rpcUrlOverride
    ? [input.rpcUrlOverride]
    : [chain.rpcUrl, ...((chain as { fallbackRpcUrls?: readonly string[] }).fallbackRpcUrls ?? [])];
  const fetcher = input.fetcher ?? fetch;
  let reportedChainId = "";
  let receipt: RpcReceipt | null = null;
  let latestBlock = "";
  let lastRpcError: unknown = null;
  for (const url of rpcUrls) {
    try {
      [reportedChainId, receipt, latestBlock] = await Promise.all([
        jsonRpc<string>(url, "eth_chainId", [], fetcher),
        jsonRpc<RpcReceipt | null>(url, "eth_getTransactionReceipt", [input.txHash], fetcher),
        jsonRpc<string>(url, "eth_blockNumber", [], fetcher),
      ]);
      lastRpcError = null;
      break;
    } catch (err) {
      lastRpcError = err;
    }
  }
  if (lastRpcError) throw lastRpcError;
  if (reportedChainId.toLowerCase() !== "0x" + chain.chainId.toString(16)) {
    throw new Error("USDC_RPC_WRONG_CHAIN");
  }
  if (
    !receipt ||
    receipt.status !== "0x1" ||
    receipt.transactionHash?.toLowerCase() !== input.txHash.toLowerCase() ||
    !receipt.blockNumber?.startsWith("0x") ||
    !latestBlock.startsWith("0x")
  ) {
    throw new Error("USDC_TX_NOT_CONFIRMED");
  }
  if (BigInt(latestBlock) < BigInt(receipt.blockNumber)) {
    throw new Error("USDC_TX_BLOCK_PENDING");
  }
  const toTopic =
    "0x" + GEOMACRO_MAINNET_USDC_RECIPIENT.slice(2).toLowerCase().padStart(64, "0");
  const minAtomic = BigInt(input.minAmountAtomic);
  const ARC_NATIVE_LOG = "0xfffffffffffffffffffffffffffffffffffffffe";
  const matched = (receipt.logs ?? []).filter((log) => {
    const addr = log.address?.toLowerCase();
    if (
      !Array.isArray(log.topics) ||
      log.topics.length !== 3 ||
      log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC ||
      log.topics[2]?.toLowerCase() !== toTopic ||
      typeof log.data !== "string" ||
      !/^0x[0-9a-fA-F]+$/u.test(log.data)
    ) {
      return false;
    }
    const altAssets = (chain as { alternateAssets?: readonly string[] }).alternateAssets ?? [];
    if (addr === chain.asset.toLowerCase() || altAssets.some((a) => a.toLowerCase() === addr)) {
      return BigInt(log.data) >= minAtomic;
    }
    if (input.network === "arc" && addr === ARC_NATIVE_LOG) {
      return BigInt(log.data) >= minAtomic * 10n ** 12n;
    }
    return false;
  });
  if (matched.length === 0) {
    throw new Error("USDC_TRANSFER_TO_RECEIVER_NOT_FOUND");
  }
  const log = matched[0];
  const fromTopic = log.topics?.[1] ?? "";
  const payer = /^0x0{24}[0-9a-fA-F]{40}$/u.test(fromTopic)
    ? "0x" + fromTopic.slice(-40).toLowerCase()
    : null;
  return {
    confirmed: true as const,
    network: chain.id,
    caip2: chain.caip2,
    asset: chain.asset,
    recipient: GEOMACRO_MAINNET_USDC_RECIPIENT,
    amount_atomic: BigInt(log.data!).toString(),
    tx_hash: input.txHash.toLowerCase(),
    payer,
  };
}
