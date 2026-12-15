# Task brief: K-PRC-002 Label templates, label documents, label printer port

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 1. Branch: kilo/m3-pricing-labels.

## Goal
Pure label logic in `packages/core/src/labels/`: a template model, the three default templates, builders that turn a price snapshot, product and lot into a label document, EAN-13 with embedded price, the mandatory-field check, and a `LabelPrinter` port with a simulator.

## Read first
1. CLAUDE.md (invariant 3 frozen snapshots; invariant 4 scale weight never changed)
2. docs/modules/pricing-labels.md ("Label types", "Printing")
3. docs/specs/mvp-spec.md "Module 3" and "Conformité réglementaire" (price per unit of measure on every template; allergens on bin label)
4. packages/core/src/types/entities.ts (`PrintJob`, `PriceSnapshot`, `Product`, `Lot`) and packages/core/src/devices/ports.ts (existing ports and simulators)
5. packages/core/src/receiving/decode.ts (weighed-label parsing and patterns used by the till; the encoder must round-trip with it) and the M2 settings `pos.weighedLayout` / item codes (packages/db/src/kilo/settings*.ts, read-only)

## Owned paths
`packages/core/src/labels/` (new), `packages/core/src/devices/` (LabelPrinter port and simulator), `packages/core/src/types/` (additive), `packages/core/src/index.ts`.

## Requirements
- Template: id, kind (`shelf` | `weighed` | `repack`), paper size (mm), font scale, logo (optional data URL or asset id), visible fields. Three defaults, one per kind.
- Mandatory fields per kind, enforced by `validateTemplate`: every kind shows price TTC per kg or per unit; shelf shows name, origin, allergens, bin QR when a bin is given; weighed shows name, net weight, price per kg, price to pay, DLC or DDM, lot, EAN-13; repack shows name, net weight, price, price per kg, DLC, lot, ingredients and allergens. A template hiding a mandatory field is refused with the list of missing fields.
- Builders: `buildShelfLabel`, `buildWeighedLabel`, `buildRepackLabel` → a `LabelDocument` (plain data: field values already formatted as numbers in micros/grams, plus the snapshot id). The document carries the price snapshot id and values; it never recomputes a price from current data (invariant 3). Weighed: net weight comes in as grams and is not altered; price to pay = price per kg × grams rounded half up to the cent (document the rule; it must match the till's weighed-line rule in packages/core/src/pos/line.ts).
- EAN-13 with embedded price (or weight) for the store pattern and item code; correct check digit; round-trip test against decode.ts.
- `LabelPrinter` port (print a list of label documents with a template; returns per-label result) and a simulator that records what was printed.
- Bin QR content default: `kilo:bin:<code>` (plan decision 4).

## Acceptance
`pnpm --filter @kilo/core test` (builders, mandatory fields, EAN-13 check digit and round-trip, simulator), `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`.

## Out of scope
Rendering (design system), print queue and persistence (K-PRC-004), UI.

## Escalate if
Legal label wording beyond these fields is needed; a decode.ts change is needed (it is shared with the till).

## Report
docs/harness/templates/agent-report.md, with CONTRACTS.
