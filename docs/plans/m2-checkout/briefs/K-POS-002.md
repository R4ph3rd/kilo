# Task brief: K-POS-002 Sale, refund, drawer and Z commands

- Module: pos. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m2-checkout.md, wave 2.

## Read first
CLAUDE.md (invariants 1, 2, 3, 6, 10), docs/plans/m2-checkout.md (defaults), docs/modules/pos.md, packages/core/src/pos/** (K-POS-001), packages/core/src/devices/** (K-PLT-015), packages/db/src/kilo/{commands,state,queries}.ts, packages/db/src/sync/**.

## Owned paths
`packages/db/src/**`, plus `packages/core/src/**` only to add a missing type (list it in your report).

## Requirements
- Commands in `createKilo`, all offline, each appended in one `appendMany`:
  - `completeSale(draft)`: price the draft with the core rules, then append `sale.completed` and one `stock.moved` (reason `sale`) per allocation. Prices come from the frozen snapshot (invariant 3). Ticket number: sequential per device and business day. Business day: Europe/Paris, after the last Z.
  - `abandonTicket(draft)`: appends `sale.abandoned` when the draft has lines. FISCAL.
  - `refund(saleId, lines, method)`: appends `sale.refunded`, and `stock.moved` (reason `return`) back to the allocated lots. Validated by core.
  - `openDrawer(reason)`, `setManualPrice(productId, priceTtcMicros)` (manager: appends `price.proposed` then `price.validated`, origin `manual`), `createContainer(name, tareGrams)`.
  - `closeDay(countedCashMicros, openingFloatMicros)`: appends one `day.closed` per device and business day, with the core Z totals and the chain head hash. A second Z for the same day is rejected. FISCAL.
- Queries:
  - `ticket(id)` and `ticketByNumber(day, n)`;
  - `salesOfDay(day)`;
  - `zPreview(day)`;
  - `refundableLines(saleId)`;
  - `priceOf(productId)` (current snapshot);
  - `stockState(productId)`: `ok`, `low` (under the threshold, or under one day of average sales over 14 days) or `out`;
  - `catalogue(categoryId?, search?)`, with stock state.
- Held tickets: a `DraftStore` port in db, with memory and IndexedDB implementations (a separate object store, not the event log). Methods: `hold(draft)`, `list()`, `resume(id)` (removes the draft from the list; it is not a business write).
- Role checks through `can` (cashier: sale, refund, drawer; manager: plus price, Z).
- Tests:
  - every command and every rejection;
  - replay `analytics/fixtures/sales_day.json` (K-ANA-003). The Z must equal the expected one, with a zero cash gap and the expected stock per lot. Write a loader that skips with a clear message if the fixture is missing, and tell the orchestrator;
  - performance: a 50-line `completeSale` takes under 500 ms on one year of synthetic data;
  - 4 h offline: one device records a day of sales with no transport, then syncs through `InProcessTransport` to the server app. No event is lost or duplicated, and the chain verifies on the server;
  - property test: no command updates or deletes an event (invariant 1).

## Acceptance
`pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test`, `pnpm -r typecheck`, `pnpm lint`, prettier check exit 0.

## Report
Commit `K-POS-002: sale, refund, drawer and Z commands` (no push). Agent-report format with CONTRACTS (createKilo additions, DraftStore).
