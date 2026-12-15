# Task brief: K-PLT-003 CI/CD, desktop packaging (Tauri), mobile shells (Capacitor), web build with Storybook route

- Module: platform
- Agent: build-agent
- Model: sonnet
- Plan: docs/plans/m0-foundations.md, wave 2

## Goal

Every push and pull request runs the checks; every push to `main` additionally builds the Windows desktop app, the web app (with the design system Storybook served at `/storybook/`), the Android app and the iOS app, and uploads them as artifacts.

## Read first

1. CLAUDE.md (CI and delivery, Git flow)
2. docs/harness/GIT-FLOW.md
3. docs/plans/m0-foundations.md

## Owned paths

`.github/**`, `scripts/**`, root `package.json` scripts, `apps/desktop/package.json`, `apps/desktop/vite.config.ts`, `apps/desktop/src-tauri/**` (scaffold: Cargo.toml, tauri.conf.json, build.rs, src/main.rs, src/lib.rs, icons, capabilities), `apps/desktop/capacitor.config.ts`, `docs/harness/CI.md`. Do NOT edit `apps/desktop/src/**` or `packages/*/src/**`.

## Requirements

- `.github/workflows/ci.yml`:
  - triggers: `push` (all branches) and `pull_request`.
  - job `checks` (ubuntu): pnpm via `pnpm/action-setup`, Node 22 with pnpm cache, `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `uv` via `astral-sh/setup-uv` then `cd analytics && uv run pytest`.
  - job `e2e` (ubuntu, needs checks): `pnpm exec playwright install --with-deps chromium` (in apps/desktop), `pnpm build`, `pnpm e2e -- --trace off` (adapt to how K-PLT-001 wired it), upload report on failure.
  - jobs only `if: github.ref == 'refs/heads/main' && github.event_name == 'push'`, all `needs: [checks, e2e]`:
    - `build-web`: `pnpm --filter @kilo/desktop build:web:full` → uploads `apps/desktop/dist` (contains `storybook/index.html`).
    - `build-windows` (windows-latest): Rust stable (`dtolnay/rust-toolchain`), `Swatinem/rust-cache` on `apps/desktop/src-tauri`, `pnpm --filter @kilo/desktop tauri build` → upload `.msi`/`.exe` from `src-tauri/target/release/bundle/**`.
    - `build-android` (ubuntu): Java 17 (`actions/setup-java` temurin), `android-actions/setup-android`, build web, `npx cap add android` if `android/` absent (it is git-ignored or generated; choose generate-in-CI), `npx cap sync android`, `./gradlew assembleDebug` → upload APK.
    - `build-ios` (macos-latest): build web, `npx cap add ios` if absent, `npx cap sync ios`, `xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator -configuration Debug CODE_SIGNING_ALLOWED=NO build` (Capacitor 6/7 uses SPM or CocoaPods: handle whichever the chosen version generates) → upload the `.app` zipped.
  - `concurrency` group per ref, cancel in progress for non-main.
- `apps/desktop` scripts: `build:web` (vite build), `build:storybook` (runs `@kilo/design-system` build-storybook with `STORYBOOK_OUT=<abs>/apps/desktop/dist/storybook` and `STORYBOOK_BASE=/storybook/`), `build:web:full` (build:web then build:storybook), `tauri` (tauri CLI). Use relative `base: './'` in Vite only if needed for Capacitor/Tauri — prefer `base: '/'` for web and make Capacitor/Tauri work with it (they serve from root).
- Note: K-DSY-001 runs in parallel and will add the `build-storybook` script with env `STORYBOOK_OUT` and `STORYBOOK_BASE`. Wire to that contract; it may not exist yet in your worktree, so do not run it — just reference it.
- Tauri 2: `identifier` `fr.kilo.caisse`, productName `Kilo`, frontendDist `../dist`, devUrl `http://localhost:5173`, beforeBuildCommand `pnpm build:web`, window 1280×800 min 1024×700. Windows bundle targets `msi` and `nsis`. Default icons: generate with `pnpm tauri icon` from a simple generated PNG (a cream square with "K" — you may create the PNG with a tiny node script using only node built-ins (zlib) in `scripts/`) or commit Tauri's default icons. Run `cargo check` in `apps/desktop/src-tauri` locally (Linux needs webkit2gtk dev libs; if missing and not installable, report ENV and rely on CI — do not block).
- Capacitor (v6 or v7, latest stable): `capacitor.config.ts` appId `fr.kilo.caisse`, appName `Kilo`, webDir `dist`.
- Validate workflow syntax: run `actionlint` (download the release binary from github.com into the scratch dir if not installed) and fix all findings.
- `docs/harness/CI.md`: what runs when, artifacts, signing TODOs, how to run each locally.

## Acceptance criteria

1. actionlint passes on `.github/workflows/*.yml`.
2. `pnpm --filter @kilo/desktop build:web` exits 0.
3. `cargo check` in src-tauri exits 0, or an ENV report explaining the missing system libs.
4. `pnpm lint typecheck test` still green.

## Report

Commit as `K-PLT-003: CI/CD, Tauri, Capacitor and web build` (no push). Agent-report format.
