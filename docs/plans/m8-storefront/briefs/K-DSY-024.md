# Task brief: K-DSY-024 Storefront components and responsive layout

- Module: design-system · Agent: design-system-agent · Model: sonnet · Wave 1 · M8 goal (polished click & collect site, desktop and mobile)

## Owned paths

- packages/design-system/, docs/design-system/.

## Context

The design system was built for counter tablets (RULES.md « Context of use »). The new consumer `apps/store` is a customer-facing shop on phones (from 360 px wide) and desktops (to 1920 px): it must feel like a polished, appetising grocery e-shop (bulk grocer and greengrocer: fresh, warm, natural), while staying in the Kilo system (same tokens family, light and dark). Read RULES.md fully; where a rule does not fit a customer web shop (e.g. touch-target size is fine to keep; R-A3 forbids px in app code), extend the system with tokens and components rather than letting the app hardcode, and document new rules (R-S… for storefront) in RULES.md.

## Acceptance criteria

1. Responsive mechanism usable from app code without px: e.g. breakpoint tokens and container-query-based layout components (`ResponsiveGrid`/`Grid` with `minColumnWidth` token, `Show above="md"`/`below` helpers, or CSS container queries inside components). Document it.
2. New indexed components (names may be adjusted, document them), each with story (mobile 375 and desktop 1280 viewports), README, INDEX entry, tests, light and dark:
   - `StoreHeader` (store name/logo slot, search slot, account slot, cart button with count badge; collapses to compact on mobile with a menu button),
   - `CategoryNav` (horizontal scrollable chips on mobile, list on desktop),
   - `HeroBanner` (promo banner carousel: image, title, text, CTA; manual arrows and dots, swipe-free is OK; respects prefers-reduced-motion; keyboard accessible; single banner renders without controls),
   - `ProductImage` (aspect-ratio box, lazy `<img>`, `alt`, graceful fallback to a category illustration),
   - category illustrations: a small set of original flat SVG illustrations exported as a component or asset map (at least: fruits, légumes, vrac sucré, vrac salé/céréales, épicerie, boissons, crèmerie, hygiène et maison, autre) — tasteful, consistent palette from tokens,
   - `PriceTag` (TTC price, unit « / kg » or « / pièce », optional promo price with struck original and « −X % » badge),
   - `ProductCard` (image, name, short description, PriceTag, availability chip « En stock » / « Bientôt épuisé » / « Épuisé », add-to-cart button that becomes a quantity stepper once in the cart; disabled when out of stock),
   - `OfferCard` (offer/panier: image, title, validity « jusqu'au … », content summary, price, CTA),
   - `CartDrawer` (side panel on desktop, bottom sheet / full screen on mobile) with `CartLine` (image, name, quantity stepper or weight choice, line total, remove) and `CartSummary` (subtotal TTC, items count, primary CTA),
   - `StoreFooter` (store address, opening hours, pickup info, legal links slot).
   Reuse existing primitives (Button, IconButton, Badge, Chip, QuantityStepper, SearchField, Dialog…) inside.
3. A complete story « Storefront / Home » composing them (header, hero, categories, offers row, product grid, footer, open cart) at 375 and 1280.
4. Weighed (vrac) products: `ProductCard` and `CartLine` support choosing a weight (e.g. 250 g / 500 g / 1 kg steps from a prop) with an estimated price note « prix au poids réel » — no floats in displayed money: props take already-formatted strings or integer micro-euros with the existing `eur()` helper.
5. `pnpm --filter @kilo/design-system test`, typecheck, `pnpm lint`, and `pnpm --filter @kilo/desktop test` still green. Report the exact props of every new component and the responsive API: the next wave is briefed from it. Save screenshots of the Home story at 375×812 and 1280×800 (light and dark) under your worktree `packages/design-system/test-results/k-dsy-024/` (git-ignored) and list them.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-DSY-024: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
