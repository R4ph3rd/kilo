# CI and delivery

Workflow: `.github/workflows/ci.yml` (also callable with `workflow_call`, input `force_builds`, used by the release workflow; CI itself runs on branch pushes only (`branches: ['**']`), so tag pushes go only to `release.yml`, which runs it). Concurrency is keyed on the calling workflow too, so a called run never cancels a standalone one. Concurrency is one run per event type and ref (a dispatch run is never cancelled by a push run); non-main runs are cancelled when superseded.

## What runs when

| Job | Runs on | When | What |
| --- | --- | --- | --- |
| `checks` | ubuntu | every push and PR | `pnpm install --frozen-lockfile`, lint, typecheck, test (with a `public.ecr.aws/docker/library/postgres:17` service container), `node --test scripts/*.test.mjs`, `node scripts/rust-module-tests.mjs`, `pnpm site:check` (default shop `site/`, then the store build), `uv run pytest` in `analytics/` |
| `e2e` | ubuntu | after `checks` | Playwright (chromium) installed once, then `pnpm e2e` runs the desktop suite and the store suite (`@kilo/store e2e`, port 4310, desktop and mobile projects); each webServer builds its own app first; reports uploaded on failure (`playwright-report`, `playwright-report-store`); runs the same PostgreSQL service so M5 tests B (backup and restore) and C (guided install, trial dataset, sale) run instead of skipping |
| `build-web` | ubuntu | push to `main` (or `force_builds`), after `checks` and `e2e` | storefront (`pnpm --filter @kilo/store build:web:full`) plus Storybook at `storybook/` -> artifact `kilo-web` (`index.html`, `config.json`, `storybook/`; checked in the job). The desktop web build is no longer an artifact: it stays the Capacitor and Tauri payload and the desktop e2e target |
| `build-windows` | windows | same | Tauri `msi` and `nsis` -> artifact `kilo-windows` |
| `build-launcher-windows` | windows | push to `main` or manual dispatch (not `force_builds`: the release builds its own), after `checks` and `e2e` | Kilo Serveur launcher check: `@kilo/server package`, `scripts/prepare-launcher-resources.mjs` (win-x64), `scripts/fetch-postgres.mjs` (cached), `scripts/smoke-launcher.mjs`, Tauri `msi` and `nsis` -> artifact `kilo-launcher-windows-ci` |
| `installer-changes` | ubuntu | every run | outputs whether `windows-install` must run: push to `main`, manual dispatch, `force_builds`, or a pull request touching `apps/server-launcher`, `apps/desktop/src-tauri`, `scripts/installer`, the fetch/build/smoke installer scripts, `scripts/rust-module-tests.mjs` or `ci.yml` |
| `windows-install` | windows | when `installer-changes` says so, after `checks` and `e2e` | builds `Kilo-Installer-<v>-windows.exe` and really installs it (see « Windows installer ») -> artifact `kilo-installer` |
| `windows-install-script` | windows | manual dispatch and release runs, after `checks` | runs `install/windows.ps1` against the newest draft or pre-release with the installer, else a notice (see « Install script ») |
| `build-android` | ubuntu | same | Capacitor sync, `gradlew assembleDebug` -> artifact `kilo-android` (APK) |
| `build-ios` | macos | same | Capacitor sync, `xcodebuild` for the simulator, unsigned -> artifact `kilo-ios` (zipped `.app`) |

The `checks` job also builds the store and packages the server (`Server package contains the storefront`) and requires `store/index.html` in the package (K-PLT-117 copies `apps/store/dist` when built). `build-launcher-windows` and release `build-server` build the store before `pnpm --filter @kilo/server package` and check the same file; `scripts/prepare-launcher-resources.mjs` copies the whole packaged server (`cpSync` recursive), so Kilo Serveur bundles `store/` too.

The `checks` job runs a `Server build` step (`pnpm --filter @kilo/server build`) right after typecheck, so a broken server build fails CI (regression guard for review F1).

Android job: the SDK is installed with the runner's preinstalled `$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager` (licenses accepted with `yes |`), not `android-actions/setup-android`, whose pinned cmdline-tools 16.0 cannot see `platforms;android-37`. Package names are the job-level env `ANDROID_PLATFORM` and `ANDROID_BUILD_TOOLS` (currently `platforms;android-37.0`, the runner's name for API 37, `build-tools;37.0.0`); adjust them from the output of the manual `android-sdk-probe` workflow. Versions follow the Capacitor 9 template (compileSdk and targetSdk 37, AGP 9.4.1, Gradle 9.8.2). The APK is `android/app/build/outputs/apk/debug/app-debug.apk`.

Capacitor 9 needs Node 24 and Java 21, so the two mobile jobs use them; other jobs use Node 22.
The `android/` and `ios/` projects are generated in CI (`cap add`) and are not committed.

## GitHub Pages test build (K-PLT-137)

Temporary test deployment for the human to check and try the app. It is not a release.

- URL: `https://r4ph3rd.github.io/kilo/`. The repository and the site are public.
- Workflow: `.github/workflows/pages.yml`, on push to `kilo/ui-feedback`, `claude/eager-keller-1pi265` and `main`, or by hand (`workflow_dispatch`, available once the file is on `main`). There is one site: the latest run wins, whatever the branch. It does not wait for CI, so a deployed build may have failing tests.
- Contents: `/` is the desktop web build in simulator mode, with a closable link pill (bottom left) to the download page and the two shop demonstrations; `/install/` is the French download page (K-PLT-164, `scripts/pages/install/`, built by `scripts/pages/build-install.mjs` with the prompts of `install/PROMPT.md`): its button leads to `releases/latest` on GitHub, and its script replaces that with the direct installer link when the API gives one, since the file name carries the version; `/storybook/` is the design system; `/store/` is the storefront in demo mode (built-in catalogue, no server); `/store-theme/` is the same storefront with the sample customised `site/` of `scripts/pages/sample-site` (a « primeur » look). `scripts/build-pages.mjs` runs `site:check` on the published `store-theme/site`, so an invalid sample fails the build.
- The app has no server here. `scripts/pages/pages-boot.js` (Pages build only) adds `?sim=1` and gives a fresh browser a local identity, so it skips pairing and opens on the manager account creation. Then: enter the store name in Réglages, and load a trial dataset there. Data stays in the browser; clearing the site data resets it. Never enter real store or personal data.
- Not available without a server: pairing, sync, the server installer, restore, the mobile app and storefront publication.
- Local build: `node scripts/build-pages.mjs` writes `dist/pages/` (base `PAGES_BASE`, default `/kilo/`). Serve that folder under the same prefix.
- Publishing: plain `git` with `GITHUB_TOKEN` (`contents: write`), one commit force-pushed to `gh-pages`.

One-time human step, after the first successful run has created the branch: Settings > Pages > Build and deployment > Source « Deploy from a branch », branch `gh-pages`, folder `/ (root)`, Save.

## Shop template export (K-PLT-144, K-PLT-151)

`node scripts/export-boutique.mjs <outDir>` writes the standalone template of a shop into a new or empty folder (it never overwrites a folder with content). Sources: `scripts/boutique-template/` (guide, README, prompt library, GitHub workflows, `tools/`), plus the built store and the editable `site/`.

- `dist/`: prebuilt store in demo mode (`config.json` with `demo: true`). The deployment copies the shop's own `site/` in.
- `site/`: `site.config.json`, `site.config.schema.json`, `images/`. The only folder the shop edits.
- `tools/`: `site-check.mjs` (bundled, no dependency), `assemble.mjs`, `preview.mjs`, `site-guard.mjs`.
- `AGENTS.md` and `CLAUDE.md` (same guide; the limits table is generated from the section catalogue), `README.md`, `prompts.fr.json` and the generated `PROMPTS.md`, `.github/workflows/check.yml` and `pages.yml`.

The checker enforces the image rules: png, jpg, webp or avif, never svg, 1 Mo and 2400 px on the long side at most. The logo may have any ratio; the guide recommends no wider than 3 to 1.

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

Workflow: `.github/workflows/release.yml`.

1. Set the version in the root `package.json`, add a `## [X.Y.Z]` section to `CHANGELOG.md`, merge to `main`.
2. Tag the merge commit and push the tag: `git tag vX.Y.Z && git push origin vX.Y.Z`. The tag must equal `v` + the root version, otherwise the `meta` job fails.
3. `release.yml` runs `ci.yml` through `workflow_call` with builds forced on (checks, e2e, web, windows, android, ios), builds the packaged server (`build-server`: `pnpm --filter @kilo/server package`, archived as `.tar.gz` and `.zip`), then `build-launcher` (matrix windows, macOS arm64 on `macos-latest`, macOS x64 on `macos-15-intel`; see below) and `smoke-server` unpacks it on ubuntu and windows with Node 22, starts it and reads `/health` and `/setup/status` (`scripts/smoke-server.mjs`; the version must equal the tag), requires `GET /boutique/` to answer 200 `text/html` (packaged store) and, on this fresh server without store data, `GET /v1/public/storefront` to answer 404 `{"error":"store_not_found"}`. `build-server` also checks `store/index.html` inside both archives, and `publish` checks `index.html` and `config.json` in the web artifact.
4. `publish` (the only job with `contents: write`) downloads every artifact and attaches, renamed: `kilo-<version>-windows-setup.exe`, `kilo-<version>-windows.msi`, `kilo-<version>-web.zip` (the storefront, with Storybook in `storybook/`; the release body describes it as « Boutique en ligne (click & collect, à héberger ou servie par le serveur Kilo à /boutique/) »), `kilo-<version>-android-debug.apk`, `kilo-<version>-ios-simulator.zip`, `kilo-server-<version>.tar.gz`, `kilo-server-<version>.zip`, `Kilo-Installer-<version>-windows.exe` (the artifact of `windows-install`), the Kilo Serveur launchers `kilo-serveur-<version>-windows-setup.exe`, `kilo-serveur-<version>-windows.msi`, `kilo-serveur-<version>-macos-arm64.dmg`, `kilo-serveur-<version>-macos-x64.dmg` and `SHA256SUMS` (every other asset). The notes are the `## [X.Y.Z]` section of `CHANGELOG.md` (`scripts/release-notes.mjs`, the job fails if it is missing or empty) plus a line stating the builds are unsigned. The release is titled `Kilo X.Y.Z (pilote)`.
5. Dry run: Actions, Release, Run workflow, input `version` (must equal the root version). Everything runs, but the release is created as a draft (`gh release create --draft`) and never published. The tag is not created. Run it with `workflow_dispatch` of Release on the branch to check. Delete the dry-run draft release before pushing the real tag (and before another dry run).

Builds are unsigned (post-MVP checklist M6-1, placeholder): Windows SmartScreen warning, Android debug APK, iOS simulator build only. Checks locally: `node --test scripts/*.test.mjs` (also run in the `checks` job) and `node scripts/check-workflows.mjs` (offline YAML sanity check; needs python3 with PyYAML, as `actionlint` is not available offline).

### Kilo Serveur launcher builds (K-PLT-103)

`apps/server-launcher` (Tauri) bundles the packaged server and a Node runtime. `scripts/prepare-launcher-resources.mjs --server <kilo-server-<v> dir> --platform win-x64|darwin-arm64|darwin-x64 [--node-version 22.x.y]` downloads the official Node binary from nodejs.org, checks it against that release's `SHASUMS256.txt`, extracts only the executable into `src-tauri/resources/node/` and copies the server into `src-tauri/resources/server/`. The Node version is pinned once, as `NODE_VERSION` in that script (`--print-node-version` prints it, CI reads it from there). `linux-x64` is accepted for local dry runs only. `scripts/smoke-launcher.mjs <resources dir>` runs the bundled node on `server/dist/main.js --launcher` with a temp `KILO_CONFIG` and requires a `KILO_LAUNCHER {"type":"status"` line within 30 s. `release.yml` job `build-launcher` runs prepare, smoke, then `pnpm --filter @kilo/server-launcher tauri build --bundles msi,nsis|dmg`; the x64 macOS build uses an Intel runner (no cross-compile, so the bundled node is smoke-tested natively). These installers are unsigned (SmartScreen: « Informations complémentaires » puis « Exécuter quand même »; macOS: clic droit puis « Ouvrir »); signing stays in the checklist below. Local dry run: `pnpm --filter @kilo/server package`, then `node scripts/prepare-launcher-resources.mjs --server apps/server/release/kilo-server-<v> --platform linux-x64 --out <tmp>` and `node scripts/smoke-launcher.mjs <tmp>`.

## Windows installer (K-PLT-162)

`Kilo-Installer-<v>-windows.exe` is a small outer NSIS script, `scripts/installer/kilo-installer.nsi`, around the two Tauri NSIS installers, which it runs silently. They keep handling files, WebView2, shortcuts and their hooks. A single Tauri bundle cannot hold two apps, and a fork of the Tauri NSIS template would have to follow every Tauri update.

- Question: « Cet ordinateur est la caisse principale » (till and Kilo Serveur, server firewall rules, start at login) or « Caisse ou poste supplémentaire » (till only). Silent: `/S /ROLE=main|extra` (default: the previous answer, else `main`); `/NOLAUNCH` does not start Kilo Serveur afterwards. Exit codes: 0 done, 1 failed step, 2 bad arguments or cancelled.
- It runs as the current user (both apps are per user). Administrator rights are asked once, for the VC++ runtime (when missing) and the firewall. If refused, a missing runtime fails the installation; missing firewall rules are a warning.
- Firewall rules (private profile, local subnet only): `Kilo Serveur (TCP)` on the server port (read from `launcher.json`, else 3000) and `Kilo Serveur (mDNS)` UDP 5353, both for the bundled `node.exe`, main till only; `Kilo Caisse (mDNS)` UDP for `kilo.exe` on every computer. A port changed later in Kilo Serveur needs the installer to be run again. A network Windows classes as public is not covered.
- Uninstall (one « Kilo » line in Windows' list of apps) removes both programs and the rules. It never deletes `fr.kilo.serveur` or `fr.kilo.caisse`: both apps' NSIS hooks force « Delete the application data » off.
- Log: `%LOCALAPPDATA%\Kilo Installation\install.log` (UTF-16), kept after uninstalling.
- VC++ runtime: `scripts/fetch-vcredist.mjs` downloads the redistributable and checks it; `scripts/build-installer.mjs` checks it again. Provisional decision, checklist I-12:
  - On Windows, Authenticode is required: `Get-AuthenticodeSignature` status `Valid`, signer subject with `O=Microsoft Corporation`, and a chain ending in a Microsoft root. The status, signer subject, thumbprint, timestamp certificate and root are printed. Revocation is not checked by the script's own chain build.
  - A `sha256` in `scripts/vcredist.json` is enforced too. Without one the build goes on when the signature passes, and prints a warning with the observed hash for the next pin. A malformed pin fails.
  - Outside Windows the script refuses without a pin.
  - `url` defaults to `https://aka.ms/vs/17/release/vc_redist.x64.exe`, which follows Microsoft's latest build, so a pin on it breaks at each update. To pin, set the versioned `download.visualstudio.microsoft.com` URL it redirects to, plus an optional `version` label (only printed).
- Build by hand, on Windows: after the resources are prepared (above), `pnpm --filter @kilo/server-launcher tauri build --bundles nsis`, `pnpm --filter @kilo/desktop tauri build --bundles nsis`, `node scripts/fetch-vcredist.mjs`, `node scripts/build-installer.mjs` (output `dist/installer/`).
- Test: `scripts/installer/test-install.mjs <installer>` installs, waits for `/health`, sets the store up with `scripts/installer/ci-answers.json` and the secret file, reinstalls while running, uninstalls, and checks that the data folder is still there. It refuses a computer that already has a Kilo data folder: CI or a throwaway machine only.
- Rust tests: `node scripts/rust-module-tests.mjs` compiles each std-only module it lists (launcher `embedded`, `autostart`, `instance`; till `local_server`, `mdns`) with `rustc --edition 2021 --test` and runs it, in `checks` (Linux) and `windows-install` (the `cfg(windows)` branches). A new std-only module must be added to the list. `cargo test` is not used: on Windows the lib test binary needs a common-controls manifest, which collides with the one tauri-build embeds (`CVT1100`). `lib.rs` is only compiled (by `tauri build`), not tested.

## Install script (K-PLT-163)

`install/windows.ps1` (Windows PowerShell 5.1) is the AI assistant path, with the prompts of `install/PROMPT.md`. It reads `releases/latest` without a token, downloads `Kilo-Installer-<v>-windows.exe` and `SHA256SUMS`, stops when the hash differs, runs `/S /ROLE=main|extra`, waits up to 120 s and opens Kilo. It refuses to start while the till is open, since a silent upgrade would close it. The hash protects against a damaged or partial download, not against a compromised release: the builds are unsigned.

- The prompts point at `raw.githubusercontent.com/R4ph3rd/kilo/main/install/windows.ps1`, so the files must be on `main` and a release with the installer must be published before the AI path works.
- The file is UTF-8 with a BOM (PowerShell 5.1 needs it for the accents); a test checks it.
- Tests: `scripts/install-windows.test.mjs` (in `checks`; the behaviour tests need `pwsh`, preinstalled on ubuntu runners, or `KILO_PWSH=<path>` locally).
- CI job `windows-install-script`: `scripts/installer/test-install-script.ps1`. Drafts need write access, hence `contents: write` on this job and on the `ci` call in `release.yml`.

## TODO: signing

- Windows code signing certificate and Tauri updater keys (not configured; builds are unsigned).
- Android release keystore and `assembleRelease`/AAB; iOS signing, provisioning and TestFlight.
- Artifacts are debug or unsigned builds for testing only.
