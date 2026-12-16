# Task brief: K-POS-022 Dynamic grid data layer (db)

- Module: pos. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 2. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md (invariants 7, 8), docs/modules/pos.md, the plan (K-POS-022 row, decision 6), K-POS-021 contract in `packages/core/src/pos/score.ts` (`scoreProducts`, `selectDynamic`, `lowStock`, `DynamicParams`, `DEFAULT_DYNAMIC_PARAMS`, `validateDynamicParams`, `ScoreInputs`), `packages/db/src/kilo/` state, queries, settings, refunds (`RefundableLine`), `synthetic.ts` and `year-perf.test.ts`.

## Owned paths
`packages/db/`, `packages/core/` (types only if needed). K-PLT-036 runs in parallel on closures, keys and Z in `packages/db`: keep to grid, settings of the grid, stock flags and refund lines.

## Requirements
- Build `ScoreInputs` from the projection: per product category and DLC class (fresh or dry from the category), stock quantity, 14 complete days of sold quantity (Paris days, excluding today), hours since the latest validated delivery, days to DLC of the current lot (latest bin fill for bulk, FEFO lot otherwise), weekday and daily averages, store history days.
- Store parameters as settings: `pos.dynamic.params` (JSON of `DynamicParams`, validated with `validateDynamicParams`, refused with `invalid_input` and the errors), product low-stock threshold (`Product.lowStockThreshold`, additive, set by a command, manager only).
- `recomputeGrid(trigger: 'opening'|'delivery'|'nightly')` appends `grid.computed { trigger, at, params, tiles: [{productId, reason, score}] }` (new additive event with payload guard). `validateDelivery` triggers it. `currentGrid()` returns the latest `grid.computed` (replay gives the same grid); `needsNightlyRecompute(at)` tells the UI when the latest computation is from a previous Paris day.
- `stockFlags()` per product: `ok | low | out` with the core `lowStock` rule.
- `RefundableLine.stockFlag` (additive) carried from the sale line's `no_price_snapshot` flag, for the Retours marker.
- Performance: `recomputeGrid` on the 1-year synthetic store under 500 ms (test like `year-perf.test.ts`, generous CI margin documented).

## Acceptance
`pnpm --filter @kilo/db test` with tests for each point, including: an out-of-stock product never in `currentGrid().tiles`; replay of the event log gives the same `currentGrid()`; a delivery appends `grid.computed` with trigger `delivery`. Plus `pnpm --filter @kilo/core test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with the contract.
