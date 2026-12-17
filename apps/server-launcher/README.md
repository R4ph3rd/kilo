# Kilo Serveur (launcher)

Tauri 2 app `fr.kilo.serveur`, product name "Kilo Serveur". It starts the packaged Kilo server with a
bundled Node 22 runtime, without any command line. UI: React + Vite app in `src/` (K-PLT-102), built to `dist/` (`pnpm --filter @kilo/server-launcher build`, run by `tauri build`).
In a plain browser, `pnpm --filter @kilo/server-launcher dev` uses a mock of `window.__TAURI__` (`?scenario=running|error-port|error-db`).
Rust uses only `tauri`, `serde`, `serde_json` (no sidecar or shell plugin: `std::process::Command`).

## Resource layout (for CI, K-PLT-103)

Before `tauri build`, fill these folders (only `PLACEHOLDER.txt` is tracked; contents are git-ignored):

```
apps/server-launcher/src-tauri/resources/
  server/            <- the CONTENTS of kilo-server-<v>/ (pnpm --filter @kilo/server package), so that
                        server/dist/main.js, server/package.json, server/node_modules/... exist
  node/node          <- Node 22 binary on macOS/Linux (chmod +x)
  node/node.exe      <- Node 22 binary on Windows (from nodejs.org)
```

They are bundled as `server/` and `node/` under the app resource dir (`tauri.conf.json` `bundle.resources`).
Build: `pnpm --filter @kilo/server-launcher tauri build` (uses the CLI of `@kilo/desktop`). Targets: msi, nsis, dmg, app.
Dev overrides: `KILO_SERVER_DIR` (folder holding `dist/main.js`) and `KILO_NODE` (node binary).

## Runtime behaviour

Spawns `node dist/main.js --launcher` in `server/` with `KILO_CONFIG=<app data dir>/kilo-server.json` and
`PORT` (default 3000). Stdout lines prefixed `KILO_LAUNCHER ` (JSON object with a string `type`) are forwarded;
other lines and malformed JSON are ignored. The window starts the server on open with the last used port
(`launcher.json` in the app data folder, default 3000; command `launcher_settings` returns `{ port, autoStart }`).
Stop is graceful (K-PLT-110): the launcher writes `stop\n` on the server's stdin (a `stop` line or stdin EOF makes
`--launcher` mode close Fastify and the database pool and exit 0), waits up to 5 s, then kills. Same on Windows and macOS.
The child is stopped the same way when the app exits. The setup token is kept in
memory only (last status), never written to disk or logged.

## API for K-PLT-102 (`window.__TAURI__` / `@tauri-apps/api`)

Commands (all return the state snapshot below, errors are strings):
- `start_server({ port?: number })` (default 3000; error if already running or resources missing)
- `stop_server()`
- `server_state()`

Snapshot: `{ running: boolean, lastStatus: object|null, lastError: object|null, exitCode: number|null, stderrTail: string[] }`
(`lastStatus`/`lastError` are the last K-PLT-100 payloads, `stderrTail` the last 20 stderr lines).

Events:
- `kilo://status`: payload is the parsed K-PLT-100 object as is (`type` "status" or "error").
- `kilo://exit`: `{ code: number|null }` when the server process ended (null if stopped by `stop_server`).

Window close: the app does not intercept it; the UI asks for confirmation (`onCloseRequested`, needs `core:window:allow-destroy`),
and the child is killed on app exit.
