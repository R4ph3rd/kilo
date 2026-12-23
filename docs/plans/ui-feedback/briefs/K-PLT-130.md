# Task brief: K-PLT-130 Adopt K-DSY-034 in the app screens

- Module: platform (desktop screens) · Agent: frontend-builder · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 3 · Branch: kilo/ui-feedback

## Goal

Replace the workarounds of K-PLT-126, K-PLT-127 and K-PLT-128 with the design-system pieces added by K-DSY-034 (see docs/design-system/INDEX.md, R-F7).

## Owned paths

apps/desktop/src/features/{management,register,mobile}/, features/labels/RepackForm.tsx, features/settings/DynamicSettings.tsx (+ its test), features/receiving/DeliveryDetail.tsx (Dialog size only), apps/desktop/e2e/ specs you need, apps/desktop/src/i18n/fr.ts (additive). Not yours: features/pos/* (other tasks running).

## Acceptance criteria

1. Remises (DiscountPresets): inputs in edit rows use `hideLabel` (accessible name kept); the unsaved new row shows no drag handle effect issue (if DataTable cannot hide one row's handle, keep ignoring reorder of it, as today).
2. Caisse dynamique: `aria-description` replaced by the TextField/Select `description` prop; test asserts the accessible description via `aria-describedby`.
3. Reconditionner (RepackForm): `<Stack maxWidth="size-form-w"><Grid min="size-field-w">…` two-column form (R-F7).
4. Registre: import `DataTableSort` from `@kilo/design-system`, drop the local `RegisterSort` interface.
5. Delivery detail dialog: `e2e/receiving.spec.ts` « no sideways scrolling at 1280 px » (K-RCV-010) green; use `Dialog size="lg"` only if the md dialog still overflows.
6. Mobile Photos produits: `FileField capture="environment"`.
7. `pnpm --filter @kilo/desktop test` (except the known SaleScreen failures owned by K-POS-035), `typecheck` (only the 2 known SaleScreen errors), `pnpm lint`, prettier, e2e specs receiving, register-tabs, mobile, shell green.

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-PLT-130: <summary>`. Work only inside your own worktree (never under /home/user/kilo outside it).
