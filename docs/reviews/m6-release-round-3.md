# Review: m6-release, round 3

- Reviewer: reviewer (opus)
- Branch: kilo/m6-release (origin) against the round 2 head (c83b5b9)
- Commit reviewed: 5c1d3a2 (new diff `0da4706..5c1d3a2`: brief and checklist commit 3b74595, task commit 84acb20 K-PLT-082, merge 5c1d3a2)
- Date: 2026-12-16

## Verdict

CHANGES_REQUESTED

K-PLT-082 is correct and does what it says. With the old CSP, a Chromium probe reproduces the human's « Le serveur ne répond pas ». With the new CSP the installer reaches the server and moves on to step 2. The human's next step still fails, though. At the end of the installer, « Associer cette caisse maintenant » reuses the address the banner told them to type (`http://10.154.229.27:3000`). Pairing and sync refuse any `http://` URL that is not `localhost` or `127.0.0.1` (`packages/db/src/sync/transport.ts:37-50`), and the server banner never prints `localhost` when the machine has a network address. Windows still cannot finish installing and pairing in the realistic case (F1, MAJOR). Checklist M6-6 also claims something the code and the install guide contradict.

## Verification run by the reviewer

Worktree reset to origin/kilo/m6-release at 5c1d3a2.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | no manifest or lockfile change in the diff |
| `node --test scripts/*.test.mjs` | pass | 13 (+3 `native-http.test.mjs`) |
| `node scripts/check-workflows.mjs` | pass | 3 files |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | `capacitor.config.ts` is in the desktop tsconfig `include`, so the new `server` block is type-checked against `@capacitor/cli` 9 |
| `pnpm exec prettier --check .` | pass | |
| `pnpm --filter @kilo/desktop test` | pass | 36 files, 339 tests |
| `pnpm --filter @kilo/desktop build:web`, `pnpm --filter @kilo/server build` | pass | used for the probes below |
| GitHub Actions run 49926104924 (push, 5c1d3a2) | in progress when this review was written | the previous run (3b74595) was cancelled by the newer push. The orchestrator should confirm it is green before merging. |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-082 | 1. Tauri CSP `connect-src` adds `http:`, nothing else changes | yes | diff `tauri.conf.json:24`: only ` http:` is inserted. No `unsafe-eval`, no new wildcard. Probe P1 |
| K-PLT-082 | 2. Capacitor `androidScheme: 'http'`, `cleartext: true`; origin is in the CORS list | yes | `capacitor.config.ts:7-11`. `http://localhost` is in `apps/server/src/cors.ts:9`. P3 preflight returns 204 with the echoed origin. In `@capacitor/cli` 9 (`dist/android/network-security-config.js`, called from `copy.js:106` and `android/update.js:46`), `cap sync android` writes `cleartextTrafficPermitted="true"`, and the CI Android job runs `cap sync android` (`ci.yml:209`) |
| K-PLT-082 | 3. iOS CI sets ATS keys with PlistBuddy, idempotent | yes as written, see F2 | `ci.yml:237-244`. The template `Info.plist` (`ios-spm-template.tar.gz` and `ios-pods-template.tar.gz`, `App/App/Info.plist`) has no `NSAppTransportSecurity`. Run 1: Set fails, then Add of the key fails, then the dict is added and the key added. Run 2: Set succeeds. The path `ios/App/App/Info.plist` matches both templates. The `\|\|` chains are safe under GitHub's `bash -e`. I could not run this on Linux. It relies on PlistBuddy exiting non-zero on « Does Not Exist », which is its documented behaviour. |
| K-PLT-082 | 4. A node:test fails when the fix is reverted | yes | Mutations on a scratch copy, each run with `node --test scripts/native-http.test.mjs`. Removing ` http:` from the CSP fails test 1. `cleartext: false` fails test 2. `androidScheme: 'https'` fails test 2. Deleting the `NSAllowsLocalNetworking` line fails test 3. Deleting the PlistBuddy block fails test 3. Unmutated: 3/3 pass. Weakness: see F5 |
| K-PLT-082 | 5. Checks green, security note | yes | table above. Checklist M6-6 exists, but its wording is wrong (F1) |
| Boundaries | Files inside the granted paths | yes | `ci.yml`, `capacitor.config.ts`, `tauri.conf.json` (CSP only), `scripts/native-http.test.mjs`. The brief and the checklist are under orchestrator paths |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | not applicable | no event or db code changed |
| 2 | Sale never waits on the network | ok | the change only widens `connect-src`. Sale code paths are untouched |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | Android origin moves from `https://localhost` to `http://localhost`, so IndexedDB (drafts, the non-extractable device signing key in `apps/desktop/src/app/signer.ts`) starts empty under the new origin. No Android install exists before 0.6.0, so no data is lost. From now on `androidScheme` must never change again, and test 2 now guards it |

## Findings

### F1 [MAJOR] Windows install still fails at « Associer cette caisse maintenant » when the banner address is used

- Where: `packages/db/src/sync/transport.ts:37-50` (`assertSecureServerUrl`: http only for `localhost` and `127.0.0.1`), `apps/desktop/src/app/services.tsx:518` (`pair` returns `insecure`), `apps/desktop/src/features/installer/InstallerScreen.tsx:255-261` (`pairNow` passes the installer URL and keeps only `ok: false`), `apps/server/src/main.ts:66-70` and `apps/server/src/setup-banner.ts:7-9` (the banner prints `localhost` only when the machine has no non-internal IPv4), `docs/plans/post-mvp-checklist.md:60` (M6-6).
- Reproduction: start the server in setup mode. The banner prints `Server address to enter: http://<LAN IP>:3000` and no `localhost` (the human's console: `http://10.154.229.27:3000`; mine: `http://192.0.2.2:3999`). In the app, type that address: since K-PLT-082 the installer accepts it (probe P1). Complete the install, then touch « Associer cette caisse maintenant ». `pair(url, …)` calls `usableUrl('http://10.154.229.27:3000')`, which is false, so the result is `{ ok: false, reason: 'insecure' }`. The installer shows only the generic « L'association a échoué ». The specific reason (`settings.sync.pair.error.insecure`, « Adresse non sécurisée : utilisez https (http n'est admis que pour localhost) ») is never shown. The rule is intended and has tests (`packages/db/src/sync/pairing.test.ts:46,56`, `apps/desktop/src/features/sync/pairing.test.tsx:96`). Install guide §11 (`docs/pilot/install.md:283`) documents it. The installer and banner flow simply leads straight into it.
- Expected: a pilot user who follows the banner can install and pair at least the till on the server machine. Also, the M6-6 statement matches the code.
- Actual: install succeeds, pairing fails with an unexplained message, and the human gets a second blocked screen right after this fix. M6-6 says the LAN server is reached over plain HTTP and the HTTPS proxy is « optional (install guide §11) ». The guide and `assertSecureServerUrl` both say HTTPS is mandatory for any till that is not on the server machine. The K-PLT-082 brief makes the same wrong assumption (« installer, pairing and sync can never work »): only the installer was unblocked for LAN addresses.
- Two ways to fix it. The choice is the human's, see the open questions.
  - Option B (no security change, default): the banner always lists `http://localhost:<port>` first (« sur ce poste ») and then the LAN addresses (« depuis une autre caisse, HTTPS requis »). The installer's done step surfaces the `insecure` reason and offers to pair with `http://localhost:<port>`. Fix the M6-6 wording.
  - Option A (security decision, extends M6-6): `assertSecureServerUrl` also accepts `http:` for RFC 1918, link-local and `.local` hosts. Then update the tests, install guide §11 and the `insecure` message.

### F2 [MINOR] iOS: `NSAllowsArbitraryLoads` is ignored when `NSAllowsLocalNetworking` is also present

- Where: `.github/workflows/ci.yml:239`.
- Detail: Apple documents that on iOS 10 and later, `NSAllowsArbitraryLoads` is ignored if `NSAllowsLocalNetworking` (or `…InWebContent`, `…ForMedia`) is present. The effective policy is therefore local networking only. Loopback, unqualified and `.local` names, which in practice cover LAN IP literals, are allowed. A fully qualified `http://` host (for example `http://serveur.magasin.lan:3000`) is still blocked. The iOS build is simulator-only (`install.md:95`), and pairing allows only `localhost` over http anyway (F1). Impact is limited to the installer with a FQDN. I could not test this on a device or simulator. If arbitrary loads are wanted, keep only `NSAllowsArbitraryLoads`. If they are not, drop it and state that local networking is the intent. Either way, update test 3.
- Mixed content on iOS: the page origin `capacitor://localhost` is not `https`, so WebKit's mixed-content check (which keys on an `https` document) does not apply. The `capacitor://localhost` origin is in the CORS list (P3). This is reasoned, not run.

### F3 [MINOR] The setup banner lists every non-internal IPv4, including virtual and VPN adapters, in arbitrary order

- Where: `apps/server/src/main.ts:66-70`.
- Detail: on Windows, Hyper-V/WSL `vEthernet`, VirtualBox host-only adapters and VPN adapters are non-internal IPv4 and are all listed (joined with « or »). The human's `10.154.229.27` may or may not be the store LAN address. A till on another machine that picks a virtual-adapter address gets « Le serveur ne répond pas » again, now for a reason the CSP fix cannot help with. If F1 option B is applied, `localhost` first removes this for the single-machine case. Possible improvement: skip well-known virtual adapter names, or at least label each address with its interface name.

### F4 [MINOR] Windows firewall prompt for `node.exe` not described

- Where: `docs/pilot/install.md:26` (« Un pare-feu doit laisser passer ce port ») and the troubleshooting row at `:384`.
- Detail: on first `listen` on `0.0.0.0:3000`, Windows Defender asks whether to allow `node.exe` on private or public networks. If the dialog is dismissed or the network profile is « Public », LAN tills get « Le serveur ne répond pas », while `localhost` works. One sentence in §7 (start the server) would help: « Autoriser l'accès » on the private network, and check the network profile.

### F5 [NIT] The iOS ATS guard is a word match on the whole workflow, with no runtime assertion

- Where: `scripts/native-http.test.mjs:25-31`, `ci.yml:237-244`.
- Detail: test 3 passes if the four words appear anywhere in `ci.yml`, a comment included. The CI step never checks its own result. A `/usr/libexec/PlistBuddy -c "Print :NSAppTransportSecurity" "$PLIST"` (or `plutil -extract`) after the loop would fail the job if PlistBuddy exit codes ever behave differently from what the chain assumes.

### F6 [NIT] Residual risk not coverable on Linux: Chromium Local Network Access in WebView2 and Android WebView

- Detail: recent Chromium gates requests from a page to private-network addresses (the Private Network Access / Local Network Access permission). The app origins are `http://tauri.localhost` and `http://localhost`. Both are loopback-named and secure contexts (probe P1: `isSecureContext` true, `crypto.subtle` present, `indexedDB` present). They are served by an interceptor rather than a socket, though, and how WebView2 or Android WebView classify their address space was not tested. I recommend a manual smoke test of the 0.6.0 Windows build against a LAN-IP server before the tag. The human's next retry is exactly that test.

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-083 (option B) | backend-builder | sonnet | F1, F3 | `pnpm --filter @kilo/server test`: a banner test asserts `http://localhost:<port>` is listed first even when LAN addresses exist |
| K-PLT-084 (option B) | frontend-builder | sonnet | F1 | `pnpm --filter @kilo/desktop test`: an installer test where `pair` returns `insecure` for a LAN URL shows the `insecure` reason and a working « pair with localhost » path. e2e `installer.spec.ts` stays green |
| (alternative, option A) K-PLT-083A | backend-builder | sonnet | F1 | `pnpm --filter @kilo/db test`: `assertSecureServerUrl` accepts `http://10.x`, `http://192.168.x`, `http://172.16-31.x`, `http://169.254.x`, `http://*.local` and still rejects `http://kilo.example`. Desktop `pairing.test.tsx` is updated, and the install guide §11 sentence is changed by the orchestrator's doc owner |
| orchestrator | orchestrator | opus | F1 | `docs/plans/post-mvp-checklist.md` M6-6 matches the chosen option, and the K-PLT-082 brief's « pairing and sync » claim is corrected |
| K-PLT-085 | build-agent | haiku | F2, F5 | `node --test scripts/*.test.mjs`. Keep one ATS key per the decision in F2, add a PlistBuddy `Print` assertion after the loop, and have test 3 ignore comment lines |
| (doc) | build-agent | haiku | F4 | `pnpm exec prettier --check docs/pilot/install.md`. One firewall sentence in §7 |

## Probes run

- P1, the installer under the real Tauri CSP in Chromium. Setup: built `apps/desktop/dist` and served it from a scratch Node static server that sends `Content-Security-Policy` equal to `tauri.conf.json`'s CSP. Chromium (`/opt/pw-browsers/chromium`, Playwright library, no install) was launched with `--host-resolver-rules=MAP tauri.localhost 127.0.0.1:<port>`, so the page origin is exactly `http://tauri.localhost`. The server was `apps/server/dist/main.js` in setup mode (no `KILO_DATABASE_URL`) on port 3999, reached by its non-loopback address `http://192.0.2.2:3999`, the same shape as the human's case. In the UI I clicked « Installer le serveur du magasin », filled the address and the setup token, then « Continuer ».
  - New CSP: environment `isSecureContext: true`, `crypto.subtle` present, `indexedDB` present. `fetch('/setup/status', {x-kilo-setup-token})` returned `200 {"configured":false,"version":"0.6.0","setupTokenRequired":true}`. The UI moved to step 2 « Base de données ». No CSP or CORS console errors.
  - Old CSP (`connect-src … https:` only): `TypeError: Failed to fetch`. The console shows « Connecting to 'http://192.0.2.2:3999/setup/status' violates the following Content Security Policy directive: "connect-src 'self' ipc: http://ipc.localhost https:" ». The UI showed « Le serveur ne répond pas. Vérifiez l'adresse et que le serveur est démarré. » This reproduces the human's report exactly.
- P2, the rest of the HTTP surface under the new CSP from the same origin. `POST /setup/precheck` with `content-type: application/json` and `x-kilo-setup-token` (preflighted) returned `200` with the expected `ECONNREFUSED` item. `GET /v1/stores/S/events` with `authorization: Bearer …` (preflighted) returned `401 unauthorized`, so it was readable cross-origin. `GET /health` returned `200`. No CSP or CORS violations. The rest of the CSP was also checked: the built bundle has no `Worker`, `WebAssembly` or `eval`, so `default-src 'self'` does not block anything. `createObjectURL` is used only for an anchor download (`src/lib/download.ts`), which is not covered by `connect-src`. Local storage is IndexedDB, not wasm SQLite. Tauri capability `core:default` is enough because the app uses `window.fetch`, not the Tauri HTTP plugin.
- P3, CORS preflight with curl for origins `http://tauri.localhost`, `http://localhost`, `capacitor://localhost`, `https://tauri.localhost`, requesting headers `content-type,x-kilo-setup-token,authorization`. All got 204, echoed the origin and allowed `authorization, content-type, x-kilo-setup-token`. These headers cover everything the app sends: `installer/api.ts:69-72`, `db/sync/transport.ts:113,146`, `db/sync/pairing.ts:20`.
- P4, mutations of `native-http.test.mjs` (five reverts): each fails the intended test. See criterion 4.
- P5, Capacitor 9 internals read in `node_modules/@capacitor/cli`. `cleartext` is applied on every `cap sync android` through `network_security_config.xml`, and `androidScheme` is still a supported option (`declarations.d.ts:588`).
- After the probes I stopped my server and static servers by pattern on my scratch paths. `git status` was clean.

## Open questions for the human

- F1: should tills on other machines reach the store server over plain `http://` on the LAN (option A, which extends M6-6 to pairing and sync, so bearer tokens travel unencrypted on the store network)? Or does HTTPS stay mandatory for remote tills (option B: only the server machine pairs over `http://localhost`, as install guide §11 says today)? Whichever you choose, the immediate workaround for your test is to type `http://localhost:3000` in the installer when the app runs on the same PC as the server.
