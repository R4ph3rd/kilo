# K-RCV-017 A hand scanner never writes a product code into a field

- Owner: frontend-builder, sonnet, wave 3. Paths: `apps/desktop/src/`, `apps/desktop/e2e/`.
- Why: `useScanner` ignores a burst typed while a text field has focus, and the line editor now focuses its first missing field. A parcel scanned at that moment writes its barcode in « N° de lot » (or price, origin, name): wrong traceability.

## Deliver

1. In receiving (line editor, product form, delivery form, search), a scanner burst (existing `SCAN_GAP_MS` and `SCAN_MIN_LENGTH` rules, ended by Enter) is recognised even when a field has focus. The field gets back exactly its value and caret from before the burst, and Enter does not submit the form.
2. The code is then decoded. With a GTIN, a GS1 content or a known code: it is a parcel scan. If a line or a form is open and not confirmed, it is not lost nor applied silently: a banner names the code and offers to continue with it after the current line. If the open line was made from the same code, it adds one pack.
3. In « N° de lot » only, a code that is none of these is a lot number read by the scanner: it is written in the field, replacing the burst. In a GS1 code carrying only a lot or a date, these fill the matching fields.
4. Human typing, pasting and phone keyboards (including predictive input that inserts whole words) are never taken for a burst.
5. The till and other screens keep their behaviour.
6. Small texts: singular and plural of the « lots créés, étiquettes en file » message (R-N2); the unpair button label shortened to « Désassocier » so that it stays on one line at 390 px.

## Acceptance

Desktop tests with simulated bursts in each field, typecheck, lint, receiving and phone e2e.
