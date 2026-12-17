# Task brief: K-PLT-122 Catchy storefront landing in apps/store (item 13), photo-first

- Module: platform (store) · Agent: frontend-builder · Model: sonnet · Wave 4 · Depends on K-DSY-030 (merged on `kilo/m8-wave4`)

## Owned paths

apps/store/, docs/modules/platform.md (store part).

## Base

Work from `origin/kilo/m8-wave4`. Read the K-DSY-030 entries in INDEX.md, STOREFRONT.md (« Catchy landing ») and RULES R-S9, R-S10, and the `Storefront/Home` story. That story is the reference composition.

## Items

- Home becomes the landing page:
  - `BrandHero` with a 3-line headline (e.g. « FRAIS / LOCAL / EN VRAC », italics on the middle line as in the story), kickers, CTA « Découvrir la boutique » (scrolls to the offers/products), note « Sans compte. Retrait en magasin. », media = `PlateCluster` of 3 featured product photos, `stampWord` « MIAM ».
  - Then `TickerBand` (« VRAC », « LOCAL », « DE SAISON »), the offers, « Nos coups de cœur », « Nos rayons » (`CategoryTile` with `imageSrc` from a product photo of that category, illustration fallback), `SectionIntro` + 2 `StoryBlock`s with real store-oriented copy and a stat computed from the storefront (e.g. « {n} produits en vrac », « {p} % de produits de saison » — only stats derivable from the data, no invented claims), and the footer.
- **Wording:** ordering online is NOT available in this version (D2). No kicker may promise it. Write e.g. « Nouveau : préparez votre panier en ligne » and « Retrait en magasin ». Never « commandez en ligne ».
- **Photo-first everywhere** (human: « il faut des images des produits dans les fiches produits »):
  - ProductCard, ProductDetail, PlateCluster, CategoryTile and the cart lines use `imageUrl(imageId)` when present.
  - Demo mode must show photos. K-ANA-011 is generating synthetic product photos into `analytics/fixtures/product-photos/` with a `manifest.json` (key, file, alt). Until it lands on the branch, wire the demo fixture to the 7 DS placeholder photos in `packages/design-system/src/storefront/photos/` (import them).
  - Structure the demo fixture so that switching to the K-ANA-011 manifest is a one-file change, e.g. `src/lib/demoPhotos.ts`. The orchestrator will ask you to switch when the photos land.
- Keep everything from K-PLT-119 working: routes, cart, search, error states, e2e.

## Acceptance

- Store test, typecheck, build and e2e (desktop + mobile), `pnpm lint` and prettier all green.
- e2e checks: hero visible with the CTA above the fold at 375×812, ticker present with an accessible text, landing sections render.
- Screenshots of home (fold and full) and of a product page at 375 and 1280, under `apps/store/test-results/k-plt-122/`. Look at them critically, iterate until they are genuinely attractive, and list them.

## Working rules

- Setup: `git fetch origin kilo/m8-wave4 && git switch -C $(git branch --show-current) origin/kilo/m8-wave4`, HEAD must include "M8: briefs K-POS-033, K-PLT-122", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through the store i18n module (`apps/store/src/i18n/fr.ts`). Do not edit apps/desktop.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-122: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
