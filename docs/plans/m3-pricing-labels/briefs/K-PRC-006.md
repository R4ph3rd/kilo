# Task brief: K-PRC-006 Étiquettes screen: print queue, templates, reprint, shelf weighing, repack

- Module: pricing-labels. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 3. Branch: kilo/m3-pricing-labels.

## Goal
A receiver or manager prints the queued labels in one tap, sees why a label is blocked and jumps to the price review, edits label templates with a live preview, reprints an old label exactly as it was, and produces weighed and repack labels.

## Read first
1. CLAUDE.md
2. docs/modules/pricing-labels.md, docs/specs/mvp-spec.md "Module 3" (labels part)
3. CONTRACTS of K-PRC-004 in packages/db/src/kilo (label-commands.ts, label-queue.ts, queries.ts):
   - commands `printLabels(jobIds) -> LabelPrintBatch[]` (`{ jobId, kind, template, document, copies, reprint }`, all or nothing; errors `label_blocked` with `data.jobIds`, `invalid_input` if already printed), `reprint(jobId) -> LabelPrintBatch` (error `label_not_printed`), `saveLabelTemplate(LabelTemplateConfig)` (manager only; error `template_invalid` with `data.missing`, `data.problems`), `queueWeighedLabel({ productId, lotId, netGrams })`, `queueRepackLabels({ lotId, count, netGrams, ingredients })`
   - queries `printQueue({ status? })` (items with `status: 'blocked'|'ready'|'printed'`, `reason: 'prix à valider'|null`, `printCount`), `printRecords(jobId)`, `labelTemplates()`
   - role action `label.print` (manager and receiver)
4. packages/core/src/labels/ (`LabelTemplateConfig`, `MANDATORY_FIELDS`, `DEFAULT_TEMPLATES`, `validateTemplate`, `LabelDocument`) and packages/core/src/devices/label-printer.ts (`LabelPrinter`, `SimulatedLabelPrinter`)
5. How the till wires its device ports (ScaleReader, TicketPrinter) in apps/desktop/src, so the label printer follows the same pattern
Also: docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md (K-DSY-012 label components with template props `widthMm`, `heightMm`, `fontScale`, `logoSrc`, `fields`, `labels`; `PrintQueueItem` with `blocked` state and reason).

## Owned paths
`apps/desktop/src/` (new `features/labels/` preferred). K-PRC-005 (Prix screen) is being built in parallel in `features/pricing/`: do not edit it. Put your i18n keys in one contiguous block of your own (`labels.*`), and keep shell or nav edits to the few lines that add the Étiquettes entry, so the two branches merge cleanly.

## Requirements
- **Printer adapter.** A browser-print `LabelPrinter` adapter (renders the `LabelDocument` with the design-system label components into a print-only container, then `window.print()`), chosen by default; `SimulatedLabelPrinter` in tests. Inject it like the other device ports. No new dependency.
- **Print queue.** Lists `printQueue()` items with `PrintQueueItem`, grouped or filtered by status. "Tout imprimer" prints all ready jobs in one tap: call `printLabels`, then send each batch's document to the port `copies` times. Per-item print too. Errors shown through i18n messages.
- **Blocked items.** Show the "prix à valider" reason and a link that navigates to the Prix screen (its review queue if a route or section exists on the branch when you merge; otherwise the Prix screen). Blocked items are not selectable for printing.
- **Templates.** An editor per kind (shelf, weighed, repack): paper width and height in mm, font scale, logo, field toggles and labels, with a live preview using the same components as the printer. Mandatory fields cannot be turned off; `template_invalid` problems are shown. Manager only for saving.
- **Reprint.** Printed items open their history (`printRecords`) and show the printed snapshot (price, template) as it was; "Réimprimer" calls `reprint` and prints the returned document, which must equal the first print even after a price change.
- **Shelf weighing.** From a product with a lot: read the weight from the ScaleReader port (never modify or round it, invariant 4), call `queueWeighedLabel`, and print it. Show the price to pay from the label document.
- **Repack.** A "Reconditionner" action on a lot: count, net weight, ingredients; calls `queueRepackLabels`.
- Roles: hide or disable actions for users without `label.print`; template save is manager only. Design-system components only. Touch targets 48 px.

## Acceptance
`pnpm --filter @kilo/desktop test` with tests for: one-tap print sends every ready job to the simulated printer with the right copies; blocked items show the reason and the link, and are not printed; template edit updates the preview and a template missing a mandatory field is refused; reprint after a price change shows and prints the original snapshot; a weighed label uses the scale weight unchanged; repack queues `count` copies. Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` stays green. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat` lists only your files.

## Escalate if
A component or prop is missing from the design-system index (component request), or a needed query or command is missing (report the exact contract).

## Report
docs/harness/templates/agent-report.md with design-system components used per screen.
