# Kilo analytics

Python reference implementations (the oracle for `packages/core`) and golden vectors.

## Commands

```
cd analytics
uv run pytest                          # tests, incl. 10 000-case property loop and determinism check
uv run python -m kilo_analytics.vectors  # regenerate fixtures/pricing_vectors.json and scoring_vectors.json
```

Fixtures: `fixtures/pricing_vectors.json` (60 cases), `fixtures/scoring_vectors.json` (50 cases). Each case has `id`, `inputs`, `expected`, `rationale`. Decimals are JSON strings.
When TypeScript disagrees with a vector, report it; do not edit the vector to match the code.

## Pricing: quantisation rules

- All arithmetic is exact rational. Nothing is rounded before the final ceiling (no rounding of C). Decimal strings in, Decimal strings out.
- `cost`, `computed_ttc`, `real_margin_rate`: ROUND_HALF_EVEN to 1e-6 (display and comparison only).
- `rounded_ttc`, `floor_price_ttc`: ceiling to the store step applied to the exact value, 2 decimals.
- `real_margin_rate = 1 - C / (rounded_ttc / (1 + t))`, computed from the exact C and exact rounded price.
- `floor_price_ttc = ceil_step(C / (1 - floor) * (1 + t))`. `accepted = proposed >= floor_price_ttc`.
- A TypeScript implementation must not use binary floats for the ceiling, or a value exactly on a step (e.g. 2.40) may be pushed up (see `exact-on-step-*`). Use integer or rational arithmetic.

## Rule interpretations (spec for the TS implementation)

The module docs are silent on these; each is a choice.

1. Floor: if no `floor_margin_rate` is given, `floor_price_ttc` is null; if `proposed_price_ttc` is given without a floor, `accepted` is true. The proposal is compared as-is (it need not sit on a step).
2. Score arithmetic is exact; outputs are 1e-6 strings. Ranking uses the exact score, so quantised-equal scores may still be ordered by value. Ties (exactly equal) break by product id ascending (codepoint order).
3. Popularity window: 14 complete days, `qty_last_14[0]` = most recent complete day. The 3 most recent days weigh 2, the other 11 weigh 1. Today's partial day is excluded.
4. Normalisation: per category, divide by the maximum weighted quantity among eligible (in-stock) products of that category; 0 if the max is 0.
5. Weekday factor: only when `store_history_days > 56`. Factor = `weekday_avg / daily_avg` of that product (average of the same weekday as today over history, over overall daily average), clamped to [0.5, 2], multiplying the weighted quantity before normalisation. If either value is absent or `daily_avg` is 0, factor is 1.
6. Cold start: `store_history_days < 14` (14 is not cold start). Popularity = arrival-order rank within the category among eligible products: most recent delivery = 1, oldest = 0, linear (`1 - rank/(n-1)`), a lone product = 1. Equal delivery times ordered by id; products with no delivery rank last. Sales history is ignored.
7. Arrival: `1 - h/72` clamped to [0, 1]; no delivery known = 0.
8. Clearance: threshold 3 days (`fresh`) or 10 days (`dry`), by `dlc_class` of the product category. `days_to_dlc` of the current lot; `>= threshold` -> 0, `<= 0` (including past DLC) -> 1, linear between; no DLC -> 0.
9. Eligibility: `stock_qty > 0` (negative theoretical stock is out of stock). Ineligible products get `eligible=false` and null component/score values and do not enter normalisation or ranks.
10. `select_dynamic`: sorted by score desc then id asc, top `n` (default 18, allowed 12..18).
11. Weights: defaults 0.5/0.3/0.2, overridable per vector (`weights`).
12. Expired lots (days_to_dlc < 0) stay eligible with clearance 1. Whether expired lots must be blocked from the grid is a product question, not decided here.
