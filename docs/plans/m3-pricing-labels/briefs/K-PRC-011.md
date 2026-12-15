# Task brief: K-PRC-011 Review round 1 fixes in pricing (db and core): F1, F3, F4, F6

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, review round 1 fixes. Branch: kilo/m3-pricing-labels.

## Read first
`docs/reviews/m3-pricing-labels-round-1.md` (F1, F3, F4, F6), CLAUDE.md, docs/modules/pricing-labels.md, `packages/core/src/pricing/price.ts`, `packages/db/src/kilo/commands.ts` (`proposeFor`), `price-commands.ts`, `pos-commands.ts`, `packages/db/src/users/roles.ts`.

## Owned paths
`packages/db/`, `packages/core/`. Coordinate: K-PRC-012 (another backend-builder) edits `fillContainer` in `commands.ts` in parallel; keep your `commands.ts` changes inside `proposeFor` and helpers near it.

## Requirements
- **F1:** grant `label.print` to the cashier role (spec `mvp-spec.md:53`: « Employé de caisse : encaissement, pesée, impression d'étiquettes »). Template save stays manager only. Update the role tests.
- **F3:** a cost change of exactly 3 % must not propose, whatever the half-even rounding of the two unit costs. Your choice between: (a) carry the exact unit cost as optional numerator/denominator on `price.proposed` (additive, with payload guard) and compare exact ratios, falling back to (b) for old events; or (b) treat a difference within the rounding error (1 micro on each side) as not above the threshold. Just above 3 % must still propose.
- **F4:** `computePrice`, `unitCost`, `floorPriceTtc` (and any pricing function with a `PricingResult`) return an error result on overflow instead of throwing `RangeError`. `setManualPrice` with an overflowing `costMicros` gives `invalid_input` and writes nothing; `proposeFor` never aborts a delivery validation on overflow (skip the proposal, or propose without it, and say which).
- **F6:** `setManualPrice` and `adjustProposal` refuse a price that is not in whole cents (`invalid_input`). A price off the store step but in whole cents stays accepted (manager choice; the human is asked in the packet).

## Acceptance
`pnpm --filter @kilo/db test && pnpm --filter @kilo/core test` with new tests: cashier can print and queue labels but not save templates; the lentils probe (loss 2 %, delivery 38.00 accepted, then 39.14 = exactly +3 %) gives no proposal and 39.16 gives one; overflow returns errors in core and `invalid_input` in db; 7 777 777 micros refused, 6 310 000 accepted. All `pricing_vectors.json` cases still pass. Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Report
docs/harness/templates/agent-report.md.
