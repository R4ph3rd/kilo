# Task brief: K-PLT-057 Pilot dataset loader

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 2 (read the K-PLT-057 note)
- Branch: kilo/m5-pilot

## Goal

Replay a K-ANA-008 pilot dataset (`analytics/fixtures/pilot_bulk.json`, `pilot_greengrocer.json`) through the real Kilo commands so a store gets a realistic, fully signed history (catalog, deliveries with lots, bin fills, prices, losses, 28 days of sales, refunds, daily Z). Used by the « Charger un jeu d'essai » action (K-PLT-060), by the acceptance tests (K-PLT-061) and by pilot demos.

## Read first (max 5)

1. CLAUDE.md
2. docs/plans/m5-pilot.md (K-PLT-057 note), docs/plans/post-mvp-checklist.md (M5-4)
3. analytics/README.md « Pilot datasets (K-ANA-008) » (schema, key-to-command mapping, loading order) and analytics/fixtures/pilot_schema.json
4. packages/db/src/kilo (commands, pos-commands.ts, fiscal signing, clock injection)
5. docs/modules/platform.md, docs/modules/receiving.md, docs/modules/pos.md

## Owned paths (may edit)

- packages/db/ (e.g. `src/kilo/pilot-seed.ts`, exported)
- packages/core/ (only a small type or guard if a new event is needed)

## Acceptance criteria

1. `loadPilotDataset(kilo, dataset, { baseDay, onProgress? })` anchors day offsets to `baseDay` (a Monday in Europe/Paris; times are store-local) using the store's injectable clock, and replays in order: store setup (name, legal mentions), users, suppliers, products and supplier refs, containers, deliveries and validation (lots, DLC/DDM), bin fills, prices (accept proposals or adjust to the dataset value), losses, then each day's sales and refunds with signatures, then the daily Z. It asserts the dataset's expected ticket totals, change, refund amounts and Z cash against what the app computed, failing loudly on the first mismatch.
2. Allowed only on a store with no business events (else a typed error `store_not_empty`). Recorded in the JET (existing kind or a new `tech.event` kind with its payload guard, additive) and sets a persistent « magasin d'essai » flag readable from the state (e.g. `state.trialStore`), with a projection-version bump if needed.
3. `pilot-seed.test.ts`: both datasets load, `auditChain` has no blocking item, stock per product and lots (FEFO, bin latest fill) match a recomputation from the dataset, counts of tickets, refunds and closures match, second load refused. Note the load time per dataset in the report; if it exceeds 60 s on this machine, say where the time goes.
4. Datasets read via a JSON import or a loader taking the parsed object (no Node fs in code that the browser bundles; the desktop will import the fixture JSON, so keep the function pure over the object). `pnpm --filter @kilo/db test`, typecheck, lint green; core tests unchanged.

## Out of scope

- The UI action and the badge (K-PLT-060).

## Escalate if

- A dataset value cannot be expressed by the commands (report the exact key and case; do not edit analytics/).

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
