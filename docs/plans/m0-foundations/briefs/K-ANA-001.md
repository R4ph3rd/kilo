# Task brief: K-ANA-001 Pricing and scoring references with golden vectors

- Module: analytics
- Agent: analysis-agent
- Model: sonnet
- Plan: docs/plans/m0-foundations.md, wave 2

## Goal

Python reference implementations (the oracle) of the price calculation and the dynamic POS score, with golden vectors in JSON that the TypeScript `packages/core` tests will load.

## Read first

1. CLAUDE.md
2. docs/modules/analytics.md
3. docs/modules/pricing-labels.md
4. docs/modules/pos.md

## Owned paths

`analytics/**` only.

## Deliverables

- `src/kilo_analytics/pricing.py` with Decimal: C = P*(1+f)/(Q*(1-p)); PV_HT = C/(1-m); PV_TTC = PV_HT*(1+t); round PV_TTC UP to the store step (0.05 or 0.10); real margin = 1 - C/(rounded/(1+t)). Do not round C before computing PV (the spec table shows 3.88 only as display). Floor: given a floor margin rate, minimum price TTC = round_up(C/(1-floor)*(1+t)); a price is refused if below it. Price per kg for piece products is not needed. Inputs in the vector: parcel_price_ht (string), approach_rate (string), net_qty (string, kg or units), loss_rate, target_margin_rate, vat_rate, step, optional floor_margin_rate and proposed_price_ttc. Outputs: cost (string, full precision quantised to 1e-6), computed_ttc (quantised 1e-6), rounded_ttc (2 decimals), real_margin_rate (quantised 1e-6), floor_price_ttc, accepted (bool) when a proposed price is given.
- Must reproduce exactly: lentils (10 kg at 38.00, loss 2 %, margin 35 %, VAT 5.5 %, step 0.05 → computed 6.29…, rounded 6.30, real margin 35.1 %) and tomatoes (6 kg at 14.40, 8 %, 30 %, 5.5 % → 3.93…, 3.95, 30.3 %).
- Money quantisation: amounts stored in micro-euros; state the exact quantisation rule used for each output (ROUND_HALF_EVEN to 1e-6 for intermediates, ROUND_CEILING to step for the price).
- `src/kilo_analytics/scoring.py`: score = w_pop*popularity + w_arr*arrival + w_clr*clearance (defaults 0.5/0.3/0.2). popularity: 14-day quantity with last 3 days weight 2 (others 1), normalised 0..1 within the category by dividing by the category max (0 if max is 0); weekday factor only when history > 56 days (define: multiply the weighted quantity by the ratio of this weekday's average to the overall daily average, capped to [0.5, 2]); cold start (< 14 days of history in the store): popularity replaced by arrival order rank normalised (most recent arrival = 1). arrival: 1 at delivery time, linear to 0 at 72 h. clearance: 0 when days to DLC >= threshold (3 fresh, 10 dry), rising linearly to 1 at 0 days, 1 when past. Stock-out → excluded from the dynamic zone (score irrelevant, flag `eligible=false`). Also `select_dynamic(products, n=12..18)`: sorted by score desc, ties by product id, excluding ineligible. Document every choice you made where the module doc is silent in `analytics/README.md` under "Rule interpretations" — these become the spec of the TS implementation.
- Fixtures: `fixtures/pricing_vectors.json` ≥ 50 cases (steps 0.05 and 0.10, zero loss, zero approach, VAT 5.5/10/20 %, VAT change on same product, floor hits accepted/refused, large and tiny parcels, piece products), `fixtures/scoring_vectors.json` ≥ 30 cases (cold start, stock-outs, DLC pressure fresh/dry, weekday effect, ties). Each: `id`, `inputs`, `expected`, `rationale`. JSON numbers as strings for decimals.
- `scripts` entry or module main: `uv run python -m kilo_analytics.vectors` regenerates fixtures deterministically.
- Property test (hypothesis is NOT approved; use a seeded random loop of 10 000 cases) asserting real margin >= target after rounding.
- `README.md` with commands and rule interpretations.

## Acceptance criteria

1. `cd analytics && uv run pytest` green.
2. Regeneration is deterministic: running the generator twice yields identical files (test).
3. Vector counts ≥ 50 and ≥ 30; lentils and tomatoes present with the spec values.

## Escalate if

A rule admits two valid readings that change outputs (report both, pick one, flag it).

## Report

Commit as `K-ANA-001: pricing and scoring references, golden vectors` (no push). Agent-report format with the regeneration command.
