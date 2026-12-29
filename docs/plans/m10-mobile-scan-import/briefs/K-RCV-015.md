# K-RCV-015 Remove a line of an open delivery

- Owner: backend-builder, sonnet, wave 3. Paths: `packages/core/`, `packages/db/`, `docs/modules/receiving.md`, `docs/modules/platform.md`.
- Why: a complete scan now adds its line at once (D1). A wrong scan must be removable before validation, otherwise it enters stock.

## Deliver

1. Append-only event `delivery.line_cancelled` (renamed during the task: the fiscal chain audit rejects type names containing `removed`, and that control is not loosened) `{ deliveryId, lineId, reason: string | null }` (closed payload guard). The earlier events stay in the log.
2. `removeLine({ deliveryId, lineId, reason? })`: open deliveries only (typed error once validated; stock corrections remain the existing path). Removing twice writes nothing.
3. A removed line creates no lot, stock, price, alias or label at validation and does not block it. It never comes back through a late `delivery.line_added` for the same line id, whatever the arrival order between devices. A delivery already validated on another device keeps its result: state the rule and test it.
4. `scan` / `complete`: a fruit or vegetable (`produce`) with no origin, neither in the code nor known from the last receipt or the product, is not complete; `missing` gains `'origin'`. Origin is mandatory information for produce.
5. K-PLT-156 edits the same packages in parallel: additive edits, no reformatting or moves.

## Acceptance

Core and db tests, typecheck, lint, desktop unit tests as regression.
