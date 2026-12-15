# Task brief: K-PLT-017 Incremental remote import and payload validation

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m2-checkout.md, wave 2 (after K-POS-002).

## Read first
docs/reviews/m0-foundations-round-3.md (F2), packages/db/src/event-store.ts (`importRemote`, `validateEventShape`), memory-store.ts, indexeddb-store.ts, packages/core/src/events/**.

## Owned paths
`packages/db/src/**`, `packages/core/src/events/**`.

## Requirements
- `importRemote` no longer reads the whole log. It uses per-device heads and an id index, which work in both stores. The behaviour does not change; all existing tests stay green.
- Per-type payload validation, with a type guard per event type, for: `sale.completed`, `sale.refunded`, `sale.abandoned`, `stock.moved`, `day.closed`, `price.validated`, `lot.created` and `delivery.line_added`. Checks: integers only for money and quantities, no floats, required ids. A malformed remote payload is rejected with a reason. A local append validates the same way.
- Benchmark test: import 5 000 remote events into a store that holds 50 000, under 2 s in memory.

## Acceptance
`pnpm --filter @kilo/db test`, `pnpm -r typecheck`, `pnpm lint`, prettier check exit 0.

## Report
Commit `K-PLT-017: incremental importRemote, payload validation` (no push). Agent-report format.
