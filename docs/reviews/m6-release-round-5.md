# Review: m6-release, round 5

- Reviewer: reviewer (opus)
- Branch: kilo/m6-release (origin) against the round 4 head (64ec70b)
- Commit reviewed: 2dc21b3 (diff `64ec70b..2dc21b3`: K-PLT-089 7ba8a26, K-PLT-088 bc36600, K-PLT-091 df43784, the briefs, merges and plan notes)
- Date: 2026-12-17

## Verdict

CHANGES_REQUESTED

Round 4 F2, F4, F5 and F6 are closed, and the full human path still works under the Tauri CSP (probe P1). Five spellings of a public http address are refused with no request sent. F1 is only partly closed: an address without a scheme (`//kilo.example:3000`) gets past both installer guards. Under Windows' `http://tauri.localhost` origin it becomes `http://kilo.example:3000`, and the setup token goes out in clear (new F1, MAJOR). The fix is one line plus a test.

## Verification run by the reviewer

Worktree reset to origin/kilo/m6-release at 2dc21b3. PostgreSQL was already up.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `node --test scripts/*.test.mjs` | pass | 13 |
| `node scripts/check-workflows.mjs` | pass | 3 files |
| `node scripts/version.mjs` | `0.0.1` | |
| `node scripts/release-notes.mjs 0.0.1` | exit 0 | |
| `pnpm --filter @kilo/core test` | pass | 686 (646 + 40) |
| `pnpm --filter @kilo/db test` | pass | 473, 1 skipped (538 - 65) |
| `pnpm --filter @kilo/server test` (PostgreSQL) | pass | 341 (339 + 2 banner tests). Includes `package.test.ts`, which builds the package in a temporary folder outside the repo and boots it in setup mode, so the banner runs with the `@kilo/core` import |
| `pnpm --filter @kilo/design-system test` | pass | 388 |
| `pnpm --filter @kilo/desktop test`, 5 sequential runs | pass 5 out of 5 | 371 each (362 + 9). Logs in `r4/r5/desk-{1..5}.log` |
| `uv run pytest` (analytics) | pass | 166 |
| `pnpm exec playwright test --trace off` (apps/desktop, `CI=1`, PW_CHROMIUM_PATH, both PostgreSQL URLs) | pass | 29 out of 29, including m5 C « guided install, trial dataset, one sale » |
| `pnpm --filter @kilo/server package`, then `node scripts/smoke-server.mjs apps/server/release/kilo-server-0.0.1 0.0.1` | pass | « smoke ok: version 0.0.1 on linux ». Packaged `package.json` is 0.0.1. `node_modules/@kilo/core/dist/network/lan-host.js` is present |
| GitHub Actions run 49940844781 (push, 2dc21b3) | success | checks and e2e succeeded. Builds are skipped on a non-main push, as designed. The two earlier runs, on 7c90493 and 6588010, were cancelled by newer pushes |

### Test count accounting (isLanHost move)

- core +40: `packages/core/src/network/lan-host.test.ts` is the old db table moved as is (20 accepted, 20 refused).
- db -65. The old `lan-host.test.ts` had 40 table cases plus 19 URL-level allows (the accepted list minus `caisse.local.`) and 19 URL-level refusals (the refused list minus `''`), so 78. The new file has 1 re-export test, 7 allows and 5 refusals, so 13. 78 - 13 = 65. The other `assertSecureServerUrl` tests (https anywhere, other schemes, error text) are unchanged.
- What was lost: 12 URL-level allows and 14 URL-level refusals that duplicated the core table through `new URL`. Every rule is still covered in core: 11 core mutations each fail a core test (table below). The URL layer is still covered by 2 mutations that each fail db tests. The only coverage that went away is URL normalisation of IPv6 ULA and link-local literals, and the core table covers their bracketed forms (`[fd00::1]`, `[febf::1]`). No rule lost its test.
- server +2 (`cli-config.test.ts`: non-LAN addresses moved apart, and only non-LAN addresses). desktop +9 (`installerSecure.test.tsx` 6, `lanHttp.test.ts` 3).

## Round 4 findings

| Round 4 | Status | Evidence |
| --- | --- | --- |
| F1 installer sends secrets to public http | partly closed, see new F1 | P0: `http://kilo.example:3000`, `HTTP://KILO.EXAMPLE:3000/`, `  http://kilo.example:3000  ` and `kilo.example:3000` each show « Adresse non sécurisée : … ». The proxy log has no request to `kilo.example` for any of them, and the database step is not reached. Mutations: `inst-no-api-guard` fails 1 test, `inst-insecure-false` fails 2, and removing both guards fails 2. Removing only the screen guard (`InstallerScreen.tsx:145`) fails no test, because the API guard then produces the same message with no fetch (F3 below). `//kilo.example:3000` gets through (F1) |
| F2 M6-6 wording omits dotless names and IPv6 | closed | The same list appears in `CHANGELOG.md:121-125`, `runbook.md:327-332` and `:399`, `install.md:299-310`, `post-mvp-checklist.md:60`, `platform.md:105` and the JSDoc in `lan-host.ts`, and it matches the code. `fr.ts`: `installer.error.insecure` and `settings.sync.pair.error.insecure` name private addresses, `.local` and « nom court sans point », and the test checks this. The installer message names no IPv6 and no link-local addresses. It gives private ranges « par exemple », which is acceptable |
| F3 LabelsScreen flake not root-caused | accepted by the orchestrator (K-PLT-090: 20 loaded runs, no failure) | 5 out of 5 green here. The `SCREEN_LOAD` comment at `LabelsScreen.test.tsx:19-20` still says findBy defaults to 1 s, which is wrong (NIT F5) |
| F4 install guide §5 shows the old banner | closed for LAN | `install.md:162-173` matches `setup-banner.ts` for LAN addresses. It omits the « Other addresses … (https requis) » block that K-PLT-091 added in parallel (MINOR F2) |
| F5 banner offers non-LAN addresses | closed | `setup-banner.ts:23-24` filters with `isLanHost`. Live banner in P1: `192.0.2.2 (https requis)` under « Other addresses of this computer (https required, plain http is refused) », and no http URL for it. Mutations `banner-no-lan-filter` and `banner-no-other` each fail 2 tests |
| F6 `localhost.` shows the M6-6 notice | closed | `lanHttp.ts:15` strips trailing dots. Mutation `lanhttp-no-dotstrip` fails 2 tests |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-088 | 1. Refuses before any request every address that `assertSecureServerUrl` refuses. API client guard. Message. Tests. A guard mutation fails a test | partly | Met for every absolute URL (P0, mutations). Not met for addresses that do not parse: `assertSecureServerUrl('//kilo.example:3000')` throws « Invalid server URL », but `isInsecureServerUrl` returns false for it (`api.ts:66-78`), and the request goes out (F1) |
| K-PLT-088 | 2. Loopback spellings show no notice | yes | `localhost.`, `LOCALHOST.`, `127.0.0.1.` tests and a mutation |
| K-PLT-088 | 3. Messages list the allowed cases | yes | `fr.ts:202-203`, `:731-732`, and a test |
| K-PLT-088 | 4. Desktop tests, typecheck, lint, prettier | yes | table above |
| K-PLT-089 | 1. §5 banner sample matches `setup-banner.ts` | yes, at the time of K-PLT-089 | K-PLT-091 then added the https block, which is not in the sample (F2) |
| K-PLT-089 | 2. Accepted hosts listed in install §11, runbook §11 and §14, CHANGELOG | yes | see round 4 F2 above |
| K-PLT-089 | 3. Prettier, release notes | yes | |
| K-PLT-091 | 1. Banner lists only `isLanHost` addresses, others under an https line, tests | yes | see round 4 F5 above |
| K-PLT-091 | 2. Server tests, typecheck, lint, prettier | yes | |
| Boundaries | Files inside owned paths | yes, with one accepted overrun | K-PLT-088 touched only `apps/desktop/src/`. K-PLT-089 touched only its 3 docs. K-PLT-091's brief allowed `setup-banner.ts`, `cli-config.test.ts` and `platform.md`. It also changed `packages/core/` (new `network/lan-host.ts` and its test, `index.ts`) and `packages/db/src/sync/` (re-export, test trim). Both are backend-builder paths under CLAUDE.md. The reason is valid: the packaged server ships `@kilo/core` but not `@kilo/db`. The orchestrator recorded the move in the plan notes, so I count it as accepted. Plan, checklist and STATUS were changed by the orchestrator |
| Design system | Added desktop lines | yes | grep of the added lines in `apps/desktop/src` finds no hex, rgb, px literal, `style=`, raw `button` or raw `input`. The message uses the existing `Banner` error path and an i18n key |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | No event code changed. P1: all 15 326 events of the till reached the server, and walking `prevHash` per device found 0 breaks |
| 2 | Sale never waits on the network | ok | P1: the sale was validated locally and found on the server 2.3 s later. The e2e m5 A network-cut test passes |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No deletion path added |

## Findings

### F1 [MAJOR] An address with no scheme gets past both installer guards and sends the setup token over public http

- Where: `apps/desktop/src/features/installer/api.ts:67-71`. `isInsecureServerUrl` returns `false` when `new URL(raw)` throws (« a malformed address is not insecure »). `call()` at `api.ts:86-89` then fetches `${base}${path}`. `fetch` resolves a relative URL against the page. On Windows the page origin is `http://tauri.localhost`, so `//host` becomes `http://host`. The CSP `connect-src … http:` allows it.
- Reproduction (probe P0, simulated Windows rig): in the installer, type `//kilo.example:3000`, then the setup token, then « Continuer ». The proxy log shows `OPTIONS` and then `GET http://kilo.example:3000/setup/status` with `x-kilo-setup-token` present and origin `http://tauri.localhost`. The UI moves to the database step and shows no warning. The next « Continuer » would send the PostgreSQL administrator password the same way (round 4 P0). Unit level: `createSetupApi('//kilo.example:3000', 'tok', spy).status()` resolves and calls the spy with `//kilo.example:3000/setup/status`. The same happens with `\\kilo.example:3000`, because WHATWG URL treats `\` as `/` in http. Both resolve to `http://kilo.example:3000/setup/status`. Pairing and sync are not affected, because `assertSecureServerUrl` throws « Invalid server URL » there. But by then the installer has already sent the setup token, the administrator password and the generated secrets.
- Expected: K-PLT-088 criterion 1. The installer refuses every address that `assertSecureServerUrl` refuses before any request, including addresses that do not parse. The API client never sends a request to a URL that is not absolute and accepted.
- Actual: an address without a scheme is sent to the WebView's relative-URL resolution, which supplies `http:`.
- Likelihood: a user has to type the address without `http:` but with `//`, or paste it that way. That is unusual but plausible (`//` copied from a half-selected URL). The impact is the round 4 F1 leak, and the fix is small, so I rate it MAJOR.
- Fix: in `call()`, build the request URL from the parsed base, for example `new URL(base + path)` after `assertSecureServerUrl(base)`, and map any refusal to `insecure` or to a `badUrl`-style kind with its own message. `isInsecureServerUrl`, or a new `serverUrlProblem`, then refuses addresses that do not parse at the welcome step. Tests: `//kilo.example:3000` and `\\kilo.example:3000` are refused with no fetch, both through the screen and through `createSetupApi`.

### F2 [MINOR] Install guide §5 does not show the banner's « https requis » block

- Where: `docs/pilot/install.md:162-173`. The block is printed by `setup-banner.ts:36-39`.
- Detail: on a machine with a Tailscale, CGNAT or public address (every address in this sandbox), the console prints « Other addresses of this computer (https required, plain http is refused): » followed by `<address> (https requis)`. When the machine has no LAN address, it prints no « Addresses on the network » block at all. The guide shows neither case. A pilot user who compares the console with the guide will see lines that the guide does not explain. Add the block to the sample, or a sentence after it: do not use these addresses in http, and with no network list the server machine is not on the store network.

### F3 [MINOR] The installer's screen guard is not tested on its own

- Where: `InstallerScreen.tsx:145-148`, `installerSecure.test.tsx:153-159`.
- Detail: mutation `inst-no-screen-guard` (`if (false && isInsecureServerUrl(url))`) leaves all 22 installer tests green. The API guard throws `SetupApiError('insecure')`, which maps to the same text, and the spy stays uncalled. Behaviour is the same today. But the brief asked that removing « the guard » fail a test, and K-PLT-088 presents the screen guard as the first line of defence. A test that injects an API double, or asserts that the « Continuer » button never enters `busy`, would pin it. With the F1 fix in `call()`, this matters less.

### F4 [NIT] Stale path in the module doc

- `docs/modules/platform.md:105` still says `isLanHost(hostname) (packages/db/src/sync/transport.ts)`. Line 108 says it now lives in `@kilo/core`.

### F5 [NIT] Misleading comment left by K-PLT-086

- `apps/desktop/src/features/labels/LabelsScreen.test.tsx:19-20` says findBy defaults to 1 s. It is 8 s through `test/helpers.tsx:14`. The orchestrator accepted the no-op, but the comment should be reworded or removed.

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-092 | frontend-builder | sonnet | F1, F3 | `pnpm --filter @kilo/desktop test`: `installerSecure.test.tsx` refuses `//kilo.example:3000` and `\\kilo.example:3000` at the welcome step and in `createSetupApi(...).status()`, with the fetch spy never called. A test fails when only the screen guard is removed. `http://10.1.2.3:3000`, `http://localhost:3000` and `https://kilo.example` still proceed. e2e `installer.spec.ts` and m5 C stay green. Optionally reword the `SCREEN_LOAD` comment (F5) |
| K-PLT-093 | build-agent | haiku | F2, F4 | `pnpm exec prettier --check docs`. `install.md` §5 shows or explains the « Other addresses … (https requis) » block and the no-LAN case. `platform.md:105` names `packages/core/src/network/lan-host.ts` (`docs/modules/` is outside build-agent's paths, so the orchestrator grants it, or gives this line to backend-builder) |

## Probes run

All probe files are in `/tmp/claude-0/s/018977975287/scratchpad/r4/r5/`, outside the repo. The rig is reused from `r4/` (`static.mjs`, `proxy.mjs`).

- P0, public http in the installer. Web build `VITE_KILO_SIM=1 pnpm build:web`, served with the `tauri.conf.json` CSP. Chromium with `--host-resolver-rules=MAP tauri.localhost` and a logging forward proxy that routes `kilo.example:3000` and `10.154.229.27:3000` to the real setup-mode server (`apps/server/dist/main.js`, `PORT=3999`, scratch `KILO_CONFIG`). For each address the probe typed it, entered the real setup token and pressed « Continuer », then compared the proxy log before and after:
  - `http://kilo.example:3000`, `HTTP://KILO.EXAMPLE:3000/`, `  http://kilo.example:3000  `, `kilo.example:3000`: insecure message shown, no request to `kilo.example`, database step not reached, M6-6 notice not shown.
  - `//kilo.example:3000`: no message, `OPTIONS` and `GET /setup/status` with the token sent to `kilo.example:3000`, database step reached (F1).
- P1, the full human path, as in round 4. Origin `http://tauri.localhost`, `isSecureContext` true. Banner: localhost line, then `192.0.2.2 (https requis)` under the https line, and no « Addresses on the network » block. The installer over `http://10.154.229.27:3000` showed the M6-6 notice, the PostgreSQL precheck passed, the install completed (32-character admin token), and « Associer cette caisse maintenant » stored `kilo.sync.url = http://10.154.229.27:3000`. Then: manager created and signed in, store named, primeur trial dataset loaded, one weighed sale validated. The probe sale (`sale.completed` seq 15325) was on the server 2.3 s later, and the server held all 15 326 events of the till with 0 `prevHash` breaks. 120 `/events` requests to the LAN address. Console: no CSP or CORS errors.
- P2, mutations in a scratch clone (`r4/mut` at 2dc21b3, script `r4/r5/mut5.sh`, results in `r4/r5/mut.txt`). Each of these fails at least one test:
  - core `isLanHost`: 172.32, no 169.254, no ULA, no fe80, no bracket strip, no trailing-dot strip, no dotless, no `.local`, `.local` as a substring, CGNAT added, no loopback;
  - db: http allowed everywhere, the old localhost-only rule;
  - banner: no LAN filter, no https block;
  - installer: no API guard, both guards removed, `isInsecureServerUrl` always false, a different message at the screen guard;
  - `lanHttp`: no trailing-dot strip.
  One mutation survives: `inst-no-screen-guard` (F3).
- P3, unit-level reproduction of F1 in the scratch clone: `//kilo.example:3000` and `\\kilo.example:3000` give `isInsecureServerUrl` false, the request is sent, and it resolves to `http://kilo.example:3000/setup/status`. I deleted the probe file afterwards.
- Cleanup: I stopped my server, static and proxy processes by PID. I identified the server by its scratch `KILO_CONFIG`. I dropped the `kilo` database and the `kilo_app` and `kilo_owner` roles created by P1. The e2e run cleaned up after itself. Final state: databases `postgres`, `kilo_test`, `template0`, `template1`; roles `kilo_test`, `kilo_setup_admin`. In the worktree, only this review file is added. `apps/server/release/` and `apps/desktop/dist/` are build outputs ignored by git.

## Open questions for the human

- None blocking. The 0.0.1 dry-run draft built from 896e3b6 does not include the round 4 installer guard. Do not use it against a server reached over the internet in plain http.
