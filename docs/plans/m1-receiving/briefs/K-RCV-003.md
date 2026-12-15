# Task brief: K-RCV-003 Receiving, stock and register screens

- Module: receiving
- Agent: frontend-builder
- Model: sonnet
- Plan: docs/plans/m1-receiving.md, wave 3

## Goal

The receiver opens a delivery, scans parcels with a HID scanner (or types the code), confirms prefilled lines, handles unknown codes through the cascade, fills bulk bins, and validates; the manager sees stock with expiry pressure, the traceability register with CSV export, lot recall (downward) and upward search. Everything works offline.

## Read first (max 5)

1. CLAUDE.md
2. docs/modules/receiving.md
3. packages/db/src/kilo/commands.ts and queries.ts (the `createKilo` API: openDelivery, scan, addLine, updateDraftLine, validateDelivery, createProduct, createSupplierProduct, createSupplier, createContainer, fillContainer, recordLoss, queries.register/traceLot/traceSale/dlcAlerts/stockByProduct/registerCsv)
4. packages/db/src/integrations/index.ts (OpenFoodFactsLookup, CachedLookup)
5. apps/desktop/src/app/services.tsx (ServicesProvider)

UI reads (mandatory): docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md. Money props in the DS are integer micro-euros; format with `eur()`.

## Owned paths

`apps/desktop/src/**`, `apps/desktop/e2e/**`.

## Requirements

- Services: extend `ServicesProvider` with `kilo` = `createKilo({store, clock, actor})` (actor = current user id; placeholder `local-manager` until sign-in lands in K-PLT-006/K-RCV-004) and `lookup` = `CachedLookup(OpenFoodFactsLookup({fetch: window.fetch.bind(window)}))`. A `useKiloState()` hook re-renders on new events (subscribe or poll the store head after each command; no polling faster than 1 s).
- Scanner: `useScanner(onScan)` hook capturing HID keyboard bursts (chars < 50 ms apart, terminated by Enter, min length 4) anywhere on the screen, ignoring bursts when a text field has focus unless it is the ScanField; GS (`\x1d`) is often sent as Ctrl+] or as `<GS>` — pass through raw; core decodes.
- Réception screen (features/receiving/):
  1. Start: supplier Select (or « Nouveau fournisseur » inline form), bon number TextField, date prefilled today → `openDelivery`. List of open/recent deliveries (DataTable).
  2. Scan loop: StepIndicator, ScanField (states idle/matched/unknown) + scanner hook; on `alias` → ReceptionLine prefilled (packs QuantityStepper, lot, DLC/DDM, origin, price TextField with euro parsing via DS `parseCents`) and « Confirmer la ligne » → `addLine`; on `choose-pack` → SegmentedControl of pack sizes; on `gtin-other-supplier` → Dialog confirm « Produit reconnu chez un autre fournisseur » → createSupplierProduct then line; on `lookup` → call OFF lookup (show « Recherche Open Food Facts… », offline → fall through to creation) then a prefilled creation form; on `create` → minimal creation form (name, category, kind packaged/produce/bulk, sale unit, TVA Select 5,5/10/20 %, allergens Checkbox list of the 14 EU allergens, « aucun » explicit, origin, pack size, purchase price) → createProduct + createSupplierProduct + line (alias recorded at validation by the data layer); `bin` → bulk flow: pick the lot/line to pour, `toBin`.
  3. Lines list with edit (updateDraftLine) and line errors from validation shown inline (lot/DLC required → field errors, Banner danger summary).
  4. « Valider la réception » (Button pay, xl) → validateDelivery; success Toast with counts « 12 lots créés, 12 étiquettes en file ».
- Stock screen (features/stock/): stockByProduct DataTable with DlcBadge for the nearest expiry, BinCard grid for containers (create bin form), loss recording Dialog (recordLoss), DLC alert Banner from dlcAlerts(today, 3).
- Registre screen (features/register/): filter bar (product Select, supplier Select, lot SearchField, date from/to TextField type date) + DataTable of register rows; « Exporter CSV » (Blob download, filename `registre-AAAA-MM-JJ.csv`) and « Imprimer » (window.print of a print-only view built with DS components); row click → LotTrace panel (traceLot) with remaining stock and bins; « Recherche montante » tab: product + day → traceSale result.
- i18n keys for every string (fr). No raw elements, no inline styles (lint enforces it). If a DS component is missing, file a COMPONENT REQUEST in your report and use the closest indexed one.
- Tests (Vitest + Testing Library, MemoryEventStore): full receiving flow with fake scanner bursts (alias, create, gtin-other-supplier, choose-pack, invariant-9 block then fix then validate), OFF lookup with a fake fetch (found / unavailable), stock loss, register filter + CSV content, traceLot panel.
- e2e `apps/desktop/e2e/receiving.spec.ts`: type a scanner burst via `page.keyboard` for 20 parcels built from `analytics/fixtures/parcels_sample.json` (import JSON at test time), confirm lines (creating products for unknown codes), validate, then check the register lists 20 lots and the elapsed time is logged (target < 5 min — it will be seconds). Second delivery: same codes are recognised (alias) without creation.

## Acceptance criteria

1. `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint`, `pnpm exec prettier --check .` exit 0 (separately).
2. `pnpm e2e --trace off` exit 0 including receiving.spec.ts.

## Escalate if

A DS component or variant is missing; a db API is missing or wrong (report the exact signature needed; do not edit packages/*).

## Report

Commit `K-RCV-003: receiving, stock and register screens` (no push). Agent-report format with DS components per screen.
