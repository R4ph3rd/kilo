//! Kilo Serveur launcher (K-PLT-101): starts the packaged Kilo server with the bundled Node runtime
//! and forwards its `KILO_LAUNCHER ` status lines (contract: K-PLT-100) to the webview.
//! The setup token only lives in memory (last status) and is never written to disk or logs.
//! K-PLT-158: also runs the embedded PostgreSQL (`embedded`), starts at login (`autostart`), lives
//! in the tray and runs once per user (`instance`).

pub mod autostart;
pub mod embedded;
pub mod instance;

use embedded::{choose_mode, Mode, ModeInput, Paths, Postgres, Settings};
use serde_json::{json, Value};
use std::ffi::OsString;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, State};

pub const LINE_PREFIX: &str = "KILO_LAUNCHER ";
pub const EVENT_STATUS: &str = "kilo://status";
pub const EVENT_EXIT: &str = "kilo://exit";
pub const DEFAULT_PORT: u16 = 3000;
const STDERR_TAIL: usize = 20;
/// Grace period of a stop: the server gets this long to close Fastify and its database pool.
pub const STOP_GRACE: Duration = Duration::from_secs(5);
const SETTINGS_FILE: &str = "launcher.json";

/// `launcher.json`, kept in the launcher's own app data (not in the server config). Migration and
/// fallbacks are in `Settings::from_fields`.
pub fn parse_settings(text: &str) -> Settings {
    let v = serde_json::from_str::<Value>(text).unwrap_or(Value::Null);
    Settings::from_fields(
        v.get("port").and_then(Value::as_u64),
        v.get("pgPort").and_then(Value::as_u64),
        v.get("startAtLogin").and_then(Value::as_bool),
        DEFAULT_PORT,
    )
}

/// A flat object: the desktop till reads `port` from it (K-PLT-170).
pub fn render_settings(s: &Settings) -> String {
    json!({ "port": s.port, "pgPort": s.pg_port, "startAtLogin": s.start_at_login }).to_string()
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn load_settings(app: &AppHandle) -> Settings {
    let text = data_dir(app)
        .ok()
        .and_then(|d| std::fs::read_to_string(d.join(SETTINGS_FILE)).ok())
        .unwrap_or_default();
    parse_settings(&text)
}

/// Read, change, write (beside then rename, the till may be reading).
fn update_settings(app: &AppHandle, change: impl FnOnce(&mut Settings)) {
    static WRITING: Mutex<()> = Mutex::new(());
    let _guard = WRITING.lock();
    let mut settings = load_settings(app);
    change(&mut settings);
    if let Ok(dir) = data_dir(app) {
        let _ = std::fs::create_dir_all(&dir);
        let tmp = dir.join(format!("{SETTINGS_FILE}.tmp"));
        if std::fs::write(&tmp, render_settings(&settings)).is_ok() {
            let _ = std::fs::rename(tmp, dir.join(SETTINGS_FILE));
        }
    }
}

/// Graceful stop, the same on Windows and macOS (no POSIX signal): writes `stop\n` on the child's
/// stdin, waits up to `grace` for it to exit, then kills it. Returns true when it exited by itself.
pub fn stop_child(child: &mut Child, stdin: Option<ChildStdin>, grace: Duration) -> bool {
    if let Some(mut input) = stdin {
        let _ = input.write_all(b"stop\n");
        let _ = input.flush();
        // Dropping stdin also signals EOF, which the server treats as a stop request.
    }
    let deadline = Instant::now() + grace;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => return true,
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(25)),
            _ => break,
        }
    }
    let _ = child.kill();
    let _ = child.wait();
    false
}

/// Parses one stdout line. Only lines with the prefix and a JSON object carrying a string `type`
/// are accepted; everything else (other logs, malformed JSON) is ignored.
pub fn parse_launcher_line(line: &str) -> Option<Value> {
    let payload = line
        .trim_end_matches(['\r', '\n'])
        .strip_prefix(LINE_PREFIX)?;
    let value: Value = serde_json::from_str(payload).ok()?;
    match value.get("type") {
        Some(Value::String(_)) if value.is_object() => Some(value),
        _ => None,
    }
}

#[derive(Default)]
struct Inner {
    child: Option<Child>,
    stdin: Option<ChildStdin>,
    generation: u64,
    port: u16,
    last_status: Option<Value>,
    last_error: Option<Value>,
    exit_code: Option<i32>,
    stderr_tail: Vec<String>,
}

#[derive(Default, Clone)]
pub struct ServerState {
    inner: Arc<Mutex<Inner>>,
    /// The embedded PostgreSQL. Its lock is also held for a whole start or stop, so these never
    /// overlap. Taken before `inner`, never after.
    database: Arc<Mutex<Option<Postgres>>>,
    closing: Arc<AtomicBool>,
}

fn snapshot(inner: &Inner) -> Value {
    json!({
        "running": inner.child.is_some(),
        "lastStatus": inner.last_status,
        "lastError": inner.last_error,
        "exitCode": inner.exit_code,
        "stderrTail": inner.stderr_tail,
    })
}

fn exe_name(base: &str) -> String {
    if cfg!(windows) {
        format!("{base}.exe")
    } else {
        base.to_string()
    }
}

/// `resources/server/dist/main.js` and `resources/node/node[.exe]`; `KILO_SERVER_DIR` and
/// `KILO_NODE` override them for development.
fn locate(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    let res = app.path().resource_dir().map_err(|e| e.to_string())?;
    let server = std::env::var_os("KILO_SERVER_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| res.join("server"));
    let node = std::env::var_os("KILO_NODE")
        .map(PathBuf::from)
        .unwrap_or_else(|| res.join("node").join(exe_name("node")));
    if !server.join("dist").join("main.js").is_file() {
        return Err(format!(
            "server introuvable : {}",
            server.join("dist/main.js").display()
        ));
    }
    if !node.is_file() {
        return Err(format!("node introuvable : {}", node.display()));
    }
    Ok((server, node))
}

/// Command that starts the bundled server. K-PLT-113: `KILO_LAUNCHER_STDIN=1` tells the server
/// that stdin is our stop channel (fstat cannot detect a pipe reliably on Windows).
fn server_command(
    node: &Path,
    server_dir: &Path,
    data_dir: &Path,
    port: u16,
    reset_config: bool,
    embedded_env: Option<Vec<(&'static str, OsString)>>,
) -> Command {
    let mut cmd = Command::new(node);
    cmd.args(["dist/main.js", "--launcher"]);
    if let Some(env) = embedded_env {
        cmd.arg("--embedded-db").envs(env);
    }
    if reset_config {
        // K-PLT-124: the server archives its config file (rename, never delete) and starts in setup mode.
        cmd.arg("--reset-config");
    }
    cmd.current_dir(server_dir)
        .env("KILO_CONFIG", data_dir.join("kilo-server.json"))
        .env("PORT", port.to_string())
        .env("KILO_LAUNCHER_STDIN", "1")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    cmd
}

/// Starts the embedded PostgreSQL when this installation uses it, and returns the server's extra
/// environment.
fn prepare_database(
    app: &AppHandle,
    database: &mut Option<Postgres>,
    node: &Path,
    data_dir: &Path,
    port: u16,
) -> Result<Option<Vec<(&'static str, OsString)>>, String> {
    // Left over when the server ended by itself.
    if let Some(previous) = database.take() {
        previous.stop();
    }
    let paths = Paths::new(data_dir);
    let res = app.path().resource_dir().map_err(|e| e.to_string())?;
    let bundled = embedded::strip_verbatim(&res.join("postgres").join("bin"));
    let mode = choose_mode(ModeInput {
        database_url: std::env::var_os("KILO_DATABASE_URL").is_some(),
        pg_bin_override: std::env::var_os("KILO_PG_BIN").map(PathBuf::from),
        dev_override: std::env::var_os("KILO_SERVER_DIR").is_some()
            || std::env::var_os("KILO_NODE").is_some(),
        bundled_bin: embedded::exe(&bundled, "postgres")
            .is_file()
            .then_some(bundled),
        initialized: paths.initialized(),
        server_config: paths.has_server_config(),
    })?;
    let Mode::Embedded(bin) = mode else {
        return Ok(None);
    };
    embedded::stop_orphan(&bin, &paths);
    let password = embedded::ensure_cluster(&bin, node, &paths)?;
    let pg_port =
        embedded::choose_pg_port(load_settings(app).pg_port, port, embedded::port_is_free)
            .ok_or("base de donnees : aucun port libre")?;
    *database = Some(Postgres::start(&bin, &paths, pg_port)?);
    update_settings(app, |s| s.pg_port = Some(pg_port));
    Ok(Some(embedded::server_env(data_dir, &password, pg_port)))
}

/// Database first, then the server. Blocks (first run: `initdb`); never call on the main thread.
fn spawn(
    app: &AppHandle,
    state: &ServerState,
    port: u16,
    reset_config: bool,
) -> Result<(), String> {
    let locked = |_| "etat verrouille".to_string();
    let mut database = state.database.lock().map_err(locked)?;
    if state.closing.load(Ordering::SeqCst) {
        return Err("Kilo Serveur se ferme".into());
    }
    {
        let guard = state
            .inner
            .lock()
            .map_err(|_| "etat verrouille".to_string())?;
        if guard.child.is_some() {
            // Started at login before the window asked for it: nothing to do.
            if guard.port == port && !reset_config {
                return Ok(());
            }
            return Err("le serveur est deja demarre".into());
        }
    }
    let (server_dir, node) = locate(app)?;
    let data_dir = data_dir(app)?;
    std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
    // Before the secret files exist: the till reads the port next to them.
    update_settings(app, |s| s.port = port);
    let embedded_env = prepare_database(app, &mut database, &node, &data_dir, port)?;
    let mut cmd = server_command(
        &node,
        &server_dir,
        &data_dir,
        port,
        reset_config,
        embedded_env,
    );
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let mut child = match cmd.spawn() {
        Ok(child) => child,
        Err(e) => {
            if let Some(pg) = database.take() {
                pg.stop();
            }
            return Err(e.to_string());
        }
    };
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "etat verrouille".to_string())?;
    let stdin = child.stdin.take();
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    guard.generation += 1;
    let generation = guard.generation;
    guard.child = Some(child);
    guard.stdin = stdin;
    guard.port = port;
    guard.last_status = None;
    guard.last_error = None;
    guard.exit_code = None;
    guard.stderr_tail.clear();
    drop(guard);
    drop(database);

    if let Some(stderr) = stderr {
        let st = state.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                if let Ok(mut g) = st.inner.lock() {
                    if g.generation == generation {
                        g.stderr_tail.push(line);
                        let excess = g.stderr_tail.len().saturating_sub(STDERR_TAIL);
                        g.stderr_tail.drain(..excess);
                    }
                }
            }
        });
    }
    if let Some(stdout) = stdout {
        let st = state.clone();
        let app = app.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                let Some(msg) = parse_launcher_line(&line) else {
                    continue;
                };
                if let Ok(mut g) = st.inner.lock() {
                    if g.generation != generation {
                        return;
                    }
                    if msg["type"] == "error" {
                        g.last_error = Some(msg.clone());
                    } else {
                        g.last_status = Some(msg.clone());
                    }
                }
                let _ = app.emit(EVENT_STATUS, msg);
            }
            // stdout closed: the child exited (or was stopped, in which case it is already taken).
            let child = match st.inner.lock() {
                Ok(mut g) if g.generation == generation => {
                    g.stdin = None;
                    g.child.take()
                }
                _ => None,
            };
            if let Some(mut child) = child {
                let code = child.wait().ok().and_then(|s| s.code());
                if let Ok(mut g) = st.inner.lock() {
                    g.exit_code = code;
                }
                // The server ended by itself: stop its database, unless a new start took over.
                if let Ok(mut database) = st.database.lock() {
                    let ours = st
                        .inner
                        .lock()
                        .is_ok_and(|g| g.child.is_none() && g.generation == generation);
                    if ours {
                        if let Some(pg) = database.take() {
                            pg.stop();
                        }
                    }
                }
                let _ = app.emit(EVENT_EXIT, json!({ "code": code }));
            }
        });
    }
    Ok(())
}

/// Stops the server, then the database. True when a server was running.
fn kill(state: &ServerState) -> bool {
    let database = state.database.lock();
    let (child, stdin) = match state.inner.lock() {
        Ok(mut g) => (g.child.take(), g.stdin.take()),
        Err(_) => (None, None),
    };
    let was_running = child.is_some();
    if let Some(mut c) = child {
        stop_child(&mut c, stdin, STOP_GRACE);
    }
    if let Some(pg) = database.ok().and_then(|mut d| d.take()) {
        pg.stop();
    }
    was_running
}

// async: the first start runs `initdb` and must not freeze the window.
#[tauri::command]
async fn start_server(
    app: AppHandle,
    state: State<'_, ServerState>,
    port: Option<u16>,
    reset_config: Option<bool>,
) -> Result<Value, String> {
    // Never another port by itself: tills keep the server URL from pairing.
    let port = port.unwrap_or_else(|| load_settings(&app).port);
    spawn(&app, &state, port, reset_config.unwrap_or(false))?;
    server_state(state)
}

/// Settings shown at window open.
#[tauri::command]
fn launcher_settings(app: AppHandle) -> Value {
    let settings = load_settings(&app);
    json!({
        "port": settings.port,
        "autoStart": true,
        "startAtLogin": settings.start_at_login,
        "startAtLoginSupported": autostart::supported(),
    })
}

fn apply_start_at_login(app: &AppHandle, enabled: bool) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    autostart::apply(enabled, &embedded::strip_verbatim(&exe), &home)
}

#[tauri::command]
async fn set_start_at_login(app: AppHandle, enabled: bool) -> Result<Value, String> {
    apply_start_at_login(&app, enabled)?;
    update_settings(&app, |s| s.start_at_login = enabled);
    Ok(launcher_settings(app))
}

// async: the stop waits for both processes and must not freeze the window.
#[tauri::command]
async fn stop_server(app: AppHandle, state: State<'_, ServerState>) -> Result<Value, String> {
    if kill(&state) {
        if let Ok(mut g) = state.inner.lock() {
            g.exit_code = None;
        }
        let _ = app.emit(EVENT_EXIT, json!({ "code": Value::Null }));
    }
    server_state(state)
}

#[tauri::command]
fn server_state(state: State<'_, ServerState>) -> Result<Value, String> {
    let g = state
        .inner
        .lock()
        .map_err(|_| "etat verrouille".to_string())?;
    Ok(snapshot(&g))
}

fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Ouvrir Kilo Serveur", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Arr\u{ea}ter et quitter", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut tray = TrayIconBuilder::new()
        .tooltip("Kilo Serveur")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_window(app),
            // Ends with `RunEvent::Exit`, which stops the server and the database.
            "quit" => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// The window is created hidden: shown unless started at login (`--minimized`).
fn setup(app: &AppHandle) {
    let minimized = std::env::args().any(|a| a == autostart::MINIMIZED_ARG);
    if let Ok(dir) = data_dir(app) {
        match instance::claim(&dir, !minimized) {
            Ok(instance::Claim::Secondary) => std::process::exit(0),
            Ok(instance::Claim::Primary(listener)) => {
                let handle = app.clone();
                instance::serve(listener, move || show_window(&handle));
            }
            // Not able to check: better two windows than none.
            Err(_) => {}
        }
    }
    let tray = cfg!(any(windows, target_os = "macos")) && setup_tray(app).is_ok();
    if !minimized {
        show_window(app);
    } else if !tray {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.show();
            let _ = window.minimize();
        }
    }
    // Never from a development build: it would register the debug program.
    if !cfg!(debug_assertions) {
        let handle = app.clone();
        std::thread::spawn(move || {
            let enabled = load_settings(&handle).start_at_login;
            if let Err(e) = apply_start_at_login(&handle, enabled) {
                eprintln!("{e}");
            }
        });
    }
    if minimized {
        // At login, without waiting for the page: the till reads the secret files at its start.
        let handle = app.clone();
        std::thread::spawn(move || {
            let state = handle.state::<ServerState>().inner().clone();
            let port = load_settings(&handle).port;
            if let Err(e) = spawn(&handle, &state, port, false) {
                eprintln!("{e}");
            }
        });
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(ServerState::default())
        .invoke_handler(tauri::generate_handler![
            start_server,
            stop_server,
            server_state,
            launcher_settings,
            set_start_at_login
        ])
        .setup(|app| {
            setup(app.handle());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Kilo Serveur");
    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(state) = handle.try_state::<ServerState>() {
                state.closing.store(true, Ordering::SeqCst);
                kill(&state);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_prefixed_json_object() {
        let v =
            parse_launcher_line(r#"KILO_LAUNCHER {"type":"status","state":"setup","port":3000}"#)
                .unwrap();
        assert_eq!(v["state"], "setup");
        assert_eq!(v["port"], 3000);
    }

    #[test]
    fn tolerates_trailing_crlf() {
        assert!(
            parse_launcher_line("KILO_LAUNCHER {\"type\":\"error\",\"message\":\"x\"}\r\n")
                .is_some()
        );
    }

    #[test]
    fn ignores_lines_without_prefix() {
        assert!(parse_launcher_line(r#"{"type":"status"}"#).is_none());
        assert!(parse_launcher_line("server listening on 3000").is_none());
        assert!(parse_launcher_line(r#" KILO_LAUNCHER {"type":"status"}"#).is_none());
        assert!(parse_launcher_line("").is_none());
    }

    #[test]
    fn ignores_malformed_json() {
        assert!(parse_launcher_line("KILO_LAUNCHER {not json").is_none());
        assert!(parse_launcher_line("KILO_LAUNCHER ").is_none());
    }

    #[test]
    fn ignores_non_object_or_untyped_payloads() {
        assert!(parse_launcher_line("KILO_LAUNCHER [1,2]").is_none());
        assert!(parse_launcher_line("KILO_LAUNCHER 42").is_none());
        assert!(parse_launcher_line(r#"KILO_LAUNCHER {"state":"setup"}"#).is_none());
        assert!(parse_launcher_line(r#"KILO_LAUNCHER {"type":3}"#).is_none());
    }

    #[test]
    fn server_command_sets_stdin_channel_env() {
        let cmd = server_command(
            std::path::Path::new("node"),
            std::path::Path::new("srv"),
            std::path::Path::new("data"),
            3100,
            false,
            None,
        );
        let env: std::collections::HashMap<_, _> = cmd
            .get_envs()
            .map(|(k, v)| {
                (
                    k.to_string_lossy().into_owned(),
                    v.map(|v| v.to_string_lossy().into_owned()),
                )
            })
            .collect();
        assert_eq!(env.get("KILO_LAUNCHER_STDIN"), Some(&Some("1".to_string())));
        assert_eq!(env.get("PORT"), Some(&Some("3100".to_string())));
    }

    #[test]
    fn server_command_passes_reset_config_only_when_asked() {
        let args = |reset| {
            server_command(
                std::path::Path::new("node"),
                std::path::Path::new("srv"),
                std::path::Path::new("data"),
                3000,
                reset,
                None,
            )
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect::<Vec<_>>()
        };
        assert_eq!(args(false), ["dist/main.js", "--launcher"]);
        assert_eq!(args(true), ["dist/main.js", "--launcher", "--reset-config"]);
    }

    #[test]
    fn server_command_in_embedded_mode() {
        let env = embedded::server_env(Path::new("data"), "abc", 5433);
        let cmd = server_command(
            Path::new("node"),
            Path::new("srv"),
            Path::new("data"),
            3000,
            false,
            Some(env),
        );
        let args: Vec<_> = cmd.get_args().collect();
        assert_eq!(args, ["dist/main.js", "--launcher", "--embedded-db"]);
        assert!(cmd
            .get_envs()
            .any(|(k, _)| k == "KILO_EMBEDDED_SUPERUSER_URL"));
        assert!(cmd.get_envs().all(|(k, _)| k != "KILO_BACKUP_DIR"));
    }

    #[test]
    fn settings_roundtrip_and_old_file() {
        let s = Settings::from_fields(Some(3100), Some(5440), Some(false), DEFAULT_PORT);
        assert_eq!(parse_settings(&render_settings(&s)), s);
        assert_eq!(parse_settings(r#"{"port":3100}"#).port, 3100);
        assert!(parse_settings(r#"{"port":3100}"#).start_at_login);
        for bad in ["", "not json", r#"{"port":0}"#, r#"{"port":"3100"}"#] {
            assert_eq!(parse_settings(bad).port, DEFAULT_PORT);
        }
    }

    #[cfg(unix)]
    fn spawn_sh(script: &str) -> (Child, Option<ChildStdin>) {
        let mut child = Command::new("sh")
            .args(["-c", script])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take();
        (child, stdin)
    }

    #[cfg(unix)]
    #[test]
    fn stop_line_lets_the_child_exit_by_itself() {
        // Exits 0 only when it reads the `stop` line.
        let (mut child, stdin) = spawn_sh(r#"read l; [ "$l" = stop ] && exit 0; exit 3"#);
        assert!(stop_child(&mut child, stdin, Duration::from_secs(5)));
        assert_eq!(child.wait().unwrap().code(), Some(0));
    }

    #[cfg(unix)]
    #[test]
    fn stuck_child_is_killed_after_the_grace_period() {
        let (mut child, stdin) = spawn_sh("trap '' TERM; while true; do sleep 1; done");
        let started = Instant::now();
        assert!(!stop_child(&mut child, stdin, Duration::from_millis(300)));
        assert!(started.elapsed() >= Duration::from_millis(300));
        assert!(child.try_wait().unwrap().is_some());
    }

    #[test]
    fn snapshot_reports_not_running_by_default() {
        let s = snapshot(&Inner::default());
        assert_eq!(s["running"], false);
        assert!(s["lastStatus"].is_null());
    }
}
