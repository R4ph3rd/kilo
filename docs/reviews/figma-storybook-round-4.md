# Review: figma-storybook, round 4

- Reviewer: reviewer (opus)
- Branch: `kilo/figma-storybook` against the round-3 review commit `b48a836` (6 commits), base `origin/main`
- Commit reviewed: 6d1ee45 (« Merge K-DSY-049 »)
- Date: 2026-12-30

## Verdict

REQUEST_CHANGES

The round-3 blocker is closed. GitHub CI is green on aeb8c21 and on HEAD 6d1ee45, and « Figma files are up to date » is green in both runs. Every local suite passes. One new finding blocks approval. K-PLT-163 promises a startup line « with no URL or password », and `platform.md` states that no address is given when an `@` follows the host. Both claims are false for one class of passwords: a fragment of the password is printed as the « host » (F1, MAJOR). The fix is a few lines in one function. This is not a regression, because the old stack trace printed the same fragment, but the new code and its doc make a promise the code does not keep.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | no lockfile change |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` (both PostgreSQL variables set) | pass | core 771, design-system 775 (112 files), db 544 (+1 skipped), server 588 (+2 skipped, same as round 3), store 47, desktop 581, server-launcher 22 |
| `node --test scripts/*.test.mjs` | pass | 48/48, SIGHUP case included |
| `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node scripts/package-figma-plugin.mjs --check` | pass | « generated Figma files are up to date ». `git status` is clean afterwards |
| store Playwright (`CI=1`, `--trace off`, pre-installed Chromium) | pass | 28/28 |
| desktop Playwright (same, PostgreSQL set) | pass | 40 passed, 1 skipped (M5 C, environment skip as in rounds 2 and 3) |
| GitHub CI run 52667591170 on aeb8c21 | pass | `checks`, `deploy-kit` and `e2e` green, « Figma files are up to date » = success (checked with `gh api …/runs/52667591170/jobs`) |
| GitHub CI run 52670367122 on 6d1ee45 (HEAD) | pass | `checks`, `deploy-kit` and `e2e` green, « Figma files are up to date » = success. The job log shows M5 C passed (not skipped), desktop 41 passed, store 28 passed |
| `uv run pytest` | not run locally | no analytics change. « Analytics tests » green in CI |

## Round-3 findings

| Round 3 | Status | Evidence |
| --- | --- | --- |
| F1 CI never green with the Figma check | closed | `ci.yml:30,104` use `mirror.gcr.io/library/postgres:17`, and CI.md was updated. Two green runs, listed above |
| F2 SIGHUP leaves the generator running | closed | `package-figma-plugin.mjs:27` adds SIGHUP, and a test case was added (`package-figma-plugin.test.mjs:212`). Real probe: `--check`, then `kill -HUP` after 40 s. It exits 129 with « interrupted by SIGHUP, the committed Figma files are restored ». No `generate.mjs` or Chromium process is left. 90 s later the files have not been written again (mtime is the restore time), and the tree is clean |
| F3 English stack trace for a bad config-file URL | closed, with a leak left (F1 below) | `database-startup.ts` and `main.ts:80-104`. Probed in plain and launcher mode, see the probes section |
| F4 plugin address leftovers | closed | `code.src.js:653-693`. `localhost:3000`, `127.0.0.1`, `[::1]` and RFC 1918 IPv4 addresses get `http://`. `kilo.fr:99999`, `kilo..fr`, and a hyphen at the start or end of a label are refused before anything is written (tests at `plugin.test.mjs:180-205`). Small leftovers in F3 |
| F5 Windows `taskkill` | closed | `package-figma-plugin.mjs:51-52` waits for `exit` or `error` |
| F5 `readTrustProxy` cost | closed with a comment | `startup-env.ts:40-41`. Keeping it avoids a new dependency, which is acceptable |
| F5 `PORT=` | documented | `platform.md:68` explains it and says to remove the variable. The behaviour is unchanged. This is acceptable as a documented limit |
| F5 `runPair` in English | closed | `pair.ts:61-62`, tested in `pair-cli.test.ts:34` |
| F6 doc ownership | open (human question) | unchanged. This round, `docs/modules/platform.md` was edited by backend-builder and `docs/harness/CI.md` by build-agent, as before |

## New code

### `database-startup.ts` (K-PLT-163)

- The launcher diagnosis still works. `DatabaseStartupError` carries `code`, `errorCode` reads it, and no `cause` is set. Launcher-mode probes against the local PostgreSQL:
  - wrong password: `"code":"28P01"`, so `describeError` gives pgLogin with reinstall;
  - missing database: `"code":"3D000"`, so dbMissing;
  - closed port: `ECONNREFUSED`;
  - unknown host: `ENOTFOUND`.
  - All four map as before (`server-launcher/src/model.ts:59-63`).
- Source label: I checked the four combinations against `resolveDatabaseSettings` (`config.ts:104-114`): env app URL only, env migration URL only, both, and file with `migrationDatabaseUrl`. The label always names the setting actually used. Probe: a config with a reachable `databaseUrl` and an unreachable `migrationDatabaseUrl` gives `Vérifiez <path> (migrationDatabaseUrl)`.
- The connection is tried once before `runMigrations`. A failure after the connect, such as a migration error, is still raised as is, which is intended.
- Redaction when an `@` is present: the guard works when WHATWG `URL` parses the input, but not when it throws and `pg` still parses it. See F1.

### Plugin address (K-DSY-049)

The regex, `validHost`, `isLocal` and the port check are applied before `run`, as in round 3. `code.js` is regenerated: the fingerprint changed, and CI and the local `--check` agree.

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | not applicable | no event write path changed |
| 2 | Sale never waits on the network | not applicable | no till change. Desktop e2e green locally and in CI |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | nothing under `apps/desktop/src/` changed |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No deletion added. The new startup path only connects and exits. A refused plugin address still writes nothing |

## Design system

Nothing changed under `apps/desktop/src/` or in the components. `ui.html` did not change. INDEX.md and RULES.md need no update.

## Boundaries

| Commit | Agent | Files | In paths |
| --- | --- | --- | --- |
| 0c6dc36 K-PLT-162 | build-agent | `.github/workflows/ci.yml`, `scripts/package-figma-plugin*.mjs`, `docs/harness/CI.md` | yes. CI.md as in earlier rounds (round-3 F6) |
| 38c6f83 K-PLT-163 | backend-builder | `apps/server/src/*`, `docs/modules/platform.md` | yes. platform.md as in earlier rounds |
| 0284135 K-DSY-049 | design-system-agent | `packages/design-system/figma/**`, `docs/design-system/FIGMA.md` | yes |

No reach-through across modules, and no new dependency (`pg` was already a server dependency).

## Findings

### F1 [MAJOR] A password with an `@` and a space can still be printed in part as the database « host »

- Where: `apps/server/src/database-startup.ts:21-30` (`address`). The false claim is at `docs/modules/platform.md:68` (« no address is given when an `@` follows the host »).
- Reproduction:
  ```
  cd apps/server
  KILO_CONFIG=/nonexistent.json PORT=0 KILO_DATABASE_URL='postgres://kilo:Pa@ss w/rd@localhost/kilo' node dist/main.js
  ```
  The same happens in launcher mode (`KILO_LAUNCHER=1`).
- Expected: one French line with no part of the password, such as `… connexion impossible (code ENOTFOUND). Vérifiez KILO_DATABASE_URL.`
- Actual: `… connexion impossible à ss w:5432 (code ENOTFOUND). Vérifiez KILO_DATABASE_URL.` Here `ss w` is a piece of the password `Pa@ss w/rd`.
- Cause:
  - `new URL(url)` throws, because a space is a forbidden host code point. The `catch` then skips the `@` guard and falls through to `pg.Client`.
  - `pg-connection-string` (2.14.1) first runs `encodeURI` when the string holds a space or a malformed `%`. It then parses the string, takes the first `@` as the end of the user info, and decodes the cut fragment as the host.
  - A random probe over 200 000 URLs found 21 leaks, all of this kind. In each one, the password holds an `@`, then a space or a malformed `%` plus a character such as `\`, `[`, `]` or `^`, then `/`, `?` or `#`.
- Not a regression: before K-PLT-163 the stack trace printed `getaddrinfo ENOTFOUND ss w` (checked with `pg` directly). But this task exists to print no password, and its doc now says it never does.
- Owner: backend-builder.
- Fix, either one:
  - Fail closed. In the `catch`, return `undefined` unless the URL starts with `/` (a socket path). Then a URL that WHATWG cannot parse never names a host.
  - Or apply `pg`'s own normalisation (`encodeURI` when `/ |%[^a-f0-9]|%[a-f0-9][^a-f0-9]/i` matches) before the `new URL` check.
- Add `'postgres://kilo:Pa@ss w/rd@localhost/kilo'` and `'postgres://kilo:a@b^c%zz/d@localhost/kilo'` to the `it.each` in `database-startup.test.ts:36-41`.

### F2 [NIT] « inaccessible » for a refused login or a missing database (plain mode)

- Where: `database-startup.ts:49-50`.
- Wrong password (28P01) and missing database (3D000) both read « Base de données inaccessible … connexion impossible à localhost:5432 (code 28P01) ». The launcher maps the code correctly, so only the plain console line is vague.
- Owner: backend-builder. Fix: optional, word 28P01, 28000 and 3D000 separately.

### F3 [NIT] Plugin address leftovers

- Where: `packages/design-system/figma/plugin/code.src.js:661-674` and `:681`.
- `kilo.local:3000` (mDNS, common on a store network) gets `https://`. The user can type `http://`, which is documented in FIGMA.md.
- Accepted although invalid: `kilo.fr:0`, `kilo.fr:00080`, and `999.1.1.1` or `192.168.1.300` (they are taken as names, with `https://`).
- Owner: design-system-agent. Fix: optional. Treat `*.local` as local, reject port 0, and reject dotted-quad hosts with an octet above 255.

### F4 [NIT] Doc ownership (round-3 F6) is still unanswered

Owner: orchestrator, who should ask the human whether `docs/modules/`, `docs/pilot/` and `docs/harness/CI.md` go into the roster.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-164 | backend-builder | sonnet | F1 | `pnpm --filter @kilo/server exec vitest run src/database-startup.test.ts` with the two new URLs. The manual check must show no `ss w`, with `cd apps/server && pnpm build && KILO_CONFIG=/nonexistent.json PORT=0 KILO_DATABASE_URL='postgres://kilo:Pa@ss w/rd@localhost/kilo' node dist/main.js`. Fix `platform.md:68` if the rule changes |

F2 to F4 do not block. They can go to `docs/plans/post-mvp-checklist.md` as follow-ups:

- F2: specific French wording for 28P01, 28000 and 3D000 in the plain console line (backend-builder).
- F3: `*.local` as local, port 0, and dotted quads above 255 in the Figma plugin address (design-system-agent).
- F4: doc ownership in the roster (orchestrator and human).

Once K-PLT-164 is merged and CI is green, a short round 5 limited to `database-startup.ts` is enough.

## Probes run

- `databaseStartupError` from `dist/database-startup.js`, fuzzed with 200 000 random URLs: random special characters in the user and password, 5 host forms and 4 tails. Result: 21 leaks, all of the F1 class. None when WHATWG `URL` parses the input.
- `dist/main.js` with `KILO_DATABASE_URL`, plain and launcher mode:
  - `Pa@ss w/rd` leaks `ss w` (F1);
  - `Pa@ss%zzw?rd` and `Pa@ss/w rd` give no address;
  - `p@ss@127.0.0.1:1` gives `127.0.0.1:1 (code ECONNREFUSED)`;
  - wrong password gives 28P01, missing database 3D000;
  - an unencoded `#` gives the `startup-env` « adresse invalide » line, with `code: null`.
- A config file with a reachable `databaseUrl` and an unreachable `migrationDatabaseUrl`: the line names `(migrationDatabaseUrl)`.
- Old behaviour: raw `pg.Pool` on `Pa@ss w/rd` gives `getaddrinfo ENOTFOUND ss w`.
- `originOf` from `code.src.js` on 18 more inputs, results in F3. `[::2]`, `.kilo.fr`, `kilo.fr.`, `localhost.` and `https://kilo.fr:65536` are refused.
- Real `--check` with SIGHUP at 40 s: exit 129, files restored, no survivors, no later write.
- GitHub job log of the `e2e` job in run 52670367122: M5 C passed, the Figma step is green.

## Open questions for the human

- F4: should `docs/modules/`, `docs/pilot/` and `docs/harness/CI.md` be assigned to agents in the roster?
