# K-ANA-014 Order golden vectors and sample orders

- Owner: analysis-agent · sonnet · Wave 2 · Paths: `analytics/`.

1. Reference implementation in Python of order validation, estimated total and slot listing as specified in docs/modules/platform.md « Orders (M9) » and the example `packages/core/src/orders/vectors.json` (read the TypeScript in `packages/core/src/orders/` for exact rules: limits, rounding, slot rules, error codes and order).
2. Generate `analytics/fixtures/golden/orders.json` with at least 40 cases in the exact shape `{cases:[{name, storefront, request:{lines,slot}, now, expected:{ok, estimatedTotal, errors, slots}}]}`: unit and bulk lines, promo snapshots, limits, disabled ordering, closed days, preparation delay, DST changes in Europe/Paris (last Sunday of March and October), slots across midnight UTC, too many days ahead. Deterministic seed.
3. The core test that consumes the file must pass: run `pnpm --filter @kilo/core test` and report the vectors count it ran.
4. Trial datasets: add structured order settings (`orders.settings`: enabled true for the greengrocer trial store, opening hours) and 3 to 5 synthetic sample orders per trial store as data the loader can import later (no personal data: placeholder display names like « Client essai 1 », phone « 00 00 00 00 01 »). Mark them synthetic. pytest checks no realistic personal data.
5. pytest green, README section « Commandes (K-ANA-014) ».
