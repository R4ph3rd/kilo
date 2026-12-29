# K-ANA-015 Synthetic import files

- Owner: analysis-agent, sonnet, wave 2, after K-PLT-156. Paths: `analytics/`.
- Read the contracts in `docs/modules/platform.md`. Files are generic; name no column as being GeskoPro's.

## Deliver

`analytics/fixtures/import/`: products, suppliers, references, stock and sales history, in clean, dirty (Windows-1252, tabs, bad check digits, lost zeros, scientific notation, duplicate rows, negative stock, ambiguous dates), and re-import variants, with an independently computed `expected.json` (counts, issues, monthly revenue, daily totals per product). Deterministic generator and pytest. No real person or company data.

## Acceptance

`uv run pytest`; regenerating gives identical bytes.
