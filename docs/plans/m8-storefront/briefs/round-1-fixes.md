# Task briefs: M8 review round 1 fixes

Source: docs/reviews/m8-storefront-round-1.md (CHANGES REQUESTED, findings 1 to 8). Read the finding text there before starting.

Common rules for every task below:
- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`. HEAD must include "M8: review round 1 and fix briefs". Then `pnpm install --frozen-lockfile`.
- Edit only the paths listed for the task. No new dependency. Tokens and indexed DS components only, i18n keys only.
- Run the package tests, typecheck, `pnpm lint` from the root after your last edit (exit 0), and prettier on changed files.
- Commit `<TASK-ID>: <summary>` with trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Never push. Report in docs/harness/templates/agent-report.md format.

## K-POS-036 (backend-builder, sonnet): recovery fidelity, setup delete target check — findings 1 and 4

Paths: `packages/core/`, `packages/db/`, `apps/server/src/setup*.ts`, `docs/modules/pos.md`, `docs/modules/platform.md`.
1. `sale.abandoned` records cancelled lines and line or ticket discounts (optional, additive fields; old events without them still replay). `recoverAbandonedTicket` restores exactly the ticket as it was: cancelled lines stay cancelled, discounts reapplied, prices pinned to their snapshots. `recoverableAbandonedTicket().lineCount` counts active lines only. Golden test: a ticket abandoned at 3,75 € (with a cancelled line and a discount) recovers at 3,75 €. Hash chain still verifies.
2. `POST /setup/delete-existing`: before dropping, verify the target database is a Kilo database (for instance the presence of the Kilo schema or event table, or the name matching the configured or default Kilo name) and refuse otherwise (400, plain reason). Test it with a non-Kilo database in the PG integration test.

## K-DSY-034 (design-system-agent, sonnet): till layout never clips — finding 2, plus aisle tiles

Paths: `packages/design-system/`, `docs/design-system/`.
1. `.kl-page--aside`: the page never scrolls as a whole; the side nav scrolls on its own when taller than the viewport; the top bar (sync state, logout) always stays visible; « Réglages » sits inside the nav background. Use `100dvh` consistently.
2. `TicketPanel`: bring the newest line into view by setting the list's `scrollTop`, never `scrollIntoView` (which scrolls ancestors).
3. `CategoryTile`: human rule 2026-12-23, no image for specific products. A tile without `imageSrc` shows the tint and label only, no category illustration (update R-S9 in RULES.md accordingly). Tiles with a produce cut-out keep it, shown contain.
4. Tests, story at 1024x768 and 1280x800, INDEX.md. Screenshot the till story at 1024x768 at deviceScaleFactor 1 and check the nav, top bar and ticket footer are all visible.

## K-POS-037 (frontend-builder, sonnet): price-changed marker scope, installer naming — findings 3 and 5

Paths: `apps/desktop/src/`, `apps/desktop/e2e/`.
1. « Prix modifié depuis » applies only to the lines of the recovered ticket whose snapshot price differs from the current price, matched by line id (not product), and is cleared when that ticket is validated, cancelled or abandoned. No later ticket shows it. Tests.
2. Installer: rename `confirmArchive`, `runArchive`, the `installer.archive.*` keys (to `installer.delete.*`, keeping fr text) and replace the `box` icon by a delete-appropriate indexed icon.
3. Add an e2e check at 1024x768 that the top bar and the nav « Réglages » entry are visible on the till (it will pass once K-DSY-034 merges; mark it with a clear comment if you run before; the orchestrator runs it after both merge).

## K-PLT-128 (frontend-builder, sonnet): store landing fixes — findings 6, 8 and D2 wording

Paths: `apps/store/`.
1. The « produits en vrac » stat counts only bulk products (vrac categories), not fresh produce; the bulk story shows no apple: use a bulk-appropriate visual or none (no illustration, D10).
2. Hero plates must never show empty tints on first paint: preload or render the hero cut-outs eagerly (`eager`), and in demo mode wait for the hero images.
3. D2 wording: online ordering is not available in this version and nothing is sent to the store. Replace « Préparez ici, retirez en magasin », « Nous vous attendons à la caisse » and similar copy by wording that does not imply a prepared order, e.g. « Composez votre liste ici, retrouvez tout en rayon ». Grep `apps/store/src/i18n/fr.ts` for every such promise.
4. Store tests, typecheck, store e2e (free port), screenshots 1280 and 390 at deviceScaleFactor 1 that you look at.

## K-ANA-013 (analysis-agent, sonnet): trial data never promises a prepared order — D2, D11

Paths: `analytics/`.
The storefront section of `pilot_bulk.json` and `pilot_greengrocer.json` (and the generator that writes it) must not imply an order is sent or prepared: pickup text (« Présentez votre numéro de commande… Votre commande est préparée et mise de côté pendant 24 h »), product descriptions (« À retirer en magasin »), banner (« prêts à retirer ») and any similar copy. Replace with neutral store-visit wording (« Composez votre liste en ligne, retrouvez tout en rayon », opening hours, address). Keep the same seed and the `photo` fields. Add a pytest that greps the storefront strings for « commande », « retir », « préparé », « mise de côté ». `uv run pytest` and `pnpm --filter @kilo/db test` green.

## Round 2 fixes (docs/reviews/m8-storefront-round-2.md)

### K-POS-038 (frontend-builder, sonnet): recovery tests race the remount — finding F1

Paths: `apps/desktop/src/`. In `apps/desktop/src/features/pos/SaleScreen.test.tsx` (lines about 633, 651, 676, 696, 720) the tests grab the ticket panel before the till remounts after « Récupérer le ticket » (`App.tsx` `reopenKey`). Wait for the banner to disappear, or re-query the panel inside the assertion, in all five recovery tests. Acceptance: the file passes 20 runs in a row (`for i in $(seq 20); do pnpm --filter @kilo/desktop exec vitest run src/features/pos/SaleScreen.test.tsx || break; done`), then the full desktop suite passes.

### K-PLT-129 (backend-builder, sonnet): delete-check coverage — finding F2

Paths: `apps/server/src/setup*.ts`. Add PG integration cases: a database with a `schema_migrations(name)` table but no `0001_events.sql` row is refused; a real Kilo database under a custom name (passed in the request and recorded as Kilo by the check) is deleted. Fix the check if a case fails.
