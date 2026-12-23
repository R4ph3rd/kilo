# Review: m8-storefront, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/m8-storefront, fixes 448f9b9..8fa6c51 (round 1 reviewed 992ceb6)
- Commit reviewed: 8fa6c51
- Date: 2026-12-23

## Verdict

CHANGES_REQUESTED

All eight round-1 findings are fixed in the product, and I verified each one: the code, the tests, the e2e runs and the screenshots. One MAJOR remains, and it is in the tests only. Two of the new K-POS-037 recovery tests are flaky. They read the ticket panel before the till remounts, and they failed in 2 of my roughly 12 runs, so CI can go red on the merge to main.

## Verification run by the reviewer

All runs were at 8fa6c51 in /tmp/claude-0/s/018977975287/scratchpad/m8. Logs are in /tmp/claude-0/s/018977975287/scratchpad/rv2/.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm lint` | pass | exit 0 |
| `pnpm typecheck` | pass | exit 0 |
| `pnpm -r test` (KILO_TEST_* PG env) | pass except desktop, which is flaky | core 714, design-system 604, server-launcher 22, db 507 (1 skipped), server 451 (2 skipped), store 40. Desktop: 557/558 on the first run. Then `SaleScreen.test.tsx` five times: 4 green, 1 red (a different test). The full desktop suite twice more: 558/558 both times. See F1 |
| `uv run pytest` (analytics) | pass | 188 passed |
| `vitest run src/kilo/recover-tares.test.ts` (db) | pass | 9 passed, including the four K-POS-036 tests |
| `vitest run setup.integration.test.ts setup.test.ts` (server, PG) | pass | 30 passed. The PG suite ran: Postgres was up, and the new non-Kilo refusal test is included |
| desktop e2e, full (config copy on port 4583, `--trace off`, `PW_CHROMIUM_PATH`) | pass | 38 passed, 1 skipped (M5 C, by design), including the three till-feedback layout tests |
| store e2e (config copy on port 4721, desktop and Pixel 7) | pass | 20 passed |

## Round-1 findings

| R1 | Fix | Status | Evidence |
| --- | --- | --- | --- |
| F1 recovery restores cancelled lines and discounts | K-POS-036 | resolved | `pos-commands.ts:371-389` records `cancelledLineIndexes`, `lineDiscounts` and `ticketDiscount`. Indexes follow `draft.lines`, which `priceDraft` walks in the same order as `pd.lines`. `pos-commands.ts:704-725` restores them. `queries.ts:660` counts active lines only. The db test asserts that 3,75 € abandoned comes back as a 3,75 € sale, survives a second abandonment, and passes `store.verify()`. The desktop test does the same end to end through the banner |
| F2 till layout clips the nav and scrolls the top bar off | K-DSY-034 | resolved | `kilo.css:351-356`: `overflow:clip` on the page, nav and main, and the nav scrolls on its own. `kilo.css:115`: compact items under a tokenised height (`--size-nav-compact-h`), still 48 px targets. `TicketPanel.tsx:66-69` uses `list.scrollTop`. e2e: `.kl-page` scrollTop is 0 after 30 lines at both sizes, and « Se déconnecter » and « Réglages » are fully in the viewport at 1024x768. Screenshots `ticket-30-lines-1024.png`, `ticket-30-lines-1280.png` and `till-1024.png` show the whole nav inside its background, the top bar with « Synchronisé », and the total and Encaisser in view |
| F3 « Prix modifié » never cleared | K-POS-037 | resolved | `SaleScreen.tsx:544-551` scopes the marker to the recovered draft (`recoveredFrom`), its own line positions, and a pinned price different from the current price. It is cleared on validation, abandon, cancelling a held ticket and interruption (`SaleScreen.tsx:174,365,428,446`). Tests cover a later ticket, abandon, and hold then resume. Lines are never removed, only marked cancelled (`cancelLine`, line 584), so the positions stay stable |
| F4 delete-existing drops any database | K-POS-036 | resolved, test gap F2 | `setup.ts:706-731` accepts the recommended name, the configured name, a database that does not exist, or one with `events` plus the `0001_events.sql` record. Anything else is refused, and so is a database that cannot be inspected. The PG test refuses a look-alike database and nothing is dropped |
| F5 installer naming | K-POS-037 | resolved | `installer.delete.*` keys, `confirmDelete` / `runDelete`, `trash` icon (indexed). No `archive` identifiers left in `InstallerScreen.tsx` |
| F6 bulk stat counts produce | K-PLT-128 | resolved | `landing.ts:30-38` counts kg products in bulk aisles only (9 in the demo). The bulk story shows the tinted « VRAC SUCRÉ » placeholder, and e2e asserts no `img` in it |
| F7 plan and checklist lag | orchestrator | resolved (NIT F3) | The task table has K-DSY-033, K-POS-035 and the five fix tasks. A note covers K-DSY-025/026/027. D11 added. M8-13 reworded |
| F8 empty hero plates on first paint | K-PLT-128 | resolved | `api.ts:65-68` decodes the hero images before the demo resolves, with a 3 s cap; `PlateCluster eager`. e2e checks `complete && naturalWidth>0` with no polling. `landing-fold-1280.png` and `landing-fold-390.png` show the three plates painted |

## Human answers (D11)

| Question | Status | Evidence |
| --- | --- | --- |
| No image on aisle tiles | applied | `CategoryTile.tsx:44` has no illustration fallback. R-S9 and INDEX updated. In `landing-full-1280.png` the « Vrac sucré », « Vrac salé », « Épicerie », « Thés et cafés », « Crèmerie », « Hygiène » and « Divers » tiles show tint and label only; Fruits and Légumes keep their cut-outs |
| Copy never implies a prepared order | applied | Store `fr.ts`: grepping « retir », « retrait », « prépar » and « attend » finds only « Retirer » (remove from cart). « Commander » still opens the « Bientôt » notice, which now says « rien n'est envoyé au magasin ». Demo `pickupInfo` and banner reworded. The e2e asserts no `retir|retrait|nous vous attendons` on the landing. In analytics, the generator and both fixtures are reworded, and the new pytest greps every storefront string for « commande », « retir », « préparé » and « mise de côté » |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | The `sale.abandoned` fields are optional and additive (`payload.ts:402-404`). `canonicalJson` omits undefined keys, so an event without marks hashes exactly as before. The « older event » test checks the payload has none of the three keys and that recovery replays it. `store.verify()` passes in all the new recovery tests. No update or delete path added. FISCAL: tracked as M8-15 (see F3) |
| 2 | Sale never waits on the network | ok | Recovery, the marker and the layout are local. The store's hero decode is demo only, with a 3 s cap |
| 3 | Frozen price snapshots | ok | Recovered lines keep `snapshotId`. The marker compares the pinned and current prices and never re-prices. The 3,75 € sale is priced from the pinned snapshots |
| 4 | Scale weight unmodified | ok | No change to weight handling |
| 5 | Rounding up, margin at or above target | n/a | No pricing change. Restored discounts go through the same `computeTicket` checks as a fresh ticket |
| 6 | FEFO allocation, bulk bin lot | ok | Untouched. A recovered ticket allocates at completion; cancelled lines are excluded (`sale.cancelledLines` has 1 entry in the test) |
| 7 | No grid reorder during open ticket | ok | Grid code untouched. Moving `ActionFeedback` into the aside does not touch the tile order |
| 8 | No out-of-stock product in a top slot | ok | Untouched |
| 9 | Lot and expiry required for packaged goods | ok | Untouched |
| 10 | No deletion path, no customer data | ok (scoped exception) | The only destructive path is still `/setup/delete-existing`, now narrowed further by `isDeletableDatabase`. Target-database access is parameterised (`$1`) or a fixed query. No personal data added |

## Design system

- Desktop and store diffs: grepping for hex, `rgb(`, px literals, `style=`, raw `<button>` and `<input>` finds nothing.
- The new token `size-nav-compact-h` is in `tokens.css`, `tokens.json` and `tokens.ts`. The media query uses the literal 880px with a comment, as the existing breakpoints do (a CSS limit).
- INDEX.md and RULES.md R-S9 are updated for `CategoryTile`, `PageLayout` and `TicketPanel`.

## Findings

### F1 [MAJOR] Two new recovery tests are flaky: they read a stale ticket panel

- Where: `apps/desktop/src/features/pos/SaleScreen.test.tsx:696` and `:720`. Lines `:633`, `:651` and `:676` use the same pattern and are exposed to the same race.
- Reproduction: `cd apps/desktop && for i in 1 2 3 4 5; do pnpm exec vitest run src/features/pos/SaleScreen.test.tsx; done`. In my runs the full-suite run failed « brings a ticket abandoned at 3,75 € back at 3,75 € », and 1 of 5 file runs failed « keeps the marker while the recovered ticket is held, then resumed ». The failure dump is the panel with « Ticket vide, 0 ligne ».
- Cause: after the recover click, Shell bumps `reopenKey` (`App.tsx:255`, `ErrorBoundary key`), so the till remounts with a new `ticket-panel` element. The tests capture `within(screen.getByTestId('ticket-panel'))` right after the click. When the remount comes after that capture, `findByText` keeps polling the detached old panel until it times out.
- Expected: a test fails only when the behaviour breaks.
- Actual: CI fails intermittently on correct code.
- Fix: after the recover click, wait for the banner to go (`await waitForElementToBeRemoved(banner)`) or for the open slot to hold the new draft, and only then query the panel. Alternatively re-query it inside the assertion: `await waitFor(() => expect(within(screen.getByTestId('ticket-panel')).getByText(...)).toBeInTheDocument())`. Apply this to all five recovery tests.

### F2 [MINOR] The delete-existing target check is tested on one branch only

- Where: `apps/server/src/setup.integration.test.ts:240`, which tests `setup.ts:706-731`.
- Detail: the test's `schema_migrations` has a `version` column, so the marker query throws and the refusal comes from the `catch`. Two branches have no test:
  - a well-formed `schema_migrations(name)` without the `0001_events.sql` row, which should be refused;
  - a real Kilo database under a custom name, accepted through the marker, which should be deleted.
- A regression in the marker SQL would go unnoticed.
- Fix: add both cases to the PG integration test.

### F3 [MINOR] Checklist row M8-15 does not record the new fiscal payload fields

- Where: `docs/plans/post-mvp-checklist.md:82`.
- Detail: `sale.abandoned` now carries `cancelledLineIndexes`, `lineDiscounts` and `ticketDiscount`, and `types.ts` flags them FISCAL. The M8-15 row still covers only the treatment of abandoned and recovered tickets, so the NF525 review could miss the payload change.
- Fix: name the three additive fields in M8-15.

### F4 [NIT] Legacy abandonments: the banner and the recovered ticket disagree

- Where: `packages/db/src/kilo/queries.ts:660` and `pos-commands.ts:707`.
- Detail: an abandonment written before K-POS-036 that held a cancelled line shows a banner total that excludes that line, and a `lineCount` that includes it. Recovery then brings the line back active. pos.md documents this. It only affects tickets abandoned before the upgrade on the same business day, so it has no practical impact for 0.0.3.

### F5 [NIT] The bulk stat depends on a list of French slug words

- Where: `apps/store/src/lib/landing.ts:7-27`.
- Detail: the list errs towards under-counting, which is safe for « no invented claims ». A bulk product kind in the public projection (M9) would be sturdier than aisle names.

### F6 [NIT] Agent-internal merge commits on the feature branch

- Where: `30589af` and `5102bda` (« Merge remote-tracking branch … into worktree-agent-… »).
- Detail: these are outside the `K-<MODULE>-<NNN>: <summary>` convention. They are harmless, but the history would read cleaner without them.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-POS-038 | frontend-builder | sonnet (haiku would do) | F1 | `cd apps/desktop && for i in $(seq 1 20); do pnpm exec vitest run src/features/pos/SaleScreen.test.tsx \|\| exit 1; done` green 20 times, then `pnpm --filter @kilo/desktop test` |
| K-PLT-129 | backend-builder | sonnet | F2 | `pnpm --filter @kilo/server test` with the PG env, the two new cases running (not skipped) |
| (orchestrator) | orchestrator | opus | F3 | M8-15 row lists the three `sale.abandoned` fields |

## Probes run

- **Till layout after a sale** (Playwright probe outside the repo, against the built preview, 12 lines then a cash payment at 1024x768 and 1280x800):
  - `.kl-page` scrollTop stays 0, and the aside is exactly the main area (648 and 680 px).
  - After validation, the confirmation « Ticket n° 1 validé : 12,78 € » sits under the ticket panel without pushing Encaisser off screen.
  - Screenshots: /tmp/claude-0/s/018977975287/scratchpad/rv2/probe-12-1024.png and /tmp/claude-0/s/018977975287/scratchpad/rv2/probe-after-1024.png.
- **Screenshots reviewed:**
  - Till: `ticket-30-lines-1024.png`, `ticket-30-lines-1280.png` and `till-1024.png` from my e2e run.
  - Store: `landing-fold-1280.png`, `landing-full-1280.png`, `landing-fold-390.png` and `landing-full-390.png`.
  - In all of them, no clipping, the plates are painted, the aisle tiles are tint-only, the bulk story is a placeholder, and the copy is reworded.
- **Flaky-test diagnosis:** read the failure DOM dump, which shows the stale empty panel, and traced it to the `reopenKey` remount (F1).
- **Order-wording grep** of the store `fr.ts`, `demo.ts`, `pilot-seed.ts`, the core storefront code and the server: no remaining pickup or prepared-order promise.
- **Old-event hashing:** `canonicalJson` drops undefined keys (`hash.ts:42`), and `abandonedMarks` emits a key only when it has content. A ticket without marks therefore produces the same payload as before K-POS-036, and the « older event » test confirms the keys are absent.
