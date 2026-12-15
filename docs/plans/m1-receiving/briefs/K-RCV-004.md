# Task brief: K-RCV-004 Sign-in, sync wiring, role guards and M1 acceptance e2e

- Module: receiving (+ platform UI)
- Agent: frontend-builder
- Model: sonnet
- Plan: docs/plans/m1-receiving.md, wave 4

## Goal

The app starts on a PIN sign-in, bootstraps the first manager, routes each role to what it may do, shows real sync status from the `SyncEngine`, and the M1 acceptance criteria are proven end to end.

## Read first

1. CLAUDE.md
2. docs/modules/receiving.md, docs/modules/platform.md
3. packages/db/src/users/index.ts (createUser, signIn, ensureBootstrapManager, can, isValidPinFormat)
4. packages/db/src/sync/index.ts (SyncEngine, HttpTransport, status$)
5. apps/desktop/src/app/services.tsx and features built in K-RCV-003

UI reads (mandatory): docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md.

## Owned paths

`apps/desktop/src/**`, `apps/desktop/e2e/**`.

## Requirements

- First run (no users): « Créer le compte gérant » screen (name TextField, PIN via Numpad twice, 4–8 digits) → `ensureBootstrapManager`. Then sign-in screen: user list as large Buttons (from projection) + Numpad PIN (mask digits), error Banner on invalid, lock after 5 failures for 30 s (UI-side). « Se déconnecter » in TopBar/SideNav (icon `log-out`). Session in memory only (no PIN persisted).
- Actor: every `createKilo` call uses the signed-in user id.
- Roles: SideNav shows only allowed sections (`can(role, …)`): cashier → Vente; receiver → Réception, Stock; manager → all. Direct hash navigation to a forbidden section shows an EmptyState « Accès réservé au gérant ».
- Réglages (manager): users management (list, create user with role Select and PIN, change PIN), sync settings (server URL TextField, device token TextField type password, store id; persisted in localStorage — tokens are device credentials, acceptable for MVP, note it), « Synchroniser maintenant ».
- Sync: `ServicesProvider` starts a `SyncEngine` with `HttpTransport` when URL and token are set; TopBar SyncStatus bound to `status$` (synced/syncing/offline + pending); `refreshPending()` after each command. Never blocks commands (invariant 2). Without settings: state offline, pending = local event count not pushed.
- Tests: bootstrap, sign-in success/failure/lockout, role-filtered nav and forbidden route, user creation, SyncStatus mapping with a fake transport (InProcessTransport against `buildApp` is backend-only; use a fake object implementing SyncTransport).
- e2e (`apps/desktop/e2e/`): update existing specs for the sign-in step (helper `signInAsManager(page)`); new `m1-acceptance.spec.ts`: (a) 20-line delivery from `analytics/fixtures/parcels_sample.json` via scanner bursts completes and logs elapsed ms (assert < 300 000); (b) a packaged line without lot blocks validation with the field error, fixing it allows validation; (c) second delivery recognises the codes as aliases; (d) recall: register → lot → LotTrace shows the reception and remaining stock; (e) offline: `context.setOffline(true)` during the delivery, validation still succeeds and SyncStatus shows offline with pending > 0.

## Acceptance criteria

1. `pnpm --filter @kilo/desktop test`, `... typecheck`, `pnpm lint`, `pnpm exec prettier --check .` exit 0 (separately).
2. `pnpm e2e --trace off` exit 0, all specs, none skipped.

## Escalate if

DS component missing; db API gap.

## Report

Commit `K-RCV-004: sign-in, sync wiring, roles, M1 acceptance e2e` (no push). Agent-report format.
