# Task brief: K-DSY-030 Catchy storefront: bold brand hero, ticker band, story sections

- Module: design-system · Agent: design-system-agent · Model: sonnet · Wave 4 (human feedback 2026-12-17, item 13)

## Owned paths

packages/design-system/, docs/design-system/.

## Human feedback

« Pour le site web, il faut qu'il soit catchy. » Reference given by the human: a meal-kit landing page (screenshots in the conversation) with these traits, to be **re-expressed in Kilo's own identity** (Kilo tokens, Kilo display font, Kilo illustrations; do not reproduce that brand's logo, colours, wording or images):
- a full-bleed **saturated brand-colour hero** with a huge, tight, condensed **display headline** (3 lines), a short tick-marked « nouveauté » line, one strong dark CTA and a small reassurance line under it (« Sans compte. Retrait en magasin. »);
- on the hero's right, **round plates/bowls** of food (here: our category illustrations or product photos cropped into circles with soft shadows, overlapping) and a big playful word set vertically/diagonally across them (e.g. « MIAM », « FRAIS »);
- a **scrolling ticker band** under the header repeating 3 short words separated by a small leaf/blob mark (« VRAC • LOCAL • DE SAISON • »), bold italic display, brand background, continuous marquee (CSS animation; paused under reduced motion and on hover; aria-hidden duplicate content, one accessible text);
- calm off-white sections after the hero: centred big headline + one paragraph (« Quelle que soit votre semaine, … »), then **alternating image/text story blocks** with a big stat (« 70 % de nos produits en vrac ») — the app supplies the text;
- a sticky header with a clear « Panier » and « Se connecter » outline button.

## Acceptance

- New or extended indexed components, e.g. `BrandHero` (headline, kicker items with check, CTA, note, media slot for `PlateCluster`, optional `stampWord`), `PlateCluster` (2-4 round images/illustrations with overlap and shadow, responsive), `TickerBand` (items, speed token, reduced motion), `StoryBlock` (media + headline + text + optional stat, left/right), `SectionIntro` (centred headline + lead). Tokens additive (a brand « hero » colour pair if needed, display sizes with clamp-free responsive steps via the existing responsive mechanism, no px in app code).
- Mobile 375 and desktop 1280 versions that both look premium; hero ≤ ~85 % of the phone viewport, CTA visible without scrolling.
- Update the « Storefront/Home » story to the new landing composition (hero + ticker + offers + favourites + rayons + story blocks + footer). Screenshots light/dark at 375 and 1280 under packages/design-system/test-results/k-dsy-030/; look at them critically and iterate until they are genuinely attractive.
- Tests, INDEX.md, STOREFRONT.md. Report exact props.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8: wave 4 briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-DSY-030: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
