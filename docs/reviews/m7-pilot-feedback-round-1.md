# Review: m7-pilot-feedback, round 1

- Reviewer: reviewer (opus)
- Branch: `kilo/m7-pilot-feedback` against `b6f8399` (M6 tip at M7 branch start)
- Commit reviewed: `88c5f25` (Merge K-DSY-023). Remote tip `cd76f2d` adds only a one-line `docs/harness/STATUS.md` change, so the code is the same.
- Date: 2026-12-17

## Verdict

CHANGES_REQUESTED

All suites, e2e, smokes and mutation probes pass, and 19 of the 20 human items behave as the human described them. One MAJOR finding remains. The mobile setup path (item 14) has no working route on iOS: the camera scan is unavailable in WKWebView and the « paste the text » fallback promised by the install guide does not exist, because Réglages never shows the text or the code. There are also five MINOR findings, mostly about docs accuracy.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | covers `apps/server-launcher/src` with the design-system rules (K-PLT-104) |
| `pnpm typecheck` | pass | 6 packages, including `@kilo/server-launcher` |
| `pnpm exec prettier --check .` | pass | |
| `@kilo/core` test | pass | 692 tests |
| `@kilo/db` test | pass | 482 passed, 1 skipped (synthetic year file absent, as before) |
| `@kilo/server` test, PostgreSQL | pass | 364 passed, 2 skipped (`cli-config` restore cases, as before). Includes the `mobile-setup [postgres]` suite |
| `@kilo/design-system` test | pass | 417 tests |
| `@kilo/server-launcher` test | pass | 11 tests |
| `@kilo/desktop` test | pass | 464 tests |
| `cargo test` in `apps/server-launcher/src-tauri` (Linux, scratch copy, `CARGO_TARGET_DIR` outside the repo) | pass | 6 tests; the crate compiles with the capability file |
| `uv run pytest` (analytics) | pass | 174 tests |
| `node --test scripts/*.test.mjs` | pass | 21 tests |
| `node scripts/check-workflows.mjs` | pass | 3 files |
| `pnpm --filter @kilo/server package` + `scripts/smoke-server.mjs` | pass | `smoke ok: version 0.0.2 on linux` |
| `scripts/prepare-launcher-resources.mjs --platform linux-x64` (out to scratch) + `scripts/smoke-launcher.mjs` | pass | downloads Node 22.24.0, `sha256 ok`, `launcher smoke ok`; no token printed |
| Playwright e2e (config copy on port 4191, `PW_CHROMIUM_PATH`, `--trace off`) | pass | 30 passed, 1 skipped: M5 C was skipped because a `kilo_app` role from another worktree exists on the shared cluster. CI ran it |
| GitHub Actions, latest run on `kilo/m7-pilot-feedback` (`gh api .../actions/runs`) | success | run 49956236515 on `cd76f2d`: `checks` success, `e2e` success (31 passed, including M5 C in 1.9 min); build jobs skipped as designed for a branch. The run on `88c5f25` was cancelled because the next push superseded it |

The Windows and macOS launcher builds (`build-launcher` in release.yml, `build-launcher-windows` in ci.yml) cannot run here and have never run in CI. They first run on the merge to main or on a release dry run.

## The 20 human items (checked in the app with the bulk trial dataset, 1280x800)

Screenshots are in the reviewer scratch dir `/tmp/claude-0/s/018977975287/scratchpad/shots/`: `01-register.png`, `02-manual-weight-input.png`, `04-discount-presets.png`, `05-gestion.png`, `06-stock.png`, `08-reception-detail.png`, `09-prix.png`, `09b-prix-edit.png`, `11-conformite-z.png`, `12-reglages-qr.png`, `13-cloture.png`, `L-setup.png`, `L-running.png`, `L-error-port.png`, `L-error-db.png`.

| # | Item | Delivered | Evidence |
| --- | --- | --- | --- |
| 1 | Settings button on the catalogue title row | yes | `SaleScreen.tsx` `IconButton icon="settings"` `data-testid="pin-edit"` on the title row; the Toggle is gone |
| 2 | Trial dataset fills the dynamic zone, today's tickets, returns, prices to validate | yes | after loading: 18 dynamic tiles (`01-register.png`), Clôture Z shows 16 tickets for 17/12 (`13-cloture.png`), Prix shows « Prix à valider (8) »; refunds covered by `pilot-seed.test.ts` |
| 3 | Trial only: double-click the weight to type it | yes | `ScaleReadout onWeightDoubleClick` passed only when `trialStore`; « Saisir le poids » button as the touch path; line shows « POIDS SAISI » and « Décision provisoire » (`04-discount-presets.png`); refused outside a trial store in `priceDraft` |
| 4 | Search bar fully visible | yes | `SearchField fullWidth` |
| 5 | Unit-count selector removed | yes | `QuantityStepper` removed from the catalogue |
| 6 | Ticket line quantity stands out | yes | `TicketLine quantity` pill « 0,750 kg » |
| 7 | « 1 ligne » | yes | « 1 ligne » in the ticket header (R-N2 also gives « 0 ligne ») |
| 8 | Named discount pins, managed in Gestion | yes | chips « Anti-gaspi », « Offre de la semaine » between the %/Montant switch and the keypad; Gestion « Remises prédéfinies » with add, edit, remove and reorder (`05-gestion.png`) |
| 9 | Gestion tab, Caisse dynamique moved there | yes | `05-gestion.png`; Réglages no longer shows it |
| 10 | Réception row detail; Conformité Z row detail | yes | `08-reception-detail.png` (but see F4: the cost column is clipped); `11-conformite-z.png` (by payment method, by VAT rate, ticket count, signature) |
| 11 | Loss icon is a drop, gear for stock settings | yes | `trend-down` and `settings` icon buttons per row (`06-stock.png`) |
| 12 | Filters: below threshold, by DLC | yes | chips « Sous le seuil », « Par DLC »; `visibleProducts` sorts expired, then nearest, then no date |
| 13 | New product by hand from Stock | yes | « Nouveau produit » in Stock (also reachable from Réception through `#/stock/new`); a product with no stock is listed at once |
| 14 | QR in Réglages for the mobile app, session until logout | partly | QR, countdown, « Nouveau code » and the provisional notice work (`12-reglages-qr.png`). On iOS there is no working path: see F1 |
| 15 | Prix: no dropdown or per-kilo input, editable prices, search at the top | yes, in « Saisie manuelle et étiquettes » | `09b-prix-edit.png`. The Prix screen opens on the « Calculateur » tab, which still has a product dropdown (`09-prix.png`). See open question 1 |
| 16 | Dropdown left padding | yes | `Select` value padding documented in INDEX; visible in `09-prix.png` |
| 17 | Success messages next to the button | yes | `ActionFeedback` in SaleScreen, Stock, Réception, Prix, Clôtures, Gestion, mobile panel and launcher; no `Toast` left for user-action confirmations in the touched screens |
| 18 | « Clôturé en retard » spacing | yes | `Inline gap={2}` around date and badge (`ClosureHistory.tsx`) |
| 19 | Catalogue uses the right-hand space | yes | `Grid min="size-tile-w"` of `ProductTile fluid`, 3 columns at 1280 |
| 20 | Server without the command line | yes (Linux mock and smoke only) | Kilo Serveur window: state badge, addresses with copy buttons, masked setup token, PostgreSQL link, error mapping (`L-*.png`). The Windows and macOS installers are unverified until CI builds them |

## Acceptance criteria (by task, summary)

| Task | Met | Evidence / gap |
| --- | --- | --- |
| K-DSY-019..023 | yes | `ActionFeedback`, `CameraPreview`, `DataTable rowLabel`, `Dialog info`, `size-tile-w`, `ProductTile fluid`, `ScaleReadout onWeightDoubleClick`, `QrCode` exported; INDEX rows present (checked by `index.test.ts`); RULES R-N1, R-N2 added |
| K-ANA-009, K-PLT-095 | yes | pytest 174; day 0 anchored on the Paris date, events clamped to `now`, grid recomputed at `opening` |
| K-POS-030 | yes | presets in core and settings; `weightSource` and discount `label` in the payload guard; `manual_weight_refused` |
| K-POS-031, K-POS-032 | yes | see items 1, 3–8, 17, 19 |
| K-PLT-094, 105 | yes | manager-only endpoint, 5 min single use, role in `/pair`, mobile identity reuse limited to known active mobile ids of the same store |
| K-PLT-096 | yes | Gestion route and presets CRUD |
| K-RCV-009 | yes, with F4 | detail dialog columns |
| K-PRC-019 | yes | see items 10, 15, 18 |
| K-PLT-097, 106 | no (AC 2 on iOS) | F1 |
| K-PLT-098 | yes | camera permission steps in ci.yml for Android and iOS, `scripts/native-camera.test.mjs` |
| K-PLT-100..104 | yes, with F5 (docs) | contract, Rust parsing tests, CI and release wiring |
| K-PLT-107 | yes, except F2 | `normalizeServerUrl` used by the installer, pairing, sync transport and archive client; F2 of M6 (dead export) removed; F4 (e2e cleanup) done |
| K-PLT-099 | partly | version 0.0.2 consistent; CHANGELOG and install guide inaccuracies (F3, F5, and the install-guide part of F1) |

Version consistency: root `package.json`, `packages/db/package.json`, `KILO_SOFTWARE_VERSION`, both `tauri.conf.json` files and the launcher mock all say `0.0.2`. Workspace packages and Cargo crates stay at `0.0.0`, as in 0.0.1.

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Presets are a `settings_changed` event (JSON value); `weightSource` and `label` are optional payload fields; the server migration `0006` only adds columns; pairing reuse revokes old tokens (UPDATE `revoked_at`), with no DELETE. Checklist M7-3 tracks the canonical-form question |
| 2 | Sale never waits on the network | ok | New register paths make no network call; the mobile QR request is in Réglages only |
| 3 | Frozen price snapshots | ok | the preset label is copied onto the sale discount at validation (`pos-commands.ts`); later preset edits do not touch past sales; Prix edits go through `setManualPrice` (new snapshot) |
| 4 | Scale weight unmodified | ok | the scale path is unchanged (`add()` passes `r.grams`); typed weights are flagged `weightSource: 'manual'` and accepted only on a trial store. Mutation: removing the trial check fails `pos-commands.test.ts › refuses a typed weight outside a trial store` |
| 5 | Rounding up, margin at or above target | ok | rounding untouched; preset amounts are whole cents in micros (`discountPresetProblems`) |
| 6 | FEFO, bulk bin lot | ok | untouched |
| 7 | No grid reorder during an open ticket | ok | DOM order unchanged by `Grid` (`pos-fluid.spec.ts`, M4 e2e); the grid is recomputed only once, at the end of the trial load |
| 8 | No out-of-stock product in a top slot | ok | M4 e2e (a) passes; `pilot-seed.test.ts` checks the grid after the load |
| 9 | Lot and DLC/DDM for packaged goods | ok | receiving validation untouched; the standalone product form creates no lot |
| 10 | No deletion path, no customer data | ok | mobile logout clears only the sync settings (token) and keeps the identity and every event; removing a preset writes a new settings value; stock filters only hide rows |

## Findings

### F1 [MAJOR] iOS cannot complete the mobile setup (item 14); the install guide describes a text that is never shown

- Where: `apps/desktop/src/features/settings/MobileSetupPanel.tsx:112-118` (only the QR and the countdown are rendered; `QrCode label` hides the payload on purpose); `docs/pilot/install.md:476-478`; checklist M7-6.
- Reproduction: in Réglages › Application mobile, click « Afficher le QR » (`12-reglages-qr.png`). Neither the `kilo-setup:1?...` text nor the server address with the 8-character code appears anywhere. On iOS (Capacitor, WKWebView) `cameraScanAvailable()` is false because there is no `BarcodeDetector`, so `MobileScan` offers only the paste field. The PairingForm also shown on the mobile first-run screen needs an address and a code, and the mobile code is never shown either.
- Expected: an iOS device can be set up, and the guide matches the screen. The guide's step 3 says: « copier le texte de configuration affiché avec le QR et le coller ».
- Actual: an iOS user has nothing to paste or type. The setup only works on a platform where the WebView exposes `BarcodeDetector`, which is not verified for the Android WebView either.
- Suggested fix: under the QR, show the server address and the one-time code as text. Either reveal the code on demand (the code is single use and lives 5 minutes) or show the full setup text with a copy button. Then fix the guide to name the exact fields. A mobile code typed into the existing PairingForm already works, since `/pair` returns `role: 'mobile'` and `pair()` keeps it.

### F2 [MINOR] The mobile code request uses the raw saved address, not the normalized one (M6 F1 class)

- Where: `apps/desktop/src/features/settings/MobileSetupPanel.tsx:60`.
- Reproduction: a sync address saved before 0.0.2 as `http:10.1.2.3:3000`. 0.0.1 saved the trimmed raw text; the sync transport and the archive client now normalize it, but this panel does not. `new URL('http:10.1.2.3:3000/v1/stores/s/mobile-pairing-codes', 'http://tauri.localhost/')` gives `http://tauri.localhost/10.1.2.3:3000/v1/...`: the request carries the device bearer token to the page origin (Tauri on Windows uses `http://tauri.localhost`).
- Expected: like every other request since K-PLT-107, built from `normalizeServerUrl(syncSettings.url)`.
- Actual: built with `syncSettings.url.replace(/\/+$/, '')`.

### F3 [MINOR] CHANGELOG 0.0.2 is not accurate

- Where: `CHANGELOG.md:10` says « 19 remarques »; the plan lists 20 items, and item 20 (Kilo Serveur) is in the same section. `CHANGELOG.md:79` says « M7-3 : libellé de remise affiché sur la caisse et le ticket ». The label is stored on the sale discount event but is not shown at the till (TicketPanel shows only the amount) and not printed on the receipt (`features/pos/receipt.ts` has no discount label). Checklist M7-3 itself is about the signed payload's new optional fields. M7-4, M7-5 and M7-6 (mobile session without PIN, launcher secrets, iOS without a camera scan) are missing from « Décisions provisoires ».
- Expected: 20 remarks; M7-3 worded like the checklist; M7-4 to M7-6 listed.

### F4 [MINOR] Réception detail: the cost column is pushed out of the dialog

- Where: `apps/desktop/src/features/receiving/DeliveryDetail.tsx:47-56`, inside a modal `Dialog`.
- Reproduction: Réception › click the row of any validated delivery at 1280x800 (`08-reception-detail.png`). Only Produit, Quantité, Lot and DLC / DDM are visible. « Prix » (the cost the brief asks for) needs a sideways scroll that nothing hints at.
- Expected: the received lines with their cost readable without hunting (a wider dialog or fewer columns, from the design system).

### F5 [MINOR] Install guide and the launcher's actual behaviour

- Where: `docs/pilot/install.md:35-37`.
- The guide says the window shows « le code d'installation et le jeton »: there is a single value, the installation code (setup token).
- Nothing tells the user that the server runs only while the Kilo Serveur window is open, that closing it stops the server (after a confirmation), and that after a restart of the computer they must open Kilo Serveur and click « Démarrer le serveur » again. The app does not start the server by itself on launch (K-PLT-101 AC 2 said « on app start, spawn »), and it does not start at login. For the store server this is the main operating rule and belongs in the guide.

### F6 [NIT] Month and year rows in the closure history are focusable but do nothing

- Where: `apps/desktop/src/features/compliance/ClosureHistory.tsx:86,110`. `onRow` applies to every row, so month and year rows get `tabIndex=0` and an aria label, yet `show()` returns early for them.

### F7 [NIT] The launcher stops the server with SIGKILL

- Where: `apps/server-launcher/src-tauri/src/lib.rs:161-171` (`Child::kill`). The server has no chance to close its PostgreSQL pool or finish a request. It is harmless for an append-only store (an open transaction rolls back), but SIGTERM with a short grace period would be cleaner on macOS. An orphaned node process is possible if the launcher itself crashes.

### F8 [NIT] The QR's `store` field is not cross-checked

- Where: `apps/desktop/src/features/installer/MobileScan.tsx:52-66`. `payload.storeId` is parsed but never compared with the `storeId` returned by `/pair`. The code alone decides, so there is no security impact; a mismatch could still be reported.

## Security review (mobile pairing, Kilo Serveur)

- Mobile code issuance: `POST /v1/stores/:storeId/mobile-pairing-codes` authenticates the bearer and checks the store, and it refuses static tokens and `register`/`mobile` roles with 403. The code is single use (atomic `UPDATE ... consumed_at IS NULL RETURNING`), 5 minutes, hashed at rest, and subject to the `/pair` failure lockout. Every pre-existing token becomes `manager` (migration 0006, provisional, M7-1). Every desktop paired before 0.0.2 can therefore issue mobile codes: accepted as provisional.
- Identity reuse: only when the code's role is `mobile`, the id matches `^mobile-[A-Za-z0-9-]{1,64}$`, and the id has a non-revoked `mobile` token in the same store. The old tokens are then revoked. Mutations: forcing `hasActiveDevice` to true fails « never lets a mobile code take over another identity »; dropping the `role === 'mobile'` condition fails « ignores it for non-mobile codes ». Residual risk, already on the checklist (M7-4): anyone holding a fresh mobile code can claim, and so kick off, another active phone of the store, because device ids are not secret.
- Mobile role on the client: `canOpen(..., mobile)` limits the device to Réception; the mobile « user » is `receiver` without a PIN. Mutation: removing the route filter fails « opens only Réception on a mobile device ». The server does not restrict what a mobile token may push or pull (full store sync scope). Accepted under M7-4, worth stating to the human.
- Logout on mobile drops the local token but does not revoke it on the server (M7-4: no revocation screen). Nothing is deleted locally.
- URL normalization: mutation (`raw + path` instead of `origin + path`) fails 12 tests. Gap: F2.
- Kilo Serveur: the setup token appears only in the JSON status line on stdout in launcher mode. The human banner is suppressed (`main.ts`). The Rust side keeps it only in memory, never logs it, and forwards stderr lines only, which do not carry it. `smoke-launcher.mjs` does not print the line. The UI masks the token by default. The capability is `core:default` plus `core:window:allow-destroy`. The CSP is `default-src 'self'`, with `connect-src` limited to IPC. There is no shell or opener plugin: the PostgreSQL link is copyable text. Node is downloaded from nodejs.org and checked against `SHASUMS256.txt`, fetched over HTTPS from the same origin. It is not GPG-verified: acceptable, noted.
- Release: assets `kilo-serveur-<v>-windows-setup.exe`, `-windows.msi`, `-macos-arm64.dmg`, `-macos-x64.dmg` are picked with the exactly-one rule. All four are in `SHA256SUMS` (`sha256sum kilo-*`), and `publish` needs `build-launcher`. The x64 macOS build runs on `macos-15-intel`, so the bundled node is smoke-tested natively. `build-launcher` does not need `ci`, but `publish` does.

## Design system and i18n

- Grep of `apps/desktop/src` and `apps/server-launcher/src` (non-test) for hex and rgb colours, px literals, `style={{`, and raw `button`, `input`, `select` or `textarea` elements: no hits.
- New components (`ActionFeedback`, `CameraPreview`) and new props are in INDEX.md (enforced by `index.test.ts`). The new rules are in RULES.md as R-N1 and R-N2.
- The launcher uses a native `<details>`/`<summary>` for « Détails ». No indexed disclosure component exists, and this is not an interactive control the rules forbid. Acceptable.
- All new strings go through `fr.ts` keys. The launcher has its own `i18n/fr.ts`.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-108 | frontend-builder | sonnet | F1 (UI), F2, F8 | `pnpm --filter @kilo/desktop test` with new tests: (a) the panel shows the server address and the code, or the setup text with a copy button, next to the QR; (b) the mobile first-run accepts it and pairs with `role: 'mobile'` without a camera; (c) the request URL for `http:10.1.2.3:3000` is `http://10.1.2.3:3000/v1/...`. Then `pnpm lint`, `pnpm typecheck` |
| K-RCV-010 | frontend-builder | sonnet | F4 | `pnpm --filter @kilo/desktop test`; a 1280x800 screenshot shows the « Prix » column of the delivery detail without scrolling (escalate to design-system-agent if `Dialog` needs a wide variant) |
| K-PLT-109 | build-agent | haiku | F1 (guide), F3, F5 | after K-PLT-108: `docs/pilot/install.md` mobile section names the real fields; launcher section fixed (one code; the window must stay open; « Démarrer le serveur » after each restart); `CHANGELOG.md` says 20 remarks, M7-3 matches the checklist, M7-4 to M7-6 listed. `pnpm exec prettier --check docs CHANGELOG.md` |

F6 and F7 are optional (NIT).

## Probes run

- Mutation, manual weight allowed outside a trial store: 1 db test fails (good).
- Mutation, mobile route filter removed: 1 desktop test fails (good).
- Mutation, identity reuse without the active-mobile check: 1 server test fails; reuse for non-mobile codes: 1 server test fails (good).
- Mutation, URL normalization bypassed: 12 desktop tests fail (good).
- URL resolution of `http:10.1.2.3:3000/...` against `http://tauri.localhost/`, `tauri://localhost/` and `https://tauri.localhost/` (F2).
- Full trial load (bulk) in the browser build, a sale with a typed weight (0,750 kg × 28,90 €/kg = 21,68 €), weight shown unchanged, « POIDS SAISI » marker, preset chips, every screen listed above.
- Kilo Serveur UI in mock mode (setup, running, port busy, database error) at 520x640.
- Packaged server, and prepared launcher resources (linux-x64 dry run), started with `--launcher`.

## Open questions for the human

1. Item 15: the Prix screen opens on « Calculateur », which still has a product dropdown. The change went into « Saisie manuelle et étiquettes », the only tab with a price table and a per-kilo input. Is that the screen you meant, and should Prix open on that tab?
2. Item 20: should Kilo Serveur start the server by itself when the app opens, and should it start at login, so the store server comes back after a reboot? Today both need a click.
3. Item 11: the gear opens per-product stock settings on each row. Did you want a single gear for the whole Stock screen instead?
