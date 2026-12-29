# Review: install-simple, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/install-simple against kilo/storefront-ai (4575100)
- Commit reviewed: fccd33d. The brief named 7e96060. While the review ran, the orchestrator merged b018297 and fccd33d (VC++ Authenticode check, scripts and docs only), so those commits are reviewed too.
- Date: 2026-12-29

## Verdict

CHANGES_REQUESTED

Every check I could run on Linux passes. The security surfaces I probed hold: loopback-only setup routes, join-code limits, mDNS, the PostgreSQL superuser password, the `install_update` URL and hash checks, the NSIS hooks and the AI script. One BLOCKER and one MAJOR finding remain:
- BLOCKER: the Windows CI job that builds and really installs `Kilo-Installer.exe` fails on the branch head, because `makensis` is not found (F1). No installer can be built, so no release, and the K-PLT-162 acceptance (DoD item 1) is not met.
- MAJOR: the wizard's « Jeu d'essai » option quietly creates three accounts whose PINs are published in the repository, including a manager. It gives no warning that this cannot be undone (F2).

## Verification run by the reviewer

Logs are in `/tmp/claude-0/s/073107486196/scratchpad/review-install-1/`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | run on 7e96060, rerun on fccd33d |
| `pnpm typecheck` | pass | 7e96060. Later commits touch only `scripts/`, `docs/` and `ci.yml` |
| `pnpm test` (both PostgreSQL URLs) | pass | core 845, design-system 739, db 531 + 1 skip, server 599, server-launcher 25, store 90, desktop 660 |
| `node --test scripts/*.test.mjs` | pass | 85 tests: 79 pass, 6 skip (no `pwsh` here). Rerun on fccd33d |
| `node scripts/rust-module-tests.mjs` | pass | 6 modules. `update.rs` 12/12 |
| `uv run pytest` (analytics) | pass | 246 passed |
| `pnpm build` | pass | |
| `node scripts/check-workflows.mjs` | pass | fccd33d |
| Playwright: `first-run`, `join-device`, `install-journey`, `installer` specs (`VITE_KILO_SIM=1`) | pass 7/7 | install journey: first pull 21.0 s; offline sale on the second till: add line 10 ms, ticket 353 ms |
| `cargo check` / `cargo test` / Tauri build | ENV | GTK and WebKit are missing here |
| GitHub CI `windows-install` | **fail** | Dispatch run 52545230858 on fccd33d, job 162579857577: every step through both Tauri builds and `fetch-vcredist.mjs` passes (VC++ signature Valid, Microsoft root; observed SHA-256 `cc0ff0eb1dc3f5188ae6300faef32bf5beeba4bdd6e8e445a9184072096b713b`), then `node scripts/build-installer.mjs` fails: `makensis: spawnSync makensis ENOENT`. Every other job of the run passes. The earlier run 52539019122 failed on a runner disk error |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-156 | Embedded mode applies the two-role plan with the same checks, writes an owner-only config, is idempotent and never drops anything | yes | `embedded.integration.test.ts`: mode 0600, superuser absent from the file, `verifyAppendOnly` refuses UPDATE, restart unchanged, port follows. Code read of `embedded.ts` |
| K-PLT-156 | Local setup secret, loopback only, 403 off the machine | yes | `local-setup.test.ts`. Probe: LAN peer gives 403, `Forwarded` header gives 403, `::ffff:127.0.0.1` with a wrong secret gives 401 |
| K-PLT-156 | « one-time secret » for local pairing | partly | The setup secret is single use. The local-pair secret can be reused for as long as the server runs (F3) |
| K-PLT-157 | Pinned PostgreSQL 16 binaries with a SHA-256 check | yes | `fetch-postgres.test.mjs`. The pin is in `scripts/postgres-binaries.json`. The archive is extracted only after its hash is checked |
| K-PLT-158 | initdb with the password in an owner-only file, loopback PG on a free port, stop in order, start at login, data folder never deleted | yes on Linux, ENV on Windows | `embedded.rs` module tests (ran here); code read: `--pwfile`, `listen_addresses=127.0.0.1`, an unfinished initdb folder is renamed aside rather than deleted, `kill()` stops the server before the database |
| K-DSY-044 | Choice cards, join code, ready state; INDEX and RULES updated | yes | DS tests; INDEX rows for `ChoiceCardGroup`, `JoinCode`, `ReadyState` and Numpad `codeLength`; RULES R-F8 |
| K-PLT-159 | Three-step wizard, then « Tout est prêt »; no URL, token or password shown; works without the network | yes | `firstRun.test.tsx`, e2e `first-run.spec.ts` 3/3. Offline is true by construction: loopback only, and the fixtures are bundled. There is no explicit test with the network cut |
| K-PLT-160 | `_kilo._tcp` over dgram; 6-digit codes valid 10 min, single use, 5 tries, LAN only, audited | yes, except audit (I-5, human) | `join.test.ts`, `mdns.test.ts`. A probe fuzzed the decoder with 200,000 mutated packets: only `DnsFormatError`, and a pointer loop is refused |
| K-PLT-161 | Add a device (QR and code), join from first run, typed address as fallback | yes | `join.test.tsx`, e2e `join-device.spec.ts` 2/2 |
| K-PLT-162 | Windows CI job: silent install, `/health`, setup, uninstall keeps data | **no** | F1: the job fails before the installer exists |
| K-PLT-163 | Script downloads only from this repo's release and checks the hash; the prompt shows the script first | yes | Code read of `install/windows.ps1` and `install/PROMPT.md`; `install-windows.test.mjs` (skipped here: no pwsh); CI job only reached its skip path |
| K-PLT-164 | Download page with OS detection, button, prompt and copy, 4 steps, SmartScreen help | yes | `build-pages.test.mjs`; page source read |
| K-PLT-165 / 175 | Daily check, never during an open ticket, SHA256SUMS check, no updater plugin | yes, ENV for the real run | `update.test.tsx`; `update.rs` tests. Mutations caught: dropping the file-name check fails `refuses_any_other_url`, and doubling only `'` fails `relaunch_doubles_typographic_quotes` |
| K-PLT-166 | Daily backup, keep 30, newest 7 protected, never deleted | yes, but plain text and in app data (I-6, I-7, human) | `auto-backup.test.ts`, integration backup then restore |
| K-PLT-167 | Guide and README link | yes, no illustrations (accepted PARTIAL) | |
| K-PLT-168 | Wizard, trial data, sale, second till joins, offline sale with the main computer off | yes | e2e `install-journey.spec.ts`, my run: pass |
| K-PLT-170 / 171 / 173 / 174 | `local_server()`, `discover_servers()`, CSPRNG password, `lanUrls` | yes (module level), ENV for the whole app | module tests, `lan-urls.test.ts` |
| K-PLT-172 | Backup line, first-boot wait, trial resume, `lanUrls` first, start-at-login switch | yes | firstRun and join tests, launcher `App.test.tsx` |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Setup writes its settings and the first manager in one `appendLocked` call on the `kilo-server` chain, all or nothing (`ai/server-events.ts`). The embedded plan keeps the two roles; the integration test confirms the app role cannot UPDATE `events`. No UPDATE or DELETE was added. The server-chain events are unsigned (I-2, human) |
| 2 | Sale never waits on the network | ok | e2e: the second till sells with the main computer off (10 ms per line, 353 ms per ticket). The 60 s first-boot wait applies only to a device with no identity. See F7 for one rare 20 s wait at start-up |
| 3 | Frozen price snapshots | not applicable | No price or label code changed |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | Pricing is untouched; core tests and pytest pass |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during an open ticket | ok | The only `SaleScreen` change adds `holdTicket()` while selling, so the update banner and installer cannot interrupt |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok by code reading; the Windows run is still missing (F1) | I grepped every deletion call added in the diff. Each one removes a credential (the used `setup-secret`), an empty folder, a temporary or build file, a shortcut, a registry value, a firewall rule or a localStorage flag. Neither app's NSIS hook ever deletes app data: each forces `$DeleteAppDataCheckboxState` to 0. I checked this against the Tauri template the agent captured (`scratchpad/K-PLT-162/tauri.nsi`): `NSIS_HOOK_PREUNINSTALL` runs at the start of `Section Uninstall` (line 581), before `RmDir /r "$APPDATA\${BUNDLEID}"` (lines 672–685). Old backups are moved aside, never deleted. No customer data is collected |

## Findings

### F1 [BLOCKER] The Windows installer is not built in CI: `makensis` is not found

- Where:
  - `scripts/build-installer.mjs:44-50`: candidates `$MAKENSIS`, `%LOCALAPPDATA%\tauri\NSIS\makensis.exe`, `%ProgramFiles(x86)%\NSIS\makensis.exe` and `%ProgramFiles%\NSIS\makensis.exe`, then `makensis` from PATH;
  - `.github/workflows/ci.yml` job `windows-install`, step `node scripts/build-installer.mjs`.
- Reproduction: `gh run view 52545230858 --job 162579857577 --log-failed`. The log ends with `makensis: spawnSync makensis ENOENT` and exit code 1. None of the candidate paths exists on `windows-latest` after the two `tauri build --bundles nsis` steps, and `makensis` is not on PATH.
- Expected: `dist/installer/Kilo-Installer-<v>-windows.exe` is built, then `test-install.mjs` passes. That run checks a silent install as main till, `/health`, `/setup/auto`, a second setup refused, a reinstall while running with the store intact, and an uninstall that leaves `pgdata/PG_VERSION` and `kilo-server.json`.
- Actual:
  - The job stops before any installer exists.
  - `release.yml` takes `Kilo-Installer-<v>-windows.exe` from this job's artifact, so a release fails too, and with it the AI path and the download page, which need that asset.
  - The test of invariant 10 on uninstall and upgrade has still never run. The same goes for the UAC admin step and the firewall rules.
  - The local Wine and makensis tests did not catch this, because `makensis` is on PATH here (`/usr/bin/makensis`).

### F2 [MAJOR] « Jeu d'essai » in the wizard silently creates accounts with public PINs, with no warning that it cannot be undone

- Where:
  - `apps/desktop/src/features/firstRun/SetupWizard.tsx:359-375` (dataset step) and `:233-245` (ready screen);
  - `apps/desktop/src/i18n/fr.ts:1929-1934`;
  - `packages/db/src/kilo/pilot-seed.ts:540-556`;
  - `analytics/fixtures/pilot_bulk.json` `users`.
- Reproduction: e2e `first-run.spec.ts` « trial store », or by reading the code. `loadTrial` calls `loadPilotDataset`, which runs `createUser` for every fixture user: « Alex Gérant » (manager, PIN 482913), « Sam Caisse » (275846) and « Lou Caisse » (630519). It also writes 28 days of fictitious sales and signed closures.
- Expected: the same disclosure as the Réglages path (`trial.explain` and `trial.confirm.body`: « Cette opération ne peut pas être annulée », a confirmation dialog, and the « Comptes d'essai créés » table with the PINs). The owner should know that:
  - the store stays a « magasin d'essai » for good;
  - in embedded mode there is no way back to an empty store (no « Repartir de zéro » as in K-PLT-123);
  - a manager account exists whose PIN anyone can read on GitHub.
- Actual:
  - The card says only « pour essayer ».
  - The guide says « si vous voulez d'abord essayer », which suggests a switch to a real store that does not exist.
  - The ready screen does not list the trial accounts.
  - The three accounts sync to every till that joins.
- Why it matters: picking the trial on the real main till is the realistic first step for a pilot owner. Anyone at the counter can then sign in as a manager with a PIN that is published in the repository.

### F3 [MINOR] The local-pair secret can be reused and mints a new manager device on every call

- Where: `apps/server/src/local-setup.ts:66` (`localPairSecret`, generated once per process), `:226-234`.
- Reproduction (probe `probes/local.mjs`): after setup, three `POST /setup/local-pair` calls with the same secret return 200 with three different `deviceId` values, each with an active manager token.
- Expected (plan row K-PLT-156): « a one-time secret file ».
- Actual: the secret is valid for the server's whole life. Each call adds a manager token that stays active, with no journal event (I-5). Any process of the same Windows user can mint manager devices. The plan accepts the same-user risk (decision 7, I-1), so this is MINOR. Add it to the I-1 decision, and consider revoking (not deleting) the previous local-pair token when a new one is issued.

### F4 [MINOR] The lock-out message says « une minute »; the lock-out lasts 15 minutes

- Where: `apps/desktop/src/i18n/fr.ts:1961` (`firstRun.error.locked`), `docs/guide/installation.md:147`. The server uses `PAIR_LOCKOUT_MS = 15 * 60_000` (`apps/server/src/pairing.ts:10`) through `FailureLimiter`.
- Expected: the real wait (as `join.error.locked` does with `{minutes}`), or « une quinzaine de minutes ».

### F5 [MINOR] I-6, I-7 and I-8 appear twice in the checklist

- Where: `docs/plans/post-mvp-checklist.md:110-115`. Lines 113–115 repeat 110–112 word for word.

### F6 [MINOR] Boundary: build-agent edited backend-builder's path

- Where: commit c91c668 (K-PLT-162, build-agent) created `apps/desktop/src-tauri/installer-hooks.nsh` and changed `apps/desktop/src-tauri/tauri.conf.json` (`bundle.windows.nsis.installerHooks`).
- Expected: an escalation, or an ownership note in the plan. Neither is recorded.
- Actual: the content is correct (see invariant 10) and it is packaging configuration. The orchestrator should ratify it in the plan.

### F7 [MINOR] A start with a pending trial note can hold the till about 20 s when the server is unreachable

- Where: `apps/desktop/src/features/firstRun/TrialResumeGate.tsx:36-41,64-75`, with `pullUsers` in `finish.ts:8-9,20-35` (80 × 250 ms).
- Reproduction: a wizard cut short after pairing leaves `kilo.trialPending`. On the next start, with Kilo Serveur down, the gate shows « Nous terminons le chargement… » until `pullUsers` gives up, then opens the app.
- Expected: no start-up wait on the network (invariant 2 in spirit). For example, skip the resume when the first sync fails fast, or offer « Continuer » as FirstRunGate does.
- Actual: about 20 s wait. It is rare (only after an interrupted wizard) and nothing is lost.

### F8 [NIT] The two update checks disagree on `+build` tags

- Where: `apps/desktop/src/features/update/release.ts:20` accepts `v1.2.3+meta`. `apps/desktop/src-tauri/src/update.rs:41-46` refuses it.
- Effect: the banner offers an update that fails with « Fichier de mise à jour non reconnu » after the click. Align `parseVersion` with `parse_request`.

### F9 [NIT] Log rotation overwrites the previous `postgres.log.1`

- Where: `apps/server-launcher/src-tauri/src/embedded.rs` `open_log`. On Windows `fs::rename` replaces the existing file. These are diagnostic logs, not business data, but a numbered or timestamped name would keep with the « nothing is deleted » rule of the module header.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-176 | build-agent | sonnet | F1 | Find `makensis` on `windows-latest`, either at the place where Tauri really puts its NSIS copy (to check in the job log), or by installing NSIS in the job with a pinned version and hash, which counts as a new tool (human gate). Add a unit test for the path that is actually used. Then a `ci.yml` dispatch on the branch: `gh run view <run> --json jobs --jq '.jobs[] \| select(.name=="windows-install") \| .conclusion'` prints `success`, and the log shows every `ok …` line of `test-install.mjs`, including « the database folder is still there » and « the server configuration is still there » |
| K-PLT-177 | frontend-builder | sonnet | F2, F4 | `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/desktop e2e -- first-run.spec.ts`. New tests: (a) choosing a trial card shows that it cannot be undone (as `trial.explain`) and asks for confirmation before setup; (b) after a trial load, the ready screen lists the trial accounts with their roles and PINs (as `TrialDatasetPanel`); (c) `firstRun.error.locked` states the real wait. The guide (`docs/guide/installation.md`, build-agent) is updated in the same round |
| K-PLT-178 | orchestrator | haiku | F5, F6 | Duplicate lines removed from `post-mvp-checklist.md`. The plan records that K-PLT-162 owned `apps/desktop/src-tauri/installer-hooks.nsh` and the `nsis` entry of `tauri.conf.json` |

F3, F7, F8 and F9 can go to the backlog or into the same rounds at the owners' choice. They do not block.

## Probes run

- `/setup/auto` and `/setup/local-pair` through `buildApp` with `LocalSetup` (`probes/local.mjs`):
  - LAN peer: 403;
  - `Forwarded` header: 403;
  - IPv4-mapped loopback with a wrong secret: 401;
  - local-pair before setup: 409;
  - PIN `0000` and a 10,000-character store name: 400;
  - setup: 200;
  - local-pair reused three times: three manager devices (F3).
- `/join`: from 8.8.8.8 and from 100.64.1.1 (CGNAT): 403. From loopback with a wrong code: 400.
- DNS decoder (`probes/fuzz.mjs`): 200,000 mutated or truncated packets in 1.1 s, no exception other than `DnsFormatError`, a self-pointing compression pointer refused. Announcements with empty, dot-only, 300-character and control-character store names all encode (the empty name falls back to « Kilo (abcd) »).
- Mutations in scratch copies of `update.rs`:
  - dropping the file-name check made `refuses_any_other_url` fail;
  - doubling only `'` in the PowerShell literal made `relaunch_doubles_typographic_quotes` fail.
- The Tauri NSIS template (captured by K-PLT-162): the hook order guarantees that `$DeleteAppDataCheckboxState = 0` is set before the data-deletion branch, also with `/DELETEAPPDATA` on the command line.
- Not probed (ENV): a real Windows install, UAC, the PowerShell 5.1 script, the relaunch helper on Windows, multicast between two machines, PostgreSQL as a non-root user here (the scratch folder cannot be reached by the `postgres` user).

## Security notes (no finding)

- `/setup/auto` and `/setup/local-pair`:
  - they check the socket peer, not `req.ip`, and refuse `x-forwarded-for`, `forwarded` and `x-real-ip`;
  - the secrets go to `0600` files written to a temporary name and then renamed, are compared with `safeEqual`, and are renewed at each start;
  - `/setup/auto` is refused once the store is set up;
  - the till reads the secrets at call time and only sends them to `http://127.0.0.1:<port>`, built from `launcher.json` (`local_server.rs`).
- Join codes:
  - the server keeps only an HMAC of each code, generated with `randomInt`, at most 3 live;
  - each peer is locked for 15 min after 5 failures;
  - a code is retired after 20 wrong tries from all peers together, so the chance of guessing a code in its lifetime is at most about 6e-5;
  - a malformed body costs no try.
- mDNS: the advertiser drops any packet whose source is not a LAN address and answers one-shot queriers only by unicast. The browser on the till keeps only LAN addresses (`mdns.rs` `is_lan`).
- PostgreSQL superuser:
  - the password comes from `/dev/urandom` (128 bits) on Unix and from `crypto.randomBytes(24)` via the bundled Node (with `NODE_OPTIONS` removed and stderr discarded) on Windows;
  - initdb receives it through `--pwfile`, and the server through an environment variable only;
  - it is never logged, and PG runs with `log_min_error_statement=panic`;
  - PG listens on `127.0.0.1` only;
  - the server refuses a superuser URL that is not on loopback or that has a query string.
- `install_update`:
  - the URL must match the exact prefix and file name (version digits only);
  - the hash must match both the caller's value and the release's own `SHA256SUMS`;
  - downloads use `%SystemRoot%\System32\curl.exe` with `--proto =https --proto-redir =https` and timeouts, into a new folder;
  - a mismatching file is renamed `.refuse`;
  - in the relaunch script the path is a PowerShell single-quoted literal, with typographic quotes doubled.
  - A compromised release is not detected while builds are unsigned (decisions 4 and 5, already in the packet).
- `install/windows.ps1`:
  - it downloads only the asset list and two files whose `browser_download_url` starts with `https://github.com/R4ph3rd/kilo/releases/download/`;
  - it requires exactly one hash in `SHA256SUMS`, refuses duplicates or conflicts, and stops on a mismatch;
  - it needs no admin rights itself.
  - `PROMPT.md` makes the assistant show the script and wait for « oui », and forbids disabling protections.
- The outer NSIS installer adds rules for the private profile and `remoteip=localsubnet` only, limited to the program: `node.exe` on the server port and UDP 5353 on the main till, and `kilo.exe` UDP on every till (I-9). The rules are deleted and re-added on each run, and removed on uninstall.
- The VC++ runtime is accepted on a valid Authenticode signature by `O=Microsoft Corporation` with a Microsoft root, and a pin is enforced once set (I-12). Revocation is not checked, and expired certificates are tolerated (`IgnoreNotTimeValid`). Acceptable for a Microsoft-hosted file, and already a human item.
- `release.yml` gives `contents: write` to the `ci` call. The jobs of `ci.yml` stay at `contents: read` except `windows-install-script`, which uses `persist-credentials: false` and removes `GH_TOKEN` before running the script.

## Open questions for the human

- F2: should embedded mode get a « Repartir de zéro » (archive the trial cluster, never delete it, as K-PLT-123 does for the guided installer), or should the trial stay a « magasin d'essai » for good? This touches invariant 10 and the fiscal chain.
- I-1 with F3: accept a reusable local-pair secret that mints manager devices, or limit it to one use per start?
- Existing items still open: I-2, I-3, I-4, I-5, I-6 (backups are plain text and hold the signing key), I-7, I-8, I-9, I-10, I-11, I-12, and decisions 4 and 5 (unsigned builds; the AI path relies on `SHA256SUMS` from the same release).
- Merge note from the plan: the root `package.json` and `tauri.conf.json` say 0.0.3 while `main` says 0.1.1. Reconcile them before merging, or the app will offer 0.1.1 as an update.
