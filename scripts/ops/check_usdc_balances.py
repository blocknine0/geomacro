import json
import urllib.request

WALLET = "0x95ba71d21c41bda8bba9533f96d25f793e4137b5"
CHAINS = [
    ("Base (8453)", "https://mainnet.base.org", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"),
    ("Polygon (137)", "https://polygon-bor-rpc.publicnode.com", "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359"),
    ("Arc Mainnet (5042)", "https://rpc.mainnet.arc.io", "0x3600000000000000000000000000000000000000"),
    ("X Layer (196)", "https://rpc.xlayer.tech", "0x74b7F16337b8972027F6196A17a631aC6dE26d22"),
]

data_hex = "0x70a08231" + WALLET[2:].lower().zfill(64)
total = 0.0
for name, rpc, usdc in CHAINS:
    try:
        payload = json.dumps({
            "jsonrpc": "2.0", "id": 1, "method": "eth_call",
            "params": [{"to": usdc, "data": data_hex}, "latest"],
        }).encode()
        req = urllib.request.Request(
            rpc, data=payload,
            headers={"Content-Type": "application/json", "User-Agent": "geomacro-balance-check"},
        )
        with urllib.request.urlopen(req, timeout=8) as r:
            res = json.loads(r.read().decode())
        bal = int(res.get("result", "0x0"), 16) / 1e6
        total += bal
        print(f"{name:22s}: ${bal:.6f} USDC")
    except Exception as e:
        print(f"{name:22s}: ERROR ({e})")
print(f"{'TOTAL':22s}: ${total:.6f} USDC")
