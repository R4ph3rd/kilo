# Task brief: K-PLT-060 Provisional-decision hints and the trial dataset action

- Module: platform
- Agent: frontend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 3 (read the K-PLT-060 note)
- Branch: kilo/m5-pilot

## Goal

Human rule (2026-12-16): fiscal and security questions are deferred; where they show on screen, the UI says the behaviour is a provisional decision. Add the notices where the post-MVP checklist marks PLACEHOLDER-UI, and give managers a way to load a pilot dataset into an empty store to try Kilo (« magasin d'essai »).

## Read first (max 5)

1. CLAUDE.md
2. docs/plans/post-mvp-checklist.md (F1, F4, F6, F11, F12, M5-4) and docs/plans/m5-pilot.md (K-PLT-060 note)
3. apps/desktop/src/features/compliance/ (ClosuresPanel, ArchivesPanel, ComplianceScreen and the key replacement flow), features/settings/ (SettingsScreen, StoreSetupGuide), features/pos/SaleScreen.tsx (outdated label warning `pos.line.labelOutdated`)
4. packages/db/src/kilo/pilot-seed.ts (`loadPilotDataset` contract: caller owns the clock via `setClock` and passes the `EventStore`; `store_not_empty`; `state.trialStore`) and how apps/desktop/src/app/services.tsx creates kilo and its clock
5. analytics/fixtures/pilot_bulk.json, pilot_greengrocer.json (import as JSON, typed `PilotDataset`)

Also, for UI: docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md (ProvisionalNotice: full and compact forms).

## Owned paths (may edit)

- apps/desktop/src/
- apps/desktop/vite config only if importing the fixture JSON from analytics/ needs an alias (say so)

## Acceptance criteria

1. `ProvisionalNotice` (title « Décision provisoire », tag « en cours de validation », both i18n) with one sentence stating the placeholder in force: Conformité closures (F1 rules), key replacement dialog (F4: any manager, one confirmation, journaled), archives panel (F6: one archive per register and month, server key not encrypted, retention to be defined, nothing deleted), store setup in Réglages (F12: only the name blocks sales), the till's outdated-label warning in compact form (F11: current price charged). Each notice has a `data-testid` `provisional-<id>` with the checklist id (f1, f4, f6, f11, f12).
2. Réglages, manager only: « Charger un jeu d'essai » with a choice Épicerie de vrac / Primeur, an explanation (what gets created: products, deliveries, 28 days of sales and closures; cannot be undone; only on an empty store), a confirmation, progress, success or the translated error (`error.store_not_empty` and any other). Offered only when the store has no business data. The fixture JSON is loaded lazily (dynamic import) so the main bundle does not grow by 2.5 MB. During the load the store clock follows the dataset and is restored after, also on failure.
3. When `state.trialStore` is set, a « Magasin d'essai » badge shows in the app header on every screen, with a compact notice (M5-4) in Réglages.
4. Tests `provisional.test.tsx` (each notice rendered where expected) and `pilotDataset.test.tsx` (offered only on an empty store, manager only, load with the small fixture or a trimmed dataset built in the test, badge afterwards, error path). `pnpm --filter @kilo/desktop test`, typecheck, eslint, prettier green; `pnpm --filter @kilo/desktop build` still builds and reports the chunk sizes in your report.

## Out of scope

- The installer (K-PLT-058) and restore (K-PLT-059) screens, which carry their own notices.

## Escalate if

- `loadPilotDataset` cannot be driven from the desktop's kilo instance without a data-layer change.

## Working rules

- Setup: `git fetch origin kilo/m5-pilot && git switch -C $(git branch --show-current) origin/kilo/m5-pilot`, confirm HEAD includes "M5 plan and post-MVP checklist", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
