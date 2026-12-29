//! K-PLT-158 end to end: initdb, PostgreSQL, the built server with `--embedded-db`, `/health` and
//! `/setup/status`, stop, start again. Uses the launcher's own module, standard library only.
//!
//! Ignored by default. Needs `KILO_E2E_PG_BIN`, `KILO_E2E_NODE`, `KILO_E2E_SERVER_DIR` (folder
//! holding `dist/main.js`) and `KILO_E2E_DIR` (empty scratch folder; nothing in it is deleted).
//! `initdb` refuses to run as root. Without cargo (no GTK needed):
//! `rustc --edition 2021 --test tests/embedded_e2e.rs -o <bin> && <bin> --ignored --nocapture`.

#[allow(dead_code)]
#[path = "../src/embedded.rs"]
mod embedded;

use embedded::{Paths, Postgres};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Stdio};
use std::time::Instant;

fn var(name: &str) -> PathBuf {
    std::env::var_os(name)
        .map(PathBuf::from)
        .unwrap_or_else(|| panic!("{name} is not set"))
}

fn get(port: u16, path: &str) -> String {
    let mut s = TcpStream::connect(("127.0.0.1", port)).expect("connect to the server");
    write!(
        s,
        "GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n"
    )
    .unwrap();
    let mut answer = String::new();
    s.read_to_string(&mut answer).unwrap();
    answer
}

fn start_server(paths: &Paths, password: &str, pg_port: u16, port: u16) -> Child {
    let mut cmd = embedded::command(&var("KILO_E2E_NODE"));
    cmd.args(["dist/main.js", "--launcher", "--embedded-db"])
        .current_dir(var("KILO_E2E_SERVER_DIR"))
        .env_remove("KILO_DATABASE_URL")
        .env("KILO_CONFIG", paths.data_dir.join("kilo-server.json"))
        .env("KILO_LAUNCHER_STDIN", "1")
        .env("KILO_MDNS", "0")
        .env("PORT", port.to_string())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped());
    for (k, v) in embedded::server_env(&paths.data_dir, password, pg_port) {
        cmd.env(k, v);
    }
    let mut child = cmd.spawn().expect("start node");
    let mut out = BufReader::new(child.stdout.take().unwrap());
    loop {
        let mut line = String::new();
        assert!(out.read_line(&mut line).unwrap() > 0, "the server exited");
        if line.starts_with("KILO_LAUNCHER {\"type\":\"status\"") {
            assert!(line.contains("\"state\":\"running\""), "not running");
            break;
        }
    }
    std::thread::spawn(move || std::io::copy(&mut out, &mut std::io::sink()));
    child
}

fn stop_server(mut child: Child) {
    child.stdin.take().unwrap().write_all(b"stop\n").unwrap();
    assert!(child.wait().unwrap().success(), "server exit code");
}

fn free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

fn check_server(paths: &Paths, password: &str, pg_port: u16, port: u16) {
    let started = Instant::now();
    let server = start_server(paths, password, pg_port, port);
    println!("server ready in {:?}", started.elapsed());
    let health = get(port, "/health");
    assert!(health.starts_with("HTTP/1.1 200"), "{health}");
    let status = get(port, "/setup/status");
    assert!(status.contains("\"configured\":true"), "{status}");
    for secret in ["setup-secret", "local-pair-secret"] {
        assert!(paths.data_dir.join(secret).is_file(), "{secret} missing");
    }
    stop_server(server);
}

fn assert_stopped(paths: &Paths, pg_port: u16) {
    assert!(!paths.pgdata().join("postmaster.pid").exists());
    assert!(embedded::port_is_free(pg_port));
}

fn pg_port(saved: Option<u16>, server_port: u16) -> u16 {
    embedded::choose_pg_port(saved, server_port, embedded::port_is_free).unwrap()
}

#[test]
#[ignore = "needs PostgreSQL binaries, node and the built server"]
fn embedded_database_with_the_server() {
    let bin = var("KILO_E2E_PG_BIN");
    // A space and an accent, as in many French user folders.
    let paths = Paths::new(var("KILO_E2E_DIR").join("data dir é"));
    let http = free_port();
    let first = Instant::now();
    let password = embedded::ensure_cluster(&bin, &var("KILO_E2E_NODE"), &paths).unwrap();
    println!("initdb in {:?}", first.elapsed());
    assert!(paths.initialized());
    assert!(!paths.staging().exists());

    // First start: the server creates its database and roles.
    let port = pg_port(None, http);
    let pg = Postgres::start(&bin, &paths, port).unwrap();
    check_server(&paths, &password, port, http);
    println!(
        "first start, initdb to server stopped: {:?}",
        first.elapsed()
    );
    pg.stop();
    assert_stopped(&paths, port);

    // Second start on another database port: same data, same HTTP port.
    let again = Instant::now();
    let node = var("KILO_E2E_NODE");
    assert_eq!(
        embedded::ensure_cluster(&bin, &node, &paths).unwrap(),
        password
    );
    let busy = TcpListener::bind(("127.0.0.1", port)).unwrap();
    let port2 = pg_port(Some(port), http);
    assert_ne!(port2, port);
    let orphan = Postgres::start(&bin, &paths, port2).unwrap();
    check_server(&paths, &password, port2, http);
    println!("later start, to server stopped: {:?}", again.elapsed());
    drop(busy);
    // A launcher that died leaves PostgreSQL running: the next start stops it first.
    std::mem::forget(orphan);
    embedded::stop_orphan(&bin, &paths);

    // The `pg_ctl` path (Windows administrator accounts).
    let pg = Postgres::start_with_pg_ctl(&bin, &paths, port2).unwrap();
    check_server(&paths, &password, port2, http);
    pg.stop();
    assert_stopped(&paths, port2);

    let log = std::fs::read_to_string(paths.log_file()).unwrap();
    assert!(!log.contains(&password), "password in the log");
    assert!(paths.initialized());
}
