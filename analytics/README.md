# Kilo analytics

Python reference implementations (the oracle for `packages/core`) and golden vectors.

## Commands

```
cd analytics
uv run pytest                          # tests, incl. 10 000-case property loop and determinism check
uv run python -m kilo_analytics.vectors  # regenerate fixtures/pricing_vectors.json and scoring_vectors.json
uv run python -m kilo_analytics.closing_vectors  # regenerate fixtures/closing_vectors.json (needs sales_day.json)
```

Fixtures: `fixtures/pricing_vectors.json` (116 cases), `fixtures/scoring_vectors.json` (134 cases, K-ANA-005), `fixtures/closing_vectors.json` (22 cases). Each case has `id`, `inputs`, `expected`, `rationale`. Decimals are JSON strings.
When TypeScript disagrees with a vector, report it; do not edit the vector to match the code.

## Pricing: quantisation rules

- All arithmetic is exact rational. Nothing is rounded before the final ceiling (no rounding of C). Decimal strings in, Decimal strings out.
- `cost`, `computed_ttc`, `real_margin_rate`: ROUND_HALF_EVEN to 1e-6 (display and comparison only).
- `rounded_ttc`, `floor_price_ttc`: ceiling to the store step applied to the exact value, 2 decimals.
- `real_margin_rate = 1 - C / (rounded_ttc / (1 + t))`, computed from the exact C and exact rounded price.
- `floor_price_ttc = ceil_step(C / (1 - floor) * (1 + t))`. `accepted = proposed >= floor_price_ttc`.
- A TypeScript implementation must not use binary floats for the ceiling, or a value exactly on a step (e.g. 2.40) may be pushed up (see `exact-on-step-*`). Use integer or rational arithmetic.

## Pricing vector format (K-ANA-004)

Each case: `id`, `inputs`, `expected`, `rationale`, plus an optional top-level `kind`:

- absent or `"price"` (original 60 cases and most new ones): flat inputs `parcel_price_ht, approach_rate, net_qty, loss_rate, target_margin_rate, vat_rate, step` and optional `floor_margin_rate`, `proposed_price_ttc`. Expected: `cost, computed_ttc, rounded_ttc, real_margin_rate, floor_price_ttc`, and `accepted` when a proposal is given. New floor cases also carry `minimum_price_ttc` (= `floor_price_ttc` when refused, else null). The floor price is the minimum price: a proposal below it is refused and the minimum is shown.
- `"rules"`: same inputs without `target_margin_rate`/`floor_margin_rate`, plus `rules: {product, category, store}` (each `{target_margin_rate, floor_margin_rate}`, product and category may be null). Effective rule = product, else category, else store. Expected: the price fields, `rule_level`, `rule_target_margin_rate`, `rule_floor_margin_rate`, and `accepted`/`minimum_price_ttc` if a proposal is given.
- `"cost_change"`: inputs `previous_cost`, `new_cost`, optional `threshold` (default `0.03`). Expected: `change_rate` = |new - old| / old (1e-6 display), `direction`, `propose` = exact rate strictly greater than the threshold (exactly 3 % is not proposed; decreases count). A previous cost of 0 is not covered (spec silent).

Defaults used by the store rule cases (plan decision): target 30 %, floor 20 %, step 0.05, approach rate 0.
The case `zero-cost` was deliberately not included: margin on a zero price is undefined.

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
13. Low stock (`low_stock(product)`, same rule as `lowStock` in `packages/core/src/pos/score.ts`): false when `stock_qty <= 0` (out of stock is a separate state). Otherwise true when `low_stock_threshold` is given and `stock < threshold`, or `daily_avg > 0` and `stock < daily_avg * cover_days` (`cover_days` default 1). The two tests are alternatives (OR), both strict (equal is not low). `daily_avg` is the product's average daily sales (same unit as stock); absent or 0 never flags.
15. Reason chip (`tiles`, same as `reasonOf` in score.ts): for each selected tile, the largest weighted component: `w_pop*popularity` -> `top`, `w_arr*arrival` -> `new`, `w_clr*clearance` -> `expiring`. Exact ties resolve top, then new, then expiring (all-zero gives top).
14. Custom thresholds: optional input `thresholds` = `{"fresh": days, "dry": days}`, merged over the defaults (3 and 10), partial allowed. Weights are merged the same way (`{"pop": "0.7"}` keeps 0.3 and 0.2); weights are used as given, not rescaled.
12. Expired lots (days_to_dlc < 0) stay eligible with clearance 1. Whether expired lots must be blocked from the grid is a product question, not decided here.

## Scoring vector format (K-ANA-005)

`scoring_vectors.json`: the first 50 cases are the K-ANA-001 originals, unchanged. Each case `{id, inputs, expected, rationale}` plus an optional `kind`:

- absent (110 cases): `inputs = {store_history_days, products[], weights?, thresholds?, n?}`, product `{id, category, dlc_class, stock_qty, qty_last_14[14], hours_since_delivery|null, days_to_dlc|null, weekday_avg?, daily_avg?}`. `expected = {products: [{id, eligible, popularity, arrival, clearance, score}], dynamic: [ids]}`; ineligible rows carry null components. Numbers are 1e-6 strings, the order uses the exact score.
- `"reason"` (11 cases): same `inputs` as a score case; `expected = {tiles: [{id, reason, score}]}` in zone order, `reason` in `top|new|expiring` (rule 15).
- `"low_stock"` (13 cases): `inputs = {products: [{id, stock_qty, low_stock_threshold?, daily_avg?, cover_days?}]}`, `expected = {low_stock: [{id, low_stock: bool}]}` in input order. Rule 13. Kept out of the score rows so the original 50 expected values did not change.

New cases by group (id prefix): `stock-*` 8, `low-*` 13, `reason-*` 11, `zone-*` 19 (n = 12 to 18, fewer eligible than n, exact ties, quantised-equal scores), `cold-*` 10 (13, 14, 15 days), `weekday-*` 10 (55 to 58 days, caps), `weights-*` 8, `thresholds-*` 5.

## Closing vectors (K-ANA-005)

`fixtures/closing_vectors.json`, 22 cases, one case per line. Source: `sales_day.json` tickets (276) and refunds (11) spread over business days, plus hand-made tickets. Synthetic. All money integer micro-euros. Case `{id, kind, inputs, expected, rationale}`.

Common input pieces:

- ticket `{number, totalMicros, changeMicros, payments: [{method, amountMicros}], vat: [{vatBps, baseHtMicros, vatMicros, ttcMicros}]}`
- refund `{number, ticketNumber, method, amountMicros, vat: [...]}`
- day `{businessDate, closedAt (UTC ISO), tickets[], refunds[]}`; the order of `days` is the Z sequence order.
- grand totals `{salesMicros, refundsMicros, netMicros}`.

Kinds:

- `grand_totals`: `inputs = {priorGrandTotals, days[]}`; `expected = {zs: [{businessDate, late, ticketCount, refundCount, salesTotalMicros, refundsTotalMicros, netTotalMicros, grandTotals}], grandTotals}`. `grandTotals` after each Z = previous + that day's sales, refunds, and net = sales - refunds. Never reset. `late` = the Z was closed in a later Paris calendar month than its business date.
- `month_closure` / `year_closure`: `inputs = {closure: {kind, period ("2026-11" or "2026")}, priorGrandTotals, days[], openDays? (month: every date needing a Z), closedPeriods?, closedMonths? (year)}`. `days` may include days of other periods (they feed the grand totals). `expected` on success: `{kind, period, dayCount, lateZDates, ticketCount, refundCount, salesTotalMicros, refundsTotalMicros, netTotalMicros, byVat (net), byVatSales, byVatRefunds, byMethod, grandTotals, months? (year only: per month ticketCount, refundCount, sales, refunds, net)}`. `grandTotals` = grand totals after the last Z of the period. On refusal `expected = {error, ...}`: `already_closed`, `missing_z` + `missingDates`, `months_not_closed` + `missingPeriods`.
- `late_z`: `inputs = {closedPeriods, z: {businessDate}}`; `expected = {error: "month_already_closed"}` or `{accepted: true}`.

Rules chosen (the docs are silent): closure VAT is the sum of the per-ticket and per-refund VAT rows, never re-extracted from the period total (rounding differs). Cash sales are net of change given. A refund adds to the refund total and lowers net, never to a negative sales total. A Z belongs to its business month whatever its close time, so a late Z (any hour, even in the next month) is accepted until that month is closed, then refused. The closed-day order for grand totals is Z sequence order. Error codes are proposals; K-PLT-036 may rename them with a vector update.

## Import files (K-ANA-015)

```
cd analytics
uv run python -m kilo_analytics.import_files   # regenerate fixtures/import/ (seed 42, same bytes)
```

Synthetic files for the catalogue and sales history import, with `expected.json` computed from the generator's own records, never from the TypeScript code. No vendor layout: headers are plain French words.

| Set | Files | Apply to |
| --- | --- | --- |
| `clean` | `clean/{fournisseurs,produits,references,stock,ventes}.csv` (UTF-8, `;`) | empty catalogue |
| `reimport` | `reimport/` same five files (price, name and purchase price changes, one new product, two corrected days, ten new days) | after `clean` |
| `dirty` | `dirty/{fournisseurs,produits,references,stock}.csv` (Windows-1252, tabs) | empty catalogue |
| `dirtySales` | `dirty/ventes.csv` | after the clean catalogue, without the clean sales |
| `lostZeros` | `dirty/produits_zeros_perdus.csv` | after the clean catalogue |

Stock rules applied by `expected.json` (decided for K-PLT-161; the TypeScript may lag behind):

1. A stock line identical to an earlier one of the same import (article, quantity, unit, lot, expiry; quantities compared as numbers) is a `conflict` `duplicate_in_file`. The first is kept; the repeat is recorded only if resolved with `create`. A different lot, expiry or quantity is a legitimate line.
2. If a stock file shows a month-first expiry date, a date readable both ways is `ambiguous_date` (warning). The quantity is kept: a packaged product goes to the opening stock to complete, bulk and produce get a lot without date. In a file with no month-first date, dates are read day first.

`sets.clean.expiryRead` covers the all day-first file; `sets.dirty.openingLots` and `resolutionCases` cover both rules.

Sizes: 4 suppliers (5 after re-import), 40 products (41), 79 sales days (July to September 2026), about 400 kB in total. In `expected.json` products are keyed by their code article, unmatched articles by `unmatched:<label>`; money is integer micro-euros, quantities grams or milli-units.

## Synthetic data

All of this is synthetic and seeded (default seed 42). The assumptions below are choices, not measurements: do not quote results as real-world evidence. They stand in until real phase 0 parcel samples exist.

```
uv run python -m kilo_analytics.synthetic fixtures        # regenerate both committed fixtures
uv run python -m kilo_analytics.synthetic parcels --out fixtures/parcels_sample.json [--seed 42 --n 120]
uv run python -m kilo_analytics.synthetic store-month --kind bulk --out fixtures/store_month_bulk.json
uv run python -m kilo_analytics.synthetic store-year --kind bulk|produce --out out/store_year_bulk.jsonl.gz
```

Same seed gives the same bytes (gzip written with mtime 0). The year files (about 0.9 MB gzipped each) are generated on demand into `out/` (git-ignored) and not committed.

### Parcels (`fixtures/parcels_sample.json`, 120 items, 6 suppliers, 17 product templates)

- Code mix (assumption): 35 % GS1-128 (01+10+17, plus 3103 for bulk and produce), 25 % EAN-13 only, 15 % GS1 DataMatrix (`]d2`, GS after the lot, lot placed before the date so a separator is exercised; about half of the non-produce ones use AI 15 so expiry_kind is DDM), 15 % proprietary supplier codes, 10 % unreadable (empty string). Counts are exact (largest remainder), order shuffled. GS1-128 strings carry a `]C1` prefix half of the time.
- Valid GS1 check digits everywhere. `expected.gtin` is always 14 digits (EAN-13 left-padded with 0). EAN-13, proprietary and unreadable items expect null lot, expiry and weight.
- `expected.net_weight_g` comes from 3103 (kg, 3 decimals, so grams). Packaged goods carry no weight AI. AI 17 means DLC, AI 15 means DDM; dry packaged goods with AI 17 are a simplification.
- `src/kilo_analytics/gs1.py` is an independent parser and encoder (AIs 01, 10, 15, 17, 310n; DD=00 means end of month). Tests decode every GS1 string back to `expected`.

### Store year (`store_year(seed, kind, days=365)`)

- Output: a meta header (columns, product table) then compact event rows, one per JSON line: `delivery, fill, sale, waste, stockout`. Dates are ISO strings, quantities are integers (grams, or units for `unit` products).
- Store: opens Monday to Saturday (313 days in 2026, starting 2026-01-01), about 150 tickets per open day (weekday factors 0.8, 0.9, 1.0, 1.0, 1.2, 1.5 normalised to a mean of 150, gaussian noise 6 %), 1 + Poisson(2) lines per ticket (about 3, no duplicate product in a ticket). Year sample: bulk 146 987 sale lines, 47 011 tickets; produce 142 157 sale lines, 47 005 tickets.
- Catalogue: bulk 28 products (legumes, cereals, flours, dried fruit, pasta), greengrocer 22 products (a few sold by the unit). Popularity is Zipf-like (exponent 0.9). Line quantity is lognormal (median 350 g bulk, 800 g produce, sigma 0.5), rounded to 10 g, 50 to 3000 g.
- Replenishment: order-up-to rule on expected demand. Bulk: deliveries Tue and Fri, reorder below 6 days of cover, order up to 16 days, packs of 10 or 25 kg, DDM 150 to 400 days. Produce: Tue, Thu, Sat, reorder below 2.5 days, up to 4 days, crates, DLC 5 to 12 days (units 4 to 9). 3 % of orders fail (supplier shortfall), which produces stock-outs. Opening stock is delivered on day 1. One lot per delivery line.
- Bulk bins: one bin per product holding one lot. When the bin is empty, a `fill` takes up to 15 kg (8 kg for 10 kg packs) from the backroom lot with the earliest expiry; `closes_lot` names the previous bin lot. Sales take from the bin lot and split across two rows when a refill happens mid line.
- Produce: sales are allocated FEFO across lots on hand (earliest expiry first). Expired remainders are written off the day after expiry (`waste`). Missing quantity is a `stockout` row, not a sale.
- Checks in `tests/test_synthetic.py`: no sale before reception or after expiry, never more than the lot holds, FEFO on fills and sales, stock-outs only when nothing is available, ticket and line volumes within range.
- Month sample `fixtures/store_month_bulk.json`: the first 30 days (bulk, seed 42) including the opening stock build, about 0.6 MB.

## Pilot datasets (K-ANA-008)

```
cd analytics
uv run python -m kilo_analytics.pilot    # writes fixtures/pilot_bulk.json and fixtures/pilot_greengrocer.json (seed 20261218)
```

Input of K-PLT-057 (loader into a pilot store). Schema: `fixtures/pilot_schema.json` (JSON Schema, informal, not enforced by a library). Tests: `tests/test_pilot.py`. Same seed gives identical bytes. All synthetic, with assumptions listed below; not evidence about real stores.

Sizes: bulk 300 products (60 bins with `kind: bulk`, 240 packaged with GTIN-13), 2 129 tickets, 5 686 lines; greengrocer 120 products (96 weighed or bunched produce, 24 packaged), 2 843 tickets, 8 716 lines. 28 days of sales (offsets -28 to -1) plus a load day (offset 0, see below), 24 Z per store, 33 and 34 refunds with the load-day ones.

Conventions: dates are integer day offsets from a base day 0 which must be a Monday (anchor the loader on a Monday, or shift by multiples of 7); times are store-local `HH:MM:SS`; every list is in time order, replay by (day, time) with ties in file order (a bin fill precedes its ticket by at least a second). Money: integer micro-euros; `purchase_price_ht_micros` and delivery `price_micros` are decimal strings and are per pack (core multiplies by `pack_count`). Quantities: integer grams (kg products) or milli-units (piece products, `pack_size_units` is in milli-units). No floats.

Mapping to `packages/db/src/kilo` commands (top-level keys in loading order):

| Key | Command |
| --- | --- |
| `store` | `setSetting` with `STORE_SETTING_KEYS` (name, address, siret, vatNumber, receiptFooter, vatMention, returnsNotice, softwareMention) |
| `users` | `createUser` (manager, two cashiers; PINs 6 digits, demo only) |
| `price_rules` | `savePriceRule` (store level and per category, `stepMicros`) |
| `suppliers`, `products`, `supplier_products`, `containers` | `createSupplier`, `createProduct` (`lossBps`, `dlcKind`, `allergens`), `createSupplierProduct`, `createContainer`; `categories` documents `dlc_class` (derived by the app: produce or DLC is fresh) |
| `deliveries` | `openDelivery`, `addLine` (`packCount`, `netWeightGrams` or `netUnits`, `priceMicros`, `lotNumber`, `expiry`, `expiryKind`), `validateDelivery`. Produce lines have no lot number (internal lot) |
| `bin_fills` | `fillContainer` with the lot created by the delivery line `lot_line` (`to_bin` is false on every line: bins are filled explicitly) |
| `prices` | accept the proposal made at delivery validation, or `adjustProposal` to `price_ttc_micros`; the value equals the pricing reference result for the latest purchase price |
| `losses` | `recordLoss` (expired remainder, day after expiry) |
| `sales` | `completeSale` with `unit` (`quantityMilli`) or `weight` (`grossGrams`, `tareGrams`) lines and payments |
| `refunds` | `refund(sale, lines, method)`; `line_index` is the ticket line index |
| `closes` | `closeDay(countedCash, openingFloat, day)` |

Each ticket carries `expected_total_micros` and `expected_change_micros` (from `ticket.py`), each refund `expected_amount_micros`, each close the counted cash (opening float + cash sales - change - cash refunds), so the loader can assert the app agrees.

Assumptions (choices, not measurements): bulk store open Monday 14:00-19:00, Tuesday to Saturday 09:30-19:30, closed Sunday, 85 tickets on an average day; greengrocer closed Monday, Tuesday to Saturday 08:00-19:30, Sunday 08:00-13:00, 110 tickets. Weekday factors bulk 0.6, 0.9, 1.0, 1.0, 1.2, 1.5 (Mon to Sat), greengrocer 1.0, 0.9, 1.0, 1.1, 1.6, 0.8 (Tue to Sun), noise 6 %. Lines per ticket 1 + Poisson(1.8) bulk, 1 + Poisson(2.4) greengrocer; Zipf popularity (exponent 0.8) over a seeded shuffle; lognormal weights (sigma 0.5, 10 g steps, 50 to 3 000 g) around a per-category median; pieces 1 (80 %), 2 (15 %), 3 (5 %). Payments: cash with change (rounded up to 1 or 5 EUR), card, 6 % split cash and card, 4 % cheque on tickets of 20 EUR or more. About 1.5 % of tickets get a refund of one line (full or half) one to two hours later, by the original method (cash when any cash). Margin rules: store 30 % target, 20 % floor; categories override (35 to 40 %); steps 0.05 EUR bulk, 0.10 EUR greengrocer; VAT 5.5 %, droguerie 20 %. About 6 % of products have a purchase price rise (4 to 12 %) from the second week, with a new price the same morning. Replenishment is order-up-to on expected demand (bulk: Tuesday and Friday; greengrocer: Tuesday, Thursday, Saturday; opening stock on day -28), so some perishable remainders are written off. Sales never exceed live stock (a line is skipped when stock is out), never draw an expired lot, and bin products refill from the earliest-expiry lot (up to 15 kg) whenever the bin runs short. A weighed bin sale is gross = net + the bin tare.

### Load day, offset 0 (K-ANA-009)

Regenerate: `cd analytics && uv run python -m kilo_analytics.pilot` (seed 20261218, byte-identical on rerun). `schema_version` stays 1 (additive change; history at offsets -28..-1 is byte-identical to before). The v1 loader (`loadPilotDataset`) replays the new records as is and the existing `pilot-seed.test.ts` passes, but see "Loader requirements" for what K-PLT-095 must change so the data lands on today.

Schema changes (`fixtures/pilot_schema.json`):

| Where | Change |
| --- | --- |
| every `day` | maximum is now `0` (was -1). Offset 0 is the load day. |
| `sales` with `day: 0` | 16 tickets (bulk) and 19 (greengrocer), times 07:40:00 to 09:10:00, normal ticket records with `expected_total_micros`, `expected_change_micros`. They draw from live stock like any other ticket (replay-checked). |
| `closes` | no entry for `day: 0` (and none for -1 on the weekday where the store is closed), so « Clôture journalière » shows today's tickets as not yet closed. |
| `deliveries` with `day: 0` | one early delivery per supplier at 06:30:00 (bulk 4 deliveries, greengrocer 3) for the products of `pending_price_reviews` (8 bulk, 6 greengrocer, popular products, one pack each). The purchase price rose 6, 9, 12 or 15 percent against the previous delivery. Same record shape as other deliveries; the lots also give the dynamic zone « new » arrivals. |
| `prices` | no entry on day 0, on purpose: validating the day-0 delivery makes the app emit `price.proposed` (cost moved more than 3 percent) and nobody accepts it, so those products have a price waiting for validation (« Prix à valider »). |
| `losses` with `day: 0` | expired remainders are written off at 07:00:00 as on other days (at most a few). |
| `refunds` with `day: 0` | exactly 2, both by `manager`, one line fully refunded each: `rf-xxx` of a ticket from day -2 at 07:45:00, and one of a day-0 ticket 20 to 30 minutes after its sale (before 09:40). Method of the original payment. One refund per ticket overall. `expected_amount_micros` as for other refunds. |
| new top-level `pending_price_reviews` | list of `{product, delivery_line, cost_change_pct, current_price_ttc_micros, proposed_price_ttc_micros}`. Informational, for loader assertions and UI tests: `product` is a product ref, `delivery_line` a day-0 delivery line ref, `current_price_ttc_micros` is the last entry of `prices` for the product, `proposed_price_ttc_micros` is the pricing reference result for the new cost (what the app proposes). The loader must NOT accept these proposals. |

Dynamic zone: the existing history already satisfies the scoring (28 days of sales, so not cold start, at least 40 products in stock, 72 of 120 for the greengrocer). The grid counts only complete days before today (`aggregateSales`: age >= 1), so day-0 tickets do not feed popularity; what fills the zone is days -1 to -14 plus stock and the day-0 arrivals. Test `test_dynamic_zone_fills_on_load_day` runs the scoring reference as of 09:00 on day 0: 18 tiles, all in stock (invariant 8), at least one « top » and one « new ». If the zone still looks empty in the app, a likely cause (not verified in the UI) is on the loader side: no grid computation is recorded after loading, and offset 0 is the Monday of the week, so the days between that Monday and today have no data: see below.

Loader requirements (for K-PLT-095; the current loader does not do these):

1. Anchor offset 0 on TODAY (Paris date of the load), not on the Monday of the week. Day offsets are only a relative calendar; the weekday of offset 0 is arbitrary. Keep `baseDay`, drop the Monday check (`isMonday`) or accept any day. Consequence: the Monday/closed-day pattern of the history no longer matches real weekdays when loaded on another day; it is synthetic data and the loader may ignore it. If the Monday rule is kept for the history, then day-0 events of the dataset would land on that Monday, not today, and « Clôture journalière » would not show them.
2. Day-0 times may be later than the current wall time. The loader should clamp each day-0 event time to `min(time, now)` (keeping file order for ties) so that nothing is dated in the future and the real clock keeps moving forward afterwards.
3. Do not close day 0 and do not accept day-0 `price.proposed` events (`proposalOf` entries left open after the replay are the pending reviews). The current loader already leaves them open: `proposalOf` is only drained by `prices` entries, and there are none on day 0.
4. After the replay, trigger a grid computation (`computeGrid` with trigger `opening`) so the dynamic zone is recorded and shown at once.
5. Refunds of day-0 and day -2 tickets use `saleIds` as before (the current loader already supports refunds of any earlier ticket by ref).

Assumptions (synthetic, choices not measurements): 16 and 19 morning tickets on the load day, 8 and 6 pending price reviews, rises of 6 to 15 percent, a refund of a two-day-old ticket at 07:45, one of the morning. No result here is evidence about a real store.

Placeholders applied (docs/plans/post-mvp-checklist.md): none needed; store name is the only blocking setup item (F12) and the dataset fills the others. PINs are demo values and the store is named "magasin d'essai" (M5-4).

## Checkout vectors and sales day (K-ANA-003)

```
uv run python -m kilo_analytics.checkout_vectors   # fixtures/checkout_vectors.json (87 cases)
uv run python -m kilo_analytics.sales_day          # fixtures/sales_day.json (seed 20261217)
```

Format: `docs/plans/m2-checkout/briefs/VECTORS.md`. Reference engine: `src/kilo_analytics/ticket.py` (Python `int` only, half up). Tests: `tests/test_checkout.py` (vectors against the engine, hand-derived values, Z recomputed with plain sums, stock replay, regeneration is byte-identical). The TypeScript engine (K-POS-001) passes all 87 cases.

### Checkout rule interpretations

1. `lineTotalsMicros` has one entry per input line, cancelled lines included, net of the line discount. `lineDiscountsMicros` is one number: line discounts of active lines. `discountMicros` is the ticket discount. Every line is validated, cancelled ones too.
2. Percent over 10000 bps is `discount_exceeds_total`; negative percent or unknown type is `invalid_discount`. Weight: gross <= 0 or tare < 0 is `invalid_quantity`; tare = gross is valid (net 0). VAT < 0 is `invalid_vat`, 0 is accepted.
3. Payments: a negative amount is `negative_amount`, 0 is accepted, methods are not validated. Change = paid - total, only up to the cash tendered, otherwise `overpayment_non_cash`. A zero-total ticket needs no payment.
4. VAT: `ht` is rounded half up to whole micros (literal VECTORS.md formula), not to the cent. Rates listed are those with at least one active line, ascending. Ticket discount shares are floored to the cent per rate, remainder cents on the largest TTC rate, ties on the higher rate.
5. Sales day, per-line paid amount (not in VECTORS.md, needed for refunds): a rate's ticket-discount share is spread over its active lines pro rata to their net, floored to the cent, remainder on the largest line (ties: the last). Fixture field `expected.paidLineTotalsMicros`.
6. Refund quantity unit: milli-units (unit), net grams (weight, label_weight), 1 (free, label_price). Amount = `paid * qty / sold` half up to the cent; the remaining quantity returns exactly the unrefunded remainder. Refund VAT groups line amounts per rate then extracts HT. Refunds do not restock (stock replay ignores them). A label_price line consumes 1000 milli of its product.
7. Stock: draw order is FEFO (expiry, reception time, lot id; no expiry last). A bin product draws the lot of the latest fill first, then other filled lots (latest fill first), then FEFO. A shortfall goes to the last lot in order with `oversold: true` (one product ends negative on purpose). Expiry is not checked at sale time.
8. Z field names follow `ZTotals` (`closing.ts`). Z `byVat` is net of refunds (sales and refunds listed in `byVatSales`, `byVatRefunds`). `countedCashMicros` equals `cashExpectedMicros`, gap 0.

### Sales day assumptions (synthetic)

2026-11-17 (Tuesday, UTC+1), one device, opening float 150 EUR, 276 tickets between 08:30 and 19:30 local with morning and evening peaks, 24 products (7 bulk, 6 produce by weight, 2 weighed labels, 9 by piece or price label), 1 bulk bin (lentils, fill A at 07:45, fill B at 14:10, backroom lot C earlier DDM and never drawn), one price change (tomatoes at 14:00, two frozen snapshots), 7 held-then-resumed tickets, about 8 percent with a cancelled line, 7 percent with a ticket discount, 3 zero-total tickets, payment mix about 48 percent card, 30 percent cash, 10 percent split, a few cheques, 11 refunds (cash and card, partial quantities, a discounted ticket). Lot quantities are derived from the day's consumption (about 1.35x, first lot smaller so FEFO crosses lots). Sizes: 276 tickets, 558 lines, one day: it tests rules, not volume.

## Storefront (K-ANA-010)

Both pilot datasets carry an additive top-level `storefront` object (last key; `schema_version` stays 1, every other key is byte-identical to before). It uses its own RNG (`storefront-<kind>-<seed>`), so the same seed gives the same bytes. Code: `src/kilo_analytics/storefront.py`, called by `pilot.build`. Schema: `storefront` entry of `fixtures/pilot_schema.json` (optional property). Test: `test_storefront_content` in `tests/test_pilot.py`. The loader maps these plain fields to the K-PLT-116 events; the dataset does not name events.

| Field | Content |
| --- | --- |
| `products[]` | One entry per product: `product` (ref), `online` (bool), `description` (French, 1 or 2 sentences, `null` when offline), `featured` (bool, only online products). |
| `category_illustrations` | Category name to illustration key. Keys: `fruits`, `legumes`, `vrac-sucre`, `vrac-sale`, `epicerie`, `boissons`, `cremerie`, `hygiene-maison`, `autre`. Every category of the dataset is mapped. No image anywhere in the dataset. |
| `banners[]` | 3 per store: `ref`, `title`, `subtitle`, `cta_label`, `target` (`{type: "category", category}` or `{type: "offer", ref}`), `illustration_key`, `start_offset_days`, `end_offset_days`. |
| `offers[]` | `ref`, `type`, `title`, `description`, `illustration_key`, `start_offset_days`, `end_offset_days`. `basket`: `items` (`{product, quantity}`, grams for kg products, milli-units for piece products), `price_ttc_micros` (10 % under the sum at current prices, rounded up to the store step), `reference_total_ttc_micros`. `percent`: `discount_bps`, `scope` (`{type: "category", categories}`). |
| `pickup` | `store_name`, `address`, `phone` (fictional), `opening_hours` (same format as `store.opening_hours`), `slot_minutes` 30, `min_prep_minutes` 120, `max_days_ahead` 3, `instructions`. |

Offsets are days relative to the load day (offset 0 = day the dataset is loaded), like the rest of the dataset: `start_offset_days: 0, end_offset_days: 6` means valid for the 7 days starting on the load day. A banner or offer is active on load day D when `start <= D_offset <= end`.

Sizes: bulk 300 products, 210 online (70 %), 8 featured, 2 baskets plus 2 percent offers (-20 % on dried fruit and sweets, -10 % on household bulk), banners "Nouveau : épices en vrac", "-20 % sur le vrac du petit-déjeuner", "Panier anti-gaspi du jour". Greengrocer 120 products, 84 online, 8 featured, 2 baskets plus 1 percent offer (-15 % on citrus), banners "Arrivage de clémentines de Corse", "Le panier de la semaine", "Panier anti-gaspi du jour".

Assumptions and limits (synthetic, not evidence about real shops):
- Descriptions come from 3 original templates per illustration key (name-agnostic wording, so grammar holds for any product name). They read repetitive across a catalogue; fine for a trial.
- The online subset is random (exact 70 %), not tied to popularity or stock. Basket items are drawn from online products only.
- Basket prices use the initial price list (offset -28). A later price rise (about 6 % of products) is not reflected in `price_ttc_micros`; the loader may recompute from `items` if it prefers.
- "Panier anti-gaspi du jour" is a banner only (no dedicated offer): it points to an existing basket, since the brief asks for 3 to 4 offers. Open point for the product owner.
- Percent offers are not checked against the floor margin (20 %): at -20 % on a 30 % target margin the real margin drops to roughly 12 % (HT), below the floor. Whether offers may go under the floor is a rule to decide (flag for the post-MVP checklist).
- The pickup phone number, address and hours are fictional (hours copy the store opening hours).
- Online ordering does not exist in this version (D2, D11): no storefront string says an order is sent, prepared or held for pickup. `pickup.instructions` is store-visit wording with the store address; the field names and the slot values are unchanged. `tests/test_pilot.py` rejects « commande », « retir », « préparé » and « mise de côté » in every storefront string.

## Images fruits et légumes (K-ANA-012)

`fixtures/product-photos/` holds 53 simple illustrations of fresh fruit, vegetables and herbs (one per produce type), each a 600x600 WebP with a real alpha channel on a fully transparent background (no board, no scene, no shadow box, no text), plus a 200x200 thumb in `thumbs/` and `manifest.json` (key, file, thumb, French alt text such as "Pomme rouge, illustration", sha256, size, kind `produce`, generator version `k-ana-012/1.0`). Each file is 60 KB or less (largest about 31 KB, 0.9 MB in total). They are synthetic vector illustrations drawn in SVG (one builder per shape family, light from the top left, subject scaled to 80 % of the square) and rendered by the pre-installed Chromium. They are not photographs and show no real product or brand. Only fresh produce has an image: bulk, grocery, dried fruit, pulses, cereals, dairy, drinks, household and conserves have none.

Regenerate (images, manifest, contact sheet, `photo` field of both pilot datasets):

    cd analytics && uv run python -m kilo_analytics.photos.build

Options: `--keys a,b` re-renders some keys, `--no-datasets` skips rewriting the pilot files. The contact sheet goes to `out/k-ana-012/contact-sheet.png` (git-ignored, checkerboard and light green tint). Code: `src/kilo_analytics/photos/` (`catalog.py` keys, labels, keyword table, produce categories; `shapes.js` drawings; `render.mjs` Chromium driver that centres and exports). Rendering is deterministic on the same Chromium build; the sha256 may differ on another build.

A `storefront.products[].photo` exists only when the product is in a fresh produce category (fruits, agrumes, fruits_exotiques, legumes, salades_herbes, champignons) and its name matches the keyword table; every other product has no `photo` field. Coverage: bulk 0 products with an image (0 produce products), greengrocer 96 of 96 produce products with a key (53 distinct keys), 0 produce products without key, 0 non-produce products with a photo. Mandarines use the clementine image, Nectarines the peach, Coriandre has its own image, Laitue and Salade batavia the salad. Tests: `tests/test_photos.py`.

## Commandes (K-ANA-014)

Synthetic data. Reference: `src/kilo_analytics/orders.py` (slot listing, request validation, estimated total; `docs/modules/platform.md`, "Orders (M9)"). Regenerate:

```
uv run python -m kilo_analytics.order_vectors   # fixtures/golden/orders.json (67 cases, seed 20261225)
uv run python -m kilo_analytics.pilot           # orders block of fixtures/pilot_{bulk,greengrocer}.json
```

- Vectors: `{cases: [{name, storefront, request, now, expected}]}`; `name` starts with the case id and states the rationale. 55 hand-designed cases, 12 seeded random carts. Read by `packages/core/src/orders/vectors.test.ts`.
- Estimate: each line is `quantity * price / 1000` (grams and price per kg, or milli-units and price per piece), rounded half up to the cent, then summed. The price is the promo price when there is one. No rounding to the store step: these are till line amounts, not shelf prices.
- Slots are real instants, sorted, without duplicates, listed even when ordering is off. For a wall time that does not exist or happens twice, the offset before the change applies (`zoneinfo` fold=0). The TypeScript differs for opening hours between 02:00 and 03:00 on the two change days (duplicate slot in March, the other occurrence in October); the vectors contain no such hours.
- Needs the system tz database (`zoneinfo`); no `tzdata` package is declared.

Trial datasets: top-level `orders` = `{synthetic, settings: {key: "orders.settings", value}, samples}`. Ordering is enabled for the greengrocer, off for the bulk store; hours copy `store.opening_hours`. 3 bulk and 5 greengrocer sample orders. `placed_day` and `slot_day` are offsets from the load day, times are Europe/Paris. Open days assume day 0 is a Monday: a loader running on another weekday must move a slot that falls on a closed day. `customer` holds placeholders only and belongs in the server personal data store, never in an event (D1). Sample orders use products outside percentage offers, so the frozen price is the list price in force at load time.

