# K-PLT-160 Correct a code linked to the wrong product

- Owner: backend-builder, sonnet, wave 2, after K-PLT-150. Paths: `packages/core/`, `packages/db/`, `docs/modules/receiving.md`, `docs/modules/platform.md`.
- Why: since K-PLT-150 a code owned by a product is refused to any other product and an alias cannot be revoked, so one wrong tap would be permanent.

## Deliver

1. Append-only event `code_alias.reassigned` `{ supplierId, key, fromSupplierProductId, toSupplierProductId, reason: string | null }` (closed payload guard). Aliases and GTINs carried by a reference are both covered. Nothing is deleted or rewritten; past receipts, lots and stock stay on the product they were received on.
2. Command `reassignCode({ raw, supplierId, productId, supplierProductId? | newReference?, reason? })`. Typed errors: unknown code, same owner, ambiguous reference.
3. After reassignment every device resolves the code to the new product in receiving and in the till's code map, whatever the arrival order. Ordering rule: a reassignment beats the claims it corrects; between two reassignments of the same code, the latest by event time then event id wins. It also settles a conflict from `duplicateCodes()`.
4. Audit, backup, restore and archives accept the event (test).
5. Keep the change small: K-PLT-151 edits the same packages in parallel (event types, payload guards, state). Additive edits, no reformatting or moves.

## Acceptance

Core and db tests, typecheck, lint. Tests: wrong link, corrected, next scan gives the right product, earlier lot unchanged; two devices, both import orders; two concurrent reassignments.
