# Task brief: K-PLT-127 Remises editable reorderable table, Reconditionner form, Caisse dynamique aria

- Module: platform (desktop screens) · Agent: frontend-builder · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 2 (items 10, 13, 14) · Branch: kilo/ui-feedback

## Goal

Gestion › Remises becomes a compact table with drag handles and inline editing; Étiquettes › Reconditionner un lot gets a reasonably sized two-column form; Gestion › Caisse dynamique controls carry explanatory accessible labels.

## Read first

1. CLAUDE.md, and the Working rules in docs/plans/ui-feedback.md (setup, tests, commit format)
2. docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md (updated by K-DSY-031 and K-DSY-032: read the new DataTable, Tabs, Dialog, TicketPanel, RefundSelector, PriceReviewCard and hover sections)
3. docs/modules/pos.md or docs/modules/platform.md (your module)
4. apps/desktop/src/features/management/ (DiscountPresets.tsx, presetForm.ts, tests), features/labels/RepackForm.tsx, features/settings/DynamicSettings.tsx

## Owned paths

- apps/desktop/src/features/management/
- apps/desktop/src/features/labels/RepackForm.tsx and labels tests touching it
- apps/desktop/src/features/settings/DynamicSettings.tsx, DynamicSettings.test.tsx, dynamicParams.ts
- apps/desktop/src/i18n/fr.ts (additive)
- apps/desktop/e2e/ specs your change breaks
- docs/modules/platform.md (additive)

## Acceptance criteria

1. Item 14 Remises:
   - A DS DataTable, compact (rule 6), placed directly in the section with no heading repeating the section title.
   - `reorderable` with the grip handle (pointer drag and the DS keyboard path); the Monter/Descendre buttons are gone. Reordering persists the order exactly as the old buttons did (same command/event).
   - « Modifier » (small, `size="sm"`) turns that row's cells into inputs in place (TextField/Select from DS, same validation as presetForm.ts) and becomes « Valider »; Escape or « Annuler » leaves edit mode without saving. The old form below the table is removed.
   - « Supprimer » is small and outlined danger (the DS outline variant), not filled; keep any existing confirmation.
   - « Nouvelle remise » adds a new row at the end in edit mode with empty inputs; « Valider » creates it; cancelling removes the unsaved row.
   - Tests: reorder by keyboard calls the same persistence, inline edit + validate saves, validation errors show in the row, new row create/cancel, delete outline variant used.
2. Item 10 Reconditionner un lot: inputs no longer span the whole width: a form of reasonable max width (DS size token) with a two-column Grid of fields (single column under the DS breakpoint). Behaviour unchanged; tests green.
3. Item 13 Caisse dynamique: every control (sliders/fields/toggles/selects and their help icons) has an explanatory accessible name or `aria-describedby` text in French explaining what the parameter does and its effect on the dynamic zone (e.g. « Poids de la récence des arrivages : plus il est haut, plus les nouveaux produits montent dans la zone dynamique »). Strings via i18n. Test that each control has a non-empty accessible description.
4. Hover from DS only, no hardcoded visual values.
5. `pnpm --filter @kilo/desktop test`, `typecheck`, `pnpm lint`, prettier, desktop e2e green.

## Escalate if

- DS reorder/edit support does not fit, any need outside the owned paths.

## Report

docs/harness/templates/agent-report.md with commit hash, i18n keys added, e2e specs changed.
