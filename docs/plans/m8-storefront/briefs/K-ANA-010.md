# Task brief: K-ANA-010 Trial datasets: storefront content

- Module: analytics · Agent: analysis-agent · Model: sonnet · Wave 1

## Owned paths

- analytics/ (pilot dataset generator, fixtures, README, tests).

## Acceptance criteria

1. Both pilot datasets (`pilot_bulk.json`, `pilot_greengrocer.json`) gain storefront content, deterministic (same seed): about 70 % of products published online with a one- or two-sentence appetising French description (generated from templates per category, no copyrighted text), 6–10 featured products, 3 promo banners (e.g. « Arrivage de clémentines de Corse », « −20 % sur le vrac du petit-déjeuner », « Panier anti-gaspi du jour »), 3–4 offers (2 baskets « Panier de la semaine », « Panier petit-déj », 1–2 percent offers), pickup info (fictional store address, opening hours, instructions), and a category → illustration key mapping (keys: fruits, legumes, vrac-sucre, vrac-sale, epicerie, boissons, cremerie, hygiene-maison, autre).
2. The exact event and payload shapes come from K-PLT-116 (running in parallel): write the content as a separate `storefront` section of the dataset with plain fields (products' online flags and descriptions, banners, offers with items, pickup info) and document it in analytics/README.md under « Storefront (K-ANA-010) » so the loader can map it to events; validity dates relative to the load day (offset days), like the rest of the dataset.
3. No images in the dataset (illustration keys only).
4. `uv run pytest` green, fixture regenerated, README updated.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-ANA-010: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
