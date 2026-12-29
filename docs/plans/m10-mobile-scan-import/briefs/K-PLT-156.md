# K-PLT-156 Sales history import

- Owner: backend-builder, sonnet, wave 2, after K-PLT-151. Paths: `packages/core/`, `packages/db/`, `docs/modules/platform.md`, `docs/modules/pos.md`.
- Human decision, 2026-12-29: sales history from the previous till must be importable. FISCAL: these are not Kilo tickets.

## Deliver

1. Event `sales_history.imported`, one per source and day: `{ source, importId, day, ticketCount?, rows: [{ productId | null, externalId?, label, quantity, unit, totalTtcMicros, vatBps? }] }`, with a closed payload guard. No customer, cashier or payment field. A row matching no product is kept with `productId: null` and its label: revenue is never dropped silently.
2. Input at ticket-line level or already aggregated per day; aggregation is done here. Days are Europe/Paris. Refunds are negative. Reuse the CSV parser, mapping and issues of K-PLT-151. A date and time column is accepted; ambiguous dates are issues.
3. Dry run: period, days, revenue per month, unmatched articles, rejected lines, days overlapping Kilo sales. Totals are shown so the store can compare them with its former reports.
4. Idempotent: identical content for a (source, day) writes nothing. Changed content writes a new event, and the same latest one wins on every device. Append-only.
5. Days on which the store already has Kilo sales are reported and excluded unless explicitly included.
6. Uses: grid scoring (`packages/db/src/kilo/grid.ts`, sales aggregation and first activity day) reads imported history plus Kilo sales with no double count, and the scoring rules themselves do not change. A query `importedSalesHistory({ from, to })` gives totals per month and per product.
7. Exclusions proven by test: ticket numbering, signatures, `netByDevice`, X, Z, monthly closures, grand totals, refunds, stock and FEFO are byte-identical with and without imported history. The fiscal audit passes and does not count these events as sales. Backup and restore keep them.
8. Volume: 3 years, 300 days a year, 300 products a day. Report event sizes, import time, app load time and any sync payload limit reached.

9. Product ids are resolved through `KiloState.externalRefs`, then GTIN, then item code, as in K-PLT-151. An imported sales history never makes a catalogue plan stale.
10. Small gap left by K-PLT-151: a command to set the allergens of an existing product (append-only `product.updated`), with « aucun allergène » as an explicit choice, clearing `allergensUnknown`; and a query listing the products whose allergens are not given.

## Acceptance

Core and db tests, typecheck, lint. Invariant 7: an import during an open ticket does not reorder the grid.
