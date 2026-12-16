# Task brief: K-PLT-045 Conformité and receipt follow-ups (desktop UI, FISCAL)

- Module: platform. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md (follow-ups of K-PLT-040). Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, the K-PLT-040 brief and code (`features/compliance/`, `features/settings/StoreSetupGuide.tsx`, `StoreMentions.tsx`, `app/print.tsx`, `features/pos/TicketPrintView.tsx`, `features/pos/receipt.ts`, SaleScreen and ReturnsScreen printing), K-DSY-015 `AuditList` (`@kilo/design-system`), K-PLT-043 `TicketDocument` fields `fiscal`, `duplicate`, `legalMentions` and `renderTicketText` (`@kilo/core`).

## Owned paths
`apps/desktop/src/`, and `apps/desktop/e2e/` only to keep existing specs green.

## Requirements
- AuditPanel: wrap the rows in `AuditList` with a translated label (no more `Stack` of `li`).
- Audit labels in French: map each `check` code (`hash`, `sequence`, `chain`, `ticket_numbering`, `ticket_chain`, `z_totals`, `period_totals`, `grand_totals`, `signature`, `jet`, `corrections`, `event_type`) to a French title and a short French explanation through i18n; keep the core `message` as a technical detail.
- Receipt: fill `TicketDocument.fiscal`, `duplicate` and `legalMentions` for the hardware printer port instead of folding them into `footer`; the on-screen/print view uses the same data.
- Duplicate: reprint the legal mentions in force at the sale time when they can be read (settings history by event date); otherwise current mentions, and say which in the report (FISCAL).
- Réglages: one store form. Merge `StoreMentions` into `StoreSetupGuide` (or the reverse) so name, address, SIRET, VAT number and the legal mentions appear once; the guided mode (required name, pre-filled defaults) stays when items are missing.

## Acceptance
`pnpm --filter @kilo/desktop test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` (port 4173 free first: `ps -eo args | grep "[v]ite.js preview"`; stop any server you start). If db tests or the desktop cannot resolve `@kilo/core`, run `pnpm --filter @kilo/core build` once (a known toolchain issue being fixed in K-PLT-044). Design-system components only. Own i18n block. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat`. Do not push.

## Report
docs/harness/templates/agent-report.md with components used and a FISCAL section.
