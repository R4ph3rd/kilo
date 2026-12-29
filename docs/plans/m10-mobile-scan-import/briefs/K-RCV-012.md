# K-RCV-012 Camera scan in receiving

- Owner: frontend-builder, sonnet, wave 3, after K-PLT-150, K-PLT-152, K-DSY-038. Paths: `apps/desktop/src/`.

## Deliver

1. One camera decoder module (zxing-wasm, lazy-loaded, WASM from the bundle, recipe in the K-PLT-152 report) for EAN-13, EAN-8, UPC-A, UPC-E, ITF-14, Code 128 and GS1-128, DataMatrix, QR. FNC1 reaches `decodeScan` as GS or as a symbology prefix. `MobileScan` pairing uses it too, so pairing by camera no longer depends on `BarcodeDetector`.
2. « Scanner avec la caméra » in receiving, first action on a phone, using `ScanOverlay`: rear camera, continuous reading, torch if available, sound or vibration plus text. The same code held in view counts once; it must leave the view, or the person taps « Ajouter un colis », before it counts again.
3. D1: a scan returning `complete` adds its line at once, visible with undo while the delivery is open. The same code, lot and date again adds one pack. Otherwise the line opens with only the missing fields to enter. A price reused from the last receipt is marked. Nothing is written to stock before « Valider la réception ».
4. Unknown code: « Créer la fiche » (Open Food Facts prefill; a person confirms name, VAT and allergens) or « Associer à un produit existant » (search, then `linkCode`). The scanned code is never dropped: fix `pickByName` and `createByName` (`raw: ''` in `Workspace.tsx`).
5. Camera refused, missing or busy: a clear message and manual entry. Camera tracks stop on close, on navigation and when the app goes to the background.
6. Works offline. Keyboard-mode scanners still work.

7. Use only `complete` to add a line without confirmation, never `step === 'alias'` alone. The pack chooser may now list different products: title and content adapted. A `weighed` or `supplier-code` suggestion that requires confirmation says so. `rememberable: false`: the screen says the code cannot be remembered. `code_taken`: name the product that owns the code. `codesNotRemembered` after validation is shown.
8. Decoder options: `textMode: 'Plain'`; prefix the symbology identifier only for `]C1`, `]d2`, `]Q3`. Verify every format of item 1 with generated symbols, not only EAN-13 and Code 128. UPC-E must reach the core decoder expanded to its GTIN.
9. `ScanOverlay` and `ReceptionLineCard` contracts: `docs/design-system/INDEX.md`. Below `md`, use the cards (`Show below="md"`).
10. Out of scope: correcting a wrongly linked code (K-PLT-160, then K-RCV-014).

## Acceptance

Desktop tests, typecheck, lint, existing receiving e2e. New tests for each point.
