# Task brief: K-ANA-005 Scoring, zone and closing reference vectors

- Module: analytics. Agent: analysis-agent. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 1. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, docs/plans/m4-dynamic-compliance.md (K-ANA-005 row, decisions), docs/modules/pos.md, docs/modules/analytics.md, analytics/README.md ("Rule interpretations"), analytics/src/kilo_analytics/scoring.py, ticket.py, sales_day.py, analytics/fixtures/scoring_vectors.json, sales_day.json, checkout_vectors.json.

## Owned paths
`analytics/`.

## Requirements
- Extend `scoring_vectors.json` to 100 or more cases, keeping the existing 50 unchanged (same ids and values). New kinds: stock rules (out of stock excluded, negative stock, low-stock flag at the product threshold and at one day of average sales when no threshold), zone selection (n = 12, 15, 18; fewer eligible products than n; exact ties), cold start at 13, 14 and 15 days, weekday factor at 56 and 57 days, custom weights and thresholds. Add `low_stock` to the reference with its rule documented in the README interpretations.
- New `closing_vectors.json`: month and year closure totals by VAT rate (bps) and by payment method, ticket and refund counts, and perpetual grand totals (cumulative since the first sale, never reset; refunds reduce the net grand total and also accumulate in a separate refund total), built from `sales_day.json` plus refunds and a late Z. All money integer micro-euros. Document the format in the README.
- Each case carries a rationale. Python reference uses exact arithmetic.

## Acceptance
`cd analytics && uv run pytest -q` green, with tests that regenerate both files byte-identical. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with case counts per kind and the exact JSON shapes (the TypeScript tasks K-POS-021 and K-PLT-035 consume them).
