# Task brief: K-POS-021 Dynamic tile scoring and zone selection (core)

- Module: pos. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 1. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md (invariants 7, 8), docs/modules/pos.md, spec "Module 2 : caisse dynamique", analytics/README.md "Rule interpretations" 2 to 11, analytics/src/kilo_analytics/scoring.py, analytics/fixtures/scoring_vectors.json. K-ANA-005 extends the vectors in parallel (stock rules, low stock, zone sizes): pick its file up when it lands on origin.

## Owned paths
`packages/core/src/pos/` (new `score.ts` and tests), `packages/core/src/index.ts` exports.

## Requirements
- Pure functions, exact arithmetic (bigint rationals or integer ppm, never floats): popularity (14 complete days, last 3 weighted 2, normalised per category over eligible products, weekday factor when history > 56 days, clamped [0.5, 2]), arrival (1 - h/72 clamped), clearance (threshold by category class fresh 3 days, dry 10 days, linear), cold start (< 14 days: arrival-order rank), score with weights as parameters (default 0.5/0.3/0.2), eligibility (stock > 0), `selectDynamic(inputs, params)` returning ordered tiles with their reason (top, new, expiring: the dominant component) and `lowStock(product, stats, params)`.
- A `DynamicParams` type with defaults (weights, zone size 18 allowed 12 to 18, thresholds per class, low-stock rule) and a validator returning errors for bad values (weights negative or not summing to 1, size out of range).
- Inputs are aggregated daily quantities, not raw sale lines (performance).

## Acceptance
`pnpm --filter @kilo/core test`: every case of `scoring_vectors.json` passes exactly (all kinds present on the branch when you commit); property tests: an out-of-stock product is never selected (invariant 8); same inputs give the same selection; changing only the weights never selects an ineligible product. Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with the exported contract.
