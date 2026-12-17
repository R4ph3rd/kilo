# M7 Pilot feedback

- Status: IN_PROGRESS
- Branch: `kilo/m7-pilot-feedback` (from `kilo/m6-release` at b6f8399)
- Source: the human's review of the 0.0.1 dry-run build, 19 items (2026-12-17), approved for build by the human in the same message ("use subagents, push to main for a new release when tests pass").
- Release: version 0.0.2, tag `v0.0.2`, after review APPROVE, merge to main and green CI. (M6 is tagged `v0.0.1` first, after its round 6 APPROVE.)

## Human feedback (numbered as given)

1. Catalogue: replace the « modifier les produits épinglés » toggle with a settings button at the top right of the catalogue, on the title row.
2. Trial dataset: fill the dynamic zone with products, add today's tickets so « Clôture journalière » has data, one or two returns, and prices to validate.
3. Debugging: in a trial store only, double-click the weight value to type the weight on the keyboard.
4. Catalogue search bar too small: « Rechercher un produit » must be fully visible.
5. Remove the unit-count selector next to the search bar.
6. The quantity in ticket lines must stand out more.
7. Ticket: « 1 ligne » without s.
8. Discount: preset, named discounts as pins (between the input and the %/amount tab), e.g. « Anti-gaspi » −50 %, « Offre de la semaine » −10 %, managed in a « Gestion » tab.
9. New « Gestion » tab in the side nav; move the « Caisse dynamique » section there.
10. Réception: click a receiving row to see the received items. Same in Conformité for a Z row.
11. Stock: the loss icon must mean a drop or a gap, not a bin. Replace the big « seuil de stock bas » button with a gear icon opening stock settings (low-stock threshold, others).
12. Stock filters: below threshold; by DLC (expired first, then near, then the rest).
13. Create a new product record by hand somewhere relevant (Stock).
14. Réglages: a QR code to set up the iOS/Android app (used to scan received orders); it sets up the session until logout.
15. Prix: remove the product dropdown and price-per-kilo input; prices in the table rows are clickable and editable in place; add a search bar at the top.
16. Text dropdowns often lack left padding.
17. Success notifications (e.g. « Prix de « Abricots » enregistré. ») appear out of context: show them as a small banner next to or under the clicked button, disappearing after a short delay.
18. Conformité: « Clôturé en retard » needs space on its left, next to the date.
19. Catalogue: use the large empty space on its right.
20. Server install without the command line: run a `.exe` on Windows (equivalent on macOS) with a minimal window giving the information needed to set up the Kilo app (added by the human after the plan, same day).

## Tasks

| ID | Module | Owner | Model | Depends on | Items | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| K-DSY-019 | design-system | design-system-agent | sonnet | - | 4, 6, 7, 8, 11, 14, 16, 17 | brief; `pnpm --filter @kilo/design-system test` |
| K-ANA-009 | analytics | analysis-agent | sonnet | - | 2 (data) | brief; `uv run pytest` |
| K-POS-030 | pos | backend-builder | sonnet | - | 3, 8 (rules, storage) | brief; core and db tests |
| K-PLT-094 | platform | backend-builder | sonnet | - | 14 (pairing payload) | brief; server and db tests |
| K-PLT-095 | platform | backend-builder | sonnet | K-ANA-009 | 2 (loader) | brief; db tests |
| K-POS-031 | pos | frontend-builder | sonnet | K-DSY-019, K-POS-030 | 1, 3, 4, 5, 6, 7, 8 (pins), 17, 19 | brief; desktop tests, e2e |
| K-PLT-096 | platform | frontend-builder | sonnet | K-DSY-019, K-POS-030 | 8 (management), 9, 17 | brief; desktop tests |
| K-RCV-009 | receiving | frontend-builder | sonnet | K-DSY-019 | 10 (réception), 11, 12, 13, 17 | brief; desktop tests |
| K-PRC-019 | pricing | frontend-builder | sonnet | K-DSY-019 | 10 (Z), 15, 17, 18 | brief; desktop tests |
| K-PLT-097 | platform | frontend-builder | sonnet | K-DSY-019, K-PLT-094 | 14 (UI, mobile scan) | brief; desktop tests |
| K-PLT-098 | platform | build-agent | haiku | K-PLT-097 | 14 (camera permissions in CI) | brief; workflow check |
| K-PLT-100 | platform | backend-builder | sonnet | - | 20 (server launcher status output) | brief; server tests |
| K-PLT-101 | platform | backend-builder | sonnet | - | 20 (launcher app shell, Rust, sidecar) | brief; cargo check, tests |
| K-PLT-102 | platform | frontend-builder | sonnet | K-PLT-101, K-DSY-019 | 20 (launcher window UI) | brief |
| K-PLT-103 | platform | build-agent | sonnet | K-PLT-101 | 20 (CI and release: Windows .exe/.msi, macOS .dmg, bundled Node) | brief |
| K-PLT-099 | platform | build-agent | haiku | all | version 0.0.2, CHANGELOG, install guide | brief |

## Waves

1. K-DSY-019, K-ANA-009, K-POS-030, K-PLT-094, K-PLT-100, K-PLT-101
2. K-PLT-102, K-PLT-103, K-PLT-095, K-POS-031, K-PLT-096, K-RCV-009, K-PRC-019, K-PLT-097, K-PLT-098
3. K-PLT-099, then `/test`, `/review` until APPROVE, merge to the working branch and main, release v0.0.2.

## Decisions taken by the orchestrator

- Item 13: the « Nouveau produit » form lives in Stock (catalogue of record), with a link from Réception.
- Item 3: manual weight entry is a trial-store-only debug input. The sale line records that the weight was typed (not read from the scale), so invariant 4 still holds for scale readings. Fiscal implications deferred (F-items), shown as « Décision provisoire ».
- Item 14: the QR carries the server address and a one-time pairing code, never a long-lived token. Security review deferred: checklist M7-1, « Décision provisoire » hint next to the QR.
- Item 17: success confirmations move to an inline component next to the action; errors that block stay as banners.

- Item 20: a separate Tauri app « Kilo Serveur » (`apps/server-launcher`) bundles the packaged server and a Node 22 runtime (official nodejs.org binaries, downloaded in CI; no new npm dependency). Its window shows status, addresses, setup token with copy buttons, and start/stop. PostgreSQL stays a separate install (linked from the window). Unsigned builds (M6-1): SmartScreen / Gatekeeper warnings. The zip/tar.gz server packages stay for Linux and manual installs.

## Risks

- Many frontend tasks in `apps/desktop/src` in parallel: conflicts in `i18n/fr.ts` and navigation, resolved at merge (additive keys).
- e2e specs may depend on removed controls (quantity selector, pinned toggle, price dropdown): each frontend task keeps `pnpm --filter @kilo/desktop e2e` green.
