# Task brief: K-PLT-103 Kilo Serveur builds in CI and release

- Module: platform · Agent: build-agent · Model: sonnet · Wave 2 · Item 20

## Owned paths

- .github/workflows/ci.yml, .github/workflows/release.yml (new launcher jobs; do not reorder or alter existing jobs beyond wiring the new assets into publish and SHA256SUMS), scripts/ (a resource-preparation script and its test), apps/server-launcher/package.json scripts only, docs/harness/CI.md. K-PLT-098 adds camera steps to the Android/iOS steps in parallel: do not touch those.

## Input

K-PLT-101 README (apps/server-launcher/README.md): resources layout `src-tauri/resources/server/` = contents of the packaged `kilo-server-<v>/` (must contain `dist/main.js`, `package.json`, `node_modules`), `src-tauri/resources/node/node` (macOS, chmod +x) or `node/node.exe` (Windows); targets msi, nsis, dmg, app; build with `pnpm --filter @kilo/server-launcher tauri build` (uses the desktop Tauri CLI). K-PLT-102 (in parallel) sets `build.beforeBuildCommand`/`frontendDist` to a Vite build.

## Acceptance criteria

1. A script `scripts/prepare-launcher-resources.mjs --server <dir of kilo-server-<v>> --node-version 22.x.y --platform win-x64|darwin-arm64|darwin-x64` that downloads the official Node binary from nodejs.org (`https://nodejs.org/dist/v<ver>/`), verifies it against that release's `SHASUMS256.txt`, extracts only the node executable into `resources/node/`, and copies the server into `resources/server/`. Pin one Node 22 LTS version in one place. Unit-test the pure parts (URL/asset name per platform, SHASUMS parsing).
2. release.yml: a `build-launcher` matrix job (windows-latest; macos-latest for arm64 and x64 via `--target x86_64-apple-darwin`, or a universal build if simpler and reliable) that needs `build-server` (reuse its artifact), prepares resources, runs the Tauri build, and smoke-tests the bundled pair: run the bundled node on `resources/server/dist/main.js --launcher` with a temp `KILO_CONFIG` and assert a `KILO_LAUNCHER {"type":"status"` line within 30 s, then stop it.
3. Published assets added to `publish` and SHA256SUMS: `kilo-serveur-<v>-windows-setup.exe`, `kilo-serveur-<v>-windows.msi`, `kilo-serveur-<v>-macos-arm64.dmg`, `kilo-serveur-<v>-macos-x64.dmg` (adjust names if universal: `-macos.dmg`). Release notes text mentions unsigned builds (SmartScreen « Informations complémentaires → Exécuter quand même », macOS right-click → Ouvrir).
4. ci.yml: on push to main (same condition as the other platform builds) build the Windows launcher as a check; branches keep running lint/typecheck/tests only.
5. `node scripts/check-workflows.mjs` passes (update it if it must know the new job), actionlint-style sanity (yaml parses), and the existing script tests pass. You cannot run Windows/macOS jobs here: validate everything you can locally (Linux: run the prepare script for `linux-x64` as a dry run if you add that platform for testing, and the `--launcher` smoke with system node against a locally packaged server via the existing packaging script).

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "Merge K-PLT-101", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-103: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
