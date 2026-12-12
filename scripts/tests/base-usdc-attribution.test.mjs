import test from "node:test";
import assert from "node:assert/strict";
import {
  BASE_USDC_RECIPIENT,
  attributeBaseUsdcTransfers,
  baseUsdcAttributionHandler,
} from "../../workers/control-plane/src/base-usdc-attribution.mjs";

const TOKEN = "a".repeat(40);

function makeMockDb({ packRows = [], callRows = [], walletRows = [] } = {}) {
  return {
    prepare(sql) {
      const run = async () => {
        if (sql.includes("customer_usdc_pack_transfers")) return { results: packRows };
        if (sql.includes("usdc_pay_per_call_receipts")) return { results: callRows };
        if (sql.includes("customer_wallet_addresses")) return { results: walletRows };
        return { results: [] };
      };
      return {
        bind() {
          return { all: run };
        },
        all: run,
      };
    },
  };
}

test("rejects unauthorized requests with 401", async () => {
  const req = new Request("https://cp.geomacro.live/v1/store/base-usdc-attribution");
  const res = await baseUsdcAttributionHandler(req, { GEOMACRO_COMMERCE_LEDGER_TOKEN: TOKEN });
  assert.equal(res.status, 401);
});

test("classifies pack, pay-per-call, registered unclaimed, and unattributed transfers", async () => {
  const db = makeMockDb({
    packRows: [{ tx_hash: "0x" + "1".repeat(64), user_id: "u1", sku: "risk-gate-small", receipt_id: "r1" }],
    callRows: [{ tx_hash: "0x" + "2".repeat(64), request_id: "req1", tier: "basic_focused" }],
    walletRows: [{ user_id: "u2", wallet_address: "0x" + "b".repeat(40) }],
  });

  const transfers = [
    { tx_hash: "0x" + "1".repeat(64), block_number: 100, payer: "0x" + "a".repeat(40), amount_atomic: "15000000", amount_usdc: "15.000000" },
    { tx_hash: "0x" + "2".repeat(64), block_number: 101, payer: "0x" + "c".repeat(40), amount_atomic: "50000", amount_usdc: "0.050000" },
    { tx_hash: "0x" + "3".repeat(64), block_number: 102, payer: "0x" + "b".repeat(40), amount_atomic: "30000000", amount_usdc: "30.000000" },
    { tx_hash: "0x" + "4".repeat(64), block_number: 103, payer: "0x" + "d".repeat(40), amount_atomic: "250000", amount_usdc: "0.250000" },
  ];

  const out = await attributeBaseUsdcTransfers(db, transfers);
  assert.equal(out.recipient, BASE_USDC_RECIPIENT);
  assert.equal(out.total_transfers, 4);
  assert.equal(out.total_usdc, "45.300000");
  assert.equal(out.counts.PACK_TRANSFER_MATCHED, 1);
  assert.equal(out.counts.PAY_PER_CALL_MATCHED, 1);
  assert.equal(out.counts.REGISTERED_WALLET_UNCLAIMED, 1);
  assert.equal(out.counts.UNATTRIBUTED_ONCHAIN_TRANSFER, 1);
  assert.equal(out.records[2].attribution.matched_pack_sku, "risk-gate-standard");
  assert.equal(out.records[3].attribution.matched_x402_tier, "complex_full");
});

test("handler fetches Base eth_getLogs and reconciles against D1", async () => {
  const txHash = "0x" + "9".repeat(64);
  const payerTopic = "0x" + "0".repeat(24) + "e".repeat(40);
  const amountHex = "0x" + (50000n).toString(16).padStart(64, "0");
  const fetcher = async (_url, init) => {
    const body = JSON.parse(init.body);
    if (body.method === "eth_blockNumber") return Response.json({ jsonrpc: "2.0", id: 1, result: "0x100" });
    if (body.method === "eth_getLogs") {
      return Response.json({
        jsonrpc: "2.0",
        id: 1,
        result: [{
          transactionHash: txHash,
          blockNumber: "0x100",
          topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", payerTopic, "0x0"],
          data: amountHex,
        }],
      });
    }
    throw Error("unexpected rpc");
  };

  const db = makeMockDb({ callRows: [{ tx_hash: txHash, request_id: "req9", tier: "basic_focused" }] });
  const req = new Request("https://cp.geomacro.live/v1/store/base-usdc-attribution?lookback_blocks=10", {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  const res = await baseUsdcAttributionHandler(req, { GEOMACRO_COMMERCE_LEDGER_TOKEN: TOKEN, DB: db }, { fetcher });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.counts.PAY_PER_CALL_MATCHED, 1);
  assert.equal(data.total_usdc, "0.050000");
});
