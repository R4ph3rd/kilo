# Review: m7-pilot-feedback, round 4 (short check)

- Reviewer: reviewer (opus)
- Branch: `kilo/m7-pilot-feedback`; delta `376046c..7e23344`, docs excluded (K-PLT-114, K-PLT-113, K-PLT-115)
- Commit reviewed: `7e23344` (Merge K-PLT-115)
- Date: 2026-12-17

## Verdict

APPROVE

The fixes for the two failures on main CI (`58947ec`) are correct, and the dispatched CI run on `7e23344` is fully green. R2-F1 still holds: without the new environment variable and with a stdin that is not a pipe, the server never stops on its own. The new `KILO_LAUNCHER_STDIN=1` variable cannot be used to stop a server remotely, and the stop it triggers is graceful.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm exec prettier --check .` | pass | |
| `@kilo/server` test, PostgreSQL | pass | 370 passed, 2 skipped (as before); `package.test.ts` adds `KILO_LAUNCHER_STDIN=1` + piped `stop` → exit 0 |
| `@kilo/server-launcher` test | pass | 16 |
| `cargo test` (`apps/server-launcher/src-tauri`, scratch copy, target dir outside the repo) | pass | 10, including `server_command_sets_stdin_channel_env` |
| `node --test scripts/*.test.mjs` | pass | 21; `native-camera.test.mjs` now requires `plutil -replace ... -string "$CAM_TEXT"` and forbids PlistBuddy for the camera text |
| `node scripts/check-workflows.mjs` | pass | |
| `pnpm --filter @kilo/server-launcher tauri --version` | pass | `tauri-cli 2.13.1` through `node ../desktop/node_modules/@tauri-apps/cli/tauri.js` (K-PLT-115) |
| `pnpm --filter @kilo/server package` + `prepare-launcher-resources.mjs --platform linux-x64` (scratch) + `smoke-launcher.mjs` | pass | `launcher smoke ok` |
| GitHub Actions run 49999257323 (`workflow_dispatch`, `7e23344`) | success | every job is green: checks, e2e, build-web, build-windows, build-android, build-ios, build-launcher-windows. The Windows job log shows `launcher smoke ok`, then `Kilo Serveur_0.0.2_x64_en-US.msi` and `Kilo Serveur_0.0.2_x64-setup.exe`. Searching that log for `setupToken` finds nothing |

## R2-F1 still honoured, and abuse of the variable (packaged server, Linux, scratch config)

| Case | Result |
| --- | --- |
| `--launcher < /dev/null`, no variable | keeps running, logs `launcher: stdin is not a pipe, no stdin stop channel` |
| `KILO_LAUNCHER=1`, closed stdin (`0<&-`), no variable | keeps running |
| a pipe closed after 2 s, no variable | exit 0 (FIFO detected on Linux), `launcher: stdin closed, stopping` |
| `KILO_LAUNCHER_STDIN=true` (not `1`), `< /dev/null` | keeps running (only `1` enables the channel) |
| `KILO_LAUNCHER_STDIN=1` without launcher mode, `< /dev/null` | keeps running (the channel exists only in launcher mode) |
| `KILO_LAUNCHER_STDIN=1 --launcher`, `< /dev/null` or closed stdin | exit 0 at once, with `launcher: stdin closed, stopping` |

Why the variable is safe:

- The last row is what the operator asked for: two explicit settings, launcher mode and `KILO_LAUNCHER_STDIN=1`, together mean « my stdin is the control channel ».
- Kilo Serveur sets the variable only on the child process it spawns with a piped stdin (`server_command`, Rust test). The smoke does the same.
- Nothing reachable over the network can set or change it.
- The resulting stop is graceful: Fastify and the pool are closed, exit 0, and a log line says why. Events are append-only and nothing is lost.
- `platform.md` documents the variable.
- Nothing here matters for the store. A separate install that copies Kilo Serveur's environment into a service would stop at once, but visibly (log line) and harmlessly.

## The other fixes

- K-PLT-114: `plutil -replace NSCameraUsageDescription -string "$CAM_TEXT"` takes the text as its own argument, so the apostrophe is no longer parsed, then `plutil -extract ... raw` reads it back and the job fails if the value differs. The iOS job succeeded on `7e23344`. The ATS step keeps PlistBuddy, whose values carry no quotes, and is unchanged.
- K-PLT-113, smoke diagnostics: on failure the smoke prints the child's last 20 stdout lines with every `KILO_LAUNCHER` line removed (status lines hold the setup token), plus its last 20 stderr lines. The server never writes the token to stderr. stderr is now piped and drained, so the child cannot block on a full pipe.
- K-PLT-113, stdin reading: `process.stdin` with `setEncoding('utf8')`, the stream API, which works on Windows pipes (proved by the Windows smoke).
- K-PLT-115: the `tauri` script no longer relies on a POSIX path to `.bin/tauri`, so `pnpm --filter @kilo/server-launcher tauri build` works under `cmd` on Windows. The CI log shows the MSI and NSIS bundles produced.

## Correction to my round-3 assessment

In round 3 I expected `fstat` on Windows to report a pipe as FIFO. Main CI showed `isControlPipe` returning false there; my reading of libuv was wrong for this case. As I said then, the Windows smoke caught it. K-PLT-113 removes the dependency on `fstat` for Kilo Serveur. On Windows the `fstat` fallback stays off, which is the safe direction: no stdin stop channel unless the variable is set.

## Remaining gap (not blocking)

The macOS launcher builds (`release.yml` `build-launcher`, `darwin-arm64` and `darwin-x64`) run only in the release workflow. The dispatched CI covers Windows, not macOS. The macOS smoke runs the same script with the same variable, so I expect it to pass. It runs for the first time on the `v0.0.2` tag (or a release dry run).

## Findings

None.
