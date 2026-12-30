# Plan: M10 Scan fournisseur mobile et reprise GeskoPro

- Slug: m10-mobile-scan-import
- Date: 2026-12-29
- Branch: claude/laughing-maxwell-ba0ilt (the session's only pushable branch, used as the feature branch; from main at 49da328, 0.1.1)
- Status: HUMAN_REVIEW (approved by the human 2026-12-29: defaults of D1 to D8, except D7: sales history must be importable)

## Goal

Human request, 2026-12-29: the mobile app is used to scan supplier QR codes or barcodes; a scan updates the matching product automatically, or creates a new product sheet when nothing matches; the existing GeskoPro database can be imported into Kilo.

## Audit result (2026-12-29, three subagents, key points re-read by the orchestrator)

| Need | State | Evidence |
| --- | --- | --- |
| Phone camera reads supplier codes | Missing | Camera used only for the pairing QR, `formats: ['qr_code']` (`features/installer/MobileScan.tsx`). Receiving takes a keyboard-mode scanner or typing |
| Camera on iPhone | Missing | `BarcodeDetector` is the only decoder; not expected in WKWebView. No installable iOS build (simulator only) |
| Phone layout | Partial | At 390 px the page is about 610 px wide, fields are cut |
| Known code updates the database | Partial | Stock, lot, purchase price and price proposal, after line confirmation and delivery validation |
| Unknown code creates a sheet | Partial | Works for a GTIN, a QR or a proprietary code |
| Unknown code linked to an existing product | Missing | `pickByName` sets `raw: ''` (`features/receiving/Workspace.tsx`): the code is lost |
| Every code remembered | Bug | EAN-13 starting with 2 and GS1 without GTIN get no alias (`commands.ts:1075`, `decode.ts` embedded branch): duplicate product at the next receipt |
| Two offline devices | Bug | Same alias created on both: devices resolve it differently, permanently. Same EAN: two products |
| GeskoPro import | Missing | No catalogue import. No opening-stock command. Re-running creation commands duplicates |

Not verified: real Android or iOS device, native restart persistence, phone to server to till sync, PostgreSQL suites.

## Spec references

- `docs/specs/mvp-spec.md`, Module 1 (reception, decoding, matching cascade, lot rules).
- The GeskoPro import is not in the spec; the human request of 2026-12-29 is the source (as for M8).

## Decisions (approved 2026-12-29)

| # | Decision | Default |
| --- | --- | --- |
| D1 | What « automatic » means. (a) A recognised, complete code adds its line with no confirmation, the same code again adds one pack, and one « Valider la réception » writes stock, lots and purchase price. (b) Each scan writes at once, with no review; an error then needs a correcting event | (a) |
| D2 | New sheet on an unknown code: prefilled from Open Food Facts, a person confirms name, VAT and allergens (legal information). Never created silently | Confirmed by a person |
| D3 | Selling price: a scan proposes a new price, it never applies it | Proposal only |
| D4 | New dependency `zxing-wasm` (MIT, 3.1.9): one offline decoder for Android, iOS and web, all required symbologies. Alternative: `@capacitor-mlkit/barcode-scanning` (native plugin, not usable on the web build) | `zxing-wasm` |
| D5 | Import file format: CSV with no new dependency. If the sample is XLSX: `read-excel-file` (MIT) | CSV; XLSX depends on the sample |
| D6 | Opening stock (FISCAL to confirm, invariant 9): bulk and produce enter with an internal lot; a packaged product without lot and DLC/DDM goes to a « à compléter » list and has no stock until they are entered | Invariant 9 kept |
| D7 | AMENDED by the human: sales history is imported. Customers are not (invariant 10). Implementation (orchestrator): imported sales are their own event `sales_history.imported`, daily totals per product, never Kilo tickets. They feed statistics and the dynamic grid; they never enter ticket numbering, signatures, Z, monthly closures, grand totals or refunds (FISCAL, checklist). NF525 archives stay with the store | Sales history imported, separate from tickets |
| D8 | iPhone installation needs an Apple Developer account; signed Android needs a key kept by the human | Android debug APK for the pilot, iOS later |

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-RCV-011 | receiving (core) | backend-builder | sonnet | - | Decoder: Digital Link GTIN extracted, AI 240/241/91-99 tolerated, stable `aliasKey` for every readable code (prefix 2, GS1 without GTIN; lot and date excluded). `pnpm --filter @kilo/core test` |
| K-DSY-039 | design system | design-system-agent | sonnet | - | TicketLine: ArrowRight closes the actions from the buttons (found by a flaky test) |
| K-PLT-150 | platform (core, db) | backend-builder | sonnet | K-RCV-011 | Every scanned code recognised at the second receipt; `linkCode` to an existing product; product, reference and alias created atomically; duplicate GTIN or alias refused locally; same winner on every device after sync, duplicates listed. Two-device tests in db |
| K-PLT-160 | platform (core, db) | backend-builder | sonnet | K-PLT-150 | `reassignCode`: a wrongly linked code is corrected by a new event, same result on every device |
| K-RCV-014 | receiving (desktop) | frontend-builder | sonnet | K-PLT-160, K-RCV-012 | Correct a linked code from receiving; manager list of duplicate codes with resolution |
| K-PLT-151 | platform (core, db) | backend-builder | sonnet | K-PLT-150 | Import contract: CSV parsing (separator, encoding, decimal comma, leading zeros), column mapping, `planImport` dry run (create, update, skip, conflict), `applyImport` in batches, `externalRef {source,id}` so a second run creates no duplicate, `recordOpeningStock` with reason `opening`. 3,000 products tested |
| K-PLT-156 | platform (core, db) | backend-builder | sonnet | K-PLT-151 | Sales history: event, mapping, dry run, idempotent import, use in grid scoring and queries, proof that fiscal totals are unchanged |
| K-ANA-015 | analytics | analysis-agent | sonnet | K-PLT-151 contract | Synthetic import files (clean, dirty, duplicate, re-import) and expected results. `uv run pytest` |
| K-PLT-152 | build | build-agent | sonnet | D4 | Decoder installed at a locked version, WASM bundled locally (no CDN), camera permissions kept in both shells, build size reported |
| K-PLT-158 | platform (src-tauri) | backend-builder | haiku | K-PLT-152 | Desktop CSP allows WebAssembly only (`wasm-unsafe-eval`) |
| K-PLT-159 | build (scripts) | build-agent | haiku | K-PLT-158 | Script policy test on exact tokens |
| K-DSY-038 | design system | design-system-agent | sonnet | - | Phone shell layout, narrow line cards, scan overlay (reticle, torch, result), stories and INDEX, 48 px targets |
| K-RCV-012 | receiving (desktop) | frontend-builder | sonnet | K-PLT-150, K-PLT-152, K-DSY-038 | Continuous camera scan in receiving, D1 behaviour, unknown code: create or link to an existing product, denied-camera fallback, same decoder for pairing |
| K-RCV-015 | receiving (core, db) | backend-builder | sonnet | K-RCV-012 | Remove a line of an open delivery by a new event; produce without origin is not complete |
| K-DSY-040 | design system | design-system-agent | sonnet | K-RCV-012 | Receiving line: note, removal, quantity, missing fields |
| K-RCV-016 | receiving (desktop) | frontend-builder | sonnet | K-RCV-015, K-DSY-040 | Undo and removal of scanned lines (D1), missing fields |
| K-RCV-013 | receiving (desktop) | frontend-builder | sonnet | K-RCV-012 | No horizontal overflow at 390 px in the whole receiving flow; « Nouveau produit » no longer a dead end on mobile |
| K-PLT-153 | platform (desktop) | frontend-builder | sonnet | K-PLT-151, K-ANA-015 | Manager-only wizard « Importer depuis GeskoPro »: files, mapping, preview, dry-run report, import, list to complete. No write before confirmation |
| K-PLT-157 | platform (desktop) | frontend-builder | sonnet | K-PLT-153, K-PLT-156 | Sales history step in the wizard and a read-only « Historique importé » view, labelled as not being Kilo tickets |
| K-PLT-161 | platform (core, db) | backend-builder | sonnet | K-ANA-015 | Identical stock rows are conflicts, ambiguous expiry dates are not guessed, golden import tests in CI |
| K-PLT-154 | platform (server) | backend-builder | sonnet | K-PLT-151 | A 3,000-product import syncs to PostgreSQL and to a second device; phone receipt reaches the till |
| K-PLT-162 | platform (db, server) | backend-builder | sonnet | K-PLT-154 | A device updated late fetches again the events it had rejected; compressed pulls |
| K-RCV-017 | receiving (desktop) | frontend-builder | sonnet | K-RCV-016 | A hand-scanner burst never lands in a form field |
| K-RCV-018 | receiving (core, db) | backend-builder | sonnet | K-RCV-017 | A bare « 10245 » is never read as lot « 245 »: GS1 only with evidence |
| K-RCV-019 | receiving, import (desktop) | frontend-builder | sonnet | K-RCV-017 | Product, reference, supplier and delivery forms and the import launch cannot be sent twice |
| K-RCV-020 | receiving (db) | backend-builder | sonnet | K-PLT-155 | The same code again adds a pack when the open line of the delivery already has the origin |
| K-PLT-163 | platform (desktop) | frontend-builder | sonnet | K-PLT-162, K-PLT-161 | « Mise à jour nécessaire » shown from `needsUpdate`; wizard tests on the K-ANA-015 files |
| K-DSY-042 | design system | design-system-agent | sonnet | K-PLT-163 | `outdated` state in `SyncStatus` and `TopBar`, same height |
| K-PLT-164 | platform (desktop) | frontend-builder | sonnet | K-DSY-042 | Update-needed state never moves the sale tiles |
| K-PLT-155 | e2e | frontend-builder | sonnet | all | Playwright at 390 px with a fake camera video: known EAN, unknown QR, GS1-128 with lot and date, offline; import then scan an imported product |
| K-PLT-170 | platform (db) | backend-builder | sonnet | review 1 | F1, F4, F7, F9 |
| K-RCV-021 | receiving (db) | backend-builder | sonnet | K-PLT-170 | F3: two devices on one delivery, every case listed |
| K-PLT-171 | platform (core, db) | backend-builder | sonnet | review 1 | F2, F6: a sales file chosen twice is never added up silently |
| K-PLT-172 | platform (desktop) | frontend-builder | sonnet | K-PLT-171 for F2 | F1, F2, F5 on screen |
| K-RCV-022 | receiving (desktop) | frontend-builder | sonnet | K-RCV-021 for F3 | F3, F7, F10 on screen |
| K-RCV-023 | stock (desktop) | frontend-builder | sonnet | K-RCV-022 | Loss, settings and bin refill dialogs write once |
| K-DSY-051 | design system | design-system-agent | sonnet | main 0.1.2 | Figma test, `SegmentedControl` disabled, `Dialog` cancelDisabled |
| K-PLT-173 | build | build-agent | haiku | review 1 | F11: changelog, licence notice |
| K-RCV-024 | receiving (db) | backend-builder | sonnet | review 2 | N3, N6 |
| K-RCV-025 | receiving (desktop) | frontend-builder | sonnet | K-RCV-024 | N1, N3, N4 |
| K-PLT-174 | build | build-agent | haiku | review 2 | N2, N5 |
| K-PLT-175 | platform (desktop) | frontend-builder | sonnet | found by `/test` | A failed read is retried and reported; the screen no longer stays blank |
| K-RCV-026 | receiving (desktop) | frontend-builder | sonnet | review 3 | R2: a scan or typed values are never lost when another device validates |

Note: `main` used K-DSY-038 to 050 and K-PLT-150 to 166 for the Figma and Storybook work at the same time. The same IDs in this plan are other tasks; the fixes of review round 1 start at K-PLT-170 (the review calls them K-PLT-165 to 167).

## Waves

1. Contracts and components: K-RCV-011, K-DSY-038, K-PLT-152.
2. Data: K-PLT-150, then K-PLT-151, then K-PLT-156 and K-ANA-015.
3. Screens and server: K-RCV-012, K-PLT-153, K-PLT-154, then K-RCV-013 and K-PLT-157.
4. K-PLT-155, `/test`, `/review`.

Briefs: `docs/plans/m10-mobile-scan-import/briefs/`.

## Risks and assumptions

- No public description of the GeskoPro export was found. The mapping is chosen by the user; automatic column recognition needs a real sample. Without one, the import is tested on synthetic files only.
- Real exports never enter the repository; test fixtures are synthetic.
- The import appends to the hash-chained event log without touching ticket signatures; the `opening` reason and older clients reading it are recorded in the post-MVP checklist (FISCAL). All devices must be updated before the import.
- A fake camera does not prove reading on creased or shiny parcels: a session on real phones with real parcels is needed before calling the scan done.
- Merging products already duplicated is a follow-up; M10 lists them and stops new divergence.

## Definition of done

- All tasks DONE and verified, `/test` green, `/review` APPROVE, human packet written.
- Human check on a real phone: known code, unknown code, and the store's GeskoPro export.
