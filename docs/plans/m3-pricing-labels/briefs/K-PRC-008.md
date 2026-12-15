# Task brief: K-PRC-008 Validate a price against the parcel cost

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 3b. Branch: kilo/m3-pricing-labels.

## Goal
The Prix calculator (K-PRC-005) computes a cost from a parcel, but `setManualPrice(productId, priceTtcMicros)` takes cost and floor from the last known reference cost. The snapshot's cost and real margin are stale, and for a product never received the engine cannot check the floor. Let the caller pass the parcel cost.

## Read first
1. CLAUDE.md, docs/modules/pricing-labels.md
2. packages/db/src/kilo/pos-commands.ts (`setManualPrice`), price-commands.ts, pricing.ts; the K-PRC-004 label drafts appended on validation
3. packages/core/src/pricing/price.ts (`unitCost`, `floorPriceTtc`, `isPriceAccepted`, `resolveRule`)

## Owned paths
`packages/db/`, `packages/core/` (only if a pure helper is needed).

## Requirements
- `setManualPrice(productId, priceTtcMicros, opts?: { costMicros?: number })`. Existing callers keep the current behaviour. With `costMicros` (micro-euros per sale unit, positive integer, the cost already including loss and approach as computed by core), the `price.proposed` event carries that cost, the floor is checked against it (`below_floor` with `data.minimumMicros`), and the validated snapshot's cost and real margin use it.
- Invalid `costMicros` (not a positive safe integer) gives `invalid_input` and writes nothing.
- Labels are queued and bound exactly as today (K-PRC-004).
- No new event type: use existing optional fields, or add an optional field additively with its payload guard if one is missing.

## Acceptance
`pnpm --filter @kilo/db test` with tests: a product never received priced with a parcel cost keeps that cost in the snapshot and history (`costHistory` or `priceHistory`), a price under the floor computed from the parcel cost is refused with the minimum, the old two-argument call is unchanged. Plus `pnpm --filter @kilo/core test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Escalate if
The cost semantics conflict with `price.proposed` consumers (history, margin by week).

## Report
docs/harness/templates/agent-report.md with the final contract.
