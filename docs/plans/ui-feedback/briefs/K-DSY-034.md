# Task brief: K-DSY-034 Wave-2 gaps: exports, Dialog width, hidden labels and descriptions, form width

- Module: design-system · Agent: design-system-agent · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 3 (escalations from K-PLT-126 and K-PLT-127) · Branch: kilo/ui-feedback

## Goal

Close four gaps that app tasks hit while adopting the compact tables and forms.

## Owned paths

packages/design-system/, docs/design-system/ (additive edits to INDEX.md and RULES.md).

## Acceptance criteria

1. Export `DataTableSort` and `DataTableReorderEvent` (types) from the package index; index test updated.
2. `Dialog` gains a width option (e.g. `size?: 'md' | 'lg'`, token-based; md = current). A compact DataTable inside a `lg` dialog at a 1280 px viewport must not scroll sideways (the receiving delivery-detail dialog table is ~420 px today and overflows the md dialog by 3 px). Also make sure the md dialog body can host a compact table up to its width without a 3 px overflow (padding/box-sizing check).
3. `TextField` and `Select` gain `hideLabel?` (label kept as accessible name, visually hidden, same pattern as Checkbox `hideLabel`) for inline-edit table cells, and `description?` (visually hidden help text merged into `aria-describedby` together with the hint and error ids). Tests for both.
4. Form width: a token `size-form-w` (a comfortable form width, e.g. ~ 40rem equivalent in px tokens per R-A3 conventions) and a way to cap a form with it from app code using allowed primitives only (e.g. `Stack maxWidth="size-form-w"` or `Panel width`); document the « two-column form » pattern (Grid columns=2 inside the capped Stack, one column under the breakpoint) with a story.
5. INDEX.md rows updated; `pnpm --filter @kilo/design-system test`, `typecheck`, `pnpm lint`, prettier, build-storybook green.

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-DSY-034: <summary>`. Work only inside your own worktree (never write to /home/user/kilo directly).
