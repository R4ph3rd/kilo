# K-PLT-133 — Registre no sideways scroll, Remises handle label, Caisse dynamique descriptions (review F4, F6, F8)

Owner frontend-builder (apps/desktop/src). Read docs/reviews/ui-feedback-round-1.md F4, F6, F8 and the DataTable `wrap` column option (K-DSY-036, R-F5).

Acceptance:
1. F4: Registre uses `wrap: true` on the long text column(s) (Produit; also Fournisseur if needed) so that at 1280x800 with the `sales_day` seed, `#/register` `.kl-table` has `scrollWidth <= clientWidth`. Add this Playwright check to `e2e/register-tabs.spec.ts` (or a new spec). Values in numeric/money/date columns are never cut.
2. F6: the drag handle of a Remises row being edited has a proper French name (no `[object Object]`); management.test asserts it.
3. F8: Caisse dynamique buttons no longer use `aria-description`: use the DS `description` prop or `aria-describedby` to visible/hidden help text from DS; DynamicSettings.test asserts no `aria-description` attribute anywhere in the screen.
4. `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/desktop typecheck && pnpm lint`, prettier, e2e `register-tabs.spec.ts` green (unique port, config copy outside the repo, `reuseExistingServer: false`, `VITE_KILO_SIM=1`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`). If the DS lacks something, report a component request; do not add CSS.

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-PLT-133: <summary>`. Work only inside your own worktree.
5. (added) Desktop test for F1: after a phone photo, « Retirer l'image » + « Enregistrer » in ProductsTab leaves no image; a normal save keeps the photo.
