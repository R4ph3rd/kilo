# Task brief: K-PRC-004 Print queue, blocked pending labels, printed snapshots (db)

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 2. Branch: kilo/m3-pricing-labels.

## Goal
One print queue that holds every label to redo, blocks labels whose price is still pending until it is validated (then binds them to that snapshot), and records on print exactly what was printed (invariant 3).

## Read first
1. CLAUDE.md (invariants 1 and 3)
2. docs/modules/pricing-labels.md ("Printing"), docs/specs/mvp-spec.md "Module 3" (Impression)
3. docs/plans/m3-pricing-labels.md (human decision on pending labels; decisions 3 repack action, 4 bin QR)
4. packages/core/src/labels/ (K-PRC-002: `LabelTemplateConfig`, `DEFAULT_TEMPLATES`, `validateTemplate`, builders, `encodeEmbeddedEan13`) and packages/core/src/devices/label-printer.ts
5. packages/db/src/kilo/{commands.ts (validateDelivery queues `label.queued` with NO_SNAPSHOT), price-commands.ts and pricing.ts (K-PRC-003), state.ts, queries.ts}, packages/core/src/events/types.ts and payload.ts

## Owned paths
`packages/db/`, `packages/core/src/events/`, `packages/core/src/types/` (additive).

## Requirements
- Queue projection: one list of jobs with kind, product, lot, template, snapshot id, copies, status `blocked` | `ready` | `printed`, reason. A job queued with `NO_SNAPSHOT` (M1 events included, no rewrite) or with a snapshot that is not validated is `blocked` with reason "prix à valider".
- When a price is validated (`acceptProposal`, `adjustProposal`, `setManualPrice`), every blocked job of that product binds to the new snapshot and becomes `ready` (projection rule or an additive event such as `label.bound`; choose and document — the binding must be reproducible on replay). Validating a price also queues the shelf labels to redo for that product (spec: "chaque prix validé y ajoute les étiquettes à refaire"), without duplicating a ready job for the same product, kind and lot.
- Validated delivery keeps queueing labels (existing), now using the snapshot in force or blocked if none.
- `printLabels(jobIds)` (any role allowed to print; check M1 permissions): refuses blocked jobs (`label_blocked`), builds documents with the K-PRC-002 builders from the bound snapshot (never the current price), writes `label.printed` with the snapshot id and the rendered field values (extend the payload additively), and returns the documents for the printer port. `reprint(jobId)` uses the same snapshot and values as the original print.
- Templates: stored and editable (additive event, e.g. `label_template.saved`, or settings; document); `validateTemplate` enforced on save (`template_invalid` with the missing fields); defaults are `DEFAULT_TEMPLATES`. Weighed labels read `pos.weighedLayout` and the product item code from settings.
- Weighing at the shelf: `queueWeighedLabel({ productId, lotId, netGrams })` queues a weighed job carrying the grams as read (invariant 4). Repack: `queueRepackLabels({ lotId, count, netGrams, ingredients })` (plan decision 3).
- Invariant 3 test: print, then validate a new price, then reprint → the reprint shows the original price; a new job for the product shows the new price.

## Acceptance
`pnpm --filter @kilo/db test` (each point tested, including an M1-style NO_SNAPSHOT job becoming printable after validation), `pnpm --filter @kilo/core test`, `pnpm --filter @kilo/desktop test` (stays green), `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, `git fetch origin kilo/m3-pricing-labels && git merge origin/kilo/m3-pricing-labels`, and check `git show --stat` lists only files you meant to change.

## Escalate if
Legal label wording beyond the module fields; an existing event must change non-additively.

## Report
docs/harness/templates/agent-report.md with CONTRACTS (commands, queries, error codes, events).
