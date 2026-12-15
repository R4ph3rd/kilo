# Task brief: K-PLT-002 Core contracts and hash-chained event store

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m0-foundations.md, wave 2

## Goal

Publish the typed contracts every module builds on: money and quantity arithmetic without floats, domain entity types from the spec data model, business event types, and an append-only, hash-chained event store with chain verification and projections plumbing.

## Read first

1. CLAUDE.md (conventions, invariants 1, 3, 10)
2. docs/modules/platform.md
3. docs/specs/mvp-spec.md « Architecture technique recommandée » and « Modèle de données »

## Owned paths

`packages/core/src/**`, `packages/db/src/**` (and their tests). You may add `idb` and `fake-indexeddb` (dev) to `packages/db/package.json`; nothing else.

## Deliverables

packages/core
- `money.ts`: `Micros` branded integer type (1e-6 EUR), constructors from decimal strings (`"38.00"`, `"6,30"`), `formatEur` is NOT here (UI uses design-system `eur`); exact arithmetic via BigInt-based helpers: add, sub, mulRatio(a, num, den, rounding), divide with explicit rounding mode (`up`, `down`, `halfEven`), `roundUpToStep(micros, stepMicros)`. Throw on non-safe integers. No float arithmetic anywhere (a test greps the source for `parseFloat`/`* 0.` patterns is optional; at least document).
- `quantity.ts`: `Grams`, `MilliUnits` branded integers; VAT `Bps` basis points (550 = 5.5 %); rates as `Bps` too (margin 3500 = 35 %).
- `types/entities.ts`: Supplier, Product (sale unit `kg`|`piece`, vatBps, allergens, defaultOrigin, dlcKind `DLC`|`DDM`|`none`, category, packaged|produce|bulk kind), SupplierProduct, CodeAlias, Delivery, DeliveryLine, Lot, Container, ContainerFill, PriceRule, PriceSnapshot, Sale, SaleLine, PosLayout, PosTile, LabelTemplate, PrintJob, User (role manager|cashier|receiver). IDs are string ULID-like; provide `newId()` using `crypto.randomUUID()`.
- `events/types.ts`: discriminated union `KiloEvent` with `type`, `id`, `storeId`, `deviceId`, `seq` (per device), `at` (UTC ISO), `actor`, `payload`, plus chain fields `prevHash`, `hash`. Event types at least: supplier.created, product.created, product.updated, supplier_product.created, code_alias.created, delivery.opened, delivery.line_added, delivery.validated, lot.created, container.created, container.filled, stock.moved (reason reception|sale|loss|inventory|return), price.proposed, price.validated, price.rejected, sale.completed (lines with frozen prices and allocated lots), sale.voided_line is NOT an event (voids happen before completion), sale.refunded (return), cash.drawer_opened, day.closed (Z), month.closed, label.queued, label.printed, user.created, settings.changed, correction.recorded. Payload types fully typed.
- `events/hash.ts`: canonical JSON serialisation (sorted keys, no whitespace) and `hashEvent(prevHash, eventWithoutHash)` = SHA-256 hex via WebCrypto (`globalThis.crypto.subtle`, works in Node 22 and browsers). Genesis prevHash = 64 zeros.
- `index.ts` re-exports.

packages/db
- `EventStore` interface: `append(draft): Promise<KiloEvent>` (assigns seq, at, prevHash, hash atomically, serialised through a queue so concurrent appends never fork the chain), `appendMany`, `all()`, `since(cursor)`, `byType`, `head()`, `verify(): Promise<{ok:true}|{ok:false, brokenAt:number, reason}>`, `importRemote(events)` (idempotent by id; remote events from other devices are stored in a separate per-device chain, each device's chain verified independently; duplicates ignored; out-of-order tolerated).
- No update or delete methods exist (invariant 1, 10). Add a test that the interface has no such methods and that tampering with any stored event's payload makes `verify()` fail at that index.
- Implementations: `MemoryEventStore` and `IndexedDbEventStore` (via `idb`; tests with `fake-indexeddb`).
- `projections.ts`: a minimal `Projection<S>` contract (`initial`, `apply(state, event)`) and `project(store, projection)`; plus a `StockProjection` stub keyed by lot (quantity from stock.moved) with tests. Real projections come in M1.
- Tests: chain of 1 000 events verifies; tamper detection; concurrent appends; importRemote with duplicates, delays, reordering.

## Acceptance criteria

1. `pnpm --filter @kilo/core test typecheck` exits 0.
2. `pnpm --filter @kilo/db test typecheck` exits 0.
3. `pnpm lint` exits 0.

## Out of scope

UI, server, receiving/pricing logic (later milestones).

## Escalate if

Another dependency is needed. Anything FISCAL beyond the chain itself (signing keys, closures format): note it as FISCAL in the report.

## Report

Commit as `K-PLT-002: core contracts and hash-chained event store` (no push). Agent-report format.
