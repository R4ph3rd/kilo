# Review: hostinger-neon (release 0.1.1), round 2

- Reviewer: reviewer (opus)
- Branch: kilo/hostinger-neon against origin/main
- Commit reviewed: 1c093f8 (« Merge K-PLT-149 »); delta reviewed: 32b0525..1c093f8
- Date: 2026-12-27

## Verdict

APPROVE

F1 to F4 are fixed. I verified each fix by reading the code, running the tests, and probing the packaged server behind one and two simulated proxies. Every suite is green and the Docker image builds. Two NITs remain.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | exit 0 |
| `pnpm -r typecheck` | pass | exit 0 |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` with KILO_TEST_DATABASE_URL and KILO_TEST_ADMIN_DATABASE_URL | pass | core 771, design-system 681, db 544 (+1 skipped), server 515 (+2 skipped; includes `trust-proxy.test.ts`), store 47, desktop 581, server-launcher 22 |
| `node --test scripts/*.test.mjs` with PostgreSQL | pass | 36/36, none skipped. Includes the packaged-server hosting installs and « ships exactly the versions of pnpm-lock.yaml » |
| `docker build -f deploy/Dockerfile` | pass | See the build note below |
| Container run with `KILO_HOSTED=1` and no database | pass | exit 1 with the English and French message; fastify 5.12.9; `vendor/kilo-core` present; user `node` |

Docker build note: the sandbox's HTTPS proxy is not trusted inside containers, so the build used a scratch copy of `deploy/Dockerfile` with two lines added to install the proxy CA (`--build-context ca=…`, `--network host`). This is environment-only. Every other line, the build context and `Dockerfile.dockerignore` are the repository's.

## Round 1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| F1 MAJOR: hop count ignored | fixed | `apps/server/src/app.ts` `trustProxyOption`: a number `n` becomes `(addr, hop) => hop < n`. The comment states when that is safe: the port is only reachable through the proxy. `trust-proxy.test.ts` covers separate clients and ignores entries a client adds on the left of `X-Forwarded-For`. The probes below confirm it on the packaged server. |
| F2 MINOR: unlocked dependency versions | fixed | `package.mjs` now installs a staging workspace (the server and its workspace dependencies, without devDependencies) from a lockfile reduced by `scripts/pnpm-lockfile.mjs`, with `--frozen-lockfile`. The registry-checksum fallback is gone: a version not in the server's locked closure fails the build. The closure test compares `node_modules` and `package-lock.json` with `pnpm-lock.yaml`. My package build and the Docker build print no « not a locked » line, and both ship fastify 5.12.9 (5.12.10 in round 1). |
| F3 MINOR: store id | fixed | The guide (« Quel identifiant de magasin ? ») and hosting.md send an already-paired till's operator to Réglages → Synchronisation, field « Identifiant du magasin ». That field exists (`settings.sync.storeIdShown`, `SyncPanel.tsx:22`). `store-1` is kept for a first install only. |
| F4 MINOR: launcher mock version | fixed | `apps/server-launcher/src/mock.ts` and its test now say 0.1.1. |

## Proxy probes (packaged server, outside the repo)

Setup:
- Package built, zipped at the root without `node_modules` as release.yml does, unzipped, `npm ci --omit=dev`, and started with `KILO_HOSTED=1` on a fresh database.
- A minimal Node reverse proxy appends its peer to `X-Forwarded-For`, like nginx `$proxy_add_x_forwarded_for`. The client's edge address is simulated on the outer proxy.
- Each scenario sends wrong admin tokens to `POST /admin/pairing-codes`.

| Server | Proxies | Client A, 11 wrong | Client B, 1 wrong | A with forged `X-Forwarded-For` | Reading |
| --- | --- | --- | --- | --- | --- |
| `KILO_TRUST_PROXY=1` | 1 | 10 × 401, then 429 | 401 | 429 | correct: clients separated, no bypass |
| `KILO_TRUST_PROXY=1` | 2 | 10 × 401, then 429 | 429 | — | too small: every client shares the inner proxy's address (guide, test 3 row) |
| `KILO_TRUST_PROXY=2` | 2 | 10 × 401, then 429 | 401 | 429 | correct |
| `KILO_TRUST_PROXY=2` | 1 | 10 × 401, then 429 | — | 401 | too large: a forged address escapes the lockout (guide, test 2 row) |

With `2` behind two proxies, the right token is still refused from the locked client (429) and accepted from another client (200).

Each row of the guide's result table produces the result it predicts. The guide's three self-tests are a sound way for the store to find the right value on Hostinger, and they are marked « Décision provisoire ». `1` stays correct for the compose kit (a single Caddy hop, port not published).

I stopped the probe processes by PID and dropped the probe database and role.

## New code reviewed

- **`trustProxyOption`.** It is used only for numbers. Booleans, addresses and CIDR lists still go to Fastify unchanged, and `0` trusts nothing. The doc comment and `platform.md` warn not to set a hop count on a directly reachable server.
- **`scripts/pnpm-lockfile.mjs`.**
  - It is a small, dependency-free reader of lockfile v9.
  - It walks importers through `link:` paths and snapshots through `dependencies` and `optionalDependencies`, dropping peer suffixes.
  - It throws on missing sections, importers or snapshots, so a format change fails the build loudly instead of shipping something unchecked.
  - `productionLockfile` keeps the selected importers without devDependencies and an empty root. `--frozen-lockfile` then installs only their production tree (proved by the closure test).
- **`package.mjs`.** `dist` and `migrations` are copied from the built server. `@kilo/core` is a real copy of `packages/core/dist` in both `node_modules` and `vendor/` (the server build builds core first). `.pnpm-workspace-state-v1.json` is removed. The npm lock is cross-checked against both the installed versions and the closure.
- **Guide.** The self-tests use only Node, which is already required on the shop computer. They tell the store to use a fake token, never the real one, and that the test locks the shop's own connection for 15 minutes.

## Findings

### N1 [NIT] The lockfile reader depends on pnpm's v9 layout

- Where: `scripts/pnpm-lockfile.mjs`.
- A future pnpm lockfile format would make the package build fail, which is the safe outcome. A one-line check of `lockfileVersion: '9.0'` at the top would turn that failure into a clear message.
- Owner: build-agent. No action required for 0.1.1.

### N2 [NIT] The guide's proxy self-test needs a second internet connection

- Where: `docs/pilot/hosting-hostinger-neon.md`, « Vérifier que le serveur distingue les visiteurs », test 3 (phone tethering).
- This is reasonable for a shop, but if no phone tethering is available, the ambiguous case (`1` versus `2`) cannot be settled. That case is already covered by « n'ouvrez pas la boutique aux clients ».
- Owner: build-agent. No action required.

## Fix tasks

None.

## Open questions for the human

- None new. M9-22 still tracks the end-to-end Hostinger and Neon test, the subprocessor declarations and the Neon limits.
