# Task brief: K-ANA-002 Synthetic parcels and store-year data

- Module: analytics
- Agent: analysis-agent
- Model: sonnet
- Plan: docs/plans/m1-receiving.md, wave 1

## Goal

Seeded synthetic data for receiving and traceability tests until real phase 0 samples exist.

## Read first

1. CLAUDE.md
2. docs/modules/analytics.md
3. docs/modules/receiving.md

## Owned paths

`analytics/**`.

## Deliverables

- `src/kilo_analytics/synthetic.py`:
  - `parcels(seed, n=120)`: supplier parcels with realistic French bulk/produce products (lentilles, pois chiches, riz, flocons d'avoine, farine, noix de cajou, tomates, courgettes, pommes, clémentines…) and 6 suppliers. Code mix (documented assumption, NOT evidence): 35 % GS1-128 with 01+10+17 (+3103 for weight variable), 25 % EAN-13 only, 15 % GS1 DataMatrix string with `]d2` and GS separators, 15 % proprietary supplier codes, 10 % unreadable (empty code). Valid check digits. Each item: `id, supplier, product, category, kind (packaged|produce|bulk), raw_code, expected: {gtin, lot, expiry, expiry_kind, net_weight_g}`.
  - `store_year(seed, kind='bulk'|'produce')`: 365 days of deliveries (lots with DLC/DDM), bin fills for bulk, and sales lines (date, product, qty grams/units, lot allocated FEFO) sized like a single small store (≈ 150 tickets/day, 3 lines avg). Output as compact JSON lines.
- Fixtures: `fixtures/parcels_sample.json` (committed, 120 items), `fixtures/store_year_bulk.jsonl.gz` is NOT committed if > 2 MB — instead provide `uv run python -m kilo_analytics.synthetic store-year --kind bulk --out <path>` and a 30-day committed sample `fixtures/store_month_bulk.json`.
- Tests: determinism (same seed → same bytes), GS1 strings decode back to `expected` via an independent Python GS1 parser you write in `src/kilo_analytics/gs1.py`, FEFO allocation consistent (no lot sold before reception or after it is empty).
- README: section « Synthetic data » with assumptions and commands.

## Acceptance criteria

1. `cd analytics && uv run pytest` exit 0.
2. Regeneration commands documented and deterministic.

## Report

Commit `K-ANA-002: synthetic parcels and store data` (no push). Agent-report format.
