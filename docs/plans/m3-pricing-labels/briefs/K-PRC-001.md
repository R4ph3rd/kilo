# Task brief: K-PRC-001 Price engine in core

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 1. Branch: kilo/m3-pricing-labels.

## Goal
A pure, integer-micro price engine in `packages/core/src/pricing/` that reproduces every case of `analytics/fixtures/pricing_vectors.json`.

## Read first
1. CLAUDE.md (invariant 5; money in integer micros, never floats; VAT in basis points)
2. docs/modules/pricing-labels.md
3. docs/specs/mvp-spec.md "Module 3"
4. analytics/fixtures/pricing_vectors.json and analytics/src/kilo_analytics/pricing.py (reference)
5. packages/core/src/money.ts (`roundUpToStep`, `divRound`, `mulRatio`, `applyBps`)

## Owned paths
`packages/core/src/pricing/` (new), `packages/core/src/index.ts` (export), `packages/core/src/types/` (additive types only).

## Requirements
- Functions (pure, typed results with error codes, no exceptions for business errors): unit cost from a parcel (price HT, approach rate, net quantity in grams or milli-units, loss rate); selling price HT and TTC from cost, target margin (bps) and VAT (bps); round up to the store step; real margin after rounding; floor minimum price TTC; `resolveRule(product, category, store)` → effective {target, floor, step}; `costChangeProposes(old, new)` (> 3 %, exactly 3 % does not propose).
- Rates as basis points (or a documented finer unit if bps cannot express a vector exactly — explain). Use bigint intermediates; round only where the reference rounds.
- Tests: every fixture case passes exactly (loader reads the JSON; it will grow to 100+ when K-ANA-004 lands, so do not hard-code the count); the 2 spec golden examples as named tests; a property test over random parcels: real margin after rounding ≥ target, rounded price is a multiple of the step and ≥ computed price.

## Acceptance
`pnpm --filter @kilo/core test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`.

## Out of scope
db, UI, labels (K-PRC-002), the analytics fixture itself (K-ANA-004 owns it).

## Escalate if
A fixture value cannot be reproduced without floats, or contradicts the spec examples.

## Report
docs/harness/templates/agent-report.md, with CONTRACTS (exported signatures).
