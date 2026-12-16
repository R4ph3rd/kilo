# Plan: M5 Pilot readiness

- Slug: m5-pilot
- Date: 2026-12-16
- Branch: kilo/m5-pilot
- Status: DONE (review round 2 APPROVE, 2026-12-16)

## Goal

Make Kilo ready for a pilot with real users: a guided server installer (two-account database setup recommended
and pre-filled, custom install possible, no startup block), cloud backup and restore on a blank workstation,
realistic pilot datasets for a bulk store and a greengrocer, the cross-cutting acceptance criteria of the spec
automated end to end, and a pilot runbook. Fiscal and security questions do not block: they are listed in
`docs/plans/post-mvp-checklist.md`, and where they show on screen the UI says « Décision provisoire ».

## Spec references

- « Plan de livraison et critères d'acceptation »: phase 5 and the cross-cutting acceptance criteria
- « Architecture technique recommandée » (cloud server for backup and sync)
- « Utilisateurs, matériel et contraintes terrain » (offline, 3 s ticket, 300 ms line)
- « Conformité réglementaire » (no deletion, retention to confirm)
- Human decision 2026-12-15: guided installer (explanations, database pre-checks, recommended two-account setup
  pre-filled, custom install possible, no startup block)

## Modules involved

- platform: server setup API and config file, backup and restore, restore flow on the desktop, pilot dataset
  loader, provisional-decision hints, cross-cutting e2e, runbook, version 0.5.0
- analytics: pilot datasets (bulk store and greengrocer) built from the existing synthetic generator
- design-system: a « Décision provisoire » notice if the existing Banner and Badge cannot express it

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-DSY-016 | design-system | design-system-agent | sonnet | none | `pnpm --filter @kilo/design-system test`; `ProvisionalNotice` (or documented Banner variant) indexed in INDEX.md with a story |
| K-ANA-008 | analytics | analysis-agent | sonnet | none | `cd analytics && uv run pytest`; `fixtures/pilot_bulk.json` and `fixtures/pilot_greengrocer.json` regenerate identically |
| K-PLT-055 | platform | backend-builder | sonnet | none | `pnpm --filter @kilo/server test` incl. `setup.test.ts` and a PostgreSQL integration test of the recommended two-account install |
| K-PLT-056 | platform | backend-builder | sonnet | none | `pnpm --filter @kilo/server test` incl. `backup.integration.test.ts` (backup, restore into an empty database, audit clean, pull identical) |
| K-PLT-057 | platform | backend-builder | sonnet | K-ANA-008 | `pnpm --filter @kilo/db test` incl. `pilot-seed.test.ts` (both datasets load through real commands, audit clean, stock and lots match the fixture) |
| K-PLT-058 | platform | frontend-builder | sonnet | K-PLT-055, K-DSY-016 | `pnpm --filter @kilo/desktop test` incl. `installer.test.tsx`; e2e `installer.spec.ts` against a mocked setup API |
| K-PLT-059 | platform | frontend-builder | sonnet | K-PLT-056, K-DSY-016 | `pnpm --filter @kilo/desktop test` incl. `restore.test.tsx` |
| K-PLT-060 | platform | frontend-builder | sonnet | K-PLT-057, K-DSY-016 | `pnpm --filter @kilo/desktop test` incl. `provisional.test.tsx` and `pilotDataset.test.tsx` |
| K-PLT-061 | platform | backend-builder | sonnet | K-PLT-056, K-PLT-057, K-PLT-059 | e2e `m5-acceptance.spec.ts` and server integration tests covering the five cross-cutting criteria |
| K-PLT-062 | platform | build-agent | sonnet | K-PLT-055, K-PLT-056 | `docs/pilot/runbook.md` and `docs/pilot/install.md` written; commands in them run as documented |
| K-PLT-063 | platform | build-agent | haiku | all above | version 0.5.0 everywhere (`node scripts/version.mjs`), CI runs the new tests, full verify green |

### Task notes

- **K-DSY-016.** A notice for placeholder decisions: short title « Décision provisoire », one sentence of
  placeholder behaviour, optional « en cours de validation » tag. Reuse Banner and Badge if a documented variant is
  enough; otherwise add a composite. Tokens only.
- **K-ANA-008.** Two deterministic pilot datasets from `kilo_analytics.synthetic`: store identity (name, legal
  mentions), categories, suppliers, products (GTIN, allergens, bulk or unit, VAT), deliveries with lots and DLC or
  DDM, bin fills, prices and 28 days of sales. Sized like a real pilot store (about 300 products for the bulk
  store, 120 for the greengrocer). A JSON schema documented in `analytics/README.md`.
- **K-PLT-055, guided server installer (server side).** Setup mode when no database is configured: the server
  starts (no block) with the in-memory repository and a one-time setup token printed in the console. Routes
  under `/setup/*`, all refused once configured or without the token:
  - `status`: configured or not, version, detected PostgreSQL on localhost;
  - `precheck`: connect with the given administrator connection, PostgreSQL version, can create roles and
    databases, existing `kilo_owner`/`kilo_app` roles and database, each result `ok`/`warn`/`fail` with a French
    explanation key;
  - `plan`: the recommended plan pre-filled (database `kilo`, owner role `kilo_owner` for migrations, app role
    `kilo_app` with only the append-only grants, strong generated passwords, port 3000) or a custom plan (own
    URLs, a single account allowed with a warning);
  - `apply`: create roles and database, run migrations as the owner, check the app role cannot UPDATE or DELETE
    `events`, write `kilo-server.json` (mode 0600, next to the server or `KILO_CONFIG`), switch the running
    server to PostgreSQL without a restart when the in-memory repository is still empty (otherwise ask for a
    restart), generate the admin token and a first pairing code, shown once.
  `main.ts` reads env first, then `kilo-server.json`. No new dependency (`pg` already there).
- **K-PLT-056, backup and restore (server side).** `pnpm --filter @kilo/server backup <file>`: a consistent
  export of every Kilo table (events, devices, archives, server keys) as canonical JSON lines with a manifest and
  checksums, no `pg_dump` needed. `restore <file>` into an empty database only (refuses a non-empty one: no
  overwrite, no deletion), then runs the chain audit per store. An admin route to trigger a backup and list
  recent ones is optional. Restoring a blank workstation uses the existing pull: a new register pairs and pulls
  the whole store; test that its projections (catalog, stock, lots, prices, closures) equal the source.
- **K-PLT-057, pilot dataset loader.** `loadPilotDataset(commands, dataset)` in `packages/db`: replays a K-ANA-008
  dataset through the real commands (signed sales, closures per day), allowed only on a store with no business
  events, journaled in the JET, and sets a store flag « magasin d'essai ». Used by e2e, by the pilot demo and by
  the acceptance perf checks.
- **K-PLT-058, installer UI.** A guided installer in the desktop and web app (from the first-run screen:
  « Installer le serveur du magasin »), using the Stepper: 1 Bienvenue (what the server does, what is needed),
  2 Base de données (host, port, administrator account pre-filled with `localhost:5432` and `postgres`),
  3 Vérifications (each check with its explanation and fix), 4 Comptes (Recommandé, pre-filled two accounts
  with the reason for each; Personnalisé, free fields with warnings), 5 Récapitulatif, 6 Installation (progress),
  7 Terminé (admin token and first pairing code shown once, copy buttons, next steps, backup reminder).
  Provisional notice on steps 4 and 7 (M5-2, M5-3).
- **K-PLT-059, restore UI.** From the first-run screen: « Restaurer ce poste depuis la sauvegarde »: pair, pull
  with progress (events received), run the audit, show the result, then sign in. Provisional notice (M5-1): the
  workstation becomes a new register; the lost register's chain ends at the server copy.
- **K-PLT-060, provisional hints and pilot dataset UI.** `ProvisionalNotice` on: Conformité (closure rules F1,
  key replacement F4, archives and retention F6), store setup in Réglages (F12), the outdated-label warning at
  the till (F11). In Réglages, « Charger un jeu d'essai » (bulk store or greengrocer) on an empty store, with a
  confirmation and the « magasin d'essai » badge in the header afterwards (M5-4).
- **K-PLT-061, cross-cutting acceptance.** One automated check per spec criterion:
  1. 4-hour network cut: two registers sell offline on the pilot dataset for a simulated 4 h, resync, zero lost
     sale, zero duplicate event (server integration plus an e2e with the browser offline);
  2. lot recall lists the sales of a lot in under 30 s on 28 days of pilot data (measured, budget asserted);
  3. no ticket or stock event can be altered after validation (tamper attempts caught by the chain audit, local
     and server);
  4. pricing non-regression has at least 50 cases including rounding, zero loss and VAT change (assert counts and
     kinds in the golden vectors);
  5. cloud backup restored on a blank workstation (backup, restore into a fresh database, a new browser context
     restores and shows the same stock, lots and last tickets).
- **K-PLT-062, pilot runbook.** `docs/pilot/install.md` (server install with the guided installer, manual
  fallback, PostgreSQL, two accounts, reverse proxy, `KILO_TRUST_PROXY`), `docs/pilot/runbook.md` (daily routine,
  pairing a register, Z and month closures, backup and restore drill, lot recall, what to do when offline or a
  key is lost, daily follow-up sheet for the pilot, how to report a problem) and a link to the post-MVP
  checklist. Ownership: this plan assigns `docs/pilot/` to build-agent.
- **K-PLT-063.** Version 0.5.0, CI picks up the new tests (PostgreSQL service already present, plus a superuser URL `KILO_TEST_ADMIN_DATABASE_URL` for the installer integration test, also created by `scripts/dev-postgres.sh`), `kilo-server.json` in `.gitignore`, full verify.

## Added during the build

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-PLT-064 | platform | backend-builder | sonnet | K-PLT-059 | `pnpm --filter @kilo/db test`: JET kind `register.replaced` with a role-free command, `SyncStatus.received` (events imported this cycle and in total) |
| K-PLT-061b | platform | frontend-builder | sonnet | K-PLT-058, K-PLT-059b, K-PLT-060 | e2e `m5-acceptance.spec.ts` (offline sales, restore on a blank context, installer and trial dataset) |
| K-PLT-065 | platform | backend-builder | sonnet | K-PLT-062 | backup and restore read the server config and use the owner account; restore refuses when roles are missing; setup console message; portable start scripts |
| K-PLT-063b | platform | backend-builder | haiku | K-PLT-063 | `KILO_SOFTWARE_VERSION` and packages/db version 0.5.0; `pnpm --filter @kilo/db test` green |
| K-PLT-066 | platform | backend-builder | sonnet | K-PLT-061b | CORS on the server for the app shells and configured origins; e2e passes without the CORS shim |
| K-PLT-067 | platform | build-agent | sonnet | review R1-F1 | CI e2e job has PostgreSQL and the test URLs; CI log shows M5 test C passed and test B ran backup and restore |
| K-PLT-068 | platform | backend-builder | sonnet | review R1-F2, F3, F4 | negative test of the append-only check; privileged or admin roles refused in recommended mode; restore replays grants for the configured app account |
| K-PLT-069 | platform | frontend-builder | sonnet | review R1-F6 (and M5-8 hint) | blocking progress dialog while the trial loads; clock restored after success and failure; trial accounts shown after the load |
| K-PLT-070 | platform | build-agent | haiku | review R1-F5, F7 | runbook §9 with the real labels and the trial accounts |
| K-PLT-071 | platform | frontend-builder | sonnet | CI run 49841338162 | flaky desktop tests (outdatedLabel, SaleScreen weighed label, LabelsScreen print queue) made deterministic; 5 consecutive full runs green |
| K-PLT-059b | platform | frontend-builder | sonnet | K-PLT-064 | restore journals `register.replaced`, shows received counts, persists the restore-in-progress flag so a reload cannot skip a blocking audit |

Deferred to M6 (UX polish and review round 2 leftovers, not blocking): a blocking `Dialog` variant without action buttons and a `ProgressBar` in the design system, then the trial load dialog uses them (today two « Patientez » buttons, one disabled and one focusable that does nothing, and text progress), runbook §9 updated to match (R2-F1); restore says so when it falls back to `kilo_app` (R2-F2); the trial blocker also stops global key listeners and nodes added during the load (R2-F3); `roleRefusals` fails closed or documents why open is safe (R2-F4); a shared app-blocking mechanism if other long operations appear.

## Waves

1. Wave 1 (contracts, components, data): K-DSY-016, K-ANA-008, K-PLT-055, K-PLT-056
2. Wave 2 (loader and screens): K-PLT-057, K-PLT-058, K-PLT-059
3. Wave 3 (hints, acceptance, docs): K-PLT-060, K-PLT-061, K-PLT-062
4. Wave 4 (release): K-PLT-063, then `/test` and `/review` until APPROVE

## Risks and assumptions

- Hot-switching the running server from memory to PostgreSQL: allowed only while the memory store is empty;
  otherwise the installer asks for a restart. Covered by tests.
- The installer creates roles with an administrator connection. The administrator password is used once and
  never stored.
- Restore keeps no register identity: a restored workstation is a new register (placeholder M5-1).
- Lot recall under 30 s and the audit budget are measured on synthetic data; real pilot data may differ.
- The pilot itself (two real stores, four weeks of follow-up) happens outside this repository; M5 delivers what
  it needs.

## Deferred, non-blocking (human rule 2026-12-16)

Every fiscal, NF525 and security question is listed in `docs/plans/post-mvp-checklist.md` (F1 to F16, R1 to R3,
M5-1 to M5-5) with the placeholder in force. Items marked PLACEHOLDER-UI show a « Décision provisoire » notice.
No task in this plan waits on them.

## Decisions needed from the human

- None blocking. Defaults applied: two-account setup recommended (`kilo_owner`, `kilo_app`), config file
  `kilo-server.json`, backup format Kilo JSON lines (no `pg_dump` dependency), restored workstation = new
  register, pilot datasets synthetic.

## Definition of done

- All tasks DONE and verified
- `/test` green
- `/review` APPROVE
- Human review packet written
