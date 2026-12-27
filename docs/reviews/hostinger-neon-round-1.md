# Review: hostinger-neon (release 0.1.1), round 1

- Reviewer: reviewer (opus)
- Branch: kilo/hostinger-neon against origin/main
- Commit reviewed: 63224dc (« Hostinger + Neon: hosting.md points to v0.1.1 »)
- Date: 2026-12-27

## Verdict

REQUEST_CHANGES

The npm-installable package, the Hostinger zip, hosted mode, the pair fix and the guide's Neon SQL all check out, and every suite is green. One MAJOR finding: `KILO_TRUST_PROXY=1` has no effect. The Fastify version in use (5.12.9 in the lockfile, 5.12.10 in the package) fails closed on a numeric hop count, so behind Hostinger every visitor gets the proxy's address. As a result:

- the admin throttle the guide relies on can be triggered by anyone, locking the store's own admin out;
- the public order and sign-up limits become shared by the whole shop.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | exit 0 |
| `pnpm -r typecheck` | pass | exit 0 |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` with KILO_TEST_DATABASE_URL and KILO_TEST_ADMIN_DATABASE_URL | pass | core 771, design-system 681, db 544 (+1 skipped), server 508 (+2 skipped), store 47, desktop 581, server-launcher 22 |
| `node --test scripts/*.test.mjs` with PostgreSQL | pass | 35/35. « packaged server after a hosting install » ran (not skipped): npm ci, npm install, node_modules kept, pnpm install, as shipped |
| `node scripts/release-check.mjs 0.1.1` | pass | « release v0.1.1 can be published » |
| Desktop e2e | not run | no till code changed (only versions) |

## Probes (outside the repo, `/tmp/claude-0/s/018977975287/scratchpad/hn1`)

- **Package and Hostinger zip.**
  - Built the store and `pnpm --filter @kilo/server package --out <scratch>`.
  - Zipped the folder contents at the root without `node_modules`, as release.yml does, then unzipped into a new directory.
  - `npm ci --omit=dev`: ok, 62 packages, and `node_modules/@kilo/core` links to `vendor/kilo-core`.
- **Hosted mode.**
  - `KILO_HOSTED=1` without a database: exit 1 with the English and French message. `KILO_HOSTED=yes`: exit 1 (parse error).
  - With the URLs, started through `app.cjs`: `/health` returns `{"status":"ok"}` and the log shows `PostgreSQL ready, migrations applied: 8`.
  - POST `/setup/status`, `/setup/plan`, `/setup/apply` and GET `/setup/status` all give 404. `/boutique/` gives 200.
- **Neon SQL, simulated on PostgreSQL 16.** Neon's owner was simulated with a non-superuser role that has `CREATEROLE CREATEDB`.
  - The guide's statements, run in its order (renamed roles), all succeed.
  - Without `GRANT kilo_owner TO CURRENT_USER`, `CREATE DATABASE ... OWNER` fails with « must be able to SET ROLE ». The grant step is necessary and correct.
  - The two schema grants succeed when connected to the new database, and the server migrations then run as that owner.
  - Probe roles and database were dropped afterwards.
- **Admin throttle on the running package** with `KILO_TRUST_PROXY=1`.
  - 10 × 401 then 429 (`retry-after: 900`), and the right token from the same address is also refused: this matches the guide.
  - The right token with a **different** `X-Forwarded-For` also gets 429 (see F1).
  - A minimal Fastify app with `trustProxy: 1` reports `req.ip` 127.0.0.1 whatever the `X-Forwarded-For`.
- **SSL warning.** `pg-connection-string` 2.14.1 treats `require` as `verify-full` and prints the quoted warning, so the guide's line is accurate.

## Findings

### F1 [MAJOR] `KILO_TRUST_PROXY=1` (hop count) is ignored: every client behind the proxy shares one address

- Where:
  - `apps/server/src/app.ts:91-98` (`parseTrustProxy` returns `Number(v)`) and the `trustProxy` option passed to Fastify;
  - `fastify/lib/request.js:53-56` in 5.12.9 (lockfile) and 5.12.10 (package): `if (typeof tp === 'number') return function () { return false }`, a deliberate « fail closed » for hop counts;
  - users of the variable: `docs/pilot/hosting-hostinger-neon.md:125, 140-141, 230, 256`; `deploy/compose.yaml` (`KILO_TRUST_PROXY: '1'`, since M9); `docs/modules/platform.md`.
- Reproduction: start the package with `KILO_TRUST_PROXY=1`. Send 10 wrong admin tokens with `X-Forwarded-For: 9.9.9.1`, then the right token with `X-Forwarded-For: 9.9.9.2`. Expected: accepted. Actual: 429 `too_many_attempts`.
- Impact on Hostinger, and on the VPS kit since M9:
  - Any stranger sending 10 wrong tokens locks the store's admin out for 15 minutes, again and again. The guide promises the opposite (lines 140-141 and 230).
  - The per-address public limits become limits for the whole shop: 10 orders per 10 minutes, 5 sign-ups per hour, 20 sign-ins per 15 minutes, 120 reads per minute.
  - The pairing lockout is shared too.
- Why the tests did not catch it: `admin.test.ts` only passes `trustProxy: true`. No test uses the hop count, which is the value both kits use.
- Owner: backend-builder (server), then build-agent for the docs.
- Suggested fix:
  - Map a hop count `n` to an explicit function `(addr, i) => i < n`. This is the proxy-addr semantics Fastify refuses to infer.
  - Document why it is safe here: the server port is not reachable directly, neither on Hostinger nor in the compose kit, where it is unpublished. Alternatively accept `loopback,linklocal,uniquelocal` and recommend it where the proxy address is private.
  - Add a test with `KILO_TRUST_PROXY=1` asserting that two `X-Forwarded-For` addresses are throttled separately and that `req.ip` is the last forwarded entry.
  - Check the guide claims again once fixed.

### F2 [MINOR] `pnpm deploy` ships dependency versions that are not in the lockfile

- Where: `apps/server/scripts/package.mjs`, the lock integrity step. The build log prints « checksum read from the registry » for ajv 8.21.0, fast-deep-equal 3.1.5, fast-json-stringify 7.4.2, fastify 5.12.10, find-my-way 9.11.0 and set-cookie-parser 4.1.1.
- Scenario: the released server runs fastify 5.12.10 and five other versions that the test suite never ran (the repo resolves fastify 5.12.9). Their checksums are taken from the registry at build time (trust on first use). This predates the milestone (`pnpm deploy --legacy`), but K-PLT-145 now detects it and accepts it.
- Owner: build-agent. Suggested fix: force the deploy to the lockfile versions (`--frozen-lockfile`, or fail when a package is missing from `pnpm-lock.yaml`), so the shipped tree is the tested one.

### F3 [MINOR] The guide does not say where to find the store identifier

- Where: `docs/pilot/hosting-hostinger-neon.md:126` (`store-1 (votre identifiant de magasin)`), and the pairing example at `:168` and `:177`.
- Scenario: a store whose tills already use another id, for example after the guided installer, sets `store-1`. The shop then serves the wrong or an empty store, and a till is paired into a second store.
- Owner: build-agent (docs). Suggested fix: say that an already-paired till shows the id in Réglages → Synchronisation (« Identifiant du magasin », `settings.sync.storeIdShown`), that this value must be used in both places, and that `store-1` is for a first install only.

### F4 [MINOR] The server launcher mock still reports 0.1.0

- Where: `apps/server-launcher/src/mock.ts:17`.
- Scenario: the 0.1.0 bump (K-POS-039 brief, item 7) set this mock to the release version. 0.1.1 left it at 0.1.0. There is no behaviour impact; only dev and preview screens are affected.
- Owner: frontend-builder.

## What was checked and found correct

- **Package with npm and pnpm, and from the zip.** `vendor/kilo-core` is declared as `file:`, so npm never looks up `@kilo/core` in a registry. The generated `package-lock.json` (registry URLs and checksums) passes `npm ci`. `node_modules/@kilo/core` stays a real copy, so the unzipped folder runs as is. `app.cjs` works as an entry. The scripts test covers npm ci, npm install, kept `node_modules`, pnpm install and the shipped folder.
- **release.yml.**
  - The `-hostinger.zip` is built from the package root without `node_modules`, and its file list is asserted, with no `node_modules/` entry allowed.
  - `pick` now uses exact names, so `*.zip` no longer matches two files.
  - `SHA256SUMS` covers `kilo-*`, so the new asset is included.
  - The Hostinger smoke leg (Expand-Archive, `npm ci --omit=dev`, `smoke-server.mjs`) runs on both the Linux and Windows matrix entries.
- **Hosted mode.** It is parsed strictly (a typo stops the server). Without a database the server exits with status 1, or throws under the launcher. `/setup/*` is not registered, which gives 404. Documented in platform.md.
- **Admin throttle.**
  - Constant-time `safeEqual`.
  - Only a presented bearer token counts as a guess.
  - The check runs before the comparison, so the right token is also refused while locked, with `retry-after`.
  - The `WindowLimiter` is bounded and `retryAfterMs` counts nothing.
  - It is correct except for the address used (F1).
- **pair.ts.** The entry guard uses `pathToFileURL`, and a test was added.
- **Versions and notes.** Version 0.1.1 is set in the root, db and both tauri manifests and in `version.ts`. The CHANGELOG 0.1.1 section is final and passes `release-check`.
- **Guide.**
  - French, step by step, with no secrets: placeholders only, and secrets generated locally.
  - The Neon SQL is correct (probe above), including `GRANT kilo_owner TO CURRENT_USER`.
  - It requires the direct hostname and explains why (session advisory lock).
  - It uses `sslmode=require` and explains scale to zero and CU-hours (100 CU-h at 0.25 CU is about 13 h a day).
  - It matches the code on these points: exit 1, `/setup` 404, the 429 rule (10 per 15 minutes, right token included), `backup written`, no overwrite, `restore.js` on an empty database with the default `kilo_app`.
  - Its limits are marked « **Décision provisoire** » and point to M9-22. Checklist row M9-22 is present. Apart from F1 and F3, it reads clearly for a non-developer.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-148 | backend-builder | sonnet | F1 | `pnpm --filter @kilo/server test` with a new test: `trustProxy` from `KILO_TRUST_PROXY=1`, two `X-Forwarded-For` addresses throttled separately on `/admin/*` and on a public route |
| K-PLT-149 | build-agent | sonnet | F1 (docs), F2, F3, F4 | `node --test scripts/*.test.mjs` with PostgreSQL; the package build prints no « checksum read from the registry » line (or fails); guide and platform.md updated; `apps/server-launcher` test green |

## Open questions for the human

- None. F1 is a defect, not a policy choice.
