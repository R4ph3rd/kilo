# K-DSY-036 — DayClose two columns, DataTable wrap, hover scoping (review F2, F4, F7)

Owner design-system-agent. Read docs/reviews/ui-feedback-round-1.md F2, F4, F7.

Acceptance:
1. `DayClose` gains a two-column layout (values/tables left, Numpad right; stacks below the DS breakpoint) as an option or default, with story and test, so ClosingScreen (apps/desktop/src/features/pos/ClosingScreen.tsx, read it) can use DayClose instead of its local copy. Expose whatever ClosingScreen needs (Z figures table slot, counted values) without the app reimplementing the gap rule, threshold, banner or close button. Document the API in its README and INDEX.md.
2. `DataTable` column option `wrap` (wrap at word boundaries, never mid-word, never mid-value for numbers/money), documented in R-F5 and INDEX, with a test.
3. Every hover added in this iteration (tables, buttons, interaction.css) is under `@media (hover: hover)`; clickable rows use `surface-hover`; `interaction.test.ts` asserts it. R-G7 unchanged or clarified.
4. `pnpm --filter @kilo/design-system test && pnpm --filter @kilo/design-system typecheck && pnpm lint && pnpm --filter @kilo/design-system build-storybook`, prettier; `pnpm --filter @kilo/desktop typecheck` still green.

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-DSY-036: <summary>`. Work only inside your own worktree.
