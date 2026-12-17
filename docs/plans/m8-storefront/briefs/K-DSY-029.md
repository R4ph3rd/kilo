# Task brief: K-DSY-029 Dialog scrolling and closing, sliding tab indicator, weighing and tare, bin card alignment

- Module: design-system · Agent: design-system-agent · Model: sonnet · Wave 4 (human feedback 2026-12-17, items 3, 5, 7, 8, 10)

## Owned paths

packages/design-system/, docs/design-system/.

## Human feedback

- (3) Order/ticket detail dialog: the content must scroll **inside** the dialog, not the page behind (body scroll lock while open, dialog body `overflow:auto` with max-height within the viewport, header and actions fixed). **Escape** and a **click on the scrim** close it; a **close cross** (IconButton « Fermer ») at the top right. Apply to `Dialog` (and `ConfirmDialog`/`DiscountDialog` if they build on it; a destructive confirm may opt out of scrim-close via a prop).
- (8) Tabs (`SegmentedControl`, `CategoryTabs`, any tab-like control): the active pill **slides** from the old tab to the new one with a slight bounce (spring-like cubic-bezier overshoot), measured positions, resize-safe; reduced motion → no animation.
- (10) Weighing (`ScaleReadout`/`WeightReadout`/`TarePicker`, whichever the POS weigh step uses): the manual weight entry button is an **icon-only** IconButton placed **right next to the weight value inside the readout**, not below it. The tare input must have the **same width as the weighing component**. TarePicker offers, next to « Sans contenant », **« Sac kraft »** and **« Sac plastique »** options with their tare in grams (values come from props; the app reads them from store settings).
- (5) « Bacs de vrac » section: the items are not aligned horizontally (check `BinCard` / its grid usage: equal heights, aligned baselines of name, fill level, lot and actions across cards in a row; fix in the component; report if the misalignment is in app layout instead).
- (7) Manual price entry list (`DataTable` or `PriceReviewCard`/row used on the Prix screen; investigate in apps/desktop/src/features/pricing read-only): price column left-aligned right after the product column (no wide gap; empty space on the right is fine), price **vertically centred with the product label**, and the hover highlight must cover the **whole row/cell hit area** (today it only appears on a tiny off-centre zone). Fix in the DS component if the cause is there; otherwise describe exactly what the app must change (K-POS-033 does it).

## Acceptance

Stories and tests for each change (dialog: scroll container, scroll lock, Escape, scrim, close button, focus return; tabs: indicator position after change and resize; tare options and widths; bin card alignment story with 3 cards of different content; price row hover). INDEX.md and guides updated. Screenshots under packages/design-system/test-results/k-dsy-029/. Report exact props and what the app must change.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8: wave 4 briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-DSY-029: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
