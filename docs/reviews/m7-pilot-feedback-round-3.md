# Review: m7-pilot-feedback, round 3 (short check)

- Reviewer: reviewer (opus)
- Branch: `kilo/m7-pilot-feedback`; delta `6fd80c3..376046c` (K-PLT-112, K-PLT-111)
- Commit reviewed: `376046c` (Merge K-PLT-111)
- Date: 2026-12-17

## Verdict

APPROVE

Both round-2 findings are closed, and I found no regression. Kilo Serveur still stops the server gracefully, and the server no longer stops on its own when stdin is `/dev/null`, a closed stdin, a file or a TTY.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `@kilo/server` test, PostgreSQL | pass | 368 passed, 2 skipped (as before); `package.test.ts` covers EOF on a pipe (exit 0 plus a log line) and `/dev/null` stdin (still serving after 2 s) |
| `@kilo/server-launcher` test | pass | 16 |
| `pnpm --filter @kilo/server package` + `prepare-launcher-resources.mjs --platform linux-x64` (scratch) + `smoke-launcher.mjs` | pass | `launcher smoke ok`: the stop line on a piped stdin gives exit 0 |

## Round-2 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| R2-F1 [MINOR] closed stdin stops the server in launcher mode | closed | `isControlPipe(0)` (FIFO or socket) arms the stdin channel only for a pipe open at start (`launcher.ts`, `main.ts`). One plain log line gives the reason; no `KILO_LAUNCHER ` prefix is added, so the status protocol is unchanged. `platform.md` documents the stop channel |
| R2-F2 [MINOR] guide says « Arrêter » asks for confirmation | closed | `install.md` now says « Arrêter le serveur » stops at once without confirmation, and that closing the window asks « Arrêter le serveur et quitter ? ». This matches `App.tsx` |

## Probes (packaged server, scratch config, Linux)

| stdin | Result |
| --- | --- |
| `--launcher < /dev/null` | keeps running (timeout reached), logs `launcher: stdin is not a pipe, no stdin stop channel` |
| `KILO_LAUNCHER=1 < /dev/null` | same |
| closed stdin (`0<&-`) | same |
| a regular file containing `stop` | same: a file is not a control channel |
| a pipe closed after 2 s (`(sleep 2) \| node ...`) | exit 0, logs `launcher: stdin closed, stopping` |
| piped `stop` line (`smoke-launcher.mjs`) | exit 0 |

The setup token appears only in the `KILO_LAUNCHER` JSON line. The new log lines do not carry it.

## Windows assumption (`fstat` reports a pipe as FIFO)

This is my assessment from reading the code, not something I could run here.

- On Windows, Node's `fs.fstatSync` goes through libuv. For a handle whose `GetFileType` is `FILE_TYPE_PIPE`, libuv reports `S_IFIFO`, and `FILE_TYPE_CHAR` (console, `NUL`) as `S_IFCHR`.
- Both pipe creators involved give `FILE_TYPE_PIPE`: Rust's `Stdio::piped()`, used by Kilo Serveur, and Node's `stdio: 'pipe'`, used by the smoke. Both are pipe handles.
- So `isFIFO()` should be true under Kilo Serveur, and a `NUL` or console stdin is correctly not a control pipe.
- The Windows CI smoke covers it end to end. `smoke-launcher.mjs` runs on `windows-latest` in ci.yml `build-launcher-windows` (push to main) and in release.yml `build-launcher`. It writes `stop` on a piped stdin and requires exit 0 within 10 s. If `isControlPipe` returned false on Windows, no stop channel would exist, the process would be killed, and the smoke would fail with « launcher did not exit within 10s after stop ».
- Residual gaps:
  - That job has not run yet; it first runs on the merge to main.
  - The smoke's pipe comes from libuv, not from Rust. Both are pipe-type handles, so I do not expect a difference.
  - If the assumption were wrong, the user-visible effect would be limited: the stop would fall back to the kill after 5 s, and the server would not stop on its own when the launcher dies.

## Findings

None.
