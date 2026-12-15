# CI and delivery

Workflow: `.github/workflows/ci.yml`. Concurrency is one run per ref; non-main runs are cancelled when superseded.

## What runs when

| Job | Runs on | When | What |
| --- | --- | --- | --- |
| `checks` | ubuntu | every push and PR | `pnpm install --frozen-lockfile`, lint, typecheck, test, `uv run pytest` in `analytics/` |
| `e2e` | ubuntu | after `checks` | Playwright (chromium), builds first, report uploaded on failure |
| `build-web` | ubuntu | push to `main`, after `checks` and `e2e` | web app plus Storybook at `/storybook/` -> artifact `kilo-web` |
| `build-windows` | windows | same | Tauri `msi` and `nsis` -> artifact `kilo-windows` |
| `build-android` | ubuntu | same | Capacitor sync, `gradlew assembleDebug` -> artifact `kilo-android` (APK) |
| `build-ios` | macos | same | Capacitor sync, `xcodebuild` for the simulator, unsigned -> artifact `kilo-ios` (zipped `.app`) |

Capacitor 9 needs Node 24 and Java 21, so the two mobile jobs use them; other jobs use Node 22.
The `android/` and `ios/` projects are generated in CI (`cap add`) and are not committed.

## Run locally

- Checks: `pnpm lint && pnpm typecheck && pnpm test`; analytics: `cd analytics && uv run pytest`
- E2E: `pnpm exec playwright install chromium` (in `apps/desktop`), then `pnpm e2e`
- Web: `pnpm --filter @kilo/desktop build:web`; with Storybook: `pnpm --filter @kilo/desktop build:web:full`
  (Storybook build reads `STORYBOOK_OUT` and `STORYBOOK_BASE`, set by `scripts/build-storybook.mjs`)
- Desktop: `pnpm --filter @kilo/desktop tauri dev` / `tauri build`. Linux needs `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev`. Windows bundles only build on Windows.
- Android: build web, then in `apps/desktop`: `pnpm exec cap add android && pnpm exec cap sync android && cd android && ./gradlew assembleDebug`
- iOS (macOS): same with `ios`, then `xcodebuild` as in the workflow
- Icons: `node scripts/make-icon.mjs out.png && pnpm --filter @kilo/desktop tauri icon out.png`

## TODO: signing and release

- Windows code signing certificate and Tauri updater keys (not configured; builds are unsigned).
- Android release keystore and `assembleRelease`/AAB; iOS signing, provisioning and TestFlight.
- Artifacts are debug or unsigned builds for testing only.
