export const BASE_USDC_RECIPIENT = "0x95ba71d21c41bda8bba9533f96d25f793e4137b5";
export const BASE_USDC_CONTRACT = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const BASE_RPC_URL = "https://mainnet.base.org";
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

const KNOWN_PACK_AMOUNTS = Object.freeze({
  "15000000": "risk-gate-small",
  "30000000": "risk-gate-standard",
  "60000000": "risk-gate-best",
});

const KNOWN_X402_AMOUNTS = Object.freeze({
  "50000": "basic_focused",
  "150000": "standard",
  "250000": "complex_full",
});

function json(body, status = 200) {
  return Response.json(body, { status, headers: HEADERS });
}

function secureEqual(a, b) {
  const left = new TextEncoder().encode(String(a ?? ""));
  const right = new TextEncoder().encode(String(b ?? ""));
  if (left.length !== right.length || left.length < 32) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i++) mismatch |= left[i] ^ right[i];
  return mismatch === 0;
}

async function rpc(url, method, params, fetcher) {
  const res = await fetcher(url, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error("BASE_USDC_RPC_UNAVAILABLE");
  const body = await res.json();
  if (body?.error || body?.result === undefined) throw Error("BASE_USDC_RPC_INVALID_RESPONSE");
  return body.result;
}

export async function fetchBaseUsdcTransfers({
  fromBlock,
  toBlock,
  lookbackBlocks = 5000,
  rpcUrl = BASE_RPC_URL,
  fetcher = fetch,
} = {}) {
  const latestHex = await rpc(rpcUrl, "eth_blockNumber", [], fetcher);
  const latest = Number(BigInt(latestHex));
  const endBlock = Number.isFinite(toBlock) ? Math.min(toBlock, latest) : latest;
  const boundedLookback = Math.max(1, Math.min(20000, Number(lookbackBlocks) || 5000));
  const startBlock = Number.isFinite(fromBlock) ? Math.max(0, fromBlock) : Math.max(0, endBlock - boundedLookback + 1);
  const topicTo = "0x" + BASE_USDC_RECIPIENT.slice(2).toLowerCase().padStart(64, "0");

  const transfers = [];
  const chunk = 2000;
  for (let cursor = startBlock; cursor <= endBlock; cursor += chunk) {
    const chunkEnd = Math.min(endBlock, cursor + chunk - 1);
    const logs = await rpc(
      rpcUrl,
      "eth_getLogs",
      [{
        fromBlock: "0x" + cursor.toString(16),
        toBlock: "0x" + chunkEnd.toString(16),
        address: BASE_USDC_CONTRACT,
        topics: [TRANSFER_TOPIC, null, topicTo],
      }],
      fetcher,
    );
    for (const log of Array.isArray(logs) ? logs : []) {
      const fromTopic = String(log?.topics?.[1] ?? "").toLowerCase();
      if (!/^0x0{24}[0-9a-f]{40}$/.test(fromTopic)) continue;
      if (!/^0x[0-9a-f]{64}$/i.test(String(log?.data ?? ""))) continue;
      const amountAtomic = BigInt(log.data).toString();
      transfers.push({
        tx_hash: String(log.transactionHash ?? "").toLowerCase(),
        block_number: Number(BigInt(log.blockNumber ?? "0x0")),
        payer: "0x" + fromTopic.slice(-40),
        amount_atomic: amountAtomic,
        amount_usdc: (Number(BigInt(amountAtomic)) / 1e6).toFixed(6),
      });
    }
  }
  return { from_block: startBlock, to_block: endBlock, transfers };
}

async function safeAll(db, sql, binds = []) {
  if (!db?.prepare) return [];
  try {
    const stmt = db.prepare(sql);
    const res = binds.length ? await stmt.bind(...binds).all() : await stmt.all();
    return res?.results ?? [];
  } catch {
    return [];
  }
}

export async function attributeBaseUsdcTransfers(db, transfers) {
  const [packRows, callRows, walletRows] = await Promise.all([
    safeAll(db, "SELECT tx_hash, user_id, sku, receipt_id, wallet_address, amount_atomic FROM customer_usdc_pack_transfers WHERE network = ?", ["base"]),
    safeAll(db, "SELECT tx_hash, request_id, tier, amount_atomic, payer FROM usdc_pay_per_call_receipts WHERE network = ?", ["base"]),
    safeAll(db, "SELECT user_id, wallet_address FROM customer_wallet_addresses"),
  ]);

  const packByTx = new Map(packRows.map((r) => [String(r.tx_hash ?? "").toLowerCase(), r]));
  const callByTx = new Map(callRows.map((r) => [String(r.tx_hash ?? "").toLowerCase(), r]));
  const userByWallet = new Map(walletRows.map((r) => [String(r.wallet_address ?? "").toLowerCase(), r.user_id]));

  const records = [];
  const counts = {
    PACK_TRANSFER_MATCHED: 0,
    PAY_PER_CALL_MATCHED: 0,
    REGISTERED_WALLET_UNCLAIMED: 0,
    UNATTRIBUTED_ONCHAIN_TRANSFER: 0,
  };
  let totalAtomic = 0n;

  for (const tx of transfers) {
    totalAtomic += BigInt(tx.amount_atomic);
    const pack = packByTx.get(tx.tx_hash);
    const call = callByTx.get(tx.tx_hash);
    const registeredUser = userByWallet.get(tx.payer) ?? null;

    let classification = "UNATTRIBUTED_ONCHAIN_TRANSFER";
    let attribution = {
      matched_pack_sku: KNOWN_PACK_AMOUNTS[tx.amount_atomic] ?? null,
      matched_x402_tier: KNOWN_X402_AMOUNTS[tx.amount_atomic] ?? null,
    };

    if (pack) {
      classification = "PACK_TRANSFER_MATCHED";
      attribution = { user_id: pack.user_id, sku: pack.sku, receipt_id: pack.receipt_id };
    } else if (call) {
      classification = "PAY_PER_CALL_MATCHED";
      attribution = { request_id: call.request_id, tier: call.tier };
    } else if (registeredUser) {
      classification = "REGISTERED_WALLET_UNCLAIMED";
      attribution = { ...attribution, user_id: registeredUser };
    }

    counts[classification] += 1;
    records.push({ ...tx, classification, attribution });
  }

  return {
    recipient: BASE_USDC_RECIPIENT,
    contract: BASE_USDC_CONTRACT,
    chain_id: 8453,
    total_transfers: records.length,
    total_usdc: (Number(totalAtomic) / 1e6).toFixed(6),
    counts,
    records,
  };
}

export async function baseUsdcAttributionHandler(request, env, { fetcher = fetch } = {}) {
  if (request.method !== "GET") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
  const expected = String(env?.GEOMACRO_COMMERCE_LEDGER_TOKEN ?? "").trim();
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/, "") ?? "";
  if (expected.length < 32 || !secureEqual(token, expected)) {
    return json({ ok: false, error: "USDC_ATTRIBUTION_UNAUTHORIZED" }, 401);
  }
  const url = new URL(request.url);
  const lookback = Number(url.searchParams.get("lookback_blocks") ?? "5000");
  const fromBlock = url.searchParams.has("from_block") ? Number(url.searchParams.get("from_block")) : undefined;
  const toBlock = url.searchParams.has("to_block") ? Number(url.searchParams.get("to_block")) : undefined;
  try {
    const { from_block, to_block, transfers } = await fetchBaseUsdcTransfers({
      fromBlock,
      toBlock,
      lookbackBlocks: lookback,
      rpcUrl: env?.BASE_RPC_URL || BASE_RPC_URL,
      fetcher,
    });
    const summary = await attributeBaseUsdcTransfers(env?.DB, transfers);
    return json({ ok: true, from_block, to_block, ...summary }, 200);
  } catch (err) {
    return json({ ok: false, error: String(err?.message || "BASE_USDC_ATTRIBUTION_FAILED") }, 503);
  }
}
