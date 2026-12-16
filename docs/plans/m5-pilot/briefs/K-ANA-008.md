# Task brief: K-ANA-008 Pilot datasets (bulk store and greengrocer)

- Module: analytics
- Agent: analysis-agent
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 1
- Branch: kilo/m5-pilot

## Goal

Produce two deterministic pilot datasets, `analytics/fixtures/pilot_bulk.json` (épicerie de vrac, about 300 products, bulk bins) and `analytics/fixtures/pilot_greengrocer.json` (primeur, about 120 products, mostly weighed fresh produce), built from `kilo_analytics.synthetic`. They will be replayed through the real Kilo commands by K-PLT-057 to create a full pilot store (catalog, receiving with lots, prices, 28 days of sales with daily Z), so their shape must map onto the existing command inputs of `packages/db/src/kilo` (read the command signatures: product creation, supplier, delivery and lines with lot and DLC/DDM, bin fill, price set, sale lines by unit or weight, payment, closure).

## Read first (max 5)

1. CLAUDE.md
2. docs/modules/analytics.md
3. analytics/README.md and analytics/src/kilo_analytics/synthetic.py
4. packages/db/src/kilo (command inputs; read-only)
5. docs/specs/mvp-spec.md « Modèle de données »

## Owned paths (may edit)

- analytics/

## Acceptance criteria

1. Deterministic generator module (`python -m kilo_analytics.pilot`) writing both files; rerun produces identical bytes (test).
2. Dataset content: store identity (name, address, legal mentions), users (manager and two cashiers with PINs for demo only), categories with dlc_class, suppliers, products (GTIN-13 with valid check digit for packaged goods, allergens, unit or weight, VAT basis points, 5.5 % default), deliveries with lines (lot, DLC or DDM, quantities in integer grams or milli-units, costs in micro-euros as strings), bin fills, prices in micro-euros on the store step, 28 days of sales with plausible weekday patterns, opening hours and a few refunds; money and quantity conventions of CLAUDE.md (integers, no floats). Dates relative: day offsets from a base day, so the loader can anchor them to any date.
3. Sanity tests: every sold quantity is covered by received stock (FEFO-feasible), every packaged line has a lot and a DLC or DDM, every price meets the target margin after rounding with the pricing reference, schema documented in analytics/README.md (a JSON schema file is welcome).
4. `cd analytics && uv run pytest` green; existing vectors unchanged.

## Out of scope

- Loading into the app (K-PLT-057).

## Escalate if

- The command inputs need a field the spec does not define.

## Working rules

- Setup: `git fetch origin kilo/m5-pilot && git switch -C $(git branch --show-current) origin/kilo/m5-pilot`, confirm HEAD includes "M5 plan and post-MVP checklist", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
