# Task brief: K-PLT-116 Storefront domain: events, commands, pure projection

- Module: platform (core, db) · Agent: backend-builder · Model: sonnet · Wave 1 · Decisions D5, D6, D7

## Owned paths

- packages/core/ (new `src/storefront/`), packages/db/ (events, commands, queries for storefront), docs/modules/platform.md (new « Boutique en ligne » section).

## Acceptance criteria

1. Append-only events (invariant 1, hash chain as for other business events), with commands in db (manager only) and queries:
   - product online settings: `published: boolean`, `description?: string` (≤ 500 chars), `imageId?: string`, `featured?: boolean`, `sortRank?` — per product, latest wins;
   - promo banners: id, title, text, imageId?, link target (category, product, offer or none), start/end (UTC ISO), active flag, order; edits and removal are new events (« removed » state, never deletion, invariant 10);
   - offers (D7): id, title, description, imageId?, valid from/to, kind `basket` (items: productId + quantity in grams or milli-units, price TTC micro-euros) or `percent` (productIds, percent in bps); removal as a state;
   - pickup info: store display name, address, phone of the store (business info, not personal data), opening hours text, pickup instructions.
   Validation: lengths, dates, non-negative money, basket items reference existing products, percent 1..9000 bps.
2. `@kilo/core` pure projection `buildStorefront(input, now)` → `Storefront { store: {name, address, phone, hours, pickupInfo}, categories: {id,name,illustration}[], products: {id, name, description, categoryId, unit:'piece'|'kg'|..., priceTtcMicros, promo?: {priceTtcMicros, percentBps, offerId}, availability:'in_stock'|'low'|'out', imageId?, featured, sortRank}[], banners: [...active now...], offers: [...valid now...] , generatedAt }`. Input is a plain, serialisable state the server can build from the event log (define `StorefrontSource` = the minimal reducer state: products, current prices, stock levels and low-stock thresholds, storefront events). Provide `reduceStorefrontSource(source, event)` in core so the server can fold events without @kilo/db. Availability: out when stock ≤ 0, low when ≤ the product low-stock threshold, never the quantity (D5). Only published products; promo price from active percent offers (rounded UP to the store step, invariant 5 rounding helper — document that it is a display price; the till does not apply offers yet, D7).
3. Golden vectors: a JSON fixture of events and the expected storefront in analytics/fixtures/ if that is the repo convention for core rules (check), else in core tests; include an offer expiring, a removed banner, an unpublished product, low and out availability.
4. Tests in core and db; `pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test`, typecheck, eslint, prettier. Report the exact exported API (types, functions, event names and payloads, db command and query names): wave 2 is briefed from it.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-116: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
