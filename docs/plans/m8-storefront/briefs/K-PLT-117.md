# Task brief: K-PLT-117 Server public storefront API, product images, static /boutique/, trial data

- Module: platform (server, db) · Agent: backend-builder · Model: sonnet · Wave 2 · Decisions D4, D5, D6, D8 · Depends on K-PLT-116 (merged)

## Owned paths

- apps/server/ (routes, migration `0007_*.sql`, tests), packages/db/ (trial loader mapping only), packages/core/ (only if a small pure helper is missing), docs/modules/platform.md (« Boutique en ligne » section, API part).

## Context: the API from K-PLT-116 (merged on kilo/m8-storefront)

- `@kilo/core`: `emptyStorefrontSource()`, `reduceStorefrontSource(source, event)` (mutates, ignores unrelated events; caller de-duplicates by event id because stock is a sum), `storefrontSourceFrom(events)`, `buildStorefront(source, now): Storefront`, validators, constants `STOREFRONT_*`. Events `storefront.product_set|banner_set|offer_set|pickup_set`, already in `KILO_EVENT_TYPES`. Read `packages/core/src/storefront/` and the platform.md section.
- `@kilo/db`: commands `saveProductOnline`, `saveBanner`, `retireBanner`, `saveOffer`, `retireOffer`, `savePickupInfo` (manager only); queries `storefront(at?)` etc. Events are written on the desktop and reach the server by the existing sync.

## Acceptance criteria

1. **Public read API** (no device token): `GET /v1/public/storefront` (and `/v1/public/stores/:storeId/storefront` if the server is multi-store aware; one store today) returns `buildStorefront` of the server's events at request time. Keep an in-memory `StorefrontSource` folded incrementally from ingested events (seeded from the repository at start, de-duplicated by id), so a request does not replay the log. Strong `ETag` on the JSON body and `304` on `If-None-Match`; `Cache-Control: public, max-age=30`. D5: the response contains nothing beyond the `Storefront` type (assert it in a test: no cost, supplier, lot, ticket, device or quantity fields).
2. **CORS for the public routes only**: allowlist from env `KILO_STOREFRONT_ORIGINS` (comma-separated; default: same origin only, plus the `/boutique/` origin). The existing device CORS (`cors.ts`) is not loosened.
3. **Product images** (D6):
   - additive migration `0007_storefront_images.sql`: table of images (id uuid, content_type, bytes bytea, sha256, width?, height?, created_at, created_by device id). Never deleted (invariant 10); a replaced image is simply no longer referenced.
   - `POST /v1/storefront/images` with a device token whose role may manage settings (reuse the device-role model; refuse a mobile/till role if the model distinguishes them, else any paired device, documented as a « Décision provisoire » in the report). Body: raw image bytes with `Content-Type` image/jpeg, image/png or image/webp; ≤ 2 MB (413 beyond); the magic bytes must match the declared type (415 otherwise). Returns `{ imageId }`. Same bytes twice returns the same id (sha256).
   - `GET /v1/public/images/:id` public, correct content type, `Cache-Control: public, max-age=31536000, immutable`, `ETag`, `X-Content-Type-Options: nosniff`, 404 for unknown ids, CORS as in 2.
   - Rate/size limits documented; no new dependency (D8).
4. **Static store at `/boutique/`** (D4): if a directory `store/` exists next to the server's packaged dist (and in dev `apps/store/dist` when present; configurable `KILO_STORE_DIR`), serve it at `/boutique/` with SPA fallback to `index.html` and a generated `/boutique/config.json` `{ "apiBaseUrl": "" }` (same origin) unless the directory ships one. Use only Node/Fastify built-ins already in the dependency tree (no `@fastify/static` unless it is already a dependency). Absent directory → `/boutique/` returns 404 with a short French text. The startup banner (`setup-banner.ts`) prints the store URL on the LAN.
5. **Trial data**: map the K-ANA-010 `storefront` section of `analytics/fixtures/pilot_bulk.json` and `pilot_greengrocer.json` into storefront events in the trial/pilot seed (`packages/db/src/kilo/pilot-seed*`): published flag, description, featured, banners (dates from offsets relative to the seed time), basket and percent offers, pickup info. Category illustrations come from the projection (slug). Update the seed tests.
6. Tests: route tests (PG-free where the repo pattern allows, plus integration with PostgreSQL), ETag/304, CORS, image upload limits and magic bytes, image idempotence, static fallback, D5 field allowlist. `pnpm --filter @kilo/server test` (with PostgreSQL), `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server typecheck`, eslint, prettier. The packaged-server tests (`package.test.ts`) stay green.
7. Report the exact routes, env vars, response shapes and the config.json contract: the store site (K-PLT-119) and the desktop screen (K-PLT-118) are briefed from it.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-117: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
