# K-PLT-138 — faster trial dataset load (web build first)

Owner: backend-builder (packages/db/src/kilo/pilot-seed.ts and the storage it writes through).

Human request (2026-12-25): « Try to reduce time for loading data, at least for the website ».

Measured on the GitHub Pages build (K-PLT-137, `node scripts/build-pages.mjs`): Réglages › trial dataset (Primeur) takes over 15 minutes in headless Chromium, around 1400 of 3215 steps after 5 minutes. Entry points: `loadPilotDataset` (apps/desktop/src/features/settings/TrialDatasetPanel.tsx), packages/db/src/kilo/pilot-seed.ts and the storage used by the web build.

Acceptance:
1. Diagnose before changing anything.
   - Profile where the time goes: per-event storage transaction, full state re-projection after each command, hash computation, progress callbacks causing React re-renders, or anything else.
   - Put the numbers in the report.
2. Fix it in packages/db (and core, if needed). Target: the Primeur and Bulk trial datasets load in under 30 s in the web build, in headless Chromium on this machine. Report before and after timings for both datasets.
3. Invariants stay intact:
   - Events stay append-only. The hash chain is valid (run the existing audit/chain verification on the result).
   - The final event log is identical in content and order to the one loaded today. Add a test comparing the event types and payload hashes of the old and new paths on the pilot fixtures, or an equivalent proof.
   - The final projected state is the same.
   - No fiscal data shortcut: trial sales still go through the same chain.
   - If the only big win needs a different event log, for example a pre-built snapshot, stop and escalate instead.
4. If part of the fix belongs in apps/desktop/src (for example throttling progress updates in TrialDatasetPanel), do not edit it. Report the exact change for frontend-builder.
5. Run these and keep them green:
   - `pnpm --filter @kilo/db test` and `pnpm --filter @kilo/core test`, with both PostgreSQL URLs as in scripts/dev-postgres.sh;
   - `pnpm --filter @kilo/desktop test`;
   - `pnpm typecheck` and `pnpm lint`;
   - prettier.
   The pilot e2e specs keep passing: `apps/desktop/e2e` specs that load a trial dataset. Run them with a unique port, a config copy outside the repo, `reuseExistingServer: false`, `VITE_KILO_SIM=1`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` and `--trace off`.

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-PLT-138: <summary>`. Work only inside your own worktree.
