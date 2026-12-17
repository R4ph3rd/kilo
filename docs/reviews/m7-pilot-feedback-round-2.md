# Review: m7-pilot-feedback, round 2

- Reviewer: reviewer (opus)
- Branch: `kilo/m7-pilot-feedback` against `b6f8399`; round-2 delta `88c5f25..eb80e07`
- Commit reviewed: `eb80e07` (Merge K-PRC-020)
- Date: 2026-12-17

## Verdict

APPROVE

Every round-1 finding is closed or resolved by an orchestrator decision, and all suites, e2e, smokes and probes pass. Two new MINOR findings come from the graceful-stop change and the launcher docs. Neither breaks an invariant or the pilot flow; they are follow-ups.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | 6 packages |
| `pnpm exec prettier --check .` | pass | |
| `@kilo/core` test | pass | 692 |
| `@kilo/db` test | pass | 482, 1 skipped (as before) |
| `@kilo/server` test, PostgreSQL | pass | 366, 2 skipped (as before); includes the packaged `--launcher` stop with exit 0 |
| `@kilo/design-system` test | pass | 417 |
| `@kilo/server-launcher` test | pass | 16 |
| `@kilo/desktop` test | pass | 470 |
| `cargo test` in `apps/server-launcher/src-tauri` (scratch copy, target dir outside the repo) | pass | 9 tests, including `stop_line_lets_the_child_exit_by_itself` and `stuck_child_is_killed_after_the_grace_period` |
| `uv run pytest` | pass | 174 |
| `node --test scripts/*.test.mjs` | pass | 21 |
| `node scripts/check-workflows.mjs` | pass | 3 files |
| `pnpm --filter @kilo/server package` + `scripts/smoke-server.mjs` | pass | `smoke ok: version 0.0.2 on linux` |
| `prepare-launcher-resources.mjs --platform linux-x64` (scratch) + `smoke-launcher.mjs` | pass | `launcher smoke ok`, exit 0 after `stop` |
| Playwright e2e (config copy, port 4191, `--trace off`) | pass | 31 passed, 1 skipped: M5 C, because of the shared cluster's leftover `kilo_app` role, as in round 1. Includes the new K-RCV-010 spec |
| GitHub Actions, run 49991722555 on `eb80e07` | success | `checks` and `e2e` success; build jobs skipped for a branch, as designed. The three previous runs (`93b95cc`, `efb571b`, `1064420`) were cancelled because later pushes superseded them |

## Round-1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| F1 [MAJOR] iOS cannot finish the mobile setup | closed | `MobileSetupPanel.tsx` now shows the server address, the one-time code and the full setup text (read-only field) with « Copier le texte ». Test `pairs from the pasted text on a device without BarcodeDetector (iOS), as mobile` checks that the scan button is absent, the pasted text pairs, and the stored role is `mobile`. The guide (`install.md`, « Application mobile ») now names the real fields and the iOS route |
| F2 [MINOR] raw saved address in the mobile request | closed | the request and the QR use `normalizeServerUrl(syncSettings.url)`; an unparsable address gives `fault` and no request is sent |
| F3 [MINOR] CHANGELOG | closed | « 20 remarques »; M7-3 now matches the checklist and says the label is neither shown at the till nor printed; M7-4 to M7-7 listed |
| F4 [MINOR] delivery detail cost column off-screen | closed | 3 columns (product with lot and DLC/DDM under the name, quantity, purchase price excl. VAT); e2e `K-RCV-010` asserts no horizontal overflow at 1280 px; its screenshot shows every figure |
| F5 [MINOR] install guide vs launcher | closed | the guide mentions a single code; adds a « Règle d'usage du serveur du magasin » (the window must stay open, reopen after each restart, start at login deferred as M7-7). Wording issue: see R2-F2 |
| F6 [NIT] inert closure rows focusable | closed | `onRow`/`rowLabel` removed from `ClosureHistory`; the « Détails du Z » button is the only control |
| F7 [NIT] SIGKILL stop | closed | `stop\n` on stdin (EOF also stops), then kill after 5 s (`stop_child`); `stop_server` is async so the window does not freeze. When the launcher process dies, stdin hits EOF and the server stops instead of being orphaned |
| F8 [NIT] QR store not cross-checked | closed | `pair(url, code, expectedStoreId)` returns `storeMismatch` before storing anything (test `refuses a /pair answer for another store than the QR, storing nothing`) |
| Question 1 (Prix landing tab) | decided | Prix opens on « Saisie manuelle et étiquettes », now the first tab (`PricingScreen.tsx`); `#/prices/review` still opens the queue (`pricing.test.tsx`) |
| Question 2 (auto start) | decided | the window starts the server on open with the remembered port (`launcher_settings`, `launcher.json` in the launcher's app data); confirmed in mock mode: the badge reads « Installation à terminer » with no click. Start at login is checklist M7-7 |
| Question 3 (gear per row) | kept | |

## Invariants

The round-2 changes do not touch business writes, the register, pricing, FEFO or receiving rules. The status of invariants 1 to 10 is unchanged from round 1 (all ok).

- Invariant 10: `storeMismatch` stores nothing. Stopping the server deletes nothing.
- Invariant 2: a stopped server leaves the tills selling offline, as the guide says.

## Findings

### R2-F1 [MINOR] In launcher mode a closed stdin stops the server at once, silently, and `platform.md` still says « behaves as usual »

- Where: `apps/server/src/main.ts:89-102` (`watchStopRequests(process.stdin, ...)`), `apps/server/src/launcher.ts:99-117`, and `docs/modules/platform.md:112`.
- Reproduction, on the packaged server in a scratch config:
  - `PORT=4311 KILO_CONFIG=<tmp> node dist/main.js --launcher < /dev/null` exits 0 within the first second, right after its status line.
  - `KILO_LAUNCHER=1 node dist/main.js < /dev/null` does the same.
  - The same command without the flag keeps running (timeout reached).
- Expected: the stdin stop channel is documented in the launcher-mode contract. Better, a closed or null stdin at start is not taken as a stop request, or at least a line explains the exit.
- Actual: anyone running the server under a service manager or a container without stdin and with `KILO_LAUNCHER=1` gets a clean exit 0. A restart-on-failure policy will not bring it back. Kilo Serveur itself is not affected: it pipes stdin, and the smoke and `package.test.ts` prove the graceful stop.
- Suggested fix (backend-builder): document the stdin `stop`/EOF rule in `platform.md` « Launcher mode ». Optionally log `stdin closed: stopping` before exiting, and ignore EOF when stdin was never a pipe (`fs.fstatSync(0).isFIFO()`).

### R2-F2 [MINOR] The guide says « Arrêter » asks for confirmation; it does not

- Where: `docs/pilot/install.md:40-42` (« Fermer la fenêtre (ou toucher « Arrêter ») arrête le serveur proprement, après confirmation »), and `apps/server-launcher/src/App.tsx:128`.
- Reproduction: Kilo Serveur in mock mode, then click « Arrêter le serveur ». The badge goes to « Arrêté » with no dialog. Only closing the window asks « Arrêter le serveur et quitter ? ».
- Expected: the guide and the UI agree. Either the sentence says the confirmation applies to closing the window, or the stop button asks too.
- Suggested owner: build-agent for the guide (one sentence), or frontend-builder if the human wants the confirmation on the button as well.

## Probes run

- Closed stdin in launcher mode, with `--launcher` and with `KILO_LAUNCHER=1`, versus normal mode (R2-F1).
- Mutation on the packaged dist in a scratch copy, with the stdin watcher disabled: `smoke-launcher.mjs` fails with « launcher did not exit within 10s after stop », exit 1. The CI smoke really checks the graceful stop.
- Kilo Serveur UI in mock mode: auto start on open, port remembered, stop without a dialog (R2-F2). Screenshot `/tmp/claude-0/s/018977975287/scratchpad/shots/R2-L-open.png`.
- Delivery detail at 1280x800 from the K-RCV-010 e2e: the three columns fit.

## Fix tasks (optional, not blocking)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-111 | backend-builder | sonnet | R2-F1 | `platform.md` « Launcher mode » documents the stdin stop; if behaviour changes, a test in `launcher.test.ts`; `pnpm --filter @kilo/server test` |
| K-PLT-112 | build-agent | haiku | R2-F2 | `install.md` wording matches the UI; `pnpm exec prettier --check docs` |

## Open questions for the human

- Should « Arrêter le serveur » in Kilo Serveur also ask for confirmation, like closing the window? Today it stops at once, and the tills switch to offline.
