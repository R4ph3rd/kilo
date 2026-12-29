# Review: install-simple, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/install-simple against kilo/storefront-ai (4575100)
- Commit reviewed: 8632bac. Fixes checked with `git diff fccd33d..8632bac`, regression pass over `git diff 4575100..8632bac`
- Date: 2026-12-29

## Verdict

APPROVE

F1 to F4 are closed and F5 and F6 are handled. I checked each fix myself: the Windows CI job log, the server tests with two mutations, the desktop unit tests, all 46 desktop e2e specs and the 30 store e2e specs. No BLOCKER and no MAJOR remain. Six MINOR or NIT items follow. None changes an invariant. The one that matters most for the human packet is R2-1: an interrupted trial load still never shows the public-PIN warning.

## Verification run by the reviewer

Logs are in `/tmp/claude-0/s/073107486196/scratchpad/review-install-2/`. Everything ran at 8632bac.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` (both PostgreSQL URLs) | pass | core 845, design-system 739, db 531 + 1 skip, server 605, server-launcher 25, store 90, desktop 668. Same counts as the re-test at 517e66d |
| `node --test scripts/*.test.mjs` | pass | 89 tests: 83 pass, 6 skip (no `pwsh` here) |
| `node scripts/rust-module-tests.mjs` | pass | 6 modules |
| `uv run pytest` (analytics) | pass | 246 passed |
| `pnpm build` | pass | |
| `node scripts/check-workflows.mjs`, `pnpm site:check` | pass | |
| Playwright desktop (`VITE_KILO_SIM=1`, both PostgreSQL URLs, `--trace off`, config copied outside the repo) | pass 46/46 | My first run, without the database URLs, skipped 7 specs. I reran with the URLs and all 46 passed. install journey: first pull 24.5 s; offline sale on the second till: add line 9 ms, ticket 259 ms |
| Playwright store (config copied outside the repo) | pass 30, 2 skips | The 2 skips are the intentional mobile ones. The re-test had not run this suite |
| GitHub CI `windows-install`, run 52550191549 (bdfb5c1), job 162597176717 | pass | I read the job log myself (see F1 below) |
| GitHub CI push run 52554127137 (0aa88e5) | pass | `checks` and `e2e` only. The Windows jobs are skipped on push |
| `cargo check` / Tauri build | ENV | GTK and WebKit are missing here |

## Status of round 1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| F1 BLOCKER, `makensis` not found | closed | `scripts/build-installer.mjs` `findMakensis` searches `$KILO_MAKENSIS`, then the PATH, then `%LOCALAPPDATA%\tauri\NSIS-<version>` (newest first) and `NSIS`. If none exists it throws and lists every place it tried. The unit test covers the folder CI actually uses, `NSIS-3.13`, and the version order (3.13 before 3.9). Job log for run 52550191549: `makensis: C:\Users\runneradmin\AppData\Local\tauri\NSIS-3.13\makensis.exe`. The VC++ hash `cc0ff0eb…713b` matches the pin, with Authenticode Valid, `O=Microsoft Corporation` and root « Microsoft Root Certificate Authority 2011 ». Then every `ok` line of `test-install.mjs` passes, through « the database folder is still there », « the server configuration is still there » and « install test ok ». The artifact uploads. Every other job of that run is green. Caveat: see R2-3 |
| F2 MAJOR, silent trial with public PINs | closed | (a) Both trial cards now say « Magasin de démonstration … Il ne pourra pas être vidé ensuite ». « Continuer » and « Réessayer » open a `Dialog danger` with `trial.confirm.title` and `trial.confirm.body` before anything is set up. The unit test checks that cancelling sends no request and loads nothing, for both trial kinds. (b) The ready screen shows a warning `Banner` (« Les codes PIN des comptes d’essai sont publics », and advice to use one's own account and change each trial PIN) and the `TrialAccounts` table with name, role and PIN. Unit and e2e tests check 482913 for « Alex Gérant ». After a load cut short, only the accounts actually created are listed. K-PLT-180 shows the same screen when an interrupted load finishes at the next start. The partial-load path is still open (R2-1). The guide was updated by K-PLT-181 |
| F3 MINOR, reusable local-pair secret | closed | `local-setup.ts:126-138,251-267`: the new secret is written to its file before it becomes the valid one. Pairings run one at a time, so a secret is checked and replaced as one step. The tests cover a replay (401), two concurrent calls (exactly one `saveToken`) and a failed write (500, nothing paired, then a retry works). Mutations in a scratch copy: removing `rotateLocalPairSecret()` fails 6 tests, and removing the queue fails the 2 concurrency tests. Probe: 3 uses give 3 × (200, then 401 on replay) and the file stays mode 0600. 10 concurrent calls give one 200. A LAN peer or an `x-forwarded-for` header gets 403, and the secret is not consumed |
| F4 MINOR, « une minute » | closed | The text is now `firstRun.error.locked`: « Réessayez dans {minutes} min. ». The minutes come from `Retry-After` (`lib/lockout.ts`), with 15 min when the header is absent. The same fix covers `settings.sync.pair.error.locked`, `installer.mobile.error.locked` and the installer wait. Tests cover 120 s → 2 min and no header → 15 min. The server sends `retry-after` on every 429 in `local-setup.ts:146`, `app.ts:501,591` and `setup.ts:782`, and CORS exposes it (`cors.ts:16`) |
| F5 MINOR, duplicated I-6 to I-8 | closed | `docs/plans/post-mvp-checklist.md:110-117`: each item appears once. I-13 was added |
| F6 MINOR, build-agent edited a backend path | handled | The plan, under « Review round 1 fixes », records that the edits to `installer-hooks.nsh` and `bundle.windows.nsis` are packaging config owned by K-PLT-162 |
| F7, F8, F9 | open, as agreed | They are unchanged and listed for the packet |

## Acceptance criteria of the fix tasks

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-176 | `windows-install` green, with every `ok` line of `test-install.mjs`. A unit test covers the makensis path really used | yes | Job 162597176717 log; `build-installer.test.mjs:75-119` |
| K-PLT-177 | (a) the trial is confirmed and its card says it cannot be undone; (b) the ready screen lists the trial accounts and PINs; (c) the real lock-out wait is shown | yes | `firstRun.test.tsx` new cases; e2e `first-run.spec.ts` « trial store »; `pairing.test.tsx`, `MobileScan.test.tsx`, `installer.test.tsx` |
| K-PLT-179 | The local-pair secret is rotated after each successful use | yes | `local-setup.test.ts` 3 new cases × 2 repositories; mutations above |
| K-PLT-180 | The resumed trial load shows the accounts and the PIN warning | yes, except the partial path (R2-1) | `firstRun.test.tsx` « loads it at the next start, lists the public PINs »; e2e « a trial load cut short » |
| K-PLT-181 | The guide covers the trial wording, the PIN warning and the lock-out wait | yes, with two wording slips (R2-4) | `docs/guide/installation.md:59-67,151-157` |
| K-PLT-182 | `platform.md` says the local-pair secret works once | yes | `docs/modules/platform.md:207-208` |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Round 2 adds no event type and no write path. The trial accounts are still created by `loadPilotDataset` through `createUser` events. `trialAccounts` (`finish.ts:406-417`) only reads `listUsers` |
| 2 | Sale never waits on the network | ok | e2e install journey: the second till sells with the main computer off (9 ms per line, 259 ms per ticket). The new `TrialResumeGate` « accounts » screen appears only after a load that completed. Without a server, the gate falls through as before (F7 is unchanged) |
| 3 | Frozen price snapshots | not applicable | No price or label code changed |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | Core and pytest pass |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during an open ticket | ok | No change to the sale screen in round 2. e2e M4 (b) passes |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | Every delete call added in `fccd33d..8632bac` is in `local-setup.test.ts:507,513`, on test temp folders. The secret rotation replaces a credential file through a temp file and `rename`; it is not business data. The trial stays a « magasin d'essai » with no way back. That is now disclosed, and the « Repartir de zéro » question stays with the human. The uninstall in the Windows CI run keeps `pgdata` and `kilo-server.json` |

## Design system (round 2 UI)

- New UI uses only indexed components: `Dialog` (`danger`, `confirmLabel`), `Banner tone="warning"`, `DataTable` (through the shared `TrialAccounts`, which replaces the copy in `TrialDatasetPanel`), `ReadyState` (`details`), `Stack` and `Inline`.
- A grep of the added lines under `apps/desktop/src/` finds no hex or rgb colour, no px literal, no inline style, and no raw `button`, `input`, `table` or `dialog`. The only `className` uses are the DS typography classes (`display-lg`, `caption`, `heading`) already accepted in round 1.
- All strings go through `fr.ts` keys. The dead key `installer.error.tooManyUnknown` was removed along with its only use.
- The confirmation is a `danger` dialog, so by default a click on the scrim does not close it and focus starts on « Annuler ».

## Findings

### R2-1 [MINOR] A trial load cut short after its first writes never shows the public-PIN warning

- Where: `apps/desktop/src/features/firstRun/TrialResumeGate.tsx:50-54,94-107` and `fr.ts` `firstRun.resume.partial`.
- Reproduction (code path): the owner confirms a trial and the load starts. The app is then closed or the power cuts before the load ends, while users are written in the first chunk (`pilot-seed.ts:539-555`). On the next start `storeIsEmpty` is false and `state.trialStore` is true, so the gate shows only the `firstRun.resume.partial` banner.
- Expected: the same `TrialPinsNotice` as the other two paths. `trialAccounts` can already list the accounts that were created.
- Actual: « Alex Gérant », manager, PIN 482913, exists and syncs to every till, but this owner is never told its PIN is public. The dialog said only that the trial cannot be undone.
- Why MINOR: it needs an interruption during the load, and the orchestrator already listed it for the packet. Rendering `TrialPinsNotice` in the `failed`/`partial` branch would fix it cheaply.

### R2-2 [MINOR] Replays of a used local-pair secret count as failures and can lock the local till out for 15 minutes

- Where: `apps/server/src/local-setup.ts:140-170` (`admit` and `authorized`, keyed on `req.ip`) together with the rotation at `:251-267`.
- Reproduction (probe `probes/pair.mjs`): 10 concurrent `POST /setup/local-pair` calls with the same secret give `200,401,401,401,401,401,429,429,429,429`. The next call with the fresh secret from the file gets 429 with `retry-after: 900`.
- Expected: a till that retries with a secret read a moment too early is not locked out of its own server.
- Actual: before K-PLT-179 a replay succeeded. Now it counts toward the 5 failures of the loopback address, which every local process shares. The till reads the secret at call time and `FirstRunGate` runs only one pairing at a time, so this needs repeated double triggers. A same-user process could also do it on purpose, but that threat is already accepted (I-1, I-13).
- Why MINOR: there is no realistic path in the shipped UI. Possible fixes: do not count a 401 that matches the previous secret, or keep a separate limiter key for local pairing. Note it under I-13.

### R2-3 [MINOR] The green Windows install run predates the K-PLT-177 to 180 merges

- Where: run 52550191549 ran on bdfb5c1. K-PLT-179 then changed `apps/server/src/local-setup.ts` and K-PLT-177 and 180 changed the desktop. Push runs skip `windows-install` (run 52554127137).
- Risk: low. `test-install.mjs` does not call `/setup/local-pair`. The Windows-specific part of the rotation, a `rename` over an existing secret file, already runs at every start in `publish()`, and the reinstall step of that job covered it.
- Expected before the merge into `main`: one `ci.yml` dispatch at the final head with `windows-install` green. The orchestrator owns this step: no code change is needed, so it is not a fix task.

### R2-4 [MINOR] Two wording slips in the guide

- `docs/guide/installation.md:60` says the dialog title is « Charger le jeu d’essai « vrac » ? » (ou « primeur »). The real title uses `trial.kind.bulk` and `trial.kind.greengrocer`, which give « Charger le jeu d’essai « Épicerie de vrac » ? » and « … « Primeur » ? ».
- `:152` and `:156` show the raw placeholder « Réessayez dans {minutes} min. » to a non-technical reader. Write « Réessayez dans 15 min. » (or « dans … min. ») and keep the explanation.
- Owner: build-agent, at the next guide edit.

### R2-5 [MINOR] Checklist items I-12 and I-13 are out of date

- `docs/plans/post-mvp-checklist.md:116` (I-12) still says the runtime is accepted on its signature alone « while no SHA-256 pin is set ». A pin is now set. The open question has changed: the URL is still the unversioned `aka.ms` link, so each Microsoft release turns `windows-install` and the release red until someone re-pins it.
- `:117` (I-13) says the secret « can mint several manager devices until the server restarts », then « rotated after each successful use ». After K-PLT-179 the remaining risk is different: any process of the same Windows user can read the file and mint one manager device per read, with no journal event (I-5). R2-2 belongs there too.
- Owner: orchestrator.

### R2-6 [NIT] Commit eb20351 is labelled K-PLT-162, not K-PLT-176

- The convention is one commit per task with its own ID. The merge commit 212c242 names K-PLT-176. Traceability holds through the plan note, so this is a NIT.

## Fix tasks

None required: there is no MAJOR or BLOCKER finding. R2-1 and R2-2 can go to the backlog or into the next platform round. The owners' paths stay the same: frontend-builder for R2-1, backend-builder for R2-2. R2-3 is an orchestrator step before the merge into `main`. R2-4 and R2-5 are documentation edits by build-agent and the orchestrator.

## Probes run

- `probes/pair.mjs`, through `buildApp` and `LocalSetup` on the built server:
  - setup: 200;
  - three uses: 200, and the replay of each used secret gets 401;
  - 3 distinct devices; file mode 0600;
  - 10 concurrent calls: one 200 (R2-2 for the rest);
  - a LAN peer with a valid secret: 403, and the secret is not consumed;
  - `x-forwarded-for`: 403;
  - 5 wrong secrets, then the valid one: 429, `retry-after: 900`.
- Mutations in a scratch copy of `apps/server` (`mut/`):
  - removing the rotation fails 6/25 `local-setup` tests;
  - replacing the queue with a direct call fails 2/25.
- Windows CI log, job 162597176717: makensis path, VC++ hash and signature, and the full `test-install.mjs` output (see F1).
- Name match in `trialAccounts`: `loadPilotDataset` (`pilot-seed.ts:541-546`) skips any fixture user whose name matches an existing user, ignoring case and surrounding spaces. Hiding that name from the list is therefore correct. A wizard manager named « Alex Gérant » keeps their own PIN, and no public-PIN manager is created.
- Not probed (ENV): a real Windows install of the round-2 build, the local pairing on Windows, and the `Retry-After` header through the Tauri web view.

## Open questions for the human

- From round 1 F2, still open: should embedded mode get « Repartir de zéro », archiving the trial cluster and never deleting it? Today a trial store stays one for good. That is now disclosed before loading, so the decision can wait.
- Users cannot be disabled or renamed, so the trial accounts can only have their PIN changed. Disabling users needs a new user event (gate on the event model).
- R2-2 with I-13: keep the shared loopback limiter for local pairing, or exempt a replay of the previous secret?
- Merge notes, unchanged: the version is 0.0.3 on this branch and 0.1.1 on `main`; dispatch `windows-install` at the final head (R2-3); existing items I-2 to I-13 and decisions 4 and 5.
