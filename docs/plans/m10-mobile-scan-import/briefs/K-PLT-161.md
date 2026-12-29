# K-PLT-161 Import safety: duplicate stock rows, ambiguous expiry dates, golden tests

- Owner: backend-builder, sonnet, wave 3, after K-ANA-015. Paths: `packages/core/`, `packages/db/`, `docs/modules/platform.md`.

## Deliver

1. A stock row identical to an earlier row of the same import (article, quantity compared as a number, unit, lot, expiry) is a conflict `duplicate_in_file`: not recorded unless resolved with `create`. Rows differing by lot, expiry or quantity are accepted. When an expiry was dropped as ambiguous, compare the date text as written.
2. Month-first detection on stock expiry dates, as for sales: `ambiguous_date` warning on the row, date dropped, quantity kept. A packaged product goes to the opening stock to complete; bulk and produce get a lot without that date.
3. A permanent test in `packages/db` that loads `analytics/fixtures/import/` and checks parsing, issues, `planImport`, applied result, re-import and sales history against `expected.json`. `expected.json` was computed independently: never edit it; escalate a disagreement.

## Acceptance

Core and db tests, typecheck, lint. Before the fix the new test fails on the 10 checks listed by K-ANA-015b (lines 3, 9, 20, 21, 23 of `dirty/stock.csv`), after it none.
