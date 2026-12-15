# Task brief: K-POS-001 Pure ticket rules

- Module: pos. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m2-checkout.md, wave 1.

## Read first
CLAUDE.md (invariants 3, 4, 5, 6), docs/plans/m2-checkout.md (decisions and defaults), `VECTORS.md` (this folder), docs/modules/pos.md, packages/core/src/{money,quantity}.ts, types/entities.ts (Sale, SaleLine, LotAllocation, PaymentMethod), events/types.ts, receiving/decode.ts (weighed-label `embedded`).

## Owned paths
`packages/core/src/**` (new `pos/` folder, plus entity and event type additions).

## Requirements
- `pos/line.ts`: build a priced line from each kind in VECTORS.md. Weight lines take the scale's gross grams and a tare, compute net = gross − tare and never alter gross. Errors are codes, not exceptions.
- `pos/ticket.ts`: ticket totals with line and ticket discounts, cancelled lines excluded, VAT breakdown per rate, payments (cash, card, cheque) and change from cash only, errors as in VECTORS.md.
- `pos/allocate.ts`: FEFO allocation over lots (earliest DLC/DDM first, then oldest reception). Products sold from a bulk bin draw from the lot of the latest fill (invariant 6). A shortfall goes to the last lot in FEFO order and the allocation is flagged `oversold`. Return the allocations, not stock moves.
- `pos/refund.ts`: validate refund lines against the sold quantities minus earlier refunds. Each refund amount is pro rata to the paid line total, half up to the cent.
- `pos/closing.ts`: Z totals from a list of sales and refunds (per method, per VAT rate, counts, cash expected given an opening float).
- Types:
  - add `'cheque'` to PaymentMethod;
  - add to Sale: `ticketNumber`, `deviceId`, `businessDay`, `cancelledLines`, `discounts`, `vat` breakdown, `changeMicros`, `cashierId`;
  - add `oversold?` on LotAllocation;
  - add event `sale.abandoned` (register it in `KILO_EVENT_TYPES`);
  - extend the `day.closed` payload with the Z totals.
  Mark the Z and `sale.abandoned` code with a `// FISCAL` comment.
- Tests:
  - all vectors in `analytics/fixtures/checkout_vectors.json` pass. If K-ANA-003 has not landed yet, write the test against the format with your own 10 cases and keep a loader that picks up the fixture when present;
  - property tests: invariant 4 (net + tare = gross, the weight input is never mutated) and allocation conservation (the sum of allocations equals the line quantity).

## Acceptance
`pnpm --filter @kilo/core test`, `... typecheck`, `pnpm lint`, prettier check exit 0 (separately). Existing db/desktop typecheck still passes (`pnpm -r typecheck`).

## Report
Commit `K-POS-001: pure ticket rules, FEFO allocation, Z totals` (no push). Agent-report format with CONTRACTS (exported functions and types).
