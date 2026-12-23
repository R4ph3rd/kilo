//! Kilo Serveur launcher (K-PLT-101): starts the packaged Kilo server with the bundled Node runtime
//! and forwards its `KILO_LAUNCHER ` status lines (contract: K-PLT-100) to the webview.
//! The setup token only lives in memory (last status) and is never written to disk or logs.

use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

pub const LINE_PREFIX: &str = "KILO_LAUNCHER ";
pub const EVENT_STATUS: &str = "kilo://status";
pub const EVENT_EXIT: &str = "kilo://exit";
pub const DEFAULT_PORT: u16 = 3000;
const STDERR_TAIL: usize = 20;
/// Grace period of a stop: the server gets this long to close Fastify and its database pool.
pub const STOP_GRACE: Duration = Duration::from_secs(5);
const SETTINGS_FILE: &str = "launcher.json";

/// Last used port, kept in the launcher's own app data (not in the server config).
/// Anything missing, malformed or out of range falls back to the default port.
pub fn parse_saved_port(text: &str) -> u16 {
    serde_json::from_str::<Value>(text)
        .ok()
        .and_then(|v| v.get("port").and_then(Value::as_u64))
        .filter(|p| (1..=65535).contains(p))
        .map(|p| p as u16)
        .unwrap_or(DEFAULT_PORT)
}

pub fn render_saved_port(port: u16) -> String {
    json!({ "port": port }).to_string()
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join(SETTINGS_FILE))
}

fn load_port(app: &AppHandle) -> u16 {
    settings_path(app)
        .ok()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .map(|t| parse_saved_port(&t))
        .unwrap_or(DEFAULT_PORT)
}

fn save_port(app: &AppHandle, port: u16) {
    if let Ok(p) = settings_path(app) {
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(p, render_saved_port(port));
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
    last_status: Option<Value>,
    last_error: Option<Value>,
    exit_code: Option<i32>,
    stderr_tail: Vec<String>,
}

#[derive(Default, Clone)]
pub struct ServerState(Arc<Mutex<Inner>>);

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
    node: &std::path::Path,
    server_dir: &std::path::Path,
    data_dir: &std::path::Path,
    port: u16,
    reset_config: bool,
) -> Command {
    let mut cmd = Command::new(node);
    cmd.args(["dist/main.js", "--launcher"]);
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

fn spawn(
    app: &AppHandle,
    state: &ServerState,
    port: u16,
    reset_config: bool,
) -> Result<(), String> {
    let (server_dir, node) = locate(app)?;
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
    let mut cmd = server_command(&node, &server_dir, &data_dir, port, reset_config);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let mut guard = state.0.lock().map_err(|_| "etat verrouille".to_string())?;
    if guard.child.is_some() {
        return Err("le serveur est deja demarre".into());
    }
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let stdin = child.stdin.take();
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    guard.generation += 1;
    let generation = guard.generation;
    guard.child = Some(child);
    guard.stdin = stdin;
    guard.last_status = None;
    guard.last_error = None;
    guard.exit_code = None;
    guard.stderr_tail.clear();
    drop(guard);

    if let Some(stderr) = stderr {
        let st = state.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                if let Ok(mut g) = st.0.lock() {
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
                if let Ok(mut g) = st.0.lock() {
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
            let child = match st.0.lock() {
                Ok(mut g) if g.generation == generation => {
                    g.stdin = None;
                    g.child.take()
                }
                _ => None,
            };
            if let Some(mut child) = child {
                let code = child.wait().ok().and_then(|s| s.code());
                if let Ok(mut g) = st.0.lock() {
                    g.exit_code = code;
                }
                let _ = app.emit(EVENT_EXIT, json!({ "code": code }));
            }
        });
    }
    Ok(())
}

fn kill(state: &ServerState) -> bool {
    let (child, stdin) = match state.0.lock() {
        Ok(mut g) => (g.child.take(), g.stdin.take()),
        Err(_) => (None, None),
    };
    match child {
        Some(mut c) => {
            stop_child(&mut c, stdin, STOP_GRACE);
            true
        }
        None => false,
    }
}

#[tauri::command]
fn start_server(
    app: AppHandle,
    state: State<'_, ServerState>,
    port: Option<u16>,
    reset_config: Option<bool>,
) -> Result<Value, String> {
    let port = port.unwrap_or(DEFAULT_PORT);
    spawn(&app, &state, port, reset_config.unwrap_or(false))?;
    save_port(&app, port);
    server_state(state)
}

/// Settings shown at window open: the last used port, and whether to start automatically.
#[tauri::command]
fn launcher_settings(app: AppHandle) -> Value {
    json!({ "port": load_port(&app), "autoStart": true })
}

// async: the stop waits up to STOP_GRACE and must not freeze the window.
#[tauri::command]
async fn stop_server(app: AppHandle, state: State<'_, ServerState>) -> Result<Value, String> {
    if kill(&state) {
        if let Ok(mut g) = state.0.lock() {
            g.exit_code = None;
        }
        let _ = app.emit(EVENT_EXIT, json!({ "code": Value::Null }));
    }
    server_state(state)
}

#[tauri::command]
fn server_state(state: State<'_, ServerState>) -> Result<Value, String> {
    let g = state.0.lock().map_err(|_| "etat verrouille".to_string())?;
    Ok(snapshot(&g))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(ServerState::default())
        .invoke_handler(tauri::generate_handler![
            start_server,
            stop_server,
            server_state,
            launcher_settings
        ])
        .build(tauri::generate_context!())
        .expect("error while building Kilo Serveur");
    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(state) = handle.try_state::<ServerState>() {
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
            )
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect::<Vec<_>>()
        };
        assert_eq!(args(false), ["dist/main.js", "--launcher"]);
        assert_eq!(args(true), ["dist/main.js", "--launcher", "--reset-config"]);
    }

    #[test]
    fn saved_port_roundtrip_and_fallbacks() {
        assert_eq!(parse_saved_port(&render_saved_port(3100)), 3100);
        assert_eq!(parse_saved_port(""), DEFAULT_PORT);
        assert_eq!(parse_saved_port("not json"), DEFAULT_PORT);
        assert_eq!(parse_saved_port(r#"{"port":0}"#), DEFAULT_PORT);
        assert_eq!(parse_saved_port(r#"{"port":70000}"#), DEFAULT_PORT);
        assert_eq!(parse_saved_port(r#"{"port":"3100"}"#), DEFAULT_PORT);
        assert_eq!(parse_saved_port(r#"{"port":65535}"#), 65535);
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
