# Plan: Installation et déploiement ultra simples

- Slug: install-simple
- Date: 2026-12-27
- Branch: kilo/install-simple, cut from kilo/storefront-ai (merges after it)
- Status: APPROVED (human, 2026-12-29: « Oui », default choice for all 9 decisions)

## Goal

A non-technical store owner gets a working Kilo in minutes with as few actions as possible:
- **Path 1, download:** they download one file (`Kilo-Installer.exe`), double-click it and answer three questions (store name, manager PIN, empty store or trial data). The till is ready.
- **Path 2, AI assistant:** they paste one prompt into their AI assistant on the till computer, any assistant that can run commands. It downloads the official installer, checks it and installs it. They answer the same three questions.

Either way, the server, its database and the till app are installed and started on the main till computer. Nobody types a URL, a token or a database password. Other devices (a second till, a back-office PC, the phone) join by scanning a QR code or typing a 6-digit code shown on the main till.

Human request, 2026-12-27, verbatim: « Il faut penser un système d'installation et déploiement ultra simple pour des utilisateurs non techniques : ils téléchargent un fichier exécutable, ou copy paste un prompt dans leur ia et tout le système kilo doit pouvoir se déployer avec un minimum d'actions requises pour l'utilisateur, avec déploiement du serveur, de l'app client sur la machine de caisse etc. »

## Where we start from

Today it takes about ten technical steps:
1. Install PostgreSQL by hand.
2. Install « Kilo Serveur ».
3. Copy the setup code it shows.
4. Install the Kilo app.
5. Open « Installer le serveur du magasin ».
6. Type the server address.
7. Type the PostgreSQL administrator account.
8. Apply.
9. Note the passwords.
10. Pair the till with a code.

PostgreSQL alone stops a novice. The guided installer (M5, K-PLT-055/058), the packaged server and its launcher (M6, K-PLT-072/100–113), the mobile QR (K-PLT-094) and the release workflow (M6) are the bricks this plan reuses.

## Spec references

- `docs/specs/mvp-spec.md`: single store, offline-first, desktop app with cloud sync; « Plan de livraison », phase 5 (pilot installation).
- `docs/modules/platform.md`: Server installation, Packaged server, Launcher mode, LAN http policy, Mobile setup QR.
- Invariants 1, 2 and 10. The database keeps its two roles, append-only on `events`. A sale never waits on the network. No path deletes data.

## Modules involved

- **apps/server:** an embedded-database mode and a local automatic setup (no token on the same machine), plus LAN announce.
- **apps/server-launcher (src-tauri):** manages a bundled PostgreSQL (initdb, start, stop) and starts at login.
- **apps/desktop:** a first-run wizard (three questions), « Ajouter un appareil » (QR and code), and joining from another device.
- **packages/core:** auto-setup and join contracts.
- **packages/design-system:** the wizard pieces, if any are missing.
- **Build and release:** one Windows installer (till app, server and PostgreSQL), install scripts for the AI path, checksums, a download page on Pages, an update check, and a Windows CI job that installs and boots.

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-PLT-156 | platform (core, server) | backend-builder | sonnet | none | `pnpm --filter @kilo/core test && pnpm --filter @kilo/server test` (PostgreSQL). Contracts `AutoSetupRequest` and `AutoSetupResult` in `packages/core/src/setup/`. `--embedded-db` mode: given a local PostgreSQL superuser URL and a data folder, the server applies the recommended two-role plan by itself (same checks as `/setup/apply`, app role cannot UPDATE, DELETE or TRUNCATE `events`), writes `kilo-server.json` (owner-only), and creates the store and a first manager from the wizard answers. Local auto-pairing: a one-time secret file in the OS user's app data folder lets the till on the same machine pair without a code. The secret is refused from any non-loopback address, and the HTTP route answers 403 off the machine. Idempotent; never drops or deletes |
| K-PLT-157 | platform (release resources) | build-agent | sonnet | none | `node --test scripts/*.test.mjs`. `scripts/fetch-postgres.mjs` downloads pinned PostgreSQL 16 portable binaries for Windows x64 (and macOS arm64 if decision 1 says so) from the official distribution, verifies a SHA-256 pinned in the repo, and lays out `apps/server-launcher/src-tauri/resources/postgres/` (bin, lib, share; no docs, no pgAdmin). The licence file is included. The release workflow calls it. Size reported |
| K-PLT-158 | platform (launcher, src-tauri) | backend-builder | sonnet | K-PLT-156, K-PLT-157 | `cargo test` on the Windows CI job, plus `node scripts/smoke-launcher.mjs` with embedded PostgreSQL. First run: `initdb` into the app data folder with a generated superuser password kept in an owner-only file. Each start: PostgreSQL on 127.0.0.1 and a free port, then the server with `--embedded-db`. Graceful stop of both, in order. Start at login via the user Run key on Windows (std only, no new crate) and a LaunchAgent on macOS. Tray-only window by default. Upgrade keeps the data folder. No data folder is ever deleted (uninstall leaves it, with a note) |
| K-DSY-044 | design-system | design-system-agent | sonnet | none | `pnpm --filter @kilo/design-system test && build-storybook`. Everything the wizard and join screens need that INDEX lacks: big choice cards (« Magasin vide » / « Jeu d'essai »), a large join code display, and a full-screen « Tout est prêt » state. Reuse `StepIndicator`, `QrCode`, `TextField`, `Numpad` |
| K-PLT-159 | platform (desktop) | frontend-builder | sonnet | K-PLT-156, K-DSY-044 | `pnpm --filter @kilo/desktop test`, plus e2e `first-run.spec.ts` against a server in embedded mode (CI uses the test PostgreSQL). When the till app starts on the main computer with a local server not yet set up, it shows a three-step wizard: store name and address, manager name and PIN (twice), « Magasin vide » or « Jeu d'essai (vrac / primeur) ». Then « Tout est prêt » opens the till. No URL, token, code or password is shown. Store legal mentions are pre-filled as today (K-PLT-040) and editable later. Works with the network cable unplugged |
| K-PLT-160 | platform (server, core) | backend-builder | sonnet | K-PLT-156 | `pnpm --filter @kilo/server test`. LAN discovery: the server announces `_kilo._tcp` with DNS-SD/mDNS over node `dgram` (no new dependency), carrying the store name and port. Join codes: a manager asks for a 6-digit code, valid 10 minutes and single use, which pairs a device with a chosen role (till, back office, phone). Rate limited (5 tries), LAN only (LAN http policy), audited. The existing pairing and QR flows keep working |
| K-PLT-161 | platform (desktop) | frontend-builder | sonnet | K-PLT-160, K-DSY-044 | `pnpm --filter @kilo/desktop test`, plus e2e `join-device.spec.ts`. On the main till, Réglages › « Ajouter un appareil » shows the QR and the large 6-digit code. On a new device, first run offers « Rejoindre un magasin »: it lists the stores found on the network and asks for the code. A typed address stays as the fallback. The mobile app uses the same QR |
| K-PLT-162 | platform (packaging) | build-agent | sonnet | K-PLT-157, K-PLT-158 | Windows CI job: `Kilo-Installer.exe /S` (silent) installs on `windows-latest`, then the launcher starts, `/health` answers, `--embedded-db` setup completes from a scripted answer file, and the uninstaller leaves the data folder. One NSIS installer holds the till app, Kilo Serveur and PostgreSQL. It asks one question: « Cet ordinateur est la caisse principale » (server and till) or « Caisse ou poste supplémentaire » (till only, then join). Desktop shortcut « Kilo ». Release assets `Kilo-Installer-<v>-windows.exe` and `SHA256SUMS` |
| K-PLT-163 | platform (scripts, release) | build-agent | sonnet | K-PLT-162 | `node --test scripts/*.test.mjs`, plus a CI job running `install/windows.ps1` on `windows-latest` against a draft release. Scripts `install/windows.ps1` (and `install/macos.sh` if decision 1 says so) do only this: find the latest release of this repository through the GitHub API, download the installer and `SHA256SUMS`, verify the hash (stop if it differs), run the installer with the chosen role, wait for `/health`, open Kilo. No other download, no admin rights beyond what the installer asks for, readable and commented in French. `install/PROMPT.md` holds the prompt to paste into an AI assistant (French), which tells the assistant to show the script before running it |
| K-PLT-164 | platform (Pages) | build-agent | sonnet | K-PLT-162, K-PLT-163 | `node scripts/build-pages.mjs`, plus a Playwright check of `/install/`. A download page on GitHub Pages: OS detection, one big « Télécharger Kilo pour Windows » button pointing to the latest release asset, the AI prompt with a copy button, 4 illustrated steps, and what to do if Windows warns about the publisher (decision 4) |
| K-PLT-165 | platform (desktop, server) | frontend-builder | sonnet | K-PLT-162 | `pnpm --filter @kilo/desktop test`. Update check: once a day, and in Réglages › « Mises à jour », the app compares its version with the latest GitHub release. It shows « Nouvelle version disponible » with « Installer maintenant », which downloads the installer, checks `SHA256SUMS` and runs it, then restarts. Never during an open ticket. Offline: nothing happens. No updater plugin (decision 6) |
| K-PLT-166 | platform (server, desktop) | backend-builder | sonnet | K-PLT-156 | `pnpm --filter @kilo/server test`. Automatic local backup on by default in embedded mode: one encrypted backup a day into the user's Documents folder (`Kilo/Sauvegardes`), keep 30, never delete the newest 7 (existing backup format, K-PLT-056). The wizard says where it is. The cloud backup stays optional |
| K-PLT-167 | docs | build-agent | haiku | K-PLT-159, K-PLT-161, K-PLT-164 | `node scripts/check-docs.mjs` if present, else a markdown link check. `docs/guide/installation.md`: a French, illustrated guide « Installer Kilo en 5 minutes », covering both paths, adding a device, updating, the backup location, and « en cas de problème ». The README links to it |
| K-PLT-168 | platform (e2e) | frontend-builder | sonnet | K-PLT-159, K-PLT-161 | `pnpm --filter @kilo/desktop e2e`. One end-to-end scenario: wizard, trial data, a sale, then a second till joins with the code and sees the sale after sync. The till sells offline while the main computer is off |

## Waves

1. **Contracts, resources and components:** K-PLT-156, K-PLT-157, K-DSY-044.
2. **Main till:** K-PLT-158, K-PLT-159, K-PLT-160, K-PLT-166.
3. **Packaging and joining:** K-PLT-162, K-PLT-161.
4. **AI path, download page and updates:** K-PLT-163, K-PLT-164, K-PLT-165.
5. **Guide and end-to-end:** K-PLT-167, K-PLT-168. Then `/test`, the review loop, and the human packet.

## Risks and assumptions

- **PostgreSQL inside the installer:**
  - It adds about 60–90 MB to the download (the default; see decision 2).
  - Antivirus software may flag a background `postgres.exe`. Mitigation: a signed installer (decision 4), the process named and documented, and the data folder in the user's app data.
- **Running scripts from an AI assistant:** the user's assistant runs commands on their till computer. The script is short, shown before it runs, downloads only this repository's release and checks its hash. It cannot guard against an assistant that ignores the prompt. The download path stays the recommended one.
- **Local auto-setup without a token:** this widens the setup surface. The secret file stays in the OS user's folder and only works over loopback. An attacker on the same Windows session already owns the till. To confirm as a security decision (checklist).
- **Unsigned installers:** Windows SmartScreen and macOS Gatekeeper show scary warnings. Without signing certificates, the download page must explain « Informations complémentaires › Exécuter quand même ».
- **Network:** the main till must stay switched on for other devices to sync, but every till still sells offline (invariant 2). A future cloud server (M9) removes that constraint. It is not part of this plan.
- **Hardware:** printers, scale and drawer are not detected automatically. Hardware choice is a human gate. Simulators stay the default until a model is chosen.
- **Parallel sessions:** the M8 branch and this one both touch the desktop shell. The first-run wizard replaces the start of today's « Installer le serveur du magasin » flow. That flow stays reachable as « Installation avancée ».

## Decisions needed from the human

1. **Target computers.** Default: Windows 10 and 11 (64-bit) for the till, which CI already builds. macOS later, Linux not planned. Alternative: Windows and macOS now.
2. **Database on the till.**
   - Default: bundle PostgreSQL 16 in the installer, managed by Kilo. The server code, the two roles and the append-only guarantees stay as they are.
   - Alternatives:
     - PGlite (PostgreSQL in WebAssembly, a new npm dependency; roles and grants are limited, so the append-only guarantee would need rework);
     - SQLite (a rewrite of the server storage).
3. **One installer or one app.**
   - Default: one installer that puts in two apps, the till and Kilo Serveur. Kilo Serveur sits in the system tray, out of sight, and starts by itself.
   - Alternative: merge the server into the till app, which is more work and couples their updates.
4. **Signing certificates.**
   - A Windows code signing certificate (about 200–400 € a year, removes most SmartScreen warnings) and an Apple Developer account (99 $ a year, needed for macOS).
   - Default: none for the pilot, with instructions on the download page.
5. **The AI-assistant path.**
   - Default: provided, as a prompt and a short official script that checks the download hash.
   - Confirm that you accept users running it through their own assistant.
6. **Updates.**
   - Default: Kilo checks GitHub Releases and runs the new installer after a click (no new dependency, needs no signing key).
   - Alternative: the Tauri updater plugin, a new dependency that needs an update signing key you keep safe.
7. **Security.** Local automatic setup without a setup code on the same machine (see Risks). Default: accept, with a checklist item.
8. **Cloud server (« tout dans le cloud »).**
   - Default: not in this plan. It belongs to M9 with public hosting, https and accounts.
   - This plan keeps everything on the main till, with automatic local backups.
9. **New dependencies.** No npm or crate dependency is planned. The PostgreSQL binaries (PostgreSQL licence, permissive) become part of the release assets: confirm.

## Definition of done

- All tasks DONE and verified, including the Windows CI job that installs silently, boots, sets up and uninstalls without deleting data.
- `/test` green, and `/review` APPROVE.
- Human review packet written, with a 5-minute install video script or a screenshot walkthrough to try on a real Windows PC.

## Working rules

- Integration branch `kilo/install-simple`, cut from `kilo/storefront-ai` at 4575100. Subagents set up their worktree with `git fetch origin kilo/install-simple && git switch -C $(git branch --show-current) origin/kilo/install-simple`, then `pnpm install --frozen-lockfile`. They commit `K-<MOD>-<NNN>: <summary>` with the trailers `Co-Authored-By: <their model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEZfT5atLX8PxwSLJCg`, never push, and report in `docs/harness/templates/agent-report.md` format.
- Edit only owned paths (CLAUDE.md roster). Anything else is an escalation.
- No new npm package or Rust crate. PostgreSQL binaries are release assets, not a dependency of the code (decision 9).
- Windows-only behaviour that this Linux host cannot run (installer, Run key, `postgres.exe`) gets a Windows CI job, plus Linux tests of the same logic where possible. Mark it ENV in the report when it cannot run here.
- Test databases: `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres` (`pg_ctlcluster 16 main start` if down). Linux PostgreSQL 16 binaries are in `/usr/lib/postgresql/16/bin` for initdb tests.
- Scratch only under `/tmp/claude-0/s/073107486196/scratchpad/<task-id>/`.

## Orchestrator note: PostgreSQL binary source (K-PLT-157)

The official Windows binaries (EnterpriseDB zip) are on a host this build environment cannot reach. The script supports two sources, chosen by a flag, each with a SHA-256 pinned in the repo: (a) the EnterpriseDB zip, and (b) the `io.zonky.test.postgres:embedded-postgres-binaries-windows-amd64` jar on Maven Central (Apache-2.0 packaging of unmodified PostgreSQL binaries, reachable here, used by CI by default). Human check in the packet.

## K-PLT-156 outcome (merged cfac797) and orchestrator decisions

- PARTIAL, accepted: the server does not load the trial dataset (`@kilo/db` is not in the packaged server, and server-side trial sales and Z closures would need a server signing key, FISCAL). The till loads it after setup with the existing `loadPilotDataset`, then writes the wizard's store name and address again. Added to K-PLT-159.
- FISCAL placeholder: setup writes unsigned `settings.changed` and `user.created` events on the server's own `kilo-server` chain. Checklist I-2.
- Doc text for `docs/modules/platform.md` « Embedded database and local setup (K-PLT-156) » is in the K-PLT-156 report; K-PLT-158 adds it with the launcher section.
- Contract for the till (orchestrator, new task K-PLT-170): `KILO_DATA_DIR` is the Kilo Serveur app data folder (`fr.kilo.serveur`), where `launcher.json` already holds the port. Desktop Tauri command `local_server()` returns `{ url: string | null, setupSecret: string | null, localPairSecret: string | null }`: url `http://127.0.0.1:<port>` from `launcher.json`, each secret read from `<data>/setup-secret` and `<data>/local-pair-secret` at call time, null when absent; outside Tauri (web build) the wizard never shows. The secrets never reach logs or the web view's storage.
- The wizard shows when `setupSecret` is not null (`GET /setup/status` says configured in embedded mode).

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-PLT-170 | platform (desktop src-tauri) | backend-builder | sonnet | K-PLT-156 | `cargo test` where it builds (ENV here: GTK missing; pure path and file functions tested in a std-only module that compiles with `rustc --test`), plus the command registered. `local_server()` as above, Windows `%APPDATA%\fr.kilo.serveur`, macOS `~/Library/Application Support/fr.kilo.serveur`, Linux `~/.local/share/fr.kilo.serveur`; no new crate |

K-PLT-170 merged (4057e05). PARTIAL accepted: std-only tests pass (7/7), whole-app `cargo check` is ENV here. Added to K-PLT-158: the launcher passes `--embedded-db`, `KILO_DATA_DIR` = its `app_data_dir()`, and the embedded PostgreSQL URL. Added to K-PLT-162: the Windows CI job also compiles and tests `apps/desktop/src-tauri` (`cargo test`). Note: build.rs now declares an app manifest, so every new desktop command must be listed there and in `capabilities/default.json`.

K-PLT-160 merged (96bc3ba). PARTIAL accepted. Orchestrator decisions:
- No audit event for `/join`, the same as `/pair` today (the device token record is the trace). Checklist I-5 asks whether pairing needs a journal event (likely FISCAL).
- The extra limit of 20 wrong tries per code across all peers is kept. At 3 live codes, a new code retires the oldest.
- Added to K-PLT-162: the installer adds Windows firewall rules for inbound UDP 5353 and the server's TCP port, on the main till only.
- New task K-PLT-171, needed by K-PLT-161, because a web view cannot open UDP sockets:

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-PLT-171 | platform (desktop src-tauri) | backend-builder | sonnet | K-PLT-160 | `rustc --edition 2021 --test` on a std-only module (DNS encode and decode, browse with `std::net::UdpSocket` multicast, timeout), plus the Tauri command `discover_servers({ timeoutMs })` → `DiscoveredServer[]` (same shape as `@kilo/core` mdns), registered in build.rs and the capability. No new crate. Whole-app `cargo check` is ENV here |

K-PLT-157 merged (3a336f3). PostgreSQL 16.16.0 comes from Maven (zonky), pinned SHA-256 `f9244f7a…57ad`, 83.9 MiB unpacked. It includes only `initdb.exe`, `pg_ctl.exe` and `postgres.exe` (no psql or pg_dump). The EnterpriseDB pin is still empty (human, I-4). Follow-ups:
- K-PLT-158 adds `resources/postgres/` to `bundle.resources` and the README layout text.
- K-PLT-162 makes the installer bundle or install the Microsoft Visual C++ runtime.
- The release job may hit a Maven 429; cache `resources/postgres` if it does.
- The human compares `scripts/postgresql-licence.txt` with postgresql.org.

K-PLT-171 merged (30d8998). PARTIAL accepted:
- The module tests pass (12/12), and a live loopback browse found a Node server.
- Not tested here: real multicast between two machines, and whole-app `cargo check` (ENV). The Windows CI job (K-PLT-162) runs `cargo test`; the human tests discovery on a real LAN.
- Added to K-PLT-162: check that the Windows firewall on a joining computer lets the unicast mDNS replies reach the till app.
- K-PLT-161 waits for K-PLT-159, because both change the desktop first-run flow. It builds `http://<address>:<port>` and tries each address in turn.

K-PLT-166 merged (3e2e77c). An import conflict with K-PLT-160 in `apps/server/src/app.ts` was resolved by the orchestrator, keeping both import lists; server tests 594/594. PARTIAL accepted: backups are not encrypted, because the K-PLT-056 format is plain. Each file holds the server signing private key and the device token hashes (FISCAL).

Provisional orchestrator decision, pending the human (checklist I-6):
- Backups stay in `<KILO_DATA_DIR>/backups`, the app data folder, which Windows does not sync.
- They do not go to `Documents/Kilo/Sauvegardes`, which OneDrive often syncs. K-PLT-158 does not set `KILO_BACKUP_DIR`.
- Status: `GET /v1/stores/:storeId/backup-status` (manager).

Open items: I-7 retention, I-8 off-machine copy and a restore screen.

K-PLT-159 merged (b0e0271): desktop 599 tests, e2e `first-run.spec.ts` 2/2, typecheck and lint clean. It is tested with a `local_server()` mock and a real server, but not yet with the real Tauri command. Follow-ups:
- K-PLT-158 (sent to the running agent):
  - keep the server HTTP port stable across starts, because the till stores the URL at pairing;
  - write the secrets as early as possible;
  - report how long a first start takes.
- New task K-PLT-172 (frontend-builder, sonnet, after K-PLT-161):
  - pass `backupLine` to `FirstRunGate` from the backup-status route;
  - when `local_server()` reports a running Kilo Serveur but no secret file yet (first boot), wait and check again instead of falling back to the pairing screen;
  - resume an interrupted trial load.

K-PLT-158 merged (140251c). PARTIAL accepted.
- **Tested here:** Rust unit tests 14, plus a Linux end-to-end run with the system PostgreSQL 16. A first start takes about 0.7 s on this VM: initdb, migrations, server ready.
- **Not run here:**
  - `cargo test`, which cannot link on this host;
  - anything on Windows or macOS;
  - the NSIS hooks.
- **Follow-ups:**
  - **K-PLT-173**, new task (backend-builder, sonnet, apps/server-launcher/src-tauri):
    - the PostgreSQL superuser password on Windows comes from std's hasher, which is not a cryptographic random generator;
    - generate it instead with the bundled Node runtime (`node -e` with `crypto.randomBytes(24)`, read on stdout, never logged), keeping `/dev/urandom` on Unix;
    - add a test.
  - **K-PLT-162**:
    - apply `docs/plans/install-simple/smoke-launcher.diff` to `scripts/smoke-launcher.mjs`;
    - run `node scripts/fetch-postgres.mjs` before the smoke step in the ci.yml Windows job;
    - add `cargo test` for `apps/server-launcher/src-tauri` and `apps/desktop/src-tauri` on Windows;
    - keep `installer-hooks.nsh`: never delete app data, and stop PostgreSQL before install or uninstall;
    - ship the VC++ runtime.
  - **K-PLT-172**, added: the start-at-login toggle in the Kilo Serveur window (`set_start_at_login`, `launcher_settings().startAtLogin`).
- **Human check on a real Windows PC:**
  - tray;
  - start at login;
  - a user folder name with accents;
  - an administrator account;
  - upgrade while running;
  - uninstall keeps the data.

K-PLT-173 merged (b4357df). PARTIAL accepted: 15/15 module tests pass, the real Node call ran on Linux, and whole-app `cargo check` is ENV. The Windows path is covered by the K-PLT-162 `cargo test` job, which needs Node on PATH.

K-PLT-161 merged (8c2a5d4). Desktop 619 tests, e2e first-run and join-device 4/4. Also fixed: on the main till, the phone QR carried `http://127.0.0.1`. ENV: the real `discover_servers`, two machines and a phone camera were not tested. Decisions:
- A « Poste de gestion » device has the manager role and can also create join codes. This is intended.
- Tills get the 6-digit code only, because the QR payload takes 8-character pairing codes.

New tasks:

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-PLT-174 | platform (server) | backend-builder | sonnet | K-PLT-160 | `pnpm --filter @kilo/server test`. The join-codes and mobile-pairing-codes responses gain `lanUrls: string[]` (`http://<ip>:<port>`, store-LAN addresses by `isLanHost`, private ranges first, the same list as the launcher status). The till uses them instead of looking up its own address over mDNS |
| K-PLT-172 | platform (desktop and launcher UI) | frontend-builder | sonnet | K-PLT-174 contract, K-PLT-158, K-PLT-166 | `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/server-launcher test`. Desktop: (a) `backupLine` on the ready screen and in Réglages from `GET /v1/stores/:storeId/backup-status`, saying the first backup is coming when `lastSuccessAt` is null; (b) when `local_server()` returns a url but no secret on first boot, wait and check again (every 2 s, up to 60 s) before the usual screen; (c) resume an interrupted trial load on the next start while the store is still empty; (d) use `lanUrls` from the join-codes and mobile-pairing-codes responses first, with discovery as the fallback. Launcher UI: a « Démarrer avec l'ordinateur » switch (`launcher_settings().startAtLogin`, `set_start_at_login`, hidden when not supported) |

K-PLT-174 merged (69904f2). Core 845 and server 599 tests pass. The launcher status `lanUrls` is now sorted with private ranges first.

K-PLT-162 merged (c91c668). PARTIAL. What passed here:
- 62 script tests, actionlint;
- Wine runs of the outer installer with stub inner installers;
- the smoke test with embedded PostgreSQL.

The Windows jobs are written but not yet run. The VC++ runtime SHA-256 pin is empty, because `aka.ms` is blocked here, so `windows-install` and the release refuse to build.

Plan (orchestrator):
1. Dispatch ci.yml on `kilo/install-simple`. The failing step prints the observed hash and the Authenticode signature.
2. If the signature is valid and the signer is Microsoft Corporation, pin that hash with the versioned URL (build-agent).
3. Dispatch again.

Checklist I-9: the firewall rules cover private networks only, and Windows often marks a new network as public. The finish page tells the owner to set it to « Privé ».

K-PLT-172 merged (8be962b). Desktop 635 tests, launcher 25, e2e 5/5. Follow-ups:
- A « Continuer sans attendre » button on the 60 s first-boot wait, for tills next to a guided (non-embedded) server. Added to K-PLT-165.
- A trial load interrupted after its first chunk cannot be completed, because the loader needs an empty store and nothing is deleted. The manager sees a warning. Checklist I-10.
- The backup folder shown is the hidden app data path, with no way to open it (I-6, I-8).

K-PLT-163 and K-PLT-164 merged (cbc9d5a, 614ee81). Script tests pass 72/72, PowerShell 7 on Linux with stubs, and the `/install/` Playwright check 5/5. Windows PowerShell 5.1 and the real installer are untested (ENV). For the human packet:
- The AI path needs `install/` on `main` and a published release with the installer. The VC++ pin still blocks that release.
- `release.yml` gives the `ci` call `contents: write`, so the new job can see draft releases. Accept this, or test pre-releases only.
- The AI path shows no SmartScreen warning: a file fetched with `Invoke-WebRequest` carries no Internet mark. The only check is `SHA256SUMS` from the same release. It catches a damaged file, not a compromised release, while builds are unsigned (decisions 4 and 5).
- Follow-up: publish an extra unversioned asset `Kilo-Installer-windows.exe` for a stable direct link.

K-PLT-165 merged (fc40445). Desktop 660 tests. PARTIAL: the Rust command `install_update` does not exist yet. New task:

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-PLT-175 | platform (desktop src-tauri) | backend-builder | sonnet | K-PLT-165 | std-only modules tested with `rustc --test` and `scripts/rust-module-tests.mjs`. `install_update({ url, sha256 })` follows the contract in the K-PLT-165 report: strict URL check, download with `%SystemRoot%\System32\curl.exe` to a unique temp folder with timeouts, std-only SHA-256. The command also fetches the release's `SHA256SUMS` itself, because GitHub serves release files without CORS. The file hash must match both that line and the TS `sha256`. It then starts `/S` detached, with a helper that relaunches the till when the installer ends, and calls `app.exit(0)`. French errors. Registered in build.rs and the capability. No new crate |

Notes:
- The banner never shows on the sale screen. It shows in other sections and in Réglages, for managers only.
- Merge note: this branch's root package.json says 0.0.3 while main says 0.1.1. Reconcile it when merging to main, or the app would offer 0.1.1 as an update.

K-PLT-162 CONFIG fix merged (f86d5c3). The Windows job and `checks` now run `scripts/rust-module-tests.mjs` (37 tests in 5 std-only modules) instead of `cargo test`. `lib.rs` is compiled by `tauri build`. This replaces the `cargo test` mentioned in the K-PLT-170, K-PLT-171 and K-PLT-173 notes. A new std-only module must be added to `MODULES`.

K-PLT-175 merged (cfb8797). PARTIAL: 12/12 module tests (NIST SHA-256 vectors), relaunch quoting tested with PowerShell 7 on Linux. The real Windows update is untested. For the packet: a silent update still asks for administrator rights (UAC) at each update, because of the VC++ and firewall step. Downloaded installers stay in `%TEMP%\kilo-update-*`. `src/update.rs` must be added to `MODULES` in `scripts/rust-module-tests.mjs` (build-agent).

K-PLT-167 merged (364238f). PARTIAL: text only, with no illustrations; screenshots wait for a real Windows PC (human). A minimal root README.md was created because none existed; the human confirms it. `.prettierignore` ignores `docs/` and `*.md`, so format checks on docs are a no-op (backlog).

K-PLT-168 merged (869c1cf). The install journey, first-run and join-device e2e tests passed 3 times in a row (6/6). The offline sale on the second till took 10–24 ms to add a line and 235–296 ms to complete the ticket, within the 300 ms and 3 s budgets. A new till's first pull of the trial history took 20–24 s on this VM (to measure on real Wi-Fi). Checklist I-11 (FISCAL): ticket numbers count per till, so Retours can list two tickets with the same number without naming the till.

All tasks of the plan are built. Next: `/test`, then `/review`.

VC++ check merged (b018297). On Windows it requires an Authenticode status of Valid, `O=Microsoft Corporation` and a Microsoft root. A pin is enforced once set; without one, CI warns and prints the hash. Checklist I-12.

## Review round 1 fixes (CHANGES_REQUESTED, docs/reviews/install-simple-round-1.md)

- F1 BLOCKER, no installer built (`makensis` ENOENT): K-PLT-176 (build-agent, sonnet), already running. It resolves makensis from Tauri's NSIS cache, with no new tool, and pins the VC++ hash, which was checked on Windows: Microsoft signature valid, root « Microsoft Root Certificate Authority 2011 ». Acceptance: dispatch ci.yml until `windows-install` is green, with every check of `test-install.mjs` passing.
- F2 MAJOR (the « Jeu d'essai » trial creates fixture accounts with public PINs and fictitious sales, with no warning) and F4 (the lock-out text says one minute, the real wait is 15 min): K-PLT-177 (frontend-builder, sonnet). The trial cards say it is a demo store that cannot be emptied afterwards, with a confirmation dialog. The ready screen lists the trial accounts and their PINs and advises creating your own manager before real use. The lock-out text shows the real wait. The guide (docs/guide/installation.md) is updated by build-agent in the same wave.
- F3 MINOR, reusable local-pair secret: K-PLT-179 (backend-builder, sonnet). The server rotates the local-pair secret after each successful use. Checklist I-13.
- F5: checklist duplicates removed (orchestrator).
- F6: the K-PLT-162 build-agent edits to `apps/desktop/src-tauri/installer-hooks.nsh` and to the `bundle.windows.nsis` entry of `tauri.conf.json` are packaging config, recorded as part of K-PLT-162. The content was checked by the reviewer.
- F7, F8, F9: left as MINOR/NIT in the packet.
- Question for the human, from F2: should embedded mode get « Repartir de zéro », archiving the trial database (never deleting it)? This touches invariant 10 and the fiscal chain.

K-PLT-176 merged (eb20351). makensis is now resolved from `%LOCALAPPDATA%\tauri\NSIS-*`. The VC++ runtime is pinned to `cc0ff0eb…713b`. A new Microsoft runtime release will turn `windows-install` red until someone checks the printed signature and re-pins it (I-12).

K-PLT-179 merged (0aa2d74). Server 605 tests, e2e 6/6. Doc follow-up (backend-builder, with the next platform.md edit): update the local-pair secret sentences at lines 207 and 208 of platform.md (text in the K-PLT-179 report: the secret works once and is replaced after each successful pairing).

K-PLT-177 merged (ce4c825). Desktop 667 tests, e2e 6/6. Users cannot be disabled or renamed: the users model only supports create and change PIN. So the advice is to change each trial account's PIN in Réglages › Utilisateurs. Disabling users is backlog (new user event, human gate on the event model). Follow-ups in this round:
- K-PLT-180 (frontend-builder, sonnet): `TrialResumeGate` also shows the trial accounts and the public-PIN warning when an interrupted trial load finishes at the next start.
- K-PLT-181 (build-agent, haiku): `docs/guide/installation.md` gets the new trial wording, the PIN warning and the real lock-out wait, with the strings from the K-PLT-177 report.
- K-PLT-182 (backend-builder, haiku): the local-pair sentences in `docs/modules/platform.md` (K-PLT-179).

K-PLT-180 merged (5356854). Desktop 668 tests, e2e first-run 3/3. Open MINOR: the partial-load screen (`firstRun.resume.partial`) shows no PIN warning yet (packet).

Human decision 2026-12-30: R2-1 and R2-4 are not fixed before the human review; they go to the backlog.
