//! Kilo Serveur launcher (K-PLT-101): starts the packaged Kilo server with the bundled Node runtime
//! and forwards its `KILO_LAUNCHER ` status lines (contract: K-PLT-100) to the webview.
//! The setup token only lives in memory (last status) and is never written to disk or logs.

use serde_json::{json, Value};
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

pub const LINE_PREFIX: &str = "KILO_LAUNCHER ";
pub const EVENT_STATUS: &str = "kilo://status";
pub const EVENT_EXIT: &str = "kilo://exit";
pub const DEFAULT_PORT: u16 = 3000;
const STDERR_TAIL: usize = 20;

/// Parses one stdout line. Only lines with the prefix and a JSON object carrying a string `type`
/// are accepted; everything else (other logs, malformed JSON) is ignored.
pub fn parse_launcher_line(line: &str) -> Option<Value> {
    let payload = line.trim_end_matches(['\r', '\n']).strip_prefix(LINE_PREFIX)?;
    let value: Value = serde_json::from_str(payload).ok()?;
    match value.get("type") {
        Some(Value::String(_)) if value.is_object() => Some(value),
        _ => None,
    }
}

#[derive(Default)]
struct Inner {
    child: Option<Child>,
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
        return Err(format!("server introuvable : {}", server.join("dist/main.js").display()));
    }
    if !node.is_file() {
        return Err(format!("node introuvable : {}", node.display()));
    }
    Ok((server, node))
}

fn spawn(app: &AppHandle, state: &ServerState, port: u16) -> Result<(), String> {
    let (server_dir, node) = locate(app)?;
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
    let mut cmd = Command::new(node);
    cmd.args(["dist/main.js", "--launcher"])
        .current_dir(&server_dir)
        .env("KILO_CONFIG", data_dir.join("kilo-server.json"))
        .env("PORT", port.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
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
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    guard.generation += 1;
    let generation = guard.generation;
    guard.child = Some(child);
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
                let Some(msg) = parse_launcher_line(&line) else { continue };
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
                Ok(mut g) if g.generation == generation => g.child.take(),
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
    let child = state.0.lock().ok().and_then(|mut g| g.child.take());
    match child {
        Some(mut c) => {
            let _ = c.kill();
            let _ = c.wait();
            true
        }
        None => false,
    }
}

#[tauri::command]
fn start_server(app: AppHandle, state: State<'_, ServerState>, port: Option<u16>) -> Result<Value, String> {
    spawn(&app, &state, port.unwrap_or(DEFAULT_PORT))?;
    server_state(state)
}

#[tauri::command]
fn stop_server(app: AppHandle, state: State<'_, ServerState>) -> Result<Value, String> {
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
        .invoke_handler(tauri::generate_handler![start_server, stop_server, server_state])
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
        let v = parse_launcher_line(r#"KILO_LAUNCHER {"type":"status","state":"setup","port":3000}"#).unwrap();
        assert_eq!(v["state"], "setup");
        assert_eq!(v["port"], 3000);
    }

    #[test]
    fn tolerates_trailing_crlf() {
        assert!(parse_launcher_line("KILO_LAUNCHER {\"type\":\"error\",\"message\":\"x\"}\r\n").is_some());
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
    fn snapshot_reports_not_running_by_default() {
        let s = snapshot(&Inner::default());
        assert_eq!(s["running"], false);
        assert!(s["lastStatus"].is_null());
    }
}
