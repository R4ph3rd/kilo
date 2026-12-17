# Review: m6-release, round 6

- Reviewer: reviewer (opus)
- Branch: kilo/m6-release (origin) against the round 5 head (2dc21b3, fix briefs at 28d6d81)
- Commit reviewed: b6f8399 (diff `28d6d81..b6f8399`: K-PLT-092 ead7006, K-PLT-093 ec8f97b, and their merges)
- Date: 2026-12-17

## Verdict

APPROVE

Round 5 F1 (MAJOR) is closed. `//kilo.example:3000`, `\\kilo.example:3000`, `kilo.example:3000` and `http://kilo.example:3000` are refused under the simulated Windows origin, and no request leaves the app. The LAN happy path still works end to end. F2 to F5 are closed. One new MINOR remains (`http:host` without slashes resolves against the page origin), plus three NITs. All four are post-release follow-ups.

## Verification run by the reviewer

Worktree reset to origin/kilo/m6-release at b6f8399. PostgreSQL was already up. Logs are in `/tmp/claude-0/s/018977975287/scratchpad/r4/r6/`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `node --test scripts/*.test.mjs` | pass | |
| `node scripts/check-workflows.mjs` | pass | |
| `node scripts/version.mjs` | `0.0.1` | |
| `node scripts/release-notes.mjs 0.0.1` | exit 0 | |
| `pnpm --filter @kilo/core test` | pass | 686 |
| `pnpm --filter @kilo/db test` | pass | 473, 1 skipped |
| `pnpm --filter @kilo/server test` (PostgreSQL) | pass | 341 |
| `pnpm --filter @kilo/design-system test` | pass | 388 |
| `pnpm --filter @kilo/desktop test`, 3 sequential runs | pass 3 out of 3 | 382 each: 371 + 11 (`installerSecure.test.tsx` +8, `installerScreenGuard.test.tsx` +3) |
| `uv run pytest` (analytics) | pass | 166 |
| `pnpm exec playwright test --trace off` (apps/desktop, `CI=1`, PW_CHROMIUM_PATH, both PostgreSQL URLs), 2 runs | 28 out of 29 each run | Both runs failed only m5 C, and only in its `finally` cleanup (`m5-acceptance.spec.ts:447`, `DROP ROLE IF EXISTS kilo_app`). The error was « 12 objects in database kilo_test », then « 6 objects » on the second run. Those objects are grants to `kilo_app` on `t_*` test schemas that other sessions' server integration tests created in the shared `kilo_test` database while my run was going. My run did not create them. The rest of the m5 C body is covered by CI (next rows) and by probe P1. See NIT F4 |
| GitHub Actions run 49944757265 (push, b6f8399) | success | Job `checks` succeeded. Job `e2e` succeeded with « 29 passed (3.0m) », including « M5 pilot flow › C: guided install, trial dataset, one sale (1.8m) ». The build jobs were skipped because this is a non-main push, as designed. Runs on 36b2bce and 28d6d81 were cancelled by newer pushes |
| `pnpm --filter @kilo/server package`, then `node scripts/smoke-server.mjs apps/server/release/kilo-server-0.0.1 0.0.1` | pass | « smoke ok: version 0.0.1 on linux ». The packaged `package.json` is 0.0.1, and `@kilo/core/dist/network/lan-host.js` is present |

## Round 5 findings

| Round 5 | Status | Evidence |
| --- | --- | --- |
| F1 an address with no scheme gets past both guards (MAJOR) | closed | `serverUrlProblem` (`api.ts:69-81`) returns `badUrl` for anything `new URL` cannot parse and `insecure` for anything `assertSecureServerUrl` refuses. Both the screen (`InstallerScreen.tsx:145-148`) and `call()` (`api.ts:92-93`) use it. Probe P0 below shows no request to any host other than the app origin. Mutations: `unparsable-ok` (return null for unparsable) fails 7 tests, `unparsable-insecure` fails 5, `api-guard-off` fails 5, `both-guards-off` fails 12, and `insecure-ok` fails 5 |
| F2 install guide §5 does not show the « https requis » block (MINOR) | closed | `install.md:173-174` shows the block, and its wording matches `setup-banner.ts:36-39`. `:190-199` explains the block and the no-LAN case. See NIT F3 for the wording |
| F3 the screen guard is not tested on its own (MINOR) | closed | `installerScreenGuard.test.tsx` wraps `createSetupApi` in a spy and asserts that it is never called. Mutation `screen-guard-off` fails 3 tests. `screen-fixed-msg` (always the insecure message) fails 2 |
| F4 stale path in `platform.md` (NIT) | closed | `platform.md:105` names `packages/core/src/network/lan-host.ts` |
| F5 misleading `SCREEN_LOAD` comment (NIT) | closed | `LabelsScreen.test.tsx:19` now says 8 s, the same as `asyncUtilTimeout` |

One mutation survives: `no-trim` (drop `raw.trim()` in `serverUrlProblem`). It is equivalent, because WHATWG `new URL` already strips leading and trailing spaces, so it is not a finding.

## Other places that build a request URL from user input

| Path | Guard | Verdict |
| --- | --- | --- |
| Installer `createSetupApi` | `serverUrlProblem` on the trimmed, slash-stripped base before every call | ok for absolute and unparsable inputs. See MINOR F1 for `http:host` |
| Pairing, `services.tsx:509-519` and `pairDevice` (`packages/db/src/sync/pairing.ts:15-18`) | `new URL` (badUrl), then `usableUrl`, then `assertSecureServerUrl`. The request goes to `base.href`, which is normalised | ok |
| Sync, `HttpTransport` (`transport.ts:107-117`) | constructor calls `assertSecureServerUrl`. `services.tsx:474-477` builds the transport only when `usableUrl(settings.url)` is true | ok. It concatenates the raw saved URL, see F1 |
| Archives, `createArchiveClient` (`archives.ts:51`) | built only when `paired && usableUrl(settings.url)` (`services.tsx:636-646`). `storeId` and `deviceId` are passed through `encodeURIComponent`, and `month` is checked against a regex | ok. It concatenates the raw saved URL, see F1. The client has no guard of its own and relies on its caller |
| Restore from backup (`features/restore/`) | no network call. It reads a local file | not applicable |
| Open Food Facts lookup | fixed host, not user input | not applicable |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-092 | 1. Refuses unparsable and insecure addresses at the screen and in the API, with no fetch and a clear message. Requests only to the parsed absolute URL | yes for the leak. Partly for « never a relative path » | P0 and the mutations above. The new key `installer.error.badUrl` (`fr.ts:204-205`) asks for `http://` or `https://` and gives two examples. `call()` still fetches `${base}${path}` and not the parsed URL, so `http:10.1.2.3:3000` produces a same-origin relative request (F1). No secret leaves the device |
| K-PLT-092 | 2. A test fails when only the screen guard is removed | yes | `screen-guard-off` fails 3 tests |
| K-PLT-092 | 3. Reproductions refused at both levels with the fetch spy unused, and the three good addresses still accepted | yes | `installerSecure.test.tsx:37-56` (screen) and `:76-89` (API, both `status()` and `precheck()`). The « accepts » cases are unchanged and green |
| K-PLT-092 | 4. F5 comment | yes | |
| K-PLT-092 | 5. Desktop tests, typecheck, eslint, prettier | yes | table above |
| K-PLT-093 | 1. §5 shows the https block and explains the no-LAN case | yes | see NIT F3 |
| K-PLT-093 | 2. `platform.md` path | yes | |
| K-PLT-093 | 3. Prettier | yes | |
| Boundaries | Files inside owned paths | yes | ead7006 touches only `apps/desktop/src/`. ec8f97b touches only `docs/pilot/install.md` and the one `platform.md` line the orchestrator granted |
| Design system | Added desktop lines | yes | Grep of the added lines finds no hex, `rgb(`, px literal, `style=`, raw `<button>` or raw `<input>`. The message uses the existing error path and an i18n key |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | No event code changed. P1: the server held all 15 326 events of the till. A window query over `events` found 0 `prev_hash` breaks and 0 sequence gaps |
| 2 | Sale never waits on the network | ok | P1: the sale was validated locally and reached the server later. The e2e m5 A network-cut test passes |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No deletion path added |

## Findings

### F1 [MINOR] `http:host` without slashes passes the guards, then resolves against the page origin

- Where: `apps/desktop/src/features/installer/api.ts:96` (`fetchFn(\`${base}${path}\`)`). The same raw concatenation is in `HttpTransport` (`packages/db/src/sync/transport.ts:117`) and `archives.ts:51`, because `services.tsx:540` saves the trimmed raw URL as `settings.url`.
- Reproduction: `new URL('http:10.154.229.27:3000')` parses as `http://10.154.229.27:3000/`, so both guards accept it. But `fetch('http:10.154.229.27:3000/setup/status')` from the page `http://tauri.localhost` is a same-scheme relative reference, so the browser resolves it to `http://tauri.localhost/10.154.229.27:3000/setup/status`. Probe P0 saw exactly this request, with the setup token, sent to the app's own origin. `https:host` behaves the same way from an `https:` origin (Capacitor). `http:kilo.example:3000` is refused as insecure.
- Expected (K-PLT-092 criterion 1): requests go only to the parsed absolute URL.
- Actual: the installer does not move to the database step and shows no specific message. If the user pairs with the same spelling, pairing succeeds, because `pairDevice` uses `base.href`. Sync and archives then call the app's own origin and stay offline.
- Why MINOR: nothing leaves the device. Under Tauri the app origin is served in process, so the round 5 leak is closed. The spelling `http:` with no `//` is an unlikely typo.
- Fix (post-release): build every request from the parsed URL, for example `new URL(path.slice(1), assertSecureServerUrl(base).href.replace(/\/?$/, '/'))`, or save `assertSecureServerUrl(url).href` as `settings.url`. Add a test with `http:10.1.2.3:3000` that expects a fetch to `http://10.1.2.3:3000/setup/status`.

### F2 [NIT] `isRefusedServerUrl` is dead code

- Where: `apps/desktop/src/features/installer/api.ts:84-85`. It is exported, but nothing imports it, and no test uses it. Remove it or use it.

### F3 [NIT] Install guide: « n'affiche que la ligne localhost » is not always true

- Where: `docs/pilot/install.md:195-199`. The same paragraph names « seul un réseau virtuel ou VPN » as a cause. In that case the banner also prints the « Other addresses … (https requis) » block, as this sandbox shows (`192.0.2.2 (https requis)`). Suggested wording: « n'affiche pas de bloc Addresses on the network ».

### F4 [NIT] e2e m5 C cleanup fails on a shared PostgreSQL cluster

- Where: `apps/desktop/e2e/m5-acceptance.spec.ts:445-448`. `DROP ROLE kilo_app` fails when another test run has granted that role on objects in `kilo_test`, because roles are cluster-wide. The error is thrown in `finally`, so it hides the result of the test body. CI is isolated and passes. Only shared dev machines are affected. A unique role-name suffix per run, or a `DROP OWNED BY` before the drop, would make the test independent of other runs.

## Fix tasks

None blocking. Post-release follow-ups:

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| (follow-up) | frontend-builder + backend-builder | sonnet | F1, F2 | `pnpm --filter @kilo/desktop test`: `http:10.1.2.3:3000` fetches `http://10.1.2.3:3000/setup/status`. Pairing saves the normalised `href`. `pnpm --filter @kilo/db test` covers `HttpTransport` with the same input |
| (follow-up) | build-agent | haiku | F3 | `pnpm exec prettier --check docs` |
| (follow-up) | frontend-builder | sonnet | F4 | e2e m5 C passes while another run holds grants to `kilo_app` |

## Probes run

Rig: `/tmp/claude-0/s/018977975287/scratchpad/r4/` (`static.mjs` and `proxy.mjs` reused). Round 6 files are in `r4/r6/` (`tests/flow.spec.ts`, `pw.config.mjs`, `flow.out`, `flow2.out`, `proxy.log`, `mut6.sh`, `mut.txt`, `concat.mjs`).

- P0, simulated Windows. Web build `VITE_KILO_SIM=1 pnpm build:web`, served with the `tauri.conf.json` CSP at `http://tauri.localhost`. A logging proxy routes `kilo.example:3000` and `10.154.229.27:3000` to a real setup-mode server (`apps/server/dist/main.js`, `PORT=3999`, scratch `KILO_CONFIG`). For each address the probe typed it, entered the real setup token, pressed « Continuer » and compared the proxy log:
  - `//kilo.example:3000` and `\\kilo.example:3000`: « Adresse invalide … », no request, database step not reached.
  - `kilo.example:3000`, `http://kilo.example:3000` and `http:kilo.example:3000`: « Adresse non sécurisée … », no request, database step not reached.
  - `http:10.154.229.27:3000` (extra case): the M6-6 notice shows, then `GET /10.154.229.27:3000/setup/status` goes to `tauri.localhost:80` with the token. That is the app's own origin, not the server (F1).
- P1, LAN happy path over `http://10.154.229.27:3000`. Origin `http://tauri.localhost`, `isSecureContext` true. Steps: M6-6 notice, PostgreSQL precheck, install (32-character admin token), « Associer cette caisse maintenant » (stored URL `http://10.154.229.27:3000`), manager created and signed in, store named, primeur trial dataset loaded, one weighed sale validated. The sale was on the server after 16 s. Server events for the till: 15 326 of 15 326, with 0 hash breaks and 0 sequence gaps. Console: no CSP or CORS errors. The first attempt stopped at the precheck because a `kilo_app` role left by another session's tests triggered the « compte kilo_app existe déjà » warning. The rerun ticked the acknowledgement checkbox, which is the designed path.
- P2, mutations in the scratch clone `r4/mut` at b6f8399, installer suites only (33 tests): `screen-guard-off` 3 fail, `api-guard-off` 5, `both-guards-off` 12, `unparsable-ok` 7, `unparsable-insecure` 5, `insecure-ok` 5, `screen-fixed-msg` 2, `no-trim` 0 (equivalent mutant).
- P3, `concat.mjs`: 22 tricky bases passed through the guard and concatenated with the path (userinfo, `?`, `#`, backslashes, trailing slashes, IPv6, tab, newline). Each URL the guard accepted keeps its host after concatenation, except the two `http:host` forms (F1).
- Cleanup: I stopped my server, static and proxy processes by PID, and dropped the `kilo` database and the `kilo_owner` role. I could not drop `kilo_app`: other sessions' `t_*` schemas in `kilo_test` hold grants to it (12 objects at the end). I left those foreign objects alone. Final state: databases `postgres`, `kilo_test`, `template0`, `template1`. Roles `kilo_test`, `kilo_setup_admin`, `kilo_app` (shared, held by foreign grants). In the worktree, only this review file is added. `apps/server/release/` and `apps/desktop/dist/` are build outputs ignored by git.

## Open questions for the human

- None blocking. The release should be rebuilt from b6f8399 or later. An earlier 0.0.1 draft does not include the installer guard.
