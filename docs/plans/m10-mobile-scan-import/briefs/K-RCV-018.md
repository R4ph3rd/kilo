# K-RCV-018 No GS1 reading without evidence

- Owner: backend-builder, sonnet, wave 4. Paths: `packages/core/`, `packages/db/`, `docs/modules/receiving.md`.
- Why: a bare « 10245 » is decoded as lot « 245 » and prefills a wrong lot on a new sheet.

## Deliver

1. `DecodedScan.gs1Evidence: boolean` (additive): true with a symbology prefix, an FNC1 or accepted separator, the parenthesised form, a Digital Link, or a GTIN with a valid check digit in the element string.
2. Without evidence, a text beginning with an AI (10, 11, 13, 15, 17, 21, 30, 37...) is a proprietary code: kept whole, no lot, no date, `aliasKey` is the raw text, remembered like any supplier code. An alias already stored by an earlier version still matches.
3. Codes with evidence are read as before; every vector of `analytics/fixtures/parcels_sample.json` keeps its result (list any difference, do not edit the file).
4. `docs/modules/receiving.md`: this rule, the held-code and lot-field rules of K-RCV-017 (see `apps/desktop/src/features/receiving/HeldCodes.tsx` and `Workspace.tsx`), and `duplicateCodes()`.

## Acceptance

Core and db tests, desktop unit tests as regression, typecheck, lint.
