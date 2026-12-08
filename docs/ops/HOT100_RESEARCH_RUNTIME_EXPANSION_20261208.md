# HOT100 Research Runtime Expansion

Status: code/readback implementation only. This document does not claim that the production Worker has HOT100 enabled or that all 100 countries have verified evidence coverage.

## Scope

- HOT50 and NEXT50: 100 countries.
- Categories: GEOPOLITICS, MACRO_FX, CRITICAL_MINERALS.
- Total country/category cells: 300.
- With the current bounded tick, HOT50 rotates 2 cells per minute and NEXT50 rotates 3 cells per minute when HOT100 is enabled.
- NEXT50 Google News probing is metadata-only discovery. An index hit is not an original source, independent corroboration, a licence, a signed GRO, or a customer-deliverable.

## Fail-closed default

`RISK_STREAM_HOT100_ENABLED` defaults to `0`. The runtime readback reports `research_flags.hot100_research_enabled` separately from Hot50 readiness. The general Hot50 `ready` value does not imply HOT100 is enabled.

## Owner-only activation

1. In GitHub repository Settings → Secrets and variables → Actions → Variables, set the non-secret variable `RISK_STREAM_HOT100_ENABLED` to `1`.
2. Dispatch the protected `Deploy D1 Control Plane` workflow on exact `main`.
3. Supply the separate confirmation `ENABLE_HOT100_RESEARCH_NO_FUNDS` in `hot100_runtime_confirmation`. Existing Hot50 and Stage2 confirmations remain required.
4. The workflow validates the setting, deploys the exact source SHA, then checks the authenticated runtime readback against the expected HOT100 flag.

If the variable is `0` or absent, the deployment keeps HOT100 disabled and readback must report `false`.

## What activation does not authorize

- No payment, checkout, commercial release, certified Risk Index, or customer delivery.
- No change to `GEOMACRO_COMMERCIAL_STREAM_RELEASE`, `RISK_STREAM_CANARY_HOLD_CLEARED`, or `RISK_STREAM_SEVEN_DAY_ARCHIVE_APPROVED`.
- No paid sources, new infrastructure, or automatic source-rights approval.

## Evidence required after activation

A `hot100_research_enabled: true` runtime flag proves configuration only. It does not prove that 300 cells were successfully refreshed. Verify the exact deployed SHA, tick counters, D1 write/readback receipts, country/category coverage, source clocks, independent-original rights, and signed-GRO status before claiming coverage or selling a tier.
