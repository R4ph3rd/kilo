# Task brief: K-PLT-061 Cross-cutting acceptance criteria, data and server level

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 3 (read the K-PLT-061 note)
- Branch: kilo/m5-pilot

## Goal

Automate the five cross-cutting acceptance criteria of the spec (« Critères d'acceptation transverses ») at data and server level on the pilot datasets, one named test per criterion, so CI proves them on every push. The browser-level counterpart is K-PLT-061b.

## Read first (max 5)

1. CLAUDE.md
2. docs/specs/mvp-spec.md « Plan de livraison et critères d'acceptation » and docs/plans/m5-pilot.md (K-PLT-061 note)
3. packages/db/src/kilo/pilot-seed.ts (loader), queries.ts `traceLot`
4. apps/server/src/offline-day.integration.test.ts, sync.integration.test.ts, backup.integration.test.ts (reuse their helpers)
5. analytics/fixtures/pricing_vectors.json and the core pricing tests

## Owned paths (may edit)

- packages/db/, packages/core/ (tests only, unless a bug is found: report it), apps/server/ (tests only, unless a bug: report it)

## Acceptance criteria

New test file(s) named `acceptance-m5.*.test.ts`, each criterion an `it` whose title starts with « AC1 » … « AC5 »:

1. AC1, 4-hour network cut: on the bulk pilot store, two registers keep selling with the server unreachable for a simulated 4 hours (at least 150 tickets between them, timestamps over 4 h), then reconnect: every sale is on the server, no duplicate event (unique ids and per-device seq), server and both registers agree on stock and ticket count, audit clean. Run against PostgreSQL when `KILO_TEST_DATABASE_URL` is set, else memory (report which ran).
2. AC2, lot recall under 30 s: on the greengrocer and bulk stores fully loaded, pick the lot with the most sales; `traceLot` returns every sale line of that lot (checked against an independent recomputation) and the measured time is asserted under 30 s (also log it; expected far less).
3. AC3, immutability: after a pilot load, altering any ticket or stock event (amount, quantity, lot, timestamp), deleting one, reordering two, or re-hashing the chain after a change is caught by the local audit with a blocking item, and refused by the server on push; the server's `events` table refuses UPDATE and DELETE (PostgreSQL only).
4. AC4, pricing non-regression: the golden vectors hold at least 50 price cases, including rounding cases, zero loss (`loss_rate` 0) and a VAT change, and all pass in core (assert the counts and the presence of each kind, read the fixture; no vector edited).
5. AC5, backup restored on a blank workstation: bulk pilot store pushed to the server, `backup`, `restore` into a fresh database, a brand-new device pairs and pulls: same products, lots, stock per lot, prices, last 10 tickets and closures as the source register.
6. `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test` (with and without `KILO_TEST_DATABASE_URL`), typecheck, lint green. Report each AC's run time; keep the whole set under about 60 s.

## Escalate if

- A criterion fails because of a product bug (report it with the failing test; do not weaken the test).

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
