# K-PLT-150 Codes always remembered, linkable, and identical on every device

- Owner: backend-builder, sonnet, wave 2, after K-RCV-011. Paths: `packages/core/`, `packages/db/`, `docs/modules/receiving.md`, `docs/modules/platform.md`.

## Deliver

0. FIRST, correct a rule from K-RCV-011 (error in its brief): `aliasKey` zeroes digits 7 to 12 of every EAN-13 beginning with 2, so `2000000000015`, `2000000000022` and `2000000000039` all give `2000000000008` and three products would be confused. New rule: `key` is the exact 13 digits. The item part goes in a separate optional `weighedKey`. Matching tries the exact key first. A match through `weighedKey` only is a suggestion (`requiresConfirmation`, never `complete`), and only towards a product sold by weight whose stored code has the same item part; with several candidates, a choice. Test with those three codes on three products. Update `docs/modules/receiving.md`.

1. `validateDelivery` uses `aliasKey` for every line (`packages/db/src/kilo/commands.ts` around 1075): any code with a key is recognised at the next receipt. `matchScan` looks up by the same key; aliases already stored as raw codes still match.
   `addCodeAlias` accepts keys up to 512 characters. Check that the event guard and the server accept them too.
   A GS1 code with no key (lot or date only, `aliasKey` null) is never remembered: `scan` says so (`rememberable: false`) so that the UI can ask for the product each time.
2. `linkCode({ raw, supplierId, productId, supplierProductId? | newReference? })`: attaches an unknown code to an existing product, creating the supplier reference in the same append when needed.
3. `createFromScan({ raw, supplierId, product, reference })`: product, reference and alias in one atomic append.
4. A code or GTIN already owned locally by another product of the same supplier is refused with a typed error naming the owner. The legitimate cases stay possible: same GTIN at another supplier, and two pack sizes of one product.
5. Matching by `supplierCode` for the current supplier when no alias matches. If several match, a choice, never a guess.
6. Convergence: when two offline devices created the same alias, GTIN reference or `itemCode`, every device resolves to the same winner after sync whatever the arrival order. Order by data carried in the events (for example `at`, then event id), never by local arrival. The till's code map uses the same winner. A query `duplicateCodes()` lists the conflicts. No event is rewritten or removed.
7. `scan` returns `complete: boolean` with the missing fields, so the UI can add a line without confirmation only when the match is certain and lot, date (invariant 9), quantity and purchase price are known. A purchase price reused from the last receipt is flagged as such.

## Acceptance

`pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test`, typecheck, lint. Tests: prefix-2 code, supplier QR, Digital Link, GS1 with AI 240 recognised at the second receipt with stock added to one product; two devices, both import orders, same resolution.
