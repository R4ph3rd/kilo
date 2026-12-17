# Task brief: K-PLT-119 Storefront site `apps/store` (click & collect, phase 1)

- Module: platform (store) · Agent: frontend-builder · Model: sonnet · Wave 2 · Decisions D1, D2, D5, D7, D8 · Depends on K-DSY-024 and K-PLT-116 (merged), K-PLT-117 (in progress, contract below)

## Owned paths

- `apps/store/` (new app: sources, tests, e2e, its `package.json`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, `index.html`, `public/`), `pnpm-lock.yaml` only for the new workspace importer (granted for this task; no new package: use only versions already in the workspace: react, react-dom, vite, @vitejs/plugin-react, vitest, @testing-library/*, @playwright/test, typescript, @kilo/design-system, @kilo/core), `docs/modules/platform.md` (« Boutique en ligne », site part). Root eslint/prettier configs are NOT yours: if the new app needs to be added to a root config, report it (K-PLT-120 does CI and root wiring); check that `pnpm lint` already picks up `apps/store` with the design-system rules.

## Server contract (K-PLT-117, being built in parallel; code against it and against a demo fixture)

- `GET {apiBaseUrl}/v1/public/storefront` → `Storefront` JSON (type `Storefront` from `@kilo/core`, `packages/core/src/storefront/types.ts`), ETag/304, CORS. Images: `GET {apiBaseUrl}/v1/public/images/:imageId`.
- Runtime config: `config.json` next to `index.html` `{ "apiBaseUrl": "" }` (empty = same origin, as when the server serves the site at `/boutique/`). If missing or unreachable, show a clear French error state with a retry, never a blank page.
- Demo mode: `?demo=1` or `config.json` `{ "demo": true }` loads a built-in fixture `Storefront` (build it from `buildStorefront` + `packages/core/src/storefront/vectors.json` or a hand-written fixture of ~24 products over several categories, 3 banners, 2 baskets, 1 percent offer, low and out items). e2e runs in demo mode; a unit test runs the real fetch path against a mocked fetch.

## Acceptance criteria

1. **Build and hosting**: Vite React TS app, `base: './'` and hash routing (no router dependency) so the same build works at `/boutique/` on the server and at the root of the web zip. Scripts: `dev`, `build`, `preview`, `test`, `typecheck`, `e2e`. Imports `@kilo/design-system` (and its CSS) and `@kilo/core` for types/helpers only.
2. **Design system only** (MANDATORY, reviewer treats violations as MAJOR): read docs/modules/design-system.md, docs/design-system/RULES.md (sections A and the new S), INDEX.md (Storefront section) and docs/design-system/STOREFRONT.md first. Compose screens from `StoreHeader`, `CategoryNav`, `HeroBanner`, `ProductImage`, `PriceTag`, `ProductCard`, `OfferCard`, `CartDrawer`, `CartLine`, `CartSummary`, `StoreFooter`, `Show`, `Container`, `SidebarLayout`, `Grid`, `Stack` and existing primitives. No px/rem, no raw form or layout elements, no local CSS with visual values. A missing piece → report it as a component request (I route it to design-system-agent); do not copy.
3. **Screens** (polished, desktop 1280 and mobile 375, no horizontal overflow):
   - Home: header (store name, search, « Se connecter », cart count), hero carousel from `banners` (link targets: category / product / offer route), « Offres et paniers en cours » (offers: baskets with their items and regular price struck, percent offers with « −X % » and their products), « Nos coups de cœur » (featured products), categories grid with illustrations, footer (address, hours, pickup info from `store`).
   - Category page (and « Tout ») with `CategoryNav` (chips on phone, aside list from md) and product grid; sorting as delivered by the API.
   - Search (client-side, accent- and case-insensitive on name and description) with an empty state.
   - Product detail: large image, price/promo, availability, description, add to cart (weight choice for `unit: 'kg'`: 250 g, 500 g, 1 kg, 2 kg default options; estimated total « ≈ », « Prix au poids réel » note).
   - Offer detail: basket contents, price vs regular price, « Ajouter le panier » adds the basket as one line (D7: display offer, the final price is confirmed in store).
   - Cart: `CartDrawer` from the header on every page plus a full cart route; lines with steppers, weight change, remove; summary with subtotal (estimated when weighed items). Out-of-stock products cannot be added (disabled « Indisponible »); availability `low` shows « Bientôt épuisé ».
4. **Category illustration mapping**: the API gives `categories[].illustration` as an ASCII slug of the category name (`categoryIllustration` in core; empty category → `other`). Map it to the design-system `StoreCategory` ids (`fruits|legumes|vrac-sucre|vrac-sale|epicerie|boissons|cremerie|hygiene|autre`) with a tested mapping table plus keyword fallback (e.g. contains « fruit », « legume », « the|cafe|boisson »…) and `autre` for unknown. Products with no `imageId` show the illustration (ProductImage fallback).
5. **Cart persistence**: `localStorage` (key versioned, e.g. `kilo.store.cart.v1`), keyed by product id / offer id; on reload, lines whose product disappeared or went out of stock are flagged, prices re-read from the latest storefront (the cart never stores a price as truth). No personal data (D2, invariant 10).
6. **Ordering and accounts are phase 2 (D2)**: « Commander » (CartSummary CTA) and « Se connecter » open a notice « Bientôt disponible : la commande en ligne et les comptes clients arrivent dans la prochaine version. En attendant, présentez votre panier en magasin. » marked as a « Décision provisoire » (store-side equivalent of desktop `features/Provisional.tsx`, built from DS components; request a DS component if none fits). Never send anything to the server.
7. **Strings**: all French strings in one store i18n module (`apps/store/src/i18n/fr.ts`, keys), passed to DS components via their `labels` props. Money via the design-system/core helpers (integer micro-euros, never floats). Prices are TTC.
8. **Accessibility and performance**: one `h1` per page, landmarks, focus management on route change, keyboard-usable carousel and drawer, images lazy except the first hero, `prefers-reduced-motion` respected. Page title per route.
9. **Tests**: Vitest unit/component tests (mapping table, cart reducer and persistence, search normalisation, fetch/config/error states, Bientôt notice, out-of-stock blocking). Playwright e2e in `apps/store/e2e/` with two projects: desktop 1280×800 and mobile (Pixel 7 or iPhone 13 device), demo mode, covering: home renders banners/offers/featured, navigate category, search, product detail add with weight, offer basket add, cart drawer update/remove, reload keeps cart, « Commander » shows the notice. Use a free port (not 4173; e.g. 4310) with `vite preview --strictPort`. Save screenshots of home, category, product, cart (desktop and mobile) under `apps/store/test-results/k-plt-119/` (git-ignored) and list them in the report.
10. Commands green: `pnpm --filter @kilo/store test`, `typecheck`, `build`, `e2e` (`PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`), `pnpm lint`, `pnpm exec prettier --check .`, and `pnpm --filter @kilo/desktop test` unaffected.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through the store i18n module (`apps/store/src/i18n/fr.ts`). Do not edit apps/desktop.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-119: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
