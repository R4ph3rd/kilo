# K-POS-038 — Clôture Z adopts DayClose, Retours errors in dialog, pin edit (review F2, F3, F5)

Owner frontend-builder (apps/desktop/src). Read docs/reviews/ui-feedback-round-1.md F2, F3, F5 and the DayClose README/INDEX row (K-DSY-036: `layout="split"`, `labels`, controlled `counted`/`onCountedChange`).

Acceptance:
1. F2: ClosingScreen renders `<DayClose layout="split" …/>` for figures, Numpad, gap banner and close button. Keep in the app only the late/future/closed banners, float TextField, confirm Dialog, error banner, ActionFeedback. No local gap logic: `grep -rn GAP_DANGER_MICROS apps/desktop/src` returns nothing. Labels from `pos.z.*` i18n keys (adapt `{day}` → `{date}` as needed). Pass `onCountedChange`/`onClose` only when editable. Existing Z behaviour and tests unchanged in meaning.
2. F3: in ReturnsScreen, `error` (printer unavailable on « Réimprimer », refund errors) shows inside the open Dialog. Test: printer unavailable on « Réimprimer » shows the banner within `getByRole('dialog')`.
3. F5: pin edit cannot stay active out of sight: leaving the Catalogue tab turns pin edit off (or the toggle is visible in every tab where it applies — choose the simpler, document it). Test: enable in Catalogue, switch to Zone dynamique, tap a tile → a ticket line is added and nothing is pinned. Invariant 7 unchanged.
4. `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/desktop typecheck && pnpm lint`, prettier, e2e `pos.spec.ts`, `m2-acceptance.spec.ts`, `m3-acceptance.spec.ts`, `pos-layout.spec.ts` green (unique port, config copy outside the repo, `reuseExistingServer: false`, `VITE_KILO_SIM=1`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`).

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-POS-038: <summary>`. Work only inside your own worktree.
