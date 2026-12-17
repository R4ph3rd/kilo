# Task brief: K-PLT-118 Desktop Gestion › « Boutique en ligne »

- Module: platform (desktop) · Agent: frontend-builder · Model: sonnet · Wave 2 · Decisions D2, D5, D6, D7 · Depends on K-PLT-116, K-PLT-117, K-DSY-024 (merged)

## Owned paths

- apps/desktop/src/ (new `features/storefront/`, the Gestion navigation entry, i18n keys additive), apps/desktop/e2e/ (new spec, and specs your change breaks), docs/modules/platform.md (desktop part of « Boutique en ligne »).

## Context

- db commands (manager only): `saveProductOnline`, `saveBanner`, `retireBanner`, `saveOffer`, `retireOffer`, `savePickupInfo`. Queries: `storefrontProducts`, `storefrontBanners`, `storefrontOffers` (`includeRemoved`), `storefrontPickup`, `storefront(at?)`. See the « Boutique en ligne » sections in docs/modules/platform.md and `packages/core/src/storefront/types.ts`.
- Server: `POST /v1/storefront/images` (raw bytes, `Content-Type` jpeg/png/webp, ≤ 2 MB, Bearer device token, role manager; answers `{imageId}`, 201/200; 403/413/415/429 errors). Public image URL `{server}/v1/public/images/:id`. Store site served at `{server}/boutique/`. Use the same server URL and token as the sync (see how `features/compliance/archives.ts` and the sync engine do it). Offline: everything except the photo upload works offline (events sync later); the upload shows a clear French message when the server is unreachable or the device is not a manager.

## Acceptance criteria

1. New Gestion section « Boutique en ligne » (manager only, same permission as settings), tabs or segments: **Produits**, **Bannières**, **Offres**, **Retrait**, plus an « Aperçu » link.
2. **Produits**: searchable list (by name, category filter, « publiés seulement » toggle) with per product: publish switch, featured toggle, sort rank, description (≤ 500, counter), photo (pick a file → resize in a canvas to max 1200 px long side, JPEG ~0.85, then upload; preview thumbnail from the public URL; replace; « Retirer la photo » sets `imageId` empty, never deletes). Bulk « Publier tout le rayon » for a category is welcome. Shows the online price/promo/availability the customer sees (from `storefront()`), read-only.
3. **Bannières**: list incl. removed (filter), create/edit form (title ≤ 80, text ≤ 300, link: aucun / rayon / produit / offre with pickers, start/end date-time in Europe/Paris stored UTC, active, order, image upload as above), « Retirer » (retire, not delete; confirmation dialog).
4. **Offres**: create/edit basket (product picker, quantity in g for kg products or pieces, price TTC with the regular price computed and shown, savings %) or percent (products or whole category picker, percent), validity period, description, image; « Retirer ». Show a « Décision provisoire » hint (`features/Provisional.tsx`): offers are displayed online only, the till does not apply them yet (D7); and a warning when a basket price or a percent promo would bring the margin under the product target margin (M8-4 open question: warn, do not block).
5. **Retrait**: store display name, address, phone, opening hours text, pickup instructions (prefill from store settings when empty).
6. **Aperçu**: shows the store URL `{server}/boutique/` with « Copier le lien » and « Ouvrir » (opens the system browser in Tauri, a new tab on web) and a short French explanation that the site is reachable on the store network (D4) and that online ordering arrives in the next version (Provisional hint).
7. Only design-system components and tokens (read docs/modules/design-system.md, RULES.md, INDEX.md first); success = `ActionFeedback` under the button; money in integer micro-euros via existing helpers; strings in `apps/desktop/src/i18n/fr.ts` (additive). Images use `ProductImage` from the DS with category fallback.
8. Tests: component tests for each tab (publish, description limit, banner retire, basket price/regular price, percent validation, margin warning, pickup save, upload errors 403/413/415/offline via mocked fetch, canvas resize function unit-tested with a stub). New e2e spec `apps/desktop/e2e/storefront.spec.ts`: manager publishes a product, edits a description, creates a banner and a basket, then the public storefront endpoint of the e2e server returns them (the desktop e2e already runs a real server: reuse its helpers). `pnpm --filter @kilo/desktop test`, `typecheck`, `e2e` (free port), `pnpm lint`, prettier. Save screenshots of each tab under `apps/desktop/test-results/k-plt-118/` and list them.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-118: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
