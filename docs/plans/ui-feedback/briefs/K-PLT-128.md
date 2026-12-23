# Task brief: K-PLT-128 Mobile app: scanner for receiving and product photos only

- Module: platform (desktop client, mobile shell) · Agent: frontend-builder · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 3 (item 15; decision U2) · Branch: kilo/ui-feedback

## Goal

The Android/iOS app (Capacitor shell around the desktop web build) is not a copy of Kilo: it only (a) scans QR codes and barcodes to receive orders and (b) takes photos to fill product sheets. Nothing else is reachable on the phone.

## Read first

1. CLAUDE.md, and the Working rules in docs/plans/ui-feedback.md
2. docs/modules/platform.md (mobile pairing K-PLT-094/105, K-PLT-129 section), docs/modules/receiving.md
3. docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md
4. apps/desktop/src/features/installer/MobileScan.tsx (`isMobileApp`, camera scan), apps/desktop/src/app/access.ts (MOBILE_ROUTES), apps/desktop/src/App.tsx
5. K-PLT-129 report (in the orchestrator's message): `kilo.setProductPhoto`, mobile upload allowed; apps/desktop/src/features/storefront/imageUpload.ts (`resizeImage`, `uploadImage`: reuse, read-only)

## Owned paths

- apps/desktop/src/features/mobile/ (new: the mobile shell and its screens and tests)
- apps/desktop/src/App.tsx and apps/desktop/src/main.tsx (only the branch that renders the mobile shell when `isMobileApp()` or a mobile identity)
- apps/desktop/src/app/access.ts (mobile routes)
- apps/desktop/src/features/installer/MobileScan.tsx (only if pairing needs to move into the mobile shell)
- apps/desktop/src/features/receiving/ — only to reuse/expose the scan-to-receive flow for a phone layout, without changing desktop behaviour
- apps/desktop/src/i18n/fr.ts (additive), apps/desktop/e2e/ (new mobile spec), docs/modules/platform.md (additive)

## Acceptance criteria

1. In the Capacitor shell (`isMobileApp()` true) the app renders a dedicated mobile shell, never the desktop shell, SideNav, installer wizard, till or Gestion:
   - Not paired: a single pairing screen (scan the setup QR code from Réglages › Appareil mobile, or type the code) — reuse MobileScan.
   - Paired: two big tabs (DS Tabs or a bottom bar from DS) « Réception » and « Photos produits », plus « Se déconnecter » in a menu.
2. Réception: camera scan (BarcodeDetector as today, manual entry fallback) of order QR codes and product barcodes (GTIN, GS1-128) feeding the existing receiving flow (open/continue a delivery, add lines, lot and DLC/DDM required for packaged products, invariant 9), laid out for a phone (one column, ≥ 48 px targets).
3. Photos produits: search/scan a product (barcode scan selects it), take a photo (`FileField` with image accept and camera capture if the DS supports it, else escalate a DS request), preview, resize with `resizeImage`, upload with `uploadImage` (mobile token), then `kilo.setProductPhoto({productId, imageId})`; success via `ActionFeedback`; offline/server unreachable: clear message, retry button, nothing lost (keep the picked file in memory until sent).
4. A desktop/web (non-Capacitor) build is unchanged; a mobile-paired identity on desktop also gets the mobile shell (same rule as today's MOBILE_ROUTES, now the shell). Tests: vitest with `window.Capacitor` stubbed (shell shown, no SideNav/till), photo flow with mocked fetch, scan selects product; a Playwright spec at a phone viewport (e.g. 390×844) with `window.Capacitor` injected.
5. `pnpm --filter @kilo/desktop test`, `typecheck`, `pnpm lint`, prettier, desktop e2e green; Android/iOS CI config untouched.

## Escalate if

- DS lacks a phone bottom-tab or camera-capture field, receiving flow cannot be reused without changing desktop behaviour, any need outside the owned paths.

## Report

docs/harness/templates/agent-report.md with commit hash, i18n keys added, e2e specs added.
