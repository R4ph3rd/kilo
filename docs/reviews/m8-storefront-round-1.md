# Review: m8-storefront, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/m8-storefront against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 992ceb6
- Date: 2026-12-23

## Verdict

CHANGES_REQUESTED

Everything I ran is green: lint, typecheck, unit, pytest, desktop e2e and store e2e. The scope of the installer deletion is correct. Two MAJOR defects remain on the till. First, recovering an abandoned ticket brings back cancelled lines and drops line and ticket discounts, so the customer is overcharged. Second, the K-DSY-028 one-screen layout clips the side nav and scrolls the top bar off screen at 1024x768 and 1280x800.

## Verification run by the reviewer

All runs were at 992ceb6 in /tmp/claude-0/s/018977975287/scratchpad/m8. Logs are `rv-*.log` in the scratchpad.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --offline` | pass | lockfile up to date |
| `pnpm lint` | pass | exit 0 |
| `pnpm typecheck` | pass | 7 projects |
| `pnpm -r test` (with KILO_TEST_* PG env) | pass | core 714, design-system 602, server-launcher 22, db 503 (1 skipped), server 450 (2 skipped), desktop 554, store 35 |
| `uv run pytest` (analytics) | pass | 184 passed |
| server `setup.integration`, `setup`, `storefront`, `static-store` (verbose) | pass | 83 passed. The K-PLT-126 PG test actually runs (not skipped) |
| desktop e2e (config copy on port 4573, `--trace off`) | pass | 37 passed, 1 skipped (M5 C, by design). M3 (b) now passes (K-POS-035) |
| store e2e (config copy on port 4710, desktop and Pixel 7) | pass | 20 passed |

## Acceptance criteria (focus points)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-126 | Drops DB and roles, deletes config, 400 without SUPPRIMER, 403 outside setup mode, idempotent, fresh install works | yes | `setup.integration.test.ts:262-310` ran green on PG; `setup.test.ts:242` |
| K-PLT-126 | Dialog lists the targets, warning, recommendation and « Décision provisoire » (M8-18); button disabled until SUPPRIMER typed | yes | `installerDelete.test.tsx:92-125`; `InstallerScreen.tsx:503-541` |
| K-POS-034 | Recovered ticket has « the same lines » | **no** | F1 probe: cancelled lines come back, discounts are lost |
| K-POS-034 | Recover once, latest only, same day, append-only, chain verifies | yes | `recover-tares.test.ts` (asserts `store.verify()`), state `recoveredByTicket` |
| K-POS-034 | Bag tares 0..200 g, manager only, defaults 8/3 g | yes | `recover-tares.test.ts:121-151`, `bag-tares.test.ts` |
| K-POS-033 | Bags sent as `tareGrams`, never as a container | yes | `WeighPanel.tsx` `tareFields`; `SaleScreen.test.tsx:116-137` asserts `tareGrams` 8 |
| K-POS-033 / K-DSY-028 | Scrolling ticket keeps total and Encaisser on screen | partial | Encaisser stays in view, but the page itself scrolls (F2) |
| K-PLT-127 | Transparent upload keeps alpha, opaque stays JPEG | yes | Real Chromium probe: canvas → `image/webp`, header `RIFF…WEBPVP8X`, corner alpha 0, centre 255; `detectImage` handles VP8X |
| K-PLT-117 | Upload auth (manager), 2 MB, magic bytes = declared type, rate limit, public CORS | yes | `storefront.ts:236-305`; CORS tests memory and PG green |
| K-ANA-012 / D10 | Only fresh produce has a photo | yes | Both fixtures scanned: bulk 0/300 products with `photo`; greengrocer: only produce categories have one, `_pk` categories have none. Demo `PHOTO_OF` holds produce keys only |
| K-PLT-122 / D2 | No « commandez en ligne »; « Commander » opens the « Bientôt » notice | yes | `apps/store/src/i18n/fr.ts:113,127-129` (see open question) |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | `sale.recovered` and `storefront.*` are new events through `emit`; `store.verify()` passes in the recovery test; `storefront_images` has UPDATE/DELETE/TRUNCATE triggers (migration 0007, test green) |
| 2 | Sale never waits on the network | ok | Recovery, bag tares and the swipe actions are local. Only the image uploads use the network, and they are Gestion-only |
| 3 | Frozen price snapshots | ok | Recovered lines pin `snapshotId`; `priceDraft` honours a pinned snapshot (`pos-commands.ts:144-149`); the test sells at 2,50 € after a change to 3,00 € |
| 4 | Scale weight unmodified | ok | `grossGrams: r.grams` unchanged; bag grams only go in `tareGrams` |
| 5 | Rounding up, margin at or above target | ok / n.a. | No change to pricing rounding. Online promo display rounds up (M8-7); offers are not applied at the till (M8-4) |
| 6 | FEFO allocation, bulk bin lot | ok | No change to allocation; a recovered ticket allocates at completion |
| 7 | No grid reorder during open ticket | ok | Grid code untouched; the tap flash is a transient class; `selected` is only used in pin edit; e2e « pin edit on then off » green |
| 8 | No out-of-stock product in a top slot | ok | Untouched |
| 9 | Lot and expiry required for packaged goods | ok | Untouched |
| 10 | No deletion path, no customer data | ok (scoped exception) | The only new destructive path is `POST /setup/delete-existing`: `guard` refuses it once configured (403), it needs the setup token, the body needs `confirm: "SUPPRIMER"`, names are validated by IDENT, `postgres`/`template*` are refused, the role-safety refusals apply, and `%I` is quoted through `format()`. It is idempotent. Grepped the diff: no other DROP, DELETE, TRUNCATE or unlink in product code (the remaining hits are tests). `--reset-config` renames. The store keeps the cart in the browser only and collects no personal data |

## Findings

### F1 [MAJOR] Recovering an abandoned ticket brings back cancelled lines and drops discounts

- Where: `packages/db/src/kilo/pos-commands.ts:452` (the abandonment records `pd.lines`, which includes cancelled lines but not `cancelledLineIndexes` or the discounts) and `:629-662` (recovery maps every line as active). Also `packages/db/src/kilo/queries.ts:659` (`lineCount` counts cancelled lines).
- Reproduction: I ran a scratch vitest probe (since removed). Abandon `{lines:[unit 1 × 2,50 €, unit 3 × 2,50 € with a 50 % line discount], cancelledLineIndexes:[0]}`, then call `recoverAbandonedTicket` and `completeSale`.
- Expected: the recovered ticket matches the abandoned one. The banner shows 3,75 € and the sale should be 3,75 €.
- Actual: the banner reads « 2 lignes, 3,75 € ». The recovered draft has both lines with no discount and the sale totals **10,00 €**. A line the cashier cancelled before the crash reappears and is charged. The code comment acknowledges this (« cancelled-line marks are not kept »), but it contradicts the brief (« the same lines ») and overcharges the customer.
- Fix: record `cancelledLineIndexes`, the line discounts and the ticket discount in `sale.abandoned`. The payload is additive and optional, so older events stay valid. Recovery then restores them, or at least drops the cancelled lines. Also make `lineCount` count only active lines. Add a test with a cancelled line and a discounted line.

### F2 [MAJOR] The one-screen till layout clips the side nav and scrolls the top bar off screen

- Where: `packages/design-system/src/styles/kilo.css:349` (`.kl-page--aside{height:100vh;overflow:hidden}`, added in K-DSY-028) and `TicketPanel.tsx:68-69` (`scrollIntoView`).
- Reproduction: run a Playwright probe on the sale screen at 1024x768 after sign-in and seeding. `.kl-nav` scrollHeight is 862 against a 768 page. `.kl-page.scrollTop` is 94, so the TopBar sits at y = -94. See the screenshots from my e2e run in `apps/desktop/test-results/k-pos-033/ticket-30-lines-1024.png`, `swipe-open.png` and `weighing-bags.png`.
- Expected: the TopBar (store, user, sync state, « Se déconnecter ») and every nav item, including Réglages, are visible and reachable on the till at 1024x768 and 1280x800.
- Actual: the 11 nav items are taller than the screen. A container with `overflow:hidden` can still be scrolled by focus and `scrollIntoView`, and the user gets no scrollbar to undo it. The TopBar ends up out of view and the « Vente » item is cut. The nav background stops above « Réglages », which floats on the page ground. The sync indicator, which matters offline, is hidden while selling.
- Fix: keep `.kl-page--aside` from scrolling at all. Let the nav scroll on its own (`overflow-y:auto` on `.kl-page__nav` or `.kl-nav`, or compact the nav items under a height breakpoint token). Scroll the ticket list with `listRef.scrollTop` instead of `scrollIntoView`. Add an e2e assertion that the TopBar is in the viewport and that `.kl-page` scrollTop is 0 after 30 lines at 1024x768.

### F3 [MAJOR] The « Prix modifié depuis » marker is never cleared

- Where: `apps/desktop/src/App.tsx:127,156` and `SaleScreen.tsx:545`.
- Reproduction: recover a ticket whose product price changed, complete it, then start a new ticket with the same product.
- Expected: the marker shows only on the recovered lines that are pinned to an old snapshot.
- Actual: `priceChanged` lives in Shell state for the whole session and matches by `productId`. The marker also appears on lines priced at the current price in the recovered ticket and in every later ticket. Cashiers will learn to ignore a warning that is false.
- Fix: scope the marker to the recovered draft and its pinned lines. For example, compare `l.snapshotId` with the current snapshot, or clear the list when the ticket with `recoveredFrom` is completed or abandoned. Add a test.

### F4 [MINOR] The deletion endpoint will drop any non-template database name it is sent

- Where: `apps/server/src/setup.ts:856`.
- Detail: the UI always sends the recommended names. The API, though, accepts any IDENT name except `postgres`, `template0` and `template1`. On a shared cluster, a client holding the setup token and admin credentials could drop another application's database.
- Fix: before the DROP, check that the target is a Kilo database. For example, accept only the recommended names, or require that it is owned by the Kilo owner role or contains the Kilo event table. Report `database name refused` otherwise.

### F5 [MINOR] Installer naming still says « archive »

- Where: `InstallerScreen.tsx:128-131,196-224,491`. The state is `confirmArchive`, the handler is `runArchive`, the i18n keys are `installer.archive.*`, and the « Repartir de zéro » button uses the `box` icon as a secondary action.
- Fix: rename to delete or reset. A neutral or danger-leaning icon would also make the button easier to read.

### F6 [MINOR] The « vrac » landing story counts and pictures fresh produce

- Where: `apps/store/src/screens/Home.tsx:99-100`.
- Detail: `bulk = products.filter(p => p.unit === 'kg')` counts apples and carrots as « produits en vrac, vendus à la pesée ». The bulk story then shows an apple (screenshot `landing-full-1280.png`). The K-PLT-122 brief requires stats with « no invented claims ».
- Fix: count only bulk products (product kind or bin, if the projection exposes it). With no bulk photo, show the tinted placeholder, as D10 asks.

### F7 [MINOR] The plan and checklist lag the work

- K-DSY-025, K-DSY-026, K-DSY-027, K-DSY-033 and K-POS-035 have commits but are missing from the task table in `docs/plans/m8-storefront.md` and have no briefs.
- One commit message is `WIP K-PLT-122: manifest demo photos`, outside the `K-<MODULE>-<NNN>: <summary>` convention.
- Checklist row M8-13 still says « original SVG category illustrations are the fallback », which D10 and R-S9 superseded.
- Owner: orchestrator.

### F8 [MINOR] On first paint the hero plates are empty tints

- Where: `landing-fold-1280.png` from the store e2e. The three plates show tint only, while the full-page shot taken later shows the produce. The demo photos load lazily through dynamic imports, so the first screen flashes empty plates.
- Fix: wait for the plate images before the fold screenshot, or preload the hero images. This is a cosmetic issue.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-POS-036 | backend-builder | sonnet | F1 | `pnpm --filter @kilo/db test` with a new test: a cancelled line and line and ticket discounts survive recovery, the sale total equals the abandoned total, and `lineCount` counts active lines; `pnpm --filter @kilo/core test` |
| K-DSY-034 | design-system-agent | sonnet | F2 | `pnpm --filter @kilo/design-system test`, then the desktop e2e `till-feedback.spec.ts` extended: at 1024x768 and 1280x800, after 30 lines the TopBar is in the viewport, `.kl-page` scrollTop is 0, and « Réglages » is reachable |
| K-POS-037 | frontend-builder | sonnet | F3, F5 (installer naming, with the K-PLT-126 owner's agreement) | `pnpm --filter @kilo/desktop test` with a test: after the recovered ticket completes, a new ticket with the same product has no marker |
| K-PLT-128 | backend-builder | sonnet | F4 | `pnpm --filter @kilo/server test` (PG env): a non-Kilo database name is refused with 400 and nothing is dropped |
| K-PLT-129 | frontend-builder | sonnet | F6, F8 | `pnpm --filter @kilo/store test`, store e2e |
| (orchestrator) | orchestrator | opus | F7 | plan table and briefs updated, M8-13 reworded |

## Probes run

- **Recovery with a cancelled line and a discount** (scratch vitest file, deleted afterwards; output in `rv-probe/out.json`): abandoned total 3 750 000, recovered sale total 10 000 000. This is F1.
- **Transparent WebP in real Chromium 1243:** a canvas cut-out encoded with `toBlob('image/webp')` keeps its alpha. The header is VP8X, the corner alpha is 0 and the centre is 255. `detectImage` recognises VP8X, so the server accepts the file with its alpha.
- **Till layout at 1024x768** (Playwright probe outside the repo): nav scrollHeight 862 against a 768 page, `.kl-page` scrollTop 94 before and after 20 lines, TopBar at -94. This is F2.
- **Fixture scan for D10:** 0 of 300 bulk-store products carry a photo. In the greengrocer store, only the produce categories (fruits, légumes, agrumes, exotiques, salades et herbes, champignons) carry one; `epicerie_pk` and `frais_pk` carry none.
- **Delete-path grep** over the product diff: the only destructive statements are in `deleteExisting` (`setup.ts:698-751`). Identifiers are quoted with `format('%I')`, and existence is checked with `$1` parameters.
- **Screenshots reviewed:**
  - Store: landing fold and full page at 1280 and 390, product with and without a photo. Specific products show the tinted aisle placeholder and no picture. Aisle tiles keep their illustrations, as R-S9 allows.
  - Till: swipe open, 30-line ticket at 1280 and 1024, weighing with bags. The swipe buttons are round and 48 px; the layout problems are F2.

## Open questions for the human

- **D2 wording.** The landing says « Préparez ici, retirez en magasin » and « Nous vous attendons à la caisse ». It follows the K-PLT-122 brief and never says « commandez en ligne ». Nothing is sent to the store, though, so a customer may expect a prepared order at pickup. Is this wording acceptable for 0.0.3, or should it read « présentez votre liste en magasin » until M9?
- **Category tiles.** In the bulk store, the aisle tiles (Vrac sucré, Épicerie…) show category illustrations, as RULES R-S9 allows. Does your rule of 2026-12-23, « pour les produits spécifiques ne mets pas d'image », cover these aisle tiles as well?
