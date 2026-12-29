# Kilo Serveur (launcher)

Tauri 2 app `fr.kilo.serveur`, product name "Kilo Serveur". It starts the packaged Kilo server with a
bundled Node 22 runtime and a bundled PostgreSQL 16, without any command line. UI: React + Vite app in `src/` (K-PLT-102), built to `dist/` (`pnpm --filter @kilo/server-launcher build`, run by `tauri build`).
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
  postgres/          <- Windows only: bin/, lib/, share/ and the licence, written by
                        `node scripts/fetch-postgres.mjs` (pinned PostgreSQL 16, K-PLT-157)
```

`postgres/` holds only `initdb`, `pg_ctl` and `postgres` as programs (no `psql`, `pg_dump` or `pg_isready`). Without it
(macOS, development) the app behaves as before and the database is set up with the guided installer.
`PLACEHOLDER.txt` alone is enough to build. They are bundled as `server/`, `node/` and `postgres/` under the app resource dir (`tauri.conf.json` `bundle.resources`).
Build: `pnpm --filter @kilo/server-launcher tauri build` (uses the CLI of `@kilo/desktop`). Targets: msi, nsis, dmg, app.
Dev overrides: `KILO_SERVER_DIR` (folder holding `dist/main.js`) and `KILO_NODE` (node binary); either one
turns the embedded database off, unless `KILO_PG_BIN` (a PostgreSQL `bin` folder) is set.

## Runtime behaviour

Spawns `node dist/main.js --launcher` in `server/` with `KILO_CONFIG=<app data dir>/kilo-server.json` and
`PORT` (the saved port, default 3000). With the embedded database it first starts PostgreSQL and adds
`--embedded-db` (see below). Stdout lines prefixed `KILO_LAUNCHER ` (JSON object with a string `type`) are forwarded;
other lines and malformed JSON are ignored. The window starts the server on open with the last used port
(`launcher.json` in the app data folder: `{ port, pgPort, startAtLogin }`, default port 3000; an older `{ port }` file
is read as is). The HTTP port never changes by itself, because tills keep the server URL from pairing: if it is busy,
the start fails with the server's `EADDRINUSE` error.
Stop is graceful (K-PLT-110): the launcher writes `stop\n` on the server's stdin (a `stop` line or stdin EOF makes
`--launcher` mode close Fastify and the database pool and exit 0), waits up to 5 s, then kills. Same on Windows and macOS.
The child is stopped the same way when the app exits. The setup token is kept in
memory only (last status), never written to disk or logged.

## API for K-PLT-102 (`window.__TAURI__` / `@tauri-apps/api`)

Commands (all return the state snapshot below, errors are strings):
- `start_server({ port?: number })` (default: the saved port; error if running on another port or resources missing; on the
  same port it just returns the state)
- `stop_server()`
- `server_state()`
- `launcher_settings()`: `{ port, autoStart, startAtLogin, startAtLoginSupported }`
- `set_start_at_login({ enabled: boolean })`: returns the settings

Snapshot: `{ running: boolean, lastStatus: object|null, lastError: object|null, exitCode: number|null, stderrTail: string[] }`
(`lastStatus`/`lastError` are the last K-PLT-100 payloads, `stderrTail` the last 20 stderr lines).

Events:
- `kilo://status`: payload is the parsed K-PLT-100 object as is (`type` "status" or "error").
- `kilo://exit`: `{ code: number|null }` when the server process ended (null if stopped by `stop_server`).

Window close: the app does not intercept it; the UI asks for confirmation (`onCloseRequested`, needs `core:window:allow-destroy`),
and the server, then the database, are stopped on app exit.

## Embedded PostgreSQL (K-PLT-158)

The database runs when the bundled binaries exist, `KILO_DATABASE_URL` is not set, and the data folder is not an
earlier installation (a `kilo-server.json`, or an archive of it, without `pgdata/`: that store keeps its own PostgreSQL).

Files in the app data folder (`%APPDATA%\fr.kilo.serveur` on Windows):

| File | Content |
| --- | --- |
| `pgdata/` | The store's database. Never deleted by Kilo |
| `pg-superuser` | Generated superuser password, owner only (0600 on Unix; the AppData ACL on Windows). Never logged |
| `postgres.log` (`.log.1`) | PostgreSQL log, rotated at 5 MB. Failed statements are not logged (they could hold passwords) |
| `kilo-server.json`, `setup-secret`, `local-pair-secret`, `backups/` | Written by the server |
| `instance.port` | One instance per user: a second start shows the first window and exits |

First run: `initdb -U kilo_superuser --auth=scram-sha-256 -E UTF8 --locale=C` in `pgdata.init/`, renamed to `pgdata/`
on success (an interrupted folder is renamed aside, not deleted). Each start: stop a PostgreSQL left by a crashed
launcher, run `postgres -D pgdata` as a child on `127.0.0.1` only (port from 5433, remembered, may move), wait until
`postmaster.pid` says `ready`, then start the server with `KILO_DATA_DIR` and `KILO_EMBEDDED_SUPERUSER_URL` (child
environment only). On Windows, `postgres.exe` refuses an administrator account: the launcher then uses `pg_ctl start`.
Stop: the server first, then `pg_ctl stop -m fast`, killed after 15 s.

`KILO_BACKUP_DIR` is deliberately not set: backups stay in `<data>/backups`. They hold the signing private key, and
the Documents folder is often synced to a cloud (checklist I-6, provisional).

## Start at login and tray

On by default, applied at each launch of a release build: Windows value `Kilo Serveur` under
`HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (`reg.exe`), macOS
`~/Library/LaunchAgents/fr.kilo.serveur.plist`; both pass `--minimized`. With `--minimized` the window stays hidden
(tray icon: « Ouvrir Kilo Serveur », « Arrêter et quitter ») and the server starts at once, without waiting for the page.

## Upgrade and uninstall

Upgrading keeps the app data folder, so the database, settings and backups stay. Uninstalling never deletes it:
the NSIS hooks (`src-tauri/installer-hooks.nsh`) force Tauri's « Delete the application data » option (and
`/DELETEAPPDATA`) off, and stop PostgreSQL first. The MSI does not touch it. To remove a store's data, a person has
to delete the folder by hand.

## Tests

`cargo test` (needs the Tauri system libraries). Without them, the logic is tested with rustc alone, from `src-tauri/`:
`rustc --edition 2021 --test src/embedded.rs` (also `autostart.rs`, `instance.rs`), and end to end with a built
server with `tests/embedded_e2e.rs` (see its header).
