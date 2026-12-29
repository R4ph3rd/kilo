# CI and delivery

Workflow: `.github/workflows/ci.yml` (also callable with `workflow_call`, input `force_builds`, used by the release workflow; CI itself runs on branch pushes only (`branches: ['**']`), so tag pushes go only to `release.yml`, which runs it). Concurrency is keyed on the calling workflow too, so a called run never cancels a standalone one. Concurrency is one run per event type and ref (a dispatch run is never cancelled by a push run); non-main runs are cancelled when superseded.

## What runs when

| Job | Runs on | When | What |
| --- | --- | --- | --- |
| `checks` | ubuntu | every push and PR | `pnpm install --frozen-lockfile`, lint, typecheck, test (with a `public.ecr.aws/docker/library/postgres:17` service container), `uv run pytest` in `analytics/` |
| `deploy-kit` | ubuntu | every push and PR | `docker compose -f deploy/compose.yaml config` then `build server` (hosting kit, image never pushed; see `docs/pilot/hosting.md`) |
| `e2e` | ubuntu | after `checks` | Playwright (chromium) installed once, then `node scripts/package-figma-plugin.mjs --check` (K-PLT-154, see below the table), then `pnpm e2e` runs the desktop suite and the store suite (`@kilo/store e2e`, port 4310, desktop and mobile projects); each webServer builds its own app first; reports uploaded on failure (`playwright-report`, `playwright-report-store`); runs the same PostgreSQL service so M5 tests B (backup and restore) and C (guided install, trial dataset, sale) run instead of skipping |
| `build-web` | ubuntu | push to `main` (or `force_builds`), after `checks` and `e2e` | storefront (`pnpm --filter @kilo/store build:web:full`) plus Storybook at `storybook/` -> artifact `kilo-web` (`index.html`, `config.json`, `storybook/`; checked in the job). The desktop web build is no longer an artifact: it stays the Capacitor and Tauri payload and the desktop e2e target |
| `build-windows` | windows | same | Tauri `msi` and `nsis` -> artifact `kilo-windows` |
| `build-launcher-windows` | windows | push to `main` or manual dispatch (not `force_builds`: the release builds its own), after `checks` and `e2e` | Kilo Serveur launcher check: `@kilo/server package`, `scripts/prepare-launcher-resources.mjs` (win-x64), `scripts/smoke-launcher.mjs`, Tauri `msi` and `nsis` -> artifact `kilo-launcher-windows-ci` |
| `build-android` | ubuntu | same | Capacitor sync, `gradlew assembleDebug` -> artifact `kilo-android` (APK) |
| `build-ios` | macos | same | Capacitor sync, `xcodebuild` for the simulator, unsigned -> artifact `kilo-ios` (zipped `.app`) |

The `e2e` step `Figma files are up to date` (every push and PR, K-PLT-154) regenerates `packages/design-system/figma/kilo-ds.json` and `figma/plugin/code.js` and fails when either differs from the committed file. It lives in `e2e` because the generator needs the Chromium installed there. The date already in `kilo-ds.json` is passed back to the generator (`KILO_FIGMA_DATE`), so the date alone never fails the check; all other content, including the version, is compared. To fix a failure, run `pnpm --filter @kilo/design-system figma` (locally, `PW_CHROMIUM_PATH` picks another Chromium) and commit both files.

The `checks` job also builds the store and packages the server (`Server package contains the storefront`) and requires `store/index.html` in the package (K-PLT-117 copies `apps/store/dist` when built). `build-launcher-windows` and release `build-server` build the store before `pnpm --filter @kilo/server package` and check the same file; `scripts/prepare-launcher-resources.mjs` copies the whole packaged server (`cpSync` recursive), so Kilo Serveur bundles `store/` too.

The packaged server must survive an install run by a hosting platform (K-PLT-145, `docs/pilot/hosting-hostinger-neon.md`): it ships `@kilo/core` in `vendor/kilo-core` (declared as a `file:` dependency), a `package-lock.json` with integrity checksums and an `app.cjs` fallback entry. `scripts/package-server.test.mjs`, run by the `node --test scripts/*.test.mjs` step, builds the package, runs `npm ci`, `npm install` and `pnpm install` on copies and boots each against `KILO_TEST_DATABASE_URL` (skipped without pnpm or a reachable PostgreSQL; needs the npm registry).

The `checks` job runs a `Server build` step (`pnpm --filter @kilo/server build`) right after typecheck, so a broken server build fails CI (regression guard for review F1).

Android job: the SDK is installed with the runner's preinstalled `$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager` (licenses accepted with `yes |`), not `android-actions/setup-android`, whose pinned cmdline-tools 16.0 cannot see `platforms;android-37`. Package names are the job-level env `ANDROID_PLATFORM` and `ANDROID_BUILD_TOOLS` (currently `platforms;android-37.0`, the runner's name for API 37, `build-tools;37.0.0`); adjust them from the output of the manual `android-sdk-probe` workflow. Versions follow the Capacitor 9 template (compileSdk and targetSdk 37, AGP 9.4.1, Gradle 9.8.2). The APK is `android/app/build/outputs/apk/debug/app-debug.apk`.

Capacitor 9 needs Node 24 and Java 21, so the two mobile jobs use them; other jobs use Node 22.
The `android/` and `ios/` projects are generated in CI (`cap add`) and are not committed.

## Environment variables

- `VITE_STORYBOOK_URL` (build time, optional): absolute URL of a hosted Storybook. In the browser the app links to `/storybook/`; in the Tauri and Capacitor shells there is no local Storybook, so the link is shown only when this variable is set. Unset in CI today, so native builds hide the link.

## PostgreSQL for server tests

Server tests that need a database read `KILO_TEST_DATABASE_URL`. Convention: user, password and database are all `kilo_test`.

- CI: the `checks` job runs a `public.ecr.aws/docker/library/postgres:17` service container (healthcheck `pg_isready`) and sets `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`.
- CI `e2e` job: same PostgreSQL service and the same two variables, plus a `psql` client check step (the e2e helpers call `psql`). Test C needs the fixed `kilo` database and `kilo_owner` / `kilo_app` roles absent, which holds on the fresh service. Check the job log that C passed, not skipped.
- Installer integration test: `apps/server/src/setup.integration.test.ts` needs a superuser in `KILO_TEST_ADMIN_DATABASE_URL` (skipped with a warning when unset). CI sets it to `postgres://kilo_test:kilo_test@localhost:5432/postgres`, the service's own superuser (the official image makes `POSTGRES_USER` a superuser), so no extra role is created in CI. The test creates suffixed roles and a database and drops them afterwards.
- Local (Debian/Ubuntu): `scripts/dev-postgres.sh` installs the `postgresql` package if missing, starts the cluster, creates the `kilo_test` role and database, creates (or resets) the throwaway superuser `kilo_setup_admin` (password `kilo_setup_admin`), and prints both export lines. It is idempotent. Then `export KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` and `export KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Overrides: `KILO_PG_DB`, `KILO_PG_USER`, `KILO_PG_PASSWORD`, `KILO_PG_PORT`, `KILO_PG_ADMIN_ROLE`, `KILO_PG_ADMIN_PASSWORD`. Needs root or sudo. The admin role is a superuser: only on a throwaway local cluster, never on a shared or production server. The distro server may be an older major than CI's 17 (Ubuntu 24.04 ships 16), so avoid features newer than 16.
- Tests must use only this throwaway database and never a production URL.
- Without `KILO_TEST_DATABASE_URL`, PostgreSQL-backed server tests are skipped with a warning (CI always sets it).
- Server runtime variables (`KILO_DATABASE_URL`, `KILO_MIGRATION_DATABASE_URL`, `KILO_TRUST_PROXY`) and the `kilo_app` role are documented in `apps/server/README.md`.

## Run locally

- Checks: `pnpm lint && pnpm typecheck && pnpm test`; analytics: `cd analytics && uv run pytest`
- E2E: `pnpm exec playwright install chromium` (in `apps/desktop`), then `pnpm e2e`
- Web: `pnpm --filter @kilo/desktop build:web`; with Storybook: `pnpm --filter @kilo/desktop build:web:full`
  (Storybook build reads `STORYBOOK_OUT` and `STORYBOOK_BASE`, set by `scripts/build-storybook.mjs`, which takes an optional output folder argument)
- Storefront: `pnpm --filter @kilo/store build` (or `build:web:full` for `dist/storybook/` too); e2e for both apps: `pnpm e2e`
- Desktop: `pnpm --filter @kilo/desktop tauri dev` / `tauri build`. Linux needs `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev`. Windows bundles only build on Windows.
- Android: build web, then in `apps/desktop`: `pnpm exec cap add android && pnpm exec cap sync android && cd android && ./gradlew assembleDebug`
- iOS (macOS): same with `ios`, then `xcodebuild` as in the workflow
- Icons: `node scripts/make-icon.mjs out.png && pnpm --filter @kilo/desktop tauri icon out.png`
- Pairing code for a desktop device: `KILO_ADMIN_TOKEN=<admin token> KILO_SERVER_URL=<server url> pnpm --filter @kilo/server pair -- --store <storeId> [--device <deviceId>] [--label <text>]`.
  The script builds `apps/server` to `dist/` and prints a single-use code with its expiry. It needs `KILO_ADMIN_TOKEN` (required, otherwise it exits with an error) and `KILO_SERVER_URL` (optional, defaults to `http://localhost:3000`; the server must be reachable at that URL). The admin token must never be committed or printed in CI logs.

## Release process (K-PLT-074)

Workflow: `.github/workflows/release.yml`. Two ways to release: push the tag (steps 2 and 3) or a manual run with `publish` (step 5).

1. Set the version in the root `package.json`, then regenerate the Figma files, which embed it (`pnpm --filter @kilo/design-system figma`, commit `kilo-ds.json` and `plugin/code.js`; otherwise the staleness check fails in CI and in the release). In `CHANGELOG.md`, turn `## [Unreleased]` into `## [X.Y.Z] - AAAA-MM-JJ - titre` (or add that section). Merge to `main`.
2. Tag the merge commit and push the tag: `git tag vX.Y.Z && git push origin vX.Y.Z`. The tag must equal `v` + the root version, otherwise the `meta` job fails.
3. `release.yml` runs `ci.yml` through `workflow_call` with builds forced on (checks, e2e, web, windows, android, ios), builds the packaged server (`build-server`: `pnpm --filter @kilo/server package`, archived as `.tar.gz` and `.zip`, plus `kilo-server-<version>-hostinger.zip`: package files at the root of the zip, with `vendor/` and `package-lock.json`, without `node_modules`, K-PLT-147), then `build-launcher` (matrix windows, macOS arm64 on `macos-latest`, macOS x64 on `macos-15-intel`; see below) and `smoke-server` unpacks it on ubuntu and windows with Node 22, starts it and reads `/health` and `/setup/status` (`scripts/smoke-server.mjs`; the version must equal the tag), requires `GET /boutique/` to answer 200 `text/html` (packaged store) and, on this fresh server without store data, `GET /v1/public/storefront` to answer 404 `{"error":"store_not_found"}`. `smoke-server` then unzips the Hostinger archive, runs `npm ci --omit=dev` in it and runs the same smoke script. `build-server` also checks `store/index.html` inside the three archives (and, for the Hostinger one, the root layout and the absence of `node_modules`), and `publish` checks `index.html` and `config.json` in the web artifact. Alongside, `build-figma-plugin` (ubuntu, after `meta`, installs Chromium) runs `node scripts/package-figma-plugin.mjs --out out`, which repeats the staleness check and zips `manifest.json`, `code.js` and `ui.html` under `kilo-figma-plugin/`, then requires the archive to hold exactly those three files (artifact `kilo-figma-plugin`).
4. `publish` (the only job with `contents: write`) downloads every artifact and attaches, renamed: `kilo-<version>-windows-setup.exe`, `kilo-<version>-windows.msi`, `kilo-<version>-web.zip` (the storefront, with Storybook in `storybook/`; the release body describes it as « Boutique en ligne (click & collect, à héberger ou servie par le serveur Kilo à /boutique/) »), `kilo-<version>-android-debug.apk`, `kilo-<version>-ios-simulator.zip`, `kilo-server-<version>.tar.gz`, `kilo-server-<version>.zip`, `kilo-server-<version>-hostinger.zip` (for Hostinger Node.js apps, `docs/pilot/hosting-hostinger-neon.md`), the Kilo Serveur launchers `kilo-serveur-<version>-windows-setup.exe`, `kilo-serveur-<version>-windows.msi`, `kilo-serveur-<version>-macos-arm64.dmg`, `kilo-serveur-<version>-macos-x64.dmg`, `kilo-figma-plugin-<version>.zip` (the Figma plugin for non-developers, `docs/design-system/FIGMA.md`; the release body has a line for it) and `SHA256SUMS`. The notes are the `## [X.Y.Z]` section of `CHANGELOG.md` (`scripts/release-notes.mjs`, the job fails if it is missing or empty) plus a line stating the builds are unsigned. The release is titled `Kilo X.Y.Z (pilote)`.
5. Manual run: Actions, Release, Run workflow, inputs `version` (must equal the root version) and `publish` (default true).
   - `publish` true: everything runs, then `publish` creates the tag `vX.Y.Z` on the dispatched commit and publishes the release (not a draft, marked latest) with the same assets and notes. The tag is created with the workflow `GITHUB_TOKEN` (`contents: write`, only in that job), so it does not start a second release run. If the tag already exists on another commit the run fails, in `meta` before any build. A tag already on the dispatched commit is accepted, so a failed run can be re-run. Run it on the merged commit of `main`: the workflow does not restrict the branch.
   - `publish` false: dry run. The release is created as a draft (`gh release create --draft`), never published, and no tag is created. Delete the draft before the real release (and before another dry run).
   - Steps 2 and 3 (pushing the tag by hand) still work and also publish as latest.
   - A publishing run fails in `meta`, before any build, if `vX.Y.Z` is already published or its CHANGELOG section is missing, empty or contains « unreleased », « (en cours) » or TODO (`scripts/release-check.mjs`, K-PLT-142). A failed publish can be re-run on the same commit.

Builds are unsigned (post-MVP checklist M6-1, placeholder): Windows SmartScreen warning, Android debug APK, iOS simulator build only. Checks locally: `node --test scripts/*.test.mjs` (also run in the `checks` job) and `node scripts/check-workflows.mjs` (offline YAML sanity check; needs python3 with PyYAML, as `actionlint` is not available offline).

### Kilo Serveur launcher builds (K-PLT-103)

`apps/server-launcher` (Tauri) bundles the packaged server and a Node runtime. `scripts/prepare-launcher-resources.mjs --server <kilo-server-<v> dir> --platform win-x64|darwin-arm64|darwin-x64 [--node-version 22.x.y]` downloads the official Node binary from nodejs.org, checks it against that release's `SHASUMS256.txt`, extracts only the executable into `src-tauri/resources/node/` and copies the server into `src-tauri/resources/server/`. The Node version is pinned once, as `NODE_VERSION` in that script (`--print-node-version` prints it, CI reads it from there). `linux-x64` is accepted for local dry runs only. `scripts/smoke-launcher.mjs <resources dir>` runs the bundled node on `server/dist/main.js --launcher` with a temp `KILO_CONFIG` and requires a `KILO_LAUNCHER {"type":"status"` line within 30 s. `release.yml` job `build-launcher` runs prepare, smoke, then `pnpm --filter @kilo/server-launcher tauri build --bundles msi,nsis|dmg`; the x64 macOS build uses an Intel runner (no cross-compile, so the bundled node is smoke-tested natively). These installers are unsigned (SmartScreen: « Informations complémentaires » puis « Exécuter quand même »; macOS: clic droit puis « Ouvrir »); signing stays in the checklist below. Local dry run: `pnpm --filter @kilo/server package`, then `node scripts/prepare-launcher-resources.mjs --server apps/server/release/kilo-server-<v> --platform linux-x64 --out <tmp>` and `node scripts/smoke-launcher.mjs <tmp>`.

## TODO: signing

- Windows code signing certificate and Tauri updater keys (not configured; builds are unsigned).
- Android release keystore and `assembleRelease`/AAB; iOS signing, provisioning and TestFlight.
- Artifacts are debug or unsigned builds for testing only.
