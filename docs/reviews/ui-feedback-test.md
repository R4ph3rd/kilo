# UI feedback — /test report (2026-12-23)

Branch `kilo/ui-feedback`. Verify at 9d578ee; server/db with PostgreSQL and K-PLT-131 at 4503e09.

## Stage table

| Stage | Command | Result |
| --- | --- | --- |
| install | `pnpm install --frozen-lockfile` | pass |
| lint | `pnpm lint` | pass |
| typecheck | `pnpm typecheck` | pass |
| unit tests | `pnpm test` | pass — core 726 (after K-PLT-131), design-system 642, server-launcher 22, db 512 + 1 skip, server 459/459 with PostgreSQL (0 skip), store 32, desktop 545 |
| build | `pnpm build` | pass (chunk-size warning only) |
| analytics | `cd analytics && uv run pytest` | 180 passed |
| golden vectors | regenerate all fixtures in a scratch copy, `diff -rq` | byte-identical, no drift |
| desktop e2e | full Playwright suite (`VITE_KILO_SIM=1`), K-POS-037 at 7e1bdda | 37 passed, 1 skipped (m5 C guided install skips itself when a `kilo` database already exists) |
| tauri | `cargo check` in `apps/desktop/src-tauri` | ENV: `gdk-3.0` system library missing in this container (CI Windows build covers it) |

## Criteria-to-test map

| Item | Task | Tests |
| --- | --- | --- |
| 1 no reason pin | K-POS-035 | DynamicZone.test, SaleScreen.test |
| 2 sale tabs, U3 kept | K-POS-035, K-DSY-032 | SaleScreen.test, SaleScreen.pilot.test, Tabs tests |
| 3 full-height ticket | K-DSY-032, K-DSY-035, K-POS-037 | TicketPanel.test, e2e pos-layout (1920×1080 and 1280×800) |
| 4 no shift Montant libre ↔ Catalogue | K-POS-035 | e2e pos-layout bounding boxes |
| 5 hover | K-DSY-031/032 | interaction.test, DataTable.test, component tests |
| 6 compact tables | K-DSY-031, K-PLT-126, K-POS-036 | DataTable.test, RegisterScreen.test, ClosingScreen.test |
| 7 Retours dialog, refund buttons, restock default | K-DSY-032/033, K-POS-036 | Dialog.test (origin), RefundSelector.test, PosScreens.test, e2e m2/m3 |
| 8 Clôture Z two columns | K-POS-036 | ClosingScreen.test, PosScreens.test |
| 9 Prix cards | K-DSY-032 | PriceReviewCard.test |
| 10 Reconditionner form | K-PLT-127, K-PLT-130 | management/labels tests |
| 11 Registre tabs no shift | K-PLT-126, K-DSY-032 | e2e register-tabs |
| 12 Registre sort, chevron, groups | K-DSY-031, K-PLT-126 | DataTable.test, RegisterScreen.test (sortRegisterRows, registerGroupKey) |
| 13 Caisse dynamique descriptions | K-PLT-127, K-PLT-130 | DynamicSettings.test (aria-describedby) |
| 14 Remises table | K-DSY-031, K-PLT-127, K-PLT-130 | DataTable.test (reorder keyboard), management.test |
| 15 mobile app | K-PLT-128, K-PLT-129, K-PLT-131 | mobile.test, App.test, e2e mobile, server storefront.test (mobile upload, photo_set push, memory + postgres), db storefront.test, core effective-image.test |

## Fixed during /test

- Gap: `effectiveImageId` (core) had no direct unit test → K-PLT-131 (11 tests, merged 4503e09). Precedence = latest of settings image and photo, matches the K-PLT-129 brief.
- Server suite had 199 PostgreSQL tests skipped in the first run → rerun with `KILO_TEST_DATABASE_URL`: 459/459 pass.

## Open items

- ENV: `cargo check` needs GTK3 dev libraries; not run here. No Rust changed in this iteration.
- `packages/db/src/kilo/synthetic.test.ts:67` is an unconditional `it.skip` (generated analytics output absent). Pre-existing, not from this iteration.
- e2e M2 (a) takes ~43 s under a 900 s timeout; a regression would look like a 15 min hang. Follow-up for the test owner.

## Re-test after review round 1 fixes (3f47fee)

| Stage | Result |
| --- | --- |
| install, lint, typecheck, build | pass |
| unit tests (PostgreSQL env set) | 2,585 passed, 1 skip: core 729, design-system 653, server-launcher 22, db 513 + 1 skip (`synthetic.test.ts:67`, pre-existing), server 461/461, store 32, desktop 549 |
| analytics pytest | 180 passed |
| desktop e2e (full) | 39 passed, 0 skipped (M5 C ran with the admin DB URL) |
| cargo check | not run (ENV: GTK3) |

Fixed: F1 (K-PLT-132 + desktop test in K-PLT-133), F2/F3/F5 (K-DSY-036, K-POS-038), F4/F6/F8 (K-DSY-036, K-PLT-133), F7 (K-DSY-036).

## Re-test after review round 2 fixes (f46165c)

| Stage | Result |
| --- | --- |
| install, lint, typecheck, build | pass |
| unit tests (both PostgreSQL URLs) | 2,965 passed, 1 skip: core 730, design-system 654, server-launcher 22, db 514 + 1 skip (`synthetic.test.ts:67`, pre-existing), server 461, store 32, desktop 552 |
| analytics pytest | 180 passed |
| desktop e2e (full) | 39 passed, 0 skipped |
| cargo check | not run (ENV: GTK3) |

Fixed: F11 (K-PLT-134 marker `imageRemoved`, K-PLT-135 editor), F12/F14 (K-POS-039), F13 + F15 doc nits (K-DSY-037). Timing-sensitive tests (db audit budget, server sync 4 h cut, desktop pilotDataset) passed first run.
