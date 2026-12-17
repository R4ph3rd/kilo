# Review: m6-release, round 4

- Reviewer: reviewer (opus)
- Branch: kilo/m6-release (origin) against the round 3 head (5c1d3a2)
- Commit reviewed: 64ec70b (diff `5c1d3a2..64ec70b`: K-PLT-083 7a812ef, K-PLT-084 72dbe05, K-PLT-085 3792482, K-PLT-086 a6a47e0, K-PLT-087 3c3eb0b, the briefs and merges)
- Date: 2026-12-17

## Verdict

CHANGES_REQUESTED

The human's path now works end to end. Under the real Tauri CSP, from origin `http://tauri.localhost`, against `http://10.154.229.27:3000` and a real PostgreSQL, the installer, « Associer cette caisse maintenant », the first sale and the sync all succeed (probe P1). All six round 3 findings are closed or, for F6, carried as a stated residual risk. One regression from this milestone remains (F1, MAJOR). The M6-6 rule (« public http stays refused ») covers pairing and sync, but not the installer. The installer sends the setup token, the PostgreSQL administrator password and the generated role passwords in clear to any `http://` host, public ones included, and shows no notice.

## Verification run by the reviewer

Worktree reset to origin/kilo/m6-release at 64ec70b. PostgreSQL was already up (`pg_isready` ok).

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | no lockfile change |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `node --test scripts/*.test.mjs` | pass | 13 tests |
| `node scripts/check-workflows.mjs` | pass | 3 files |
| `node scripts/version.mjs` | `0.0.1` | |
| `pnpm --filter @kilo/core test` | pass | 646 |
| `pnpm --filter @kilo/db test` | pass | 538, 1 skipped |
| `pnpm --filter @kilo/server test` (with PostgreSQL) | pass | 339 |
| `pnpm --filter @kilo/design-system test` | pass | 388 |
| `pnpm --filter @kilo/desktop test` | pass 14 out of 14 | 362 tests. 8 sequential runs, 3 of them overlapping the web build and probe P1, then 3 rounds of 2 concurrent runs. No failure, see F3 |
| `uv run pytest` (analytics) | pass | 166 |
| `pnpm exec playwright test --trace off` (`CI=1`, PW_CHROMIUM_PATH, both PostgreSQL URLs) | pass | 29 out of 29, including m5 C « guided install, trial dataset, one sale » |
| `pnpm --filter @kilo/server package` and `node scripts/smoke-server.mjs apps/server/release/kilo-server-0.0.1 0.0.1` | pass | « smoke ok: version 0.0.1 on linux ». Packaged `package.json` is 0.0.1 |
| `node scripts/release-notes.mjs 0.0.1` and `node scripts/release-notes.mjs 0.6.0` | exit 0 and exit 1 | 128 lines of notes |
| release.yml `meta` version check, run locally with `EVENT=push` | `v0.0.1` ok, `v0.6.0` refused | `release.yml:41-50` |
| GitHub Actions run 49931934856 (push, 64ec70b) | success | checks and e2e succeeded. The builds are skipped on a non-main push, as designed |

## Round 3 findings

| Round 3 | Status | Evidence |
| --- | --- | --- |
| F1 pairing refused for the banner's LAN address | closed (option A) | P1: pairing over `http://10.154.229.27:3000` succeeds, and the URL is stored and used by sync. `assertSecureServerUrl` now accepts LAN hosts (`transport.ts:85-97`). The installer shows the specific reason (`InstallerScreen.tsx:642-647`). M6-6 is updated in the checklist, runbook, CHANGELOG and install guide §11. New gap: F1 below |
| F2 iOS `NSAllowsLocalNetworking` cancelling `NSAllowsArbitraryLoads` | closed | `ci.yml:237-250` sets only `NSAllowsArbitraryLoads`. Mutations `ats-localnet` (key added back) fails test 3. Not runnable on Linux |
| F3 banner order and virtual adapters | closed | `setup-banner.ts`: localhost first, labelled « ce poste », then LAN addresses ranked (192.168, 10, 172.16/12, others, 169.254), then the hint. Seen live in P1. Mutations `banner-no-localhost`, `banner-no-sort` and `banner-no-hint` each fail `cli-config.test.ts`. Leftover: NIT F6 |
| F4 Windows firewall prompt | closed | `install.md:187-191` (« Réseaux privés », network profile) |
| F5 ATS guard is a word match with no runtime assertion | closed | `PlistBuddy Print` plus an `exit 1` when the key is not `true`. The test ignores comment lines. Mutations `ats-no-print`, `ats-no-exit` and `ats-commented-set` (the Set line commented out) each fail test 3 |
| F6 WebView2 / Android WebView Local Network Access | residual, not coverable here | P1 routes the LAN address through a forward proxy, so Chromium's address-space classification of `10.x` was not exercised. The human's retry on the Windows build remains the real test |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-083 | 1. `assertSecureServerUrl` and `isLanHost` ranges, tests, error names the rule | yes | `lan-host.test.ts` (20 accepted, 20 refused, URL-level variants). 14 mutations (table below): 12 fail the tests. The 2 survivors are equivalent for URL-parsed input. Probe P3 |
| K-PLT-083 | 2. Banner: localhost first, ranked LAN lines, store-network hint | yes | see round 3 F3 above |
| K-PLT-083 | 3. db and server tests, typecheck, lint, prettier | yes | table above |
| K-PLT-084 | 1. Pairing failure says why (installer and pairing screen) | yes | `installerPair.test.tsx` covers `insecure`, `unreachable`, `invalid`, `locked` and `badUrl`. Mutation `inst-generic-reason` fails 4 of them. `foreign` shares the `PairingForm` path and is not covered in the installer (acceptable) |
| K-PLT-084 | 2. Compact `ProvisionalNotice` « Décision provisoire (M6-6) » for plain http to a non-localhost LAN host | yes for LAN | `LanHttpNotice.tsx`, in the installer (`InstallerScreen.tsx:340`) and `PairingForm.tsx:44`. Mutations `inst-no-notice`, `pairform-no-notice`, `lan-notice-localhost` and `lan-notice-https` each fail a test. Seen in P1. For public http there is no notice and no refusal in the installer (F1) |
| K-PLT-084 | 3. i18n and design-system components only | yes | strings come from `fr.ts` (`lanHttp.*`, `settings.sync.pair.error.*`). `ProvisionalNotice` with `compact` is indexed (`INDEX.md:50`), and so is `Banner`. Grepping the added desktop lines finds no hex, rgb, px literal, `style=`, raw `button` or raw `input` |
| K-PLT-085 | 1. iOS ATS: single key, idempotent, Print and fail | yes | `ci.yml:237-250`, round 3 F2 and F5 above |
| K-PLT-085 | 2. Test checks PlistBuddy command lines, ignores comments, refuses `NSAllowsLocalNetworking` | yes | 4 mutations, each fails |
| K-PLT-085 | 3. Firewall, LAN address, M6-6 in install.md and runbook | mostly | §5 firewall paragraph, §11 and the runbook line and table are present. The §5 banner sample is stale (F4) |
| K-PLT-086 | 1. `lanHttp` uses the shared `isLanHost`, TODO removed, new cases | yes | `lanHttp.ts` imports `isLanHost` from `@kilo/db`. The test has 172.31 (shown) and 172.32 and 100.64 (hidden) |
| K-PLT-086 | 2. LabelsScreen flake: root cause found and fixed | no | the change is a no-op, see F3. No failure in my 14 runs |
| K-PLT-087 | 1. 0.0.1 in root and db `package.json`, `KILO_SOFTWARE_VERSION` and `tauri.conf.json` | yes | grep. Mutation `version-drift` (`KILO_SOFTWARE_VERSION` back to 0.6.0) fails 2 db tests |
| K-PLT-087 | 2. A single CHANGELOG section `## [0.0.1] - 2026-12-16`, grouped by area, earlier milestones folded in | yes | 9 `###` groups (8 areas plus « Décisions provisoires »). `release-notes.mjs` gives exit 0 for 0.0.1 and 1 for 0.6.0. `release-notes.test.mjs` 5 out of 5 |
| K-PLT-087 | 3. No 0.6.0 left in docs and assets | yes | the brief's `git grep` returns nothing. `install.md:38-44` asset names equal the release.yml renames (`release.yml:149-157`): `kilo-0.0.1-windows-setup.exe`, `-windows.msi`, `-android-debug.apk`, `-ios-simulator.zip`, `-web.zip`, `kilo-server-0.0.1.tar.gz` and `.zip`, `SHA256SUMS`. The `/setup/status` example shows 0.0.1 |
| K-PLT-087 | 4. Checks, packaged server 0.0.1 and smoke | yes | table above |
| Boundaries | Files inside the owners' paths | yes | K-PLT-083: `packages/db/src/sync/`, `apps/server/src/`, `docs/modules/platform.md`. K-PLT-084 and 086: `apps/desktop/src/`. K-PLT-085: `.github/`, `scripts/`, `docs/pilot/`. K-PLT-087: the granted exceptions only (`tauri.conf.json` line 4 `version`, `version.ts` value). Plans, checklist and STATUS were changed by the orchestrator |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | no event code changed. P1: all 15 326 events of the till reached the server in seq order with no `prevHash` break (checked on the first P1 run's 14 204 events by walking `prevHash` per device) |
| 2 | Sale never waits on the network | ok | only the URL policy changed. P1: the sale was validated locally, then pushed about 11 s later. The e2e m5 A network-cut test passes |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | no deletion path added. The version change does not touch storage keys or origins |

## Findings

### F1 [MAJOR] The installer sends its secrets in clear to any `http://` host, public ones included

- Where: `apps/desktop/src/features/installer/api.ts:63-76` (`createSetupApi` fetches whatever `baseUrl` it is given) and `InstallerScreen.tsx:141-156` (`checkServer` has no URL rule). It is opened up by `tauri.conf.json` `connect-src … http: https:` (K-PLT-082). `LanHttpNotice` stays silent for a public host (`lanHttp.ts:16`).
- Reproduction (probe P0, same rig as P1): in the installer, type `http://kilo.example:3000` (a proxy sends that host to the setup-mode server) and the setup token, then « Continuer ». Fill in the PostgreSQL administrator account and password, then « Continuer ». The proxy log shows `GET /setup/status` with `x-kilo-setup-token` present, then `POST /setup/precheck` with the token and a body containing the administrator credentials, both to `kilo.example:3000` from origin `http://tauri.localhost`. The UI shows « Connexion à PostgreSQL réussie ». The M6-6 notice was not visible at any point. The next steps would carry `/setup/plan` (the response holds the generated `ownerPassword` and `appPassword`) and `/setup/apply` (the response holds `adminToken`) over the same channel.
- Expected: the M6-6 decision as written in the brief, the checklist, the runbook (« HTTP public refusé ») and the CHANGELOG (« http vers une adresse publique reste refusé »). Plain `http://` to a public host is refused wherever secrets travel, as pairing and sync now do (`assertSecureServerUrl`). Before K-PLT-082 the Windows CSP blocked this, so this milestone introduced the regression. A store that puts its server on a VPS (the product has cloud sync) and types `http://<public IP>:3000` is a realistic case.
- Actual: the installer proceeds, and sends the PostgreSQL superuser password, the setup token, the generated role passwords and the admin token unencrypted over the internet, with no warning.
- Fix: on « Continuer » of the welcome step, run the URL through `assertSecureServerUrl` (already exported by `@kilo/db`) and show a `Banner` with the same `insecure` wording. Add a test with `http://kilo.example` (refused, no fetch made) and `http://10.154.229.27:3000` (accepted). Optionally extend `isPlainHttpLan`'s neighbour to say « public http refused » next to the field.

### F2 [MINOR] The M6-6 wording leaves out dotless host names (and IPv6), which the code accepts

- Where: code `transport.ts:74` (`!h.includes('.')`), documented only in `docs/modules/platform.md:105`. The user-facing texts list private, link-local and `.local` only: `docs/plans/post-mvp-checklist.md:60`, `docs/pilot/runbook.md:395`, `docs/pilot/install.md:289-291`, `CHANGELOG.md:121-122` (« adresses privées, locales ou `.local` », where « locales » is ambiguous), and `fr.ts:729-730` (`settings.sync.pair.error.insecure`).
- Detail: `http://kilo-server:3000` is accepted. A dotless name is resolved with the machine's DNS search suffix (or LLMNR or NetBIOS on Windows), so it can land on a non-LAN address. That is a reasonable choice for a store, but the risk acceptance has to say it. Name dotless names, and IPv6 ULA and link-local, in the checklist M6-6 row, the runbook table, install guide §11 and the CHANGELOG line, or drop dotless names from `isLanHost`.

### F3 [MINOR] K-PLT-086's LabelsScreen "fix" changes nothing; the root cause was not found

- Where: `apps/desktop/src/features/labels/LabelsScreen.test.tsx:19-20,158,180-189`. The global configuration is at `apps/desktop/src/test/helpers.tsx:14`.
- Detail: the commit adds `{ timeout: 8000 }` to two `findBy` calls, and its comment says findBy's default is 1 s. `LabelsScreen.test.tsx` imports `../../test/helpers`, which runs `configure({ asyncUtilTimeout: 8000 })` (K-PLT-071). I checked the effective value in a scratch copy: a probe test in that file threw `TIMEOUT=8000`. The explicit timeout equals the existing default, so the change is a no-op. Brief criterion 2 (« find the root cause … fix it ») is not met, and the orchestrator's 1 failure in 14 runs on 64ec70b fits a flake that is still there. In my 14 runs (8 sequential, 6 as concurrent pairs) nothing failed, so I cannot name the failing test. Candidates in this test: the `ready` count read before `findByRole(printAll { count: ready })`, while the queue may still refresh; and the total of the rig build, two 8 s ceilings and user events against the 15 s `testTimeout`.
- Fix: have the orchestrator keep the failing output (`pnpm --filter @kilo/desktop test -- --reporter=default --reporter=junit --outputFile=…`, or keep the log per run). Then root-cause from the actual message. Revert the misleading comment, or reword it.

### F4 [MINOR] Install guide §5 still shows the old banner

- Where: `docs/pilot/install.md:161-168` (« La console affiche quatre lignes », `Server address to enter: http://<adresse de la machine>:3000`) and `:175` (« celle de la ligne « Server address to enter » »).
- Detail: the banner now prints `Server address to enter on this computer (ce poste): http://localhost:<port>`, then « Addresses on the network, for the other tills: », one address per line, and the store-network hint (P1 console). A pilot user who compares the guide with the console sees a different text. Update the sample and the sentence: on the server's own machine use the localhost line, on other tills use the store-network line.

### F5 [NIT] The banner offers non-private addresses « for the other tills » although pairing to them over http is refused

- Where: `apps/server/src/setup-banner.ts:2-8,24-27`.
- Detail: in this sandbox the banner lists `http://192.0.2.2:3999`. A Tailscale or CGNAT `100.64/10` address is listed too, ranked last but presented as usable. `isLanHost` refuses both, so a till that copies it will install and then get « Adresse non sécurisée » at pairing. Either list only `isLanHost` addresses under « for the other tills », or tag the others « (https requis) ».

### F6 [NIT] Small `isLanHost` and `isPlainHttpLan` edges

- `isPlainHttpLan('http://localhost.:3000')` shows the M6-6 notice: the trailing dot is not stripped before the localhost exclusion at `lanHttp.ts:15`.
- Two mutations survive and are equivalent for URL-parsed input: removing the octet `<= 255` check, and removing the malformed-numeric guard. WHATWG URL already normalises or rejects such hosts. No action needed.
- IPv4-mapped IPv6 (`[::ffff:a00:1]`, that is 10.0.0.1) is refused. That is conservative and fine.

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-088 | frontend-builder | sonnet | F1, F6 (first bullet) | `pnpm --filter @kilo/desktop test`: an installer test where `http://kilo.example:3000` is refused at the welcome step with the `insecure` message and no fetch is made, and `http://10.154.229.27:3000` and `https://kilo.example` proceed. `lanHttp.test.ts` gets `http://localhost.:3000` hidden. e2e `installer.spec.ts` and m5 C stay green |
| K-PLT-089 | build-agent | haiku | F2 (docs part), F4 | `pnpm exec prettier --check docs CHANGELOG.md`, `node scripts/release-notes.mjs 0.0.1`. The install.md §5 banner sample and sentence match `setup-banner.ts`. M6-6 lists dotless names and IPv6 ULA and link-local in install.md §11, the runbook and the CHANGELOG |
| K-PLT-084b | frontend-builder | haiku | F2 (UI string) | `pnpm --filter @kilo/desktop test`: the `settings.sync.pair.error.insecure` text names the accepted LAN forms (or the rule is narrowed, see the orchestrator decision) |
| orchestrator | orchestrator | opus | F2 | the `post-mvp-checklist.md` M6-6 row names dotless names, or K-PLT-083's rule drops them (backend-builder, `pnpm --filter @kilo/db test`) |
| K-PLT-090 | frontend-builder | sonnet | F3 | capture a failing run's output first, then root-cause it. Remove the no-op `SCREEN_LOAD` or reword its comment. 10 green runs of `pnpm --filter @kilo/desktop test` with logs kept |
| (optional) K-PLT-091 | backend-builder | haiku | F5 | `pnpm --filter @kilo/server test`: a banner test with `100.64.0.5` shows it outside the « for the other tills » list or tagged https |

## Probes run

All probe files are in `/tmp/claude-0/s/018977975287/scratchpad/r4/`, outside the repo.

- P1, the full human path as in the simulated Windows app. Web build `VITE_KILO_SIM=1 pnpm build:web`: the simulator is needed for the scale in the sale. Network and CSP code is the same as the release build. Served by `static.mjs` with `Content-Security-Policy` equal to `tauri.conf.json` (`connect-src 'self' ipc: http://ipc.localhost http: https:`). Chromium `/opt/pw-browsers/chromium` ran with `--host-resolver-rules=MAP tauri.localhost 127.0.0.1:8130` and `--proxy-server` to `proxy.mjs`, which sends `10.154.229.27:3000` to the real server (`apps/server/dist/main.js`, setup mode, `PORT=3999`, scratch `KILO_CONFIG`, no database). The server listens on `0.0.0.0`. Banner: localhost line first, `http://192.0.2.2:3999` under « Addresses on the network », hint, token. Steps, each passed:
  1. Origin `http://tauri.localhost`, `isSecureContext` true, `crypto.subtle` present.
  2. « Installer le serveur du magasin », address `http://10.154.229.27:3000`: « Décision provisoire (M6-6) » shown. Token, then « Continuer ».
  3. Database step with `kilo_setup_admin` on localhost:5432: « Connexion à PostgreSQL réussie ».
  4. Accounts, then « Lancer l'installation »: the `kilo` database and the `kilo_owner` and `kilo_app` roles were created, and the server switched to PostgreSQL with no restart. Admin token (32 characters) and pairing code shown.
  5. « Associer cette caisse maintenant »: `POST /pair` to `10.154.229.27:3000` succeeded. `kilo.sync.url` = `http://10.154.229.27:3000`.
  6. Manager created, signed in, store named.
  7. Primeur trial dataset loaded.
  8. One sale (weighed tile, 500 g, card): « Ticket n° … validé ».
  9. Sync: the probe sale (`sale.completed`, seq 15325 of device `d12edf42…`) was on the server after 11 s. The server held all 15 326 events of the till, equal to the local count. Proxy log: 75 `POST` and 34 `GET` `/v1/stores/store-1/events` to the LAN address, all with origin `http://tauri.localhost`. Console: no CSP or CORS errors.
  A first P1 run passed too, but its server check matched trial-dataset sales rather than the probe sale. I tightened the check and reran on a fresh database. The P1 numbers above are from the second run.
- P0, public http host: see F1.
- P2, `isLanHost` and `assertSecureServerUrl` mutations in a scratch clone (`r4/mut`, `mut.sh`). Each of these fails `lan-host.test.ts` or `pairing.test.ts`: 172.16/12 widened to 172.32; 169.254 removed; ULA removed; fe80 removed; bracket strip removed; trailing-dot strip removed; dotless removed; `.local` removed; `.local` as a substring; 100.64/10 added; all http allowed; the old localhost-only rule. Survivors (equivalent): octet bound, numeric guard.
- P3, LAN-host reasoning on URL-parsed hosts. `http://[fd00::1]` gives hostname `[fd00::1]`, brackets stripped, accepted. `fd::1` is `00fd::` and refused (correct). `http://10.0.0.1./` normalises to `10.0.0.1`. `http://167772161/` normalises to `10.0.0.1` (accepted, which is correct since it is 10/8). `http://134744072/` is `8.8.8.8` and refused. `0.0.0.0` is refused. `evil.local.example.com` and `serveur.magasin.lan` are refused. `caisse.local.` is accepted. Token senders in the app: sync and pairing (`HttpTransport` and `pairDevice`, both through `assertSecureServerUrl`), archives (`services.tsx:636-643`, gated by `usableUrl`), and the installer (not gated, F1).
- P4, desktop flake: 14 green runs. Effective `asyncUtilTimeout` in `LabelsScreen.test.tsx` measured as 8000 (F3).
- P5, 0.0.1: version grep, release-notes exit codes, the release.yml meta block run locally for `v0.0.1` and `v0.6.0`, asset names compared, the packaged server smoke test (`/setup/status` reports 0.0.1).
- Cleanup: I stopped my server, static and proxy processes (by PID, after checking the server's `KILO_CONFIG` was my scratch path). I dropped the `kilo` database and the `kilo_app` and `kilo_owner` roles after each P1 run. The e2e run cleaned up its own. Final state: databases `postgres`, `kilo_test`, `template0`, `template1`; roles `kilo_test`, `kilo_setup_admin`. Only this review file changed in the worktree.

## Open questions for the human

- None blocking. F2 is a wording choice the orchestrator can settle under the deferred-security rule: keep dotless names as LAN hosts and say so in M6-6, or drop them.
