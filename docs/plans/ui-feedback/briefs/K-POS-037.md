# Task brief: K-POS-037 Desktop e2e green on the integrated branch

- Module: pos · Agent: frontend-builder · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 4 · Branch: kilo/ui-feedback

## Goal

All 15 items are merged. Make the whole desktop Playwright suite green on the integrated branch.

## Owned paths

apps/desktop/e2e/, and app code under apps/desktop/src only for a real regression you find (say which in the report).

## Acceptance criteria

1. Remove the `test.fixme` of the 1280×800 ticket-footer check in `e2e/pos-layout.spec.ts` (K-DSY-035 makes the SideNav scroll inside the till page); it must pass.
2. Run the full desktop e2e (`VITE_KILO_SIM=1` build as the config does; unique free port and a uniquely named config copy outside the repo; `reuseExistingServer: false`; `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`). Known reds to fix: `m3-acceptance` (b) (duplicate « Fermer » match: the Dialog cross is « Fermer la fenêtre », use exact role names) and anything else red. A spec that is flaky gets one rerun; report flakes.
3. `pnpm --filter @kilo/desktop test`, `typecheck`, `pnpm lint`, prettier green.

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-POS-037: <summary>`. Work only inside your own worktree.
