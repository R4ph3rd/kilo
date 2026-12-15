# Task brief: K-DSY-004 Component requests from the receiving screens

- Module: design-system. Agent: design-system-agent. Model: sonnet. Plan: m1-receiving, wave 4.

## Read first
CLAUDE.md, docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md, apps/desktop/src/features/receiving/LineEditor.tsx (the workaround to replace).

## Owned paths
`packages/design-system/**`, `docs/design-system/**`.

## COMPONENT REQUESTS (all additive, non-breaking; old uncontrolled usage keeps working)
1. ReceptionLine controlled mode: `values?: {packs:number; lot:string; dlc:string; dlcKind:'DLC'|'DDM'; origin:string; price:string}`, `onChange?(values)`, `labels?` (partial map of every visible string, French defaults unchanged), `confirmLabel?`, `onConfirm?(values)`, `onCancel?`, `errors` extended to all fields, DLC/DDM selectable via SegmentedControl, `disabled?`. Stories + tests for controlled and uncontrolled.
2. Icon `edit` (Lucide pencil) and `log-in`.
3. ScanField: `autoFocus?` (default true) with focus restored after a scan, input cleared after `onScan`, `inputRef?`, `labels?` for its copy.
4. BinCard: `unit?: 'kg'|'pièce'` and `labels?` for « Lot », « DDM/DLC » copy.
5. Select: accept `options: string[] | {value:string; label:string}[]` and `value` matching the option value.
6. Dialog: Escape calls `onCancel`, focus moves into the dialog on open and is trapped, returns focus on close.
Update INDEX.md rows and RULES.md if a rule changes.

## Acceptance
`pnpm --filter @kilo/design-system test`, `... typecheck`, `STORYBOOK_OUT=/tmp/sb5 pnpm --filter @kilo/design-system build-storybook`, `pnpm lint`, `pnpm exec prettier --check .` exit 0 (separately).

## Report
Commit `K-DSY-004: controlled ReceptionLine, ScanField focus, Select values, Dialog a11y` (no push). Agent-report format.
