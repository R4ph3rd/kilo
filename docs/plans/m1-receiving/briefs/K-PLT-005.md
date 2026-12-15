# Task brief: K-PLT-005 Receiving data layer: commands, projections, traceability queries

- Module: platform (+ receiving)
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m1-receiving.md, wave 2

## Goal

A typed domain API in `packages/db` that the UI calls: commands validate with `@kilo/core` rules and append events; projections rebuild state from the event log; queries answer the traceability register and recalls. This is the only way the UI touches data.

## Read first

1. CLAUDE.md (invariants 1, 6, 9, 10; money and quantity conventions)
2. docs/modules/receiving.md and docs/modules/platform.md
3. packages/db/src/index.ts (EventStore, projections) and packages/core/src/events/types.ts
4. packages/core/src/receiving/index.ts (decodeScan, matchScan, validateLine, internalLotId)
5. analytics/fixtures/store_month_bulk.json and analytics/README.md « Synthetic data »

## Owned paths

`packages/db/src/**`; additive changes to `packages/core/src/types/**` and `packages/core/src/events/**` (list in CONTRACTS; FISCAL flag if the chain format changes — it must not).

## Deliverables

- `src/kilo/state.ts`: one `KiloState` projection (catalogue: suppliers, products, supplierProducts, codeAliases; deliveries with lines and status; lots with remaining qty; containers (bins) with current fill/lot; stock per lot and per product; price snapshots placeholder; users). Incremental `apply(event)` + full rebuild; deterministic.
- `src/kilo/commands.ts`: `createKilo({ store, clock, actor })` returning an object with:
  - catalogue: `createSupplier`, `createProduct` (allergens required, may be empty list explicitly), `createSupplierProduct`, `addCodeAlias`.
  - receiving: `openDelivery({supplierId, number, date})`, `scan(deliveryId, raw)` → decoded + match result + prefilled line proposal (uses core); `addLine(deliveryId, line)`; `updateDraftLine` is allowed ONLY on an open delivery's draft lines and is itself an event (`delivery.line_added` with `replaces` id — never mutate); `validateDelivery(deliveryId)` → blocking errors (invariant 9) or emits in one `appendMany`: lots (`lot.created`, internal lot when produce without lot), `stock.moved` reception, `code_alias.created` for newly associated codes, purchase price update (`supplier_product` price event), `label.queued` for shelf labels, `delivery.validated`.
  - bins: `createContainer({code, label, tareGrams?})`, `fillContainer({containerId, lotId, qty})` → `container.filled`; a new fill closes the previous lot on that bin (state records `closedAt`).
  - stock: `recordLoss({lotId, qty, reason})`, `recordInventory({productId, lotId?, countedQty})` → `stock.moved` with the signed difference.
- `src/kilo/queries.ts`: `register(filter {productId?, supplierId?, lotNumber?, from?, to?})` rows; `traceLot(lotId)` downward: reception, fills, sales (from `sale.completed` lines with that lot), losses, remaining stock and in bins; `traceSale(productId, day)` upward: lots and suppliers; `dlcAlerts(today, thresholdDays=3)`; `stockByProduct()`; `registerCsv(filter)` (RFC 4180, `;` separator for French Excel, UTF-8 BOM, dates JJ/MM/AAAA, quantities in kg with comma decimals).
- FEFO allocation helper in core is M2; for traceLot use the lots recorded on sale lines.
- Performance: build a test that loads the synthetic 30-day bulk sample (and, if present, `analytics/out/store_year_bulk.jsonl.gz`, skipping with a message if absent) as events into `MemoryEventStore`, then `traceLot` must answer in < 1 s for the month sample (< 30 s for the year). Keep an index lotId → event positions in the projection.
- Tests per command (happy path + every blocking error), event-count assertions, projection rebuild equals incremental, no update/delete APIs exist, CSV snapshot.

## Acceptance criteria

1. `pnpm --filter @kilo/db test` and `pnpm --filter @kilo/db typecheck` exit 0 (run separately).
2. `pnpm --filter @kilo/core test` still green; `pnpm lint`, `pnpm exec prettier --check .` exit 0.

## Escalate if

A change to the hash/chain format (FISCAL). A needed dependency.

## Report

Commit `K-PLT-005: receiving data layer and traceability queries` (no push). Agent-report format with the full `createKilo` API in CONTRACTS.
