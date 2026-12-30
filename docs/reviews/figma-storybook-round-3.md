# Review: figma-storybook, round 3

- Reviewer: reviewer (opus)
- Branch: `kilo/figma-storybook` against the round-2 commit `339caa4` (13 commits), base `origin/main`
- Commit reviewed: 3275a71 (« Merge K-PLT-161 »)
- Date: 2026-12-30

## Verdict

REQUEST_CHANGES

The code is ready. All nine round-2 findings are closed in code, every local suite passes, and the new code has only MINOR and NIT findings. One item still blocks: GitHub CI has not passed on HEAD, so the Figma check has never run on the runner (F1, still open from round 2). This time the cause is infrastructure. The `postgres:17` service image from `public.ecr.aws` fails with « Data limit exceeded », and this keeps happening (4 of the last 6 runs on this branch). Moving the image to another registry is a build-agent task. A green run, with « Figma files are up to date » green, is enough to approve.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | no lockfile change in this round |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` (PostgreSQL env set) | pass | core 771, design-system 763 (112 files), db 544 (+1 skipped), server 581 (+2 skipped), store 47, desktop 581, server-launcher 22. `package.test.ts` « packaged server » ran (not skipped), new token case included |
| `node --test scripts/*.test.mjs` (PostgreSQL env set) | pass | 47/47, including the two signal tests (SIGINT 130, SIGTERM 143) |
| `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node scripts/package-figma-plugin.mjs --check` | pass | 2 min 27 s, « generated Figma files are up to date ». `git status` is clean afterwards. No « non suivis » warning |
| store Playwright (`CI=1`, `--trace off`, pre-installed Chromium) | pass | 28/28 |
| desktop Playwright (same, PostgreSQL env set) | pass | 40 passed, 1 skipped (M5 C, environment skip as in round 2) |
| GitHub CI, run 52662781144 on 3275a71 (HEAD) | fail (infra) | `checks`: « Initialize containers », `docker pull public.ecr.aws/docker/library/postgres:17` gives « Data limit exceeded » 3 times. Everything after it was skipped |
| GitHub CI, run 52662690765 on 6d63127 | cancelled | replaced by the push of 3275a71 during `prettier` |
| GitHub CI, run 52661824421 on 32f546f | fail (infra) | `checks` green (K-PLT-158 included). `e2e`: same Data limit error, so « Figma files are up to date » was skipped |
| GitHub CI, run 52660308524 on 339caa4 | fail (infra) | `checks` green. `e2e`: same Data limit error |
| `uv run pytest` | not run | no analytics change |

## Round-2 findings

| Round 2 | Status | Evidence |
| --- | --- | --- |
| F1a MobileScan flake | closed in code | `MobileScan.test.tsx:111-112` seeds and awaits one event. Probe: with `append` delayed by 400 ms (scratch vitest config outside the repo), the new file passes 16/16. The round-2 version of the file fails in the same setup with `expected 0 to be greater than 0`, so the probe still detects the old bug. |
| F1b TicketLine flake | closed in code | `TicketLine.test.tsx:220-221` waits for the first action to have focus. Probe: rAF replaced by `setTimeout(cb, n)` for n = 0, 1, 3, 5, 8 to 16, 20, 25 ms. The new test passes every time. The round-2 test fails at 12 ms on this host. |
| F1 CI green with the Figma step | **open** | No run on GitHub has reached the step yet (see F1 below) |
| F2 `KILO_DEVICE_TOKENS` leak | closed | `dist/main.js` with a broken token map prints one French line, without the token, in plain and launcher mode. The unit tests cover 8 forms and check that no `cause` is set. `package.test.ts` checks that no 3-character substring of the value reaches stderr. |
| F3 `PORT`, `KILO_TRUST_PROXY` | closed | `PORT=abc` and `KILO_TRUST_PROXY=maybe` each print one French line |
| F4 untracked files | closed | Probe in a git copy of the inputs: adding `src/notes.md` leaves the fingerprint at `3627eb14…` (same as the committed `meta.sources`), and `untrackedInputs` lists the file. A tracked edit changes it. |
| F5 root `package.json` | closed | Probe: adding a root script leaves the fingerprint as it is. Changing `version` changes it. |
| F6 plugin address | closed | `code.src.js:652-670`, checked in `figma.ui.onmessage` before `run`, so before the confirmation and before anything is written. Tests on the fake API check that a rejected address writes no variable, page or plugin data. Results of the probe are listed below. |
| F7 interrupted `--check` | closed for SIGINT and SIGTERM | Real `--check` interrupted with SIGINT after 125 s, while Chromium was running: exit 130, tree clean, no `generate.mjs` or Chromium process left. SIGHUP is not handled (F2 below). |
| F8 Figma step hides e2e | closed | `ci.yml:163-166`: last step, `if: !cancelled() && steps.browser.outcome == 'success'` |
| F9 nits | closed | Date rule (`date.mjs:30-48`), the viewport size taken from the story parameters (`generate.mjs:109-129`, and a test checks that the Till variant is 1280 px), and task IDs removed from page names (`docs.mjs:11-12`, tested) |

## New code

### Secret redaction (K-PLT-159)

I audited every `console.*`, `reporter.*` and `log.*` in `apps/server/src` (non-test files):

- `main.ts`. `readStartupEnv` runs first. Messages from `startup-env.ts`, `auth.ts`, `hosted.ts`, `static-storybook.ts` and `erasure.ts` never interpolate the value. `checkDatabaseUrl` rethrows only file-system errors (`syscall` set: an `sslrootcert` path, probed: `ENOENT: … open '/nope/ca.pem'`, no URL). It throws its own message outside the `catch`, so there is no `cause`. `ConfigSyntaxError` gives only the path (probed in plain and launcher mode).
- Paths left with an English stack trace, but no secret:
  - an unparsable `databaseUrl` in `kilo-server.json` (probed): `pg-connection-string` prints `input: '*****REDACTED*****'`, and launcher mode gives `Invalid URL`;
  - an unreachable database (`ECONNREFUSED`).
  - See F3.
- `pair.ts`: `checkRequestSecrets` catches the two inputs that `fetch` and `Headers` would quote back (a token with a newline or a non-Latin-1 character, and a URL with credentials or an unparsable URL) before `fetch`. A server error gives only the status code.
- `backup.ts` and `restore.ts` print `err.message`. The `pg` URL errors there are `Invalid URL`, with no input.
- `app.ts:598-600` and `ordering.ts:125` log `err` objects through Fastify. They are unchanged in this round and do not touch env or config values.
- The setup banner prints the setup token on purpose (unchanged, documented).

### Signals and the process tree (K-PLT-160)

- The generator runs in its own process group (`detached`, stdin ignored, so the group is not suspended). On SIGINT or SIGTERM, `stopTree` sends the signal to the group, waits up to 5 s, then sends SIGKILL, waits up to 10 s in total, and returns only when no process of the group is left. The committed files are then written back, and the process exits with 128 + n. A signal received after the generator has ended (during the comparison or the zip) is caught by the outer `finally`. A second Ctrl-C is absorbed, because the handler stays installed until the files are restored.
- The test stands in a fake `pnpm` with a grandchild that writes late, and checks after 2.5 s that nothing survived. This reproduces the real failure mode.
- Gap: with its own group, the generator no longer gets the terminal's SIGHUP (F2, probed).
- Windows: `taskkill /t /f` is fired but not awaited (NIT, F5). CI and the release job run on Linux.

### `git ls-files` and the fallback (K-DSY-048)

- `.git` is looked for at the root only, which handles a worktree (`.git` is a file there) and a parent repository. A tracked file that is deleted from the tree is dropped. Skipped names are applied per path segment, the same as the walk. A probe on a tracked-only copy without git gives the same fingerprint as git on this tree, so the two modes agree on a clean checkout.
- If git exists but fails (probed with a broken `.git`), the code walks the directories without a warning, and untracked files count again. This is documented in FIGMA.md and CI.md. On CI the checkout is clean, so both modes give the same result.

### The date rule in CI

- `--check` and the release job pass `meta.date` back through `KILO_FIGMA_DATE` (`package-figma-plugin.mjs:121,135`), and `generatedDate` returns the override before calling git. CI never computes the date, so a shallow clone does not matter.
- Probe: `git clone --depth 1` and then `generatedDate` without an override gives the HEAD date (2026-12-30), and with the override it gives the override. The committed `meta.date` is 2026-12-30, the date of the last input commit. The fingerprint in the shallow clone matches the committed one.

### Plugin address

The results of the probe are below (`originOf` taken from `code.src.js`).

Accepted and normalised:
- the empty string;
- `kilo.example.fr`, and the same with a scheme, upper case or a trailing `/storybook/`;
- `HTTP://localhost:3000`;
- `192.168.1.10:3000`;
- `épicerie.fr`;
- a sub-path (`kilo.fr/app/storybook//` gives `https://kilo.fr/app`).

Rejected:
- a space;
- `https//…`;
- `ftp:` and `javascript:`;
- user info;
- `?` and `#`;
- a bare word;
- `[::1]`;
- `<`;
- a NUL character.

Small leftovers are in F4.

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | not applicable | no event write path changed. The MobileScan test now seeds through `createKilo`, the normal append path. |
| 2 | Sale never waits on the network | not applicable | no till change. Desktop e2e green. |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | only a test file changed under `apps/desktop/src/` |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No deletion added. `--reset-config` still renames. The plugin's page removal is unchanged, and an invalid address now stops the run before anything is touched. |

## Design system

- `apps/desktop/src/` changed in one test file only, so the grep for hardcoded visual values has nothing new to check.
- `ui.html` is the Figma plugin iframe and not product UI. Its new `#invalid` rule follows the file's existing plain CSS.
- No new component. INDEX.md and RULES.md need no change.

## Boundaries

| Commit | Agent | Files | In paths |
| --- | --- | --- | --- |
| f44a694 K-PLT-159 | backend-builder | `apps/server/src/*`, `docs/modules/platform.md` | yes, with the module doc as in rounds 1 and 2 |
| eb7b3f2 K-PLT-158 | frontend-builder | `apps/desktop/src/features/installer/MobileScan.test.tsx` | yes |
| 4aad45c, ecdd0d8 K-PLT-160 | build-agent | `.github/`, `scripts/`, `docs/harness/CI.md`, `docs/pilot/hosting*.md` | yes for `.github/` and `scripts/`. The two docs follow the precedent of rounds 1 and 2 (see F6). |
| 884f5af K-DSY-047, 9fb3bff K-DSY-048 | design-system-agent | `packages/design-system/**`, `docs/design-system/FIGMA.md` | yes |
| b51081a K-PLT-161 | build-agent | `docs/harness/CI.md` | same precedent |

There is no reach-through across modules. `startup-env.ts` imports `parseTrustProxy` from `app.ts` and `DeviceTokens` from `auth.ts`, both in the same package.

## Findings

### F1 [BLOCKER] CI has still never passed with the Figma check, now because of the postgres image registry

- Where: `.github/workflows/ci.yml:30` and `:104` (`image: public.ecr.aws/docker/library/postgres:17`)
- Reproduction: see runs 52662781144 (HEAD, `checks`), 52661824421 and 52660308524 (`e2e`), and 52623043407 in round 2. Each one fails at « Initialize containers » with `Error response from daemon: error from registry: Data limit exceeded`, three tries each.
- Expected: a green `checks` and `e2e` run on `kilo/figma-storybook`, with « Figma files are up to date » green. That is the first evidence that the digest holds between Chromium 153 on the runner and Chromium 158 here.
- Actual: the step has never run on the runner. The code fixes for both round-2 flakes are verified locally, and `checks` was green on 339caa4 and 32f546f.
- The error recurs: 4 of the last 6 runs on this branch, at 22:00, 02:15, 02:25 and 02:26 UTC. The 6d63127 run was cancelled, and the others failed for other reasons. ECR Public limits how much anonymous clients can pull per source IP, and GitHub-hosted runners share IPs. So this will keep happening at random and has nothing to do with this branch. Re-running the job may pass, but it does not fix the cause.
- Recommendation (build-agent), in order of preference:
  - a) Pull the image from `mirror.gcr.io/library/postgres:17`. This is Google's pull-through cache of Docker Hub's official images. It needs no credentials and is not under the ECR quota.
  - b) Pull from Docker Hub with `credentials:` (`DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` secrets). Authenticated pulls have much higher limits. This needs a human to create the secrets.
  - c) Drop the service container and start a PostgreSQL 17 from apt in a step. This is slower, but no registry is involved.
  - Update the image in CI.md (`docs/harness/CI.md:9`) at the same time. `deploy/compose.yaml` pulls `postgres:16-alpine` and `caddy:2-alpine` from Docker Hub, and `deploy-kit` has been green, so that job needs no change.
- Owner: build-agent (fix), orchestrator (re-run and confirm).

### F2 [MINOR] Closing the terminal leaves the generator running, and it rewrites the files after `--check` is gone

- Where: `scripts/package-figma-plugin.mjs:26` (`SIGNALS = ['SIGINT', 'SIGTERM']`), with `detached: true` at `:69`
- Reproduction: start `--check`, wait 40 s, then `kill -HUP <pid>`. The script dies with status 129 and does not restore the files. `sh -c node figma/generate.mjs`, `node figma/generate.mjs` and 13 Chromium processes keep running. About 100 s later they write `kilo-ds.json` and `code.js` (the mtime is the time of the write).
  - On this host, the bytes equal the committed ones, so the tree stays clean.
  - On a machine whose Chromium measures differently, the regenerated files stay in the tree. That is the F7 outcome from round 2.
- Expected: a closed terminal or a dropped SSH session restores the files, like Ctrl-C does.
- Actual: before K-PLT-160, the generator was in the terminal's process group, so SIGHUP killed it too. Now that it is detached, only the parent gets the signal.
- Owner: build-agent.
- Fix: add `'SIGHUP'` to `SIGNALS` (exit 129), and add a test case next to the SIGINT and SIGTERM ones. Optionally, on `process.on('exit')`, also send SIGKILL to the group as a best effort.

### F3 [MINOR] An unparsable or unreachable database URL from `kilo-server.json` still stops the server with an English stack trace

- Where: `apps/server/src/main.ts:79` (`runMigrations`), and `main.ts:187` rethrows anything that is not a `ConfigSyntaxError`
- Reproduction: `KILO_CONFIG` pointing to `{"version":1,"databaseUrl":"postgres://kilo:pw#x@localhost/kilo"}` prints `TypeError: Invalid URL` and a stack trace. The input is shown as `*****REDACTED*****` (redacted by `pg-connection-string`), so nothing leaks. A database that cannot be reached prints `Error: connect ECONNREFUSED` and a stack trace.
- Expected: the env variables now get one French line, and the config file could get the same.
- Actual: the installer writes the URL through the `URL` setters (`setup.ts:98-101`), so you only get here by editing the file by hand. There is no secret in the output. Not a regression.
- Owner: backend-builder.
- Fix: optional. Run `checkDatabaseUrl` on `fileConfig.databaseUrl` and `migrationDatabaseUrl` with a message that names the file. Leave runtime connection errors as they are.

### F4 [NIT] Address validation leftovers

- Where: `packages/design-system/figma/plugin/code.src.js:652-669`, and the test `plugin.test.mjs:193`
- An address without a scheme gets `https://`, including `localhost` and LAN IPs (`localhost:3000` gives `https://localhost:3000`, and the test asserts it). A Kilo server on the store network speaks plain http, so those links do not open. FIGMA.md's example does spell out `http://localhost:3000`.
- `kilo.fr:99999` (port above 65535) and `kilo..fr` are accepted. If Figma checks `documentationLinks` URIs, a port above 65535 could make the run fail after the pages have been emptied. This needs a typo.
- Owner: design-system-agent.
- Fix: default to `http://` for `localhost` and IPv4 hosts, reject ports above 65535 and empty labels, and update the test.

### F5 [NIT] Smaller points

- Windows interrupt: `stopTree` (`package-figma-plugin.mjs:49-51`) starts `taskkill` without waiting for it, so the files can be restored before the tree is dead. Owner: build-agent. Fix: wait for `taskkill` to exit.
- `readTrustProxy` (`startup-env.ts:42`) builds a whole Fastify instance only to validate the address list. It works and is not leaked, but `proxy-addr`'s `compile` (already a Fastify dependency) or a comment on the cost would be lighter. Owner: backend-builder.
- An empty `PORT=` gives port 0 (`startup-env.ts:53`), which means a random port. This is old behaviour and is documented in `platform.md`, but a hosting panel that leaves the field empty gives a server that cannot be reached, with no message. Owner: backend-builder. Fix: treat an empty value as unset.
- `runPair` still throws `KILO_ADMIN_TOKEN is not set` in English (`pair.ts:61`), next to the new French messages. Owner: backend-builder.

### F6 [NIT] Doc ownership is not written down

- `docs/modules/platform.md` (edited by backend-builder), and `docs/harness/CI.md` and `docs/pilot/*.md` (edited by build-agent), are in nobody's path list in `CLAUDE.md` or `.claude/agents/*.md`. Rounds 1 and 2 accepted this, and the edits match each task. Owner: orchestrator, who should ask the human whether to add these docs to the roster.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-162 | build-agent | haiku | F1 | change both `postgres:17` service images in `ci.yml` (recommended: `mirror.gcr.io/library/postgres:17`) and CI.md, then `pnpm exec prettier --check .github docs/harness` |
| orchestrator | orchestrator | none | F1 | after the merge, a GitHub CI run on `kilo/figma-storybook` with `checks` and `e2e` green, including « Figma files are up to date ». If that step fails, its section and component list goes to build-agent (K-PLT-156). |
| K-PLT-163 (optional) | build-agent | haiku | F2, F5 (Windows) | `node --test scripts/package-figma-plugin.test.mjs`, with a new SIGHUP case exiting 129 and the files restored |

F3 to F6 are optional. Only F1 blocks approval, and it needs no product code change.

## Probes run

- Server `dist/main.js`, plain and launcher mode:
  - Broken `KILO_DEVICE_TOKENS`, `KILO_TRUST_PROXY=maybe`, `PORT=abc`, and `KILO_DATABASE_URL` or `KILO_MIGRATION_DATABASE_URL` with an unencoded `#` or `/` in the password: one French line each, no value.
  - `sslrootcert` pointing to a missing file: `ENOENT` with the path only.
  - Broken JSON in `kilo-server.json`: the path only.
  - A bad `databaseUrl` in the config file, and a database that cannot be reached: English stack trace, input redacted (F3).
- MobileScan with `append` delayed by 400 ms: the new test passes. The round-2 test fails as in CI. I copied the old test into the tree for the run and removed it at once. `git status` was clean afterwards.
- TicketLine with rAF set to 0 to 25 ms: the new test passes at every value. The round-2 test fails at 12 ms. Same temporary copy, removed.
- Fingerprint:
  - A tracked-only copy without git and the same copy with git both match the committed `meta.sources`.
  - An untracked file changes nothing and is listed.
  - A root script changes nothing. `version` and a tracked edit change the fingerprint.
  - A broken `.git` falls back to the walk.
- Date: a `--depth 1` clone gives the HEAD date without an override, and the override with one. The fingerprint there matches.
- Real `--check`:
  - a full run passes, and the tree is clean;
  - SIGINT at 125 s: exit 130, the tree is clean, no survivors;
  - SIGHUP at 40 s: the generator and Chromium survive and write the files about 100 s later (F2).
- `originOf` on 26 inputs, results listed above.
- GitHub job logs for runs 52662781144, 52661824421 and 52660308524: the same ECR « Data limit exceeded » each time.

## Open questions for the human

- F1: is a credential-free mirror (`mirror.gcr.io`) acceptable for the CI postgres image? Option b needs Docker Hub secrets, which only you can create.
- F6: should `docs/modules/`, `docs/pilot/` and `docs/harness/CI.md` be assigned to agents in the roster?
