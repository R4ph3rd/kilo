# Task brief: K-PLT-015 Device ports and simulators

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m2-checkout.md, wave 1.

## Read first
CLAUDE.md (invariant 4, hardware is a human gate), docs/modules/platform.md, docs/modules/pos.md, apps/desktop/src/app/print.tsx (current print pipeline).

## Owned paths
`packages/core/src/devices/**`, `packages/db/src/devices/**`, plus export lines in both index files.

## Requirements
- Core ports:
  - `ScaleReader`: `subscribe(listener: (r: {grams: Grams; stable: boolean; at: string}) => void): () => void`, plus `status: 'connected'|'disconnected'`;
  - `TicketPrinter`: `print(doc: TicketDocument) => Promise<'printed'|'unavailable'>`;
  - `CashDrawer`: `open(reason) => Promise<'opened'|'unavailable'>`.
  Add a `TicketDocument` model (lines, totals, VAT, payments, ticket number, store header). Use no DOM types.
- Db simulators:
  - `SimulatedScale`, with `setWeight(grams)`, `settle()` and `unsettle()`;
  - `SimulatedDrawer`;
  - `MemoryTicketPrinter`, which records the documents it was asked to print.
- Invariant 4: the reading delivered is exactly the reading set. Add a property test over random grams, and test that the simulator never rounds.
- No real driver and no new dependency.

## Acceptance
`pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test`, `pnpm -r typecheck`, `pnpm lint`, prettier check exit 0.

## Report
Commit `K-PLT-015: scale, printer and drawer ports with simulators` (no push). Agent-report format with CONTRACTS.
