# Task brief: K-PRC-012 Review round 1 fix F2: a bin refill queues the bin label

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, review round 1 fixes. Branch: kilo/m3-pricing-labels.

## Read first
`docs/reviews/m3-pricing-labels-round-1.md` (F2), spec `mvp-spec.md:237` (shelf or bin label triggers: « Prix validé, remplissage de bac »), `packages/db/src/kilo/commands.ts` (`fillContainer`), `label-queue.ts` (`labelDraftsForPrice`, `NO_SNAPSHOT`, bin QR), `label-commands.ts`.

## Owned paths
`packages/db/`. Coordinate: K-PRC-011 edits `proposeFor` in `commands.ts`, `roles.ts`, `price-commands.ts`, `pos-commands.ts` and core pricing in parallel; keep your change to `fillContainer` and label helpers.

## Requirements
- `fillContainer` appends, in the same call, one `label.queued` shelf job for the product with the new lot (`kind: 'shelf'`, `copies: 1`), using the validated price snapshot in force, or `NO_SNAPSHOT` (blocked) when the product has none. The label document uses the new lot's origin and allergens and the bin QR `kilo:bin:<code>`.
- Do not queue a duplicate when an unprinted shelf job for the same product and lot already exists.
- Existing events unchanged (additive only).

## Acceptance
`pnpm --filter @kilo/db test` with tests: a fill queues one ready shelf label with the new lot and bin QR; a fill of an unpriced product queues a blocked one that binds on validation; a second fill of the same lot before printing adds nothing. `pnpm e2e --trace off` still green (check no other preview server holds port 4173 first; stop only servers you start). Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Report
docs/harness/templates/agent-report.md.
