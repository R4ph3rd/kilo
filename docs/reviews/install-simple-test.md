# install-simple: test report

- Branch `kilo/install-simple`, head ca3f77a, base `kilo/storefront-ai` at 4575100.
- Logs: `/tmp/claude-0/s/073107486196/scratchpad/verify-install/`.

## Stages

| Stage | Command | Result |
| --- | --- | --- |
| Install | `pnpm install --frozen-lockfile` | pass |
| Lint | `pnpm lint` | pass |
| Typecheck | `pnpm typecheck` | pass |
| Unit tests | `pnpm test` with both PostgreSQL URLs | pass: core 845, design-system 739, db 531 + 1 skip (pre-existing `synthetic.test.ts:67`), server 599, server-launcher 25, store 90, desktop 660 (3,489) |
| Build | `pnpm build` | pass (chunk-size warning only) |
| Python | `cd analytics && uv run pytest` | 246 passed |
| Scripts | `node --test scripts/*.test.mjs` | 66 pass, 6 skipped (ENV: no `pwsh`, PowerShell tests) |
| Rust modules | `node scripts/rust-module-tests.mjs` | 6 modules, 49 tests pass (Linux) |
| Site | `pnpm site:check` | pass |
| Workflows | `node scripts/check-workflows.mjs` | pass |
| E2E desktop | Playwright, `VITE_KILO_SIM=1`, `--trace off` | 46/46, including first-run, join-device and install-journey |
| E2E store | Playwright | 30 passed + 2 intentional mobile skips |
| Pages `/install/` | `scripts/build-pages.test.mjs` | 3/3 (task-level Playwright check of the page: 5/5) |
| cargo check | — | ENV here (GTK and WebKit missing) |

## GitHub CI on Windows (ci.yml dispatch on the branch)

- Run 52535874143 (72fcdd4):
  - checks, e2e (after a Docker pull flake), the web, Android, iOS and Windows till builds, and the Kilo Serveur build all pass;
  - `windows-install` failed at « Rust tests » (CONFIG: duplicate manifest), fixed in f86d5c3.
- Run 52539019122 (fa6e883):
  - every job passes up to `windows-install`, including the Rust module tests on Windows, the PostgreSQL fetch and the embedded smoke test;
  - `windows-install` then failed in the Kilo Serveur `tauri build` with os error 433 on D:, a runner disk error (FLAKY); the same build passes in `build-launcher-windows`;
  - rerun in progress;
  - the next expected stop is the empty VC++ runtime SHA-256 pin (by design).
- `windows-install-script`: passes on its skip path, because no release with the installer exists yet.

## Criteria to tests

| Task | Test evidence |
| --- | --- |
| K-PLT-156 | `embedded.test.ts`, `embedded.integration.test.ts`, `local-setup.test.ts`; core `auto.test.ts` |
| K-PLT-157 | `scripts/fetch-postgres.test.mjs`; a real Maven download; the Windows CI fetch with SHA ok |
| K-PLT-158 | `embedded.rs`, `autostart.rs`, `instance.rs` module tests; Linux `embedded_e2e.rs`; the smoke test with embedded PostgreSQL (Linux and Windows CI) |
| K-DSY-044 | ChoiceCardGroup, JoinCode, ReadyState and Numpad tests; Storybook build |
| K-PLT-159 | firstRun tests; e2e `first-run.spec.ts` |
| K-PLT-160 | core mdns and join tests; server `mdns.test.ts`, `join.test.ts` |
| K-PLT-161 | `join.test.tsx`; e2e `join-device.spec.ts` |
| K-PLT-162 | `build-installer.test.mjs` (makensis compile); Wine run with stubs; the Windows CI job (pending, see above) |
| K-PLT-163 | `install-windows.test.mjs` (PowerShell 7 on Linux with stubs); CI job (skip path) |
| K-PLT-164 | `build-pages.test.mjs`; task Playwright check |
| K-PLT-165 | update tests (semver, SHA256SUMS, ticket guard, banner, confirmation) |
| K-PLT-166 | `auto-backup.test.ts` (fake timers), `auto-backup.integration.test.ts` (backup then restore) |
| K-PLT-167 | link check |
| K-PLT-168 | e2e `install-journey.spec.ts`, 3 runs in a row: offline add line ≤ 24 ms, ticket ≤ 296 ms |
| K-PLT-170, 171, 173, 175 | `local_server.rs`, `mdns.rs`, `embedded.rs`, `update.rs` module tests |
| K-PLT-172, 174 | firstRun, backup, join and launcher tests; `lan-urls.test.ts` |

## Open (ENV or human)

- Real Windows checks:
  - install, setup, upgrade and uninstall (CI job pending);
  - UAC;
  - tray, start at login;
  - a user folder name with accents;
  - discovery between two computers;
  - a real update;
  - the PowerShell 5.1 script.
- Blockers before any release:
  - the VC++ runtime SHA-256 pin;
  - a release that contains the installer, needed for the AI path.

## Windows CI after the round 1 fixes (run 52550191549, bdfb5c1)

Every job is green, `windows-install` included. That job:
- builds `Kilo-Installer-<v>-windows.exe`, an artifact of 75 MB;
- installs it silently;
- runs the automatic setup: the store is created, a second setup is refused, and the setup secret is retired;
- reinstalls while the server is running (the upgrade path), and the store is still there;
- uninstalls silently: the apps, the firewall rules and the start-at-login entry are removed, and the server is stopped;
- checks that the database folder and the server configuration are still there.

The VC++ runtime is verified by its pinned SHA-256 and its Microsoft Authenticode signature.

## Re-test after review round 1 (head 517e66d)

- Logs: `/tmp/claude-0/s/073107486196/scratchpad/verify-install-2/`.
- Install, lint, typecheck, build: pass.
- Unit tests: core 845, design-system 739, db 531 + 1 skip, server 605, server-launcher 25, store 90, desktop 668.
- Python: 246 passed.
- Scripts: 83 pass, 6 pwsh skips.
- Rust modules: 6 modules pass.
- Site and workflows checks: pass.
- Playwright desktop: 46/46.
- Not run: the Playwright store suite. The verify agent stopped on a usage limit before it; the reviewer runs it in round 2. No change since round 1 touches `apps/store`.
