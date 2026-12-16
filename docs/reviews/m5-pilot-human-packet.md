# M5 Pilot readiness: human review packet

- Branch: `kilo/m5-pilot`, approved at review round 2 (`docs/reviews/m5-pilot-round-2.md`), round 1 in `docs/reviews/m5-pilot-round-1.md`.
- Plan: `docs/plans/m5-pilot.md`. Deferred items: `docs/plans/post-mvp-checklist.md`.
- Version: 0.5.0.

## What M5 delivers

### Guided server installer
- The server always starts. Without a database it runs in setup mode and prints a one-time setup token and the address to enter.
- In the app, first screen, « Installer le serveur du magasin » opens a seven-step guide: Bienvenue, Base de données (pre-filled `localhost`, `5432`, `postgres`), Vérifications (each check explained, with a fix hint), Comptes (recommended two accounts pre-filled: `kilo_owner` for schema changes, `kilo_app` for daily use with only append rights; or custom), Récapitulatif, Installation (safe to retry), Terminé (admin token and first pairing code shown once, « Associer cette caisse maintenant »).
- The running server switches to PostgreSQL without a restart. It refuses to reuse the administrator or any privileged account, and checks that the daily account cannot alter or delete sales.

### Backup and restore
- `pnpm --filter @kilo/server backup <file>`: one consistent file with a checksum, no external tool. `restore <file>` only into an empty database, never overwrites or deletes, then checks every store's chain.
- « Restaurer ce poste depuis la sauvegarde » on a blank workstation: pairs, downloads the whole store with progress, checks the chain, lets the manager record which register it replaces (journal « Caisse remplacée »), then sign-in. A reload cannot skip a blocking check.

### Pilot datasets and trial stores
- Two synthetic stores (bulk store: 300 products, about 2,100 tickets; greengrocer: 120 products, about 2,800 tickets; 28 days with refunds and daily Z).
- Réglages, manager only, empty store only: « Charger un jeu d'essai ». The app is blocked during the load (about 3 min), then the « Magasin d'essai » badge shows and the trial accounts are listed (demo PINs, to change).

### « Décision provisoire » notices
Shown where a deferred fiscal or security decision affects the screen: closures (F1), key replacement (F4), archives (F6), outdated label at the till (F11), store setup (F12), installer (M5-2, M5-3), restore (M5-1), trial store (M5-4, M5-8).

### Fixes found on the way
- CORS: the server now answers the app's own origins (desktop, mobile, locally served web) and configured ones. Before this, a real register could not reach a real server from a webview. Access still needs a bearer token.
- A scan right after the till screen redraws could be dropped (scanner callback race), fixed.
- Installer grants were applied to the wrong database, fixed; backup works with the recommended accounts; the start command works on Windows.

### Docs
- `docs/pilot/install.md` (install, two accounts, manual fallback, reverse proxy, CORS).
- `docs/pilot/runbook.md` (daily routine, closures, offline, backup and restore drill, lot recall, lost register or key, trial dataset and accounts, revoking a device, daily pilot follow-up sheet, reporting a problem, known limits).

## Cross-cutting acceptance criteria of the spec (automated)

| Criterion | Evidence |
| --- | --- |
| Zero lost sale over a 4-hour network cut | server `acceptance-m5.integration.test.ts` AC1 (two registers, 160 tickets offline); e2e `m5-acceptance.spec.ts` A (browser offline, 12 tickets reach the server exactly once, each validated under 0.2 s) |
| Lot recall in under 30 s | db `acceptance-m5.data.test.ts` AC2 on both pilot stores |
| No ticket or stock event modifiable | AC3: every tampering variant caught by the audit, refused or reported by the server; PostgreSQL refuses UPDATE and DELETE |
| At least 50 pricing regression cases | core `acceptance-m5.pricing.test.ts` AC4 (116 vectors, rounding, zero loss, VAT change) |
| Cloud backup restored on a blank workstation | AC5 (server) and e2e B (browser) |

All run in CI (run 49889150032: e2e job with PostgreSQL, scenario C not skipped).

## How to try it

```bash
bash scripts/dev-postgres.sh
pnpm install && pnpm --filter @kilo/server build && pnpm --filter @kilo/server start
```

The console prints the setup token. Then in another terminal:

```bash
VITE_KILO_SIM=1 pnpm --filter @kilo/desktop dev
```

Open the app, « Installer le serveur du magasin », follow the steps (administrator `postgres` or `kilo_setup_admin` / `kilo_setup_admin` from the dev script), then « Associer cette caisse maintenant », create the manager, set the store name, and in Réglages « Charger un jeu d'essai ».

## Invariants

All ten checked by the reviewer in both rounds (evidence in the round files). M5 adds no update or delete path: restore refuses a non-empty database, backup refuses an existing file, a failed trial load keeps what it wrote.

## Left open (non-blocking, planned for M6)

- R2-F1: the trial load dialog shows two « Patientez » buttons (one disabled, one inert); runbook §9 describes it slightly differently. Design-system dialog variant and progress bar planned.
- R2-F2: restore falls back to `kilo_app` silently when the configured app user is not a plain name (`--app-role` works).
- R2-F3, R2-F4 (NIT): trial blocker scope; installer role check fails open (apply re-checks).

## Decisions taken to keep moving (each reversible)

| Decision |
| --- |
| Two-account database setup recommended (`kilo_owner`, `kilo_app`); single account allowed in custom mode with a warning. |
| Config file `kilo-server.json` next to the server or at `KILO_CONFIG`, mode 0600, ignored by git. |
| Backup format: Kilo JSON lines with checksum; no `pg_dump` dependency. |
| A restored workstation is a new register; the replaced one is recorded in the journal. |
| Trial datasets are synthetic and allowed only on an empty store. |

## Deferred to after the MVP (your rule of 2026-12-16)

All fiscal, NF525 and security questions are in `docs/plans/post-mvp-checklist.md` (F1 to F16, R1 to R3, M5-1 to M5-8), each with the behaviour in force. None blocks the pilot.

## Housekeeping for you

Agents wrote stray files outside the project and were not allowed to delete them. They hold only test or script output:

```bash
rm -f /dummy /d2.log /d3-1.log /d3-2.log /d3-3.log /stress.txt && rmdir /tmp/unused
```

## Next

Per the git flow, M5 merges into the working branch and `main` (under your GitHub profile), then M6: the first published release.
