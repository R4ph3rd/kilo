# Task brief: K-RCV-001 Scan decoding, matching cascade and lot rules (pure core)

- Module: receiving
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m1-receiving.md, wave 1

## Goal

Pure, deterministic receiving rules in `packages/core/src/receiving/`: decode any scanned string, run the matching cascade against an injected catalogue snapshot, and validate a delivery line against the lot rules.

## Read first

1. CLAUDE.md
2. docs/modules/receiving.md
3. docs/specs/mvp-spec.md « Module 1 »
4. packages/core/src/types/entities.ts, packages/core/src/events/types.ts

## Owned paths

`packages/core/src/receiving/**` and its export lines in `packages/core/src/index.ts`. You may add fields to entity/event types in `packages/core/src/types/` and `events/` only additively (no rename/removal) and list them in CONTRACTS.

## Deliverables

- `decode.ts`: `decodeScan(raw: string): DecodedScan` with `kind: 'ean8'|'ean13'|'upca'|'gtin14'|'gs1'|'qr'|'internal'|'unknown'`, `gtin?` (normalised to 14 digits), `lot?`, `expiry?: {date: 'YYYY-MM-DD', kind: 'DLC'|'DDM'}` (AI 17 = DLC use-by, AI 15 = DDM best-before; day 00 = last day of month), `netWeightGrams?` (AI 310n, n = decimals: kg → grams, exact integer), `raw`, `errors[]`. Handle: symbology identifiers `]C1`, `]e0`, `]d2`, `]Q3`; GS separator `\x1d` and the common HID substitutions (`<GS>`, `|`, `~`), parenthesised human-readable form `(01)…(10)…`; fixed-length AIs vs variable-length (10 up to 20 chars ends at GS or end); check digit validation for GTINs (invalid → error, kind unknown). Internal bin QR codes `KILO-BIN:<id>` → kind `internal` with `binId`. Weighed in-store labels: EAN-13 prefix 2 (20-29) with embedded price or weight — decode `embedded: {type:'price'|'weight', itemCode, value}` using a configurable layout (default `2IIIIIPPPPPC`, price in cents → micros; weight layout `2IIIIIWWWWWC` in grams). Strict input validation: max length 128, printable ASCII + GS only.
- `match.ts`: `matchScan(decoded, ctx): MatchResult` where `ctx` has `supplierId`, `aliases` (code → supplierProductId, supplierId), `supplierProducts` (with gtin, supplierId, productId, packSize), `products`. Steps, stop at first: 1 `alias` (exact raw code or GTIN alias for this supplier); 2 `gtin-other-supplier` (product recognised, propose new SupplierProduct for this supplier, requires confirmation); 3 `off-lookup` (returns `{step:'lookup', gtin}` for the caller to query Open Food Facts — core does no I/O); 4 `create` (minimal form). If several supplier products for this supplier share the GTIN with different pack sizes and the code carries no weight → `{step:'choose-pack', options}`. With AI 310x weight → pick the pack whose net quantity matches, else choose-pack.
- `lot.ts`: `internalLotId({date, supplierCode, productCode})` stable format `YYYYMMDD-SUP-PROD` (uppercase, sanitised, max 20); `validateLine(line, product)` → list of blocking errors: packaged product requires lot AND (DLC or DDM) (invariant 9); produce without lot gets internal lot (not an error); bulk requires a bin when `toBin` is set; quantities > 0; price ≥ 0; expiry not before reception date is a warning (not blocking).
- `matching-rate.ts`: `matchingRate(results)` share of lines matched automatically (alias or gtin-other-supplier confirmed counts as automatic? — count only `alias` as automatic; report both numbers).
- Exhaustive unit tests: GS1 samples (with and without GS, with symbology prefix, parenthesised), bad check digits, AI 17 with day 00, AI 3102/3103, length overflow, malicious input (control chars, 10 KB string), cascade every branch, pack-size choice, invariant 9 blocking.

## Acceptance criteria

1. `pnpm --filter @kilo/core test typecheck` exit 0, with ≥ 60 receiving tests.
2. `pnpm lint` exit 0.

## Escalate if

A parcel code type cannot be handled. Schema change that would affect the fiscal chain.

## Report

Commit `K-RCV-001: scan decoding, matching cascade, lot rules` (no push). Agent-report format.
