//! K-PLT-158: the embedded PostgreSQL of Kilo Serveur. Standard library only, so it is also tested
//! with `rustc --edition 2021 --test src/embedded.rs`.
//!
//! Rules: nothing here ever deletes a data folder or a data file (an unfinished `initdb` folder is
//! renamed aside), and the superuser password is never logged nor put on a command line.

use std::ffi::OsString;
use std::fs::{self, OpenOptions};
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const SUPERUSER: &str = "kilo_superuser";
pub const FIRST_PG_PORT: u16 = 5433;
const PORT_CANDIDATES: u16 = 200;
/// Covers a crash recovery on a slow till.
pub const START_TIMEOUT: Duration = Duration::from_secs(120);
/// Fast shutdown, then the process is killed.
pub const STOP_TIMEOUT: Duration = Duration::from_secs(15);
const LOG_ROTATE_BYTES: u64 = 5 * 1024 * 1024;

// ---------------------------------------------------------------- settings (launcher.json)

/// Content of `launcher.json`. The desktop till reads `port` from the same file (K-PLT-170).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Settings {
    /// HTTP port of the server. Tills store it at pairing: it never changes by itself.
    pub port: u16,
    /// PostgreSQL port: may move from one start to the next.
    pub pg_port: Option<u16>,
    pub start_at_login: bool,
}

impl Settings {
    /// Migration from the older file (`{"port":n}`) and from anything missing or malformed:
    /// server port `default_port`, no database port yet, start at login on.
    pub fn from_fields(
        port: Option<u64>,
        pg_port: Option<u64>,
        start_at_login: Option<bool>,
        default_port: u16,
    ) -> Self {
        let valid = |p: u64| u16::try_from(p).ok().filter(|p| *p != 0);
        Self {
            port: port.and_then(valid).unwrap_or(default_port),
            pg_port: pg_port.and_then(valid),
            start_at_login: start_at_login.unwrap_or(true),
        }
    }
}

// ---------------------------------------------------------------- paths and mode

/// Files of the embedded database inside the launcher's app data folder.
#[derive(Debug, Clone)]
pub struct Paths {
    pub data_dir: PathBuf,
}

impl Paths {
    pub fn new(data_dir: impl Into<PathBuf>) -> Self {
        Self {
            data_dir: data_dir.into(),
        }
    }
    pub fn pgdata(&self) -> PathBuf {
        self.data_dir.join("pgdata")
    }
    /// `initdb` works here; the folder becomes `pgdata` only when it succeeded.
    pub fn staging(&self) -> PathBuf {
        self.data_dir.join("pgdata.init")
    }
    pub fn password_file(&self) -> PathBuf {
        self.data_dir.join("pg-superuser")
    }
    pub fn log_file(&self) -> PathBuf {
        self.data_dir.join("postgres.log")
    }
    pub fn initialized(&self) -> bool {
        self.pgdata().join("PG_VERSION").is_file()
    }
    /// A server config, active or archived by `--reset-config`.
    pub fn has_server_config(&self) -> bool {
        let Ok(entries) = fs::read_dir(&self.data_dir) else {
            return false;
        };
        entries.flatten().any(|e| {
            let name = e.file_name();
            let name = name.to_string_lossy();
            name == "kilo-server.json" || name.starts_with("kilo-server.json.archive-")
        })
    }
}

pub fn exe(bin_dir: &Path, name: &str) -> PathBuf {
    bin_dir.join(if cfg!(windows) {
        format!("{name}.exe")
    } else {
        name.to_string()
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Mode {
    /// The database is someone else's: `KILO_DATABASE_URL`, development, or an installation made
    /// with the guided installer on its own PostgreSQL.
    External,
    /// The launcher runs PostgreSQL from this `bin` folder.
    Embedded(PathBuf),
}

pub struct ModeInput {
    /// `KILO_DATABASE_URL` is set.
    pub database_url: bool,
    /// `KILO_PG_BIN`: PostgreSQL `bin` folder, for development and tests.
    pub pg_bin_override: Option<PathBuf>,
    /// `KILO_SERVER_DIR` or `KILO_NODE` is set.
    pub dev_override: bool,
    /// `resources/postgres/bin`, when it holds the binaries.
    pub bundled_bin: Option<PathBuf>,
    pub initialized: bool,
    pub server_config: bool,
}

pub fn choose_mode(i: ModeInput) -> Result<Mode, String> {
    if i.database_url {
        return Ok(Mode::External);
    }
    if let Some(bin) = i.pg_bin_override {
        return Ok(Mode::Embedded(bin));
    }
    if i.dev_override {
        return Ok(Mode::External);
    }
    // A config without our cluster belongs to an earlier installation: leave its database alone.
    if !i.initialized && i.server_config {
        return Ok(Mode::External);
    }
    match i.bundled_bin {
        Some(bin) => Ok(Mode::Embedded(bin)),
        None if i.initialized => {
            Err("PostgreSQL embarque introuvable : reinstallez Kilo Serveur".into())
        }
        None => Ok(Mode::External),
    }
}

/// Windows resource paths may carry the `\\?\` prefix, which PostgreSQL's programs do not accept.
pub fn strip_verbatim(path: &Path) -> PathBuf {
    match path.to_str().and_then(|s| s.strip_prefix(r"\\?\")) {
        Some(rest) if rest.as_bytes().get(1) == Some(&b':') => PathBuf::from(rest),
        _ => path.to_path_buf(),
    }
}

// ---------------------------------------------------------------- arguments and environment

fn joined(flag: &str, path: &Path) -> OsString {
    let mut s = OsString::from(flag);
    s.push(path);
    s
}

pub fn initdb_args(pgdata: &Path, password_file: &Path) -> Vec<OsString> {
    vec![
        "-D".into(),
        pgdata.into(),
        "-U".into(),
        SUPERUSER.into(),
        "--auth=scram-sha-256".into(),
        joined("--pwfile=", password_file),
        "-E".into(),
        "UTF8".into(),
        "--locale=C".into(),
    ]
}

/// Server options, shared by `postgres` and `pg_ctl -o`. Loopback only, no Unix socket (its
/// default folder is not writable), and failed statements are not logged: the setup statements
/// that create the roles hold their passwords.
fn server_options(port: u16) -> Vec<String> {
    let mut v = vec!["-p".to_string(), port.to_string()];
    for setting in [
        "listen_addresses=127.0.0.1",
        "unix_socket_directories=",
        "log_min_error_statement=panic",
    ] {
        v.push("-c".into());
        v.push(setting.into());
    }
    v
}

pub fn postgres_args(pgdata: &Path, port: u16) -> Vec<OsString> {
    let mut v: Vec<OsString> = vec!["-D".into(), pgdata.into()];
    v.extend(server_options(port).into_iter().map(OsString::from));
    v
}

pub fn pg_ctl_start_args(pgdata: &Path, log: &Path, port: u16) -> Vec<OsString> {
    vec![
        "start".into(),
        "-D".into(),
        pgdata.into(),
        "-l".into(),
        log.into(),
        "-w".into(),
        "-t".into(),
        START_TIMEOUT.as_secs().to_string().into(),
        "-o".into(),
        server_options(port).join(" ").into(),
    ]
}

/// `mode` is `fast` or `immediate`.
pub fn pg_ctl_stop_args(pgdata: &Path, mode: &str) -> Vec<OsString> {
    vec![
        "stop".into(),
        "-D".into(),
        pgdata.into(),
        "-m".into(),
        mode.into(),
        "-t".into(),
        STOP_TIMEOUT.as_secs().to_string().into(),
    ]
}

/// The password is hexadecimal, so it needs no URL escaping.
pub fn superuser_url(password: &str, port: u16) -> String {
    format!("postgres://{SUPERUSER}:{password}@127.0.0.1:{port}/postgres")
}

/// Extra environment of the server in embedded mode (the superuser URL only travels this way).
/// Backups stay in the server's default, `<KILO_DATA_DIR>/backups`: they hold the signing key,
/// so they must not land in a folder that may be synced to a cloud (checklist I-6).
pub fn server_env(data_dir: &Path, password: &str, pg_port: u16) -> Vec<(&'static str, OsString)> {
    vec![
        ("KILO_DATA_DIR", data_dir.as_os_str().to_owned()),
        (
            "KILO_EMBEDDED_SUPERUSER_URL",
            superuser_url(password, pg_port).into(),
        ),
    ]
}

// ---------------------------------------------------------------- ports

/// Free: nothing answers on 127.0.0.1 and we can bind it.
pub fn port_is_free(port: u16) -> bool {
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(200)).is_err()
        && TcpListener::bind(addr).is_ok()
}

/// The saved port when free, else the first free one from 5433. Never the server's HTTP port.
pub fn choose_pg_port(
    saved: Option<u16>,
    server_port: u16,
    is_free: impl Fn(u16) -> bool,
) -> Option<u16> {
    let usable = |p: u16| p != server_port && is_free(p);
    saved
        .filter(|p| usable(*p))
        .or_else(|| (FIRST_PG_PORT..FIRST_PG_PORT + PORT_CANDIDATES).find(|p| usable(*p)))
}

// ---------------------------------------------------------------- password

/// Prints 24 bytes of Node's cryptographic generator as 48 hexadecimal characters.
const RANDOM_SCRIPT: &str =
    "process.stdout.write(require('node:crypto').randomBytes(24).toString('hex'))";
const RANDOM_HEX_LEN: usize = 48;
const RANDOM_TIMEOUT: Duration = Duration::from_secs(10);

/// `node -e <script>`, without a shell. `NODE_OPTIONS` is dropped so nothing is preloaded, and
/// stderr is discarded: nothing from this process reaches a log.
fn random_command(node: &Path) -> Command {
    let mut cmd = command(node);
    cmd.args(["-e", RANDOM_SCRIPT])
        .env_remove("NODE_OPTIONS")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    cmd
}

/// Exactly 48 lowercase hexadecimal characters, nothing around them. The error never quotes the
/// output: it may be the password.
fn parse_random_hex(output: &[u8]) -> Result<String, &'static str> {
    let hex = |b: &u8| b.is_ascii_digit() || (b'a'..=b'f').contains(b);
    if output.len() != RANDOM_HEX_LEN || !output.iter().all(hex) {
        return Err("reponse inattendue");
    }
    Ok(output.iter().map(|&b| char::from(b)).collect())
}

/// Runs `cmd` (stdout piped, a few bytes) and kills it after `timeout`.
fn run_random(mut cmd: Command, timeout: Duration) -> Result<String, &'static str> {
    let mut child = cmd.spawn().map_err(|_| "Node ne demarre pas")?;
    let deadline = Instant::now() + timeout;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Ok(status),
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(20)),
            Ok(None) => break Err("delai depasse"),
            Err(_) => break Err("Node ne repond pas"),
        }
    };
    if status.is_err() {
        let _ = child.kill();
        let _ = child.wait();
    }
    if !status?.success() {
        return Err("Node a echoue");
    }
    let mut output = Vec::new();
    child
        .stdout
        .take()
        .ok_or("reponse illisible")?
        .take(RANDOM_HEX_LEN as u64 + 1)
        .read_to_end(&mut output)
        .map_err(|_| "reponse illisible")?;
    parse_random_hex(&output)
}

/// A hexadecimal password from a cryptographic generator: `/dev/urandom` on Unix (128 bits),
/// elsewhere (no random API in std) the bundled Node runtime (192 bits). No weaker fallback.
pub fn generate_password(node: &Path) -> io::Result<String> {
    if cfg!(unix) {
        let mut bytes = [0u8; 16];
        fs::File::open("/dev/urandom")?.read_exact(&mut bytes)?;
        return Ok(bytes.iter().map(|b| format!("{b:02x}")).collect());
    }
    run_random(random_command(node), RANDOM_TIMEOUT).map_err(|why| {
        io::Error::other(format!(
            "generation impossible ({why}). Redemarrez Kilo Serveur ; si l'erreur persiste, \
             reinstallez-le"
        ))
    })
}

fn read_password(path: &Path) -> io::Result<String> {
    let text = fs::read_to_string(path)?;
    let pw = text.lines().next().unwrap_or("").trim().to_string();
    if pw.is_empty() || !pw.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "fichier pg-superuser illisible",
        ));
    }
    Ok(pw)
}

/// Creates the owner-only file (0600 on Unix; on Windows the AppData ACL protects it). Written
/// beside, then renamed, so it is never seen half written.
fn create_password(path: &Path, node: &Path) -> io::Result<String> {
    let pw = generate_password(node)?;
    let tmp = path.with_extension(format!("{}.tmp", std::process::id()));
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.open(&tmp)?;
    writeln!(file, "{pw}")?;
    file.sync_all()?;
    drop(file);
    fs::rename(&tmp, path)?;
    Ok(pw)
}

// ---------------------------------------------------------------- processes

/// `Command` without a console window on Windows.
pub fn command(program: &Path) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

fn last_lines(text: &str, n: usize) -> String {
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    lines[lines.len().saturating_sub(n)..].join(" | ")
}

fn is_empty_dir(path: &Path) -> bool {
    fs::read_dir(path).is_ok_and(|mut d| d.next().is_none())
}

/// First run: creates the cluster. Later runs: only reads the password. Returns the password.
/// `node` is the bundled Node runtime (random source outside Unix).
pub fn ensure_cluster(bin_dir: &Path, node: &Path, paths: &Paths) -> Result<String, String> {
    let err = |what: &str, e: io::Error| format!("base de donnees : {what} : {e}");
    fs::create_dir_all(&paths.data_dir).map_err(|e| err("dossier", e))?;
    let password_file = paths.password_file();
    if paths.initialized() {
        return read_password(&password_file).map_err(|e| err("mot de passe", e));
    }
    let pgdata = paths.pgdata();
    if pgdata.exists() {
        if !is_empty_dir(&pgdata) {
            return Err(format!(
                "base de donnees : {} n'est pas une base PostgreSQL, rien n'a ete modifie",
                pgdata.display()
            ));
        }
        fs::remove_dir(&pgdata).map_err(|e| err("dossier vide", e))?;
    }
    // Left by an interrupted first run: kept aside, never deleted.
    let staging = paths.staging();
    if staging.exists() && !is_empty_dir(&staging) {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_millis());
        let aside = paths.data_dir.join(format!("pgdata.init-{stamp}"));
        fs::rename(&staging, aside).map_err(|e| err("dossier inacheve", e))?;
    }
    let password = if password_file.is_file() {
        read_password(&password_file)
    } else {
        create_password(&password_file, node)
    }
    .map_err(|e| err("mot de passe", e))?;
    let out = command(&exe(bin_dir, "initdb"))
        .args(initdb_args(&staging, &password_file))
        .stdin(Stdio::null())
        .output()
        .map_err(|e| err("initdb", e))?;
    if !out.status.success() {
        return Err(format!(
            "base de donnees : initdb a echoue : {}",
            last_lines(&String::from_utf8_lossy(&out.stderr), 4)
        ));
    }
    // An antivirus may hold a new file for a moment on Windows.
    let mut tries = 0;
    loop {
        match fs::rename(&staging, &pgdata) {
            Ok(()) => return Ok(password),
            Err(_) if tries < 20 => {
                tries += 1;
                std::thread::sleep(Duration::from_millis(250));
            }
            Err(e) => return Err(err("mise en place", e)),
        }
    }
}

/// `postmaster.pid`: line 1 is the process id, line 4 the port, line 8 the state (`ready`).
pub fn parse_postmaster_pid(text: &str) -> Option<(u32, u16, bool)> {
    let lines: Vec<&str> = text.lines().collect();
    let pid = lines.first()?.trim().parse().ok()?;
    let port = lines.get(3)?.trim().parse().ok()?;
    let ready = lines.get(7).is_some_and(|l| l.trim() == "ready");
    Some((pid, port, ready))
}

fn postmaster(paths: &Paths) -> Option<(u32, u16, bool)> {
    parse_postmaster_pid(&fs::read_to_string(paths.pgdata().join("postmaster.pid")).ok()?)
}

fn accepts_tcp(port: u16) -> bool {
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(500)).is_ok()
}

fn quiet_pg_ctl(bin_dir: &Path, args: Vec<OsString>) -> Command {
    let mut cmd = command(&exe(bin_dir, "pg_ctl"));
    cmd.args(args)
        .stdin(Stdio::null())
        // Never a pipe: on Windows a started server would keep it open.
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    cmd
}

fn run_pg_ctl(bin_dir: &Path, args: Vec<OsString>) -> bool {
    quiet_pg_ctl(bin_dir, args)
        .status()
        .is_ok_and(|s| s.success())
}

/// Stops a server left running on our cluster by a launcher that died. A stale `postmaster.pid`
/// with nothing listening is left to PostgreSQL.
pub fn stop_orphan(bin_dir: &Path, paths: &Paths) {
    let Some((_, port, _)) = postmaster(paths) else {
        return;
    };
    let status: Vec<OsString> = vec!["status".into(), "-D".into(), paths.pgdata().into()];
    if accepts_tcp(port) && run_pg_ctl(bin_dir, status) {
        run_pg_ctl(bin_dir, pg_ctl_stop_args(&paths.pgdata(), "fast"));
    }
}

fn open_log(path: &Path) -> io::Result<fs::File> {
    if fs::metadata(path).is_ok_and(|m| m.len() > LOG_ROTATE_BYTES) {
        let _ = fs::rename(path, path.with_extension("log.1"));
    }
    OpenOptions::new().create(true).append(true).open(path)
}

fn log_tail(path: &Path) -> String {
    fs::read(path)
        .map(|b| last_lines(&String::from_utf8_lossy(&b), 4))
        .unwrap_or_default()
}

/// A running embedded PostgreSQL.
pub struct Postgres {
    /// `None` when started by `pg_ctl` (Windows administrator account).
    child: Option<Child>,
    bin_dir: PathBuf,
    pgdata: PathBuf,
}

impl Postgres {
    /// `postgres -D` as our child. `postgres` refuses to run with administrator rights on
    /// Windows, where `pg_ctl` drops them: it is then the second try.
    pub fn start(bin_dir: &Path, paths: &Paths, port: u16) -> Result<Self, String> {
        let journal = |e: io::Error| format!("base de donnees : journal : {e}");
        let log = open_log(&paths.log_file()).map_err(journal)?;
        let stderr = log.try_clone().map_err(journal)?;
        let mut child = command(&exe(bin_dir, "postgres"))
            .args(postgres_args(&paths.pgdata(), port))
            .stdin(Stdio::null())
            .stdout(log)
            .stderr(stderr)
            .spawn()
            .map_err(|e| format!("base de donnees : demarrage impossible : {e}"))?;
        let deadline = Instant::now() + START_TIMEOUT;
        loop {
            if !matches!(child.try_wait(), Ok(None)) {
                if cfg!(windows) {
                    return Self::start_with_pg_ctl(bin_dir, paths, port);
                }
                break;
            }
            // Ready: our own process says so (not merely a port that answers).
            if postmaster(paths).is_some_and(|(pid, p, ready)| {
                ready && pid == child.id() && p == port && accepts_tcp(port)
            }) {
                return Ok(Self {
                    child: Some(child),
                    bin_dir: bin_dir.into(),
                    pgdata: paths.pgdata(),
                });
            }
            if Instant::now() >= deadline {
                let _ = child.kill();
                let _ = child.wait();
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        Err(format!(
            "base de donnees : PostgreSQL n'a pas demarre : {}",
            log_tail(&paths.log_file())
        ))
    }

    pub fn start_with_pg_ctl(bin_dir: &Path, paths: &Paths, port: u16) -> Result<Self, String> {
        let args = pg_ctl_start_args(&paths.pgdata(), &paths.log_file(), port);
        if !run_pg_ctl(bin_dir, args) {
            return Err(format!(
                "base de donnees : PostgreSQL n'a pas demarre : {}",
                log_tail(&paths.log_file())
            ));
        }
        Ok(Self {
            child: None,
            bin_dir: bin_dir.into(),
            pgdata: paths.pgdata(),
        })
    }

    /// Fast shutdown; after 15 s the process is killed (`immediate` shutdown without a child).
    pub fn stop(mut self) {
        let deadline = Instant::now() + STOP_TIMEOUT;
        let stop_args = pg_ctl_stop_args(&self.pgdata, "fast");
        let Some(child) = self.child.as_mut() else {
            if !run_pg_ctl(&self.bin_dir, stop_args) {
                run_pg_ctl(&self.bin_dir, pg_ctl_stop_args(&self.pgdata, "immediate"));
            }
            return;
        };
        if !matches!(child.try_wait(), Ok(None)) {
            return;
        }
        if let Ok(mut pg_ctl) = quiet_pg_ctl(&self.bin_dir, stop_args).spawn() {
            while matches!(child.try_wait(), Ok(None)) && Instant::now() < deadline {
                std::thread::sleep(Duration::from_millis(50));
            }
            let _ = pg_ctl.kill();
            let _ = pg_ctl.wait();
        }
        if matches!(child.try_wait(), Ok(None)) {
            let _ = child.kill();
        }
        let _ = child.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn strings(v: Vec<OsString>) -> Vec<String> {
        v.into_iter()
            .map(|s| s.to_string_lossy().into_owned())
            .collect()
    }

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("kilo-embedded-{name}-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn initdb_arguments() {
        assert_eq!(
            strings(initdb_args(Path::new("d"), Path::new("p w"))),
            [
                "-D",
                "d",
                "-U",
                "kilo_superuser",
                "--auth=scram-sha-256",
                "--pwfile=p w",
                "-E",
                "UTF8",
                "--locale=C"
            ]
        );
    }

    #[test]
    fn postgres_listens_on_loopback_only() {
        let args = strings(postgres_args(Path::new("d"), 5440));
        assert_eq!(args[..4], ["-D", "d", "-p", "5440"]);
        assert!(args.contains(&"listen_addresses=127.0.0.1".to_string()));
        assert!(args.contains(&"log_min_error_statement=panic".to_string()));
        let ctl = strings(pg_ctl_start_args(Path::new("d"), Path::new("l"), 5440));
        assert!(ctl
            .last()
            .unwrap()
            .starts_with("-p 5440 -c listen_addresses=127.0.0.1"));
        assert_eq!(
            strings(pg_ctl_stop_args(Path::new("d"), "fast")),
            ["stop", "-D", "d", "-m", "fast", "-t", "15"]
        );
    }

    #[test]
    fn server_environment_has_no_backup_override() {
        let env = server_env(Path::new("data"), "abc123", 5433);
        assert_eq!(
            env,
            [
                ("KILO_DATA_DIR", OsString::from("data")),
                (
                    "KILO_EMBEDDED_SUPERUSER_URL",
                    "postgres://kilo_superuser:abc123@127.0.0.1:5433/postgres".into()
                ),
            ]
        );
    }

    #[test]
    fn port_choice() {
        assert_eq!(choose_pg_port(None, 3000, |_| true), Some(5433));
        assert_eq!(choose_pg_port(Some(6000), 3000, |_| true), Some(6000));
        assert_eq!(choose_pg_port(Some(6000), 3000, |p| p != 6000), Some(5433));
        assert_eq!(choose_pg_port(None, 3000, |p| p > 5434), Some(5435));
        assert_eq!(choose_pg_port(Some(5433), 5433, |_| true), Some(5434));
        assert_eq!(choose_pg_port(None, 3000, |_| false), None);
        let taken = TcpListener::bind("127.0.0.1:0").unwrap();
        assert!(!port_is_free(taken.local_addr().unwrap().port()));
    }

    #[test]
    fn settings_migration() {
        let old = Settings::from_fields(Some(3100), None, None, 3000);
        assert_eq!(
            old,
            Settings {
                port: 3100,
                pg_port: None,
                start_at_login: true
            }
        );
        let kept = Settings::from_fields(Some(3000), Some(5440), Some(false), 3000);
        assert_eq!(kept.pg_port, Some(5440));
        assert!(!kept.start_at_login);
        let bad = Settings::from_fields(Some(70000), Some(0), None, 3000);
        assert_eq!((bad.port, bad.pg_port), (3000, None));
    }

    #[test]
    fn mode_choice() {
        let base = || ModeInput {
            database_url: false,
            pg_bin_override: None,
            dev_override: false,
            bundled_bin: Some("b".into()),
            initialized: false,
            server_config: false,
        };
        let embedded = Mode::Embedded("b".into());
        assert_eq!(choose_mode(base()), Ok(embedded.clone()));
        let with = |f: fn(&mut ModeInput)| {
            let mut i = base();
            f(&mut i);
            choose_mode(i)
        };
        assert_eq!(with(|i| i.database_url = true), Ok(Mode::External));
        assert_eq!(with(|i| i.dev_override = true), Ok(Mode::External));
        assert_eq!(with(|i| i.bundled_bin = None), Ok(Mode::External));
        // An installation made before K-PLT-158 keeps its own database.
        assert_eq!(with(|i| i.server_config = true), Ok(Mode::External));
        assert_eq!(
            with(|i| {
                i.server_config = true;
                i.initialized = true;
            }),
            Ok(embedded)
        );
        assert!(with(|i| {
            i.initialized = true;
            i.bundled_bin = None;
        })
        .is_err());
        assert_eq!(
            with(|i| {
                i.pg_bin_override = Some("o".into());
                i.dev_override = true;
            }),
            Ok(Mode::Embedded("o".into()))
        );
    }

    #[test]
    fn password_is_random_owner_only_and_reread() {
        let dir = scratch("pw");
        let file = dir.join("pg-superuser");
        let pw = create_password(&file, &node()).unwrap();
        assert_eq!(pw.len(), if cfg!(unix) { 32 } else { 48 });
        assert_eq!(read_password(&file).unwrap(), pw);
        assert_ne!(generate_password(&node()).unwrap(), pw);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&file).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
        fs::write(&file, "x y\n").unwrap();
        assert!(read_password(&file).is_err());
    }

    /// The system Node, or the one of the end-to-end run.
    fn node() -> PathBuf {
        std::env::var_os("KILO_E2E_NODE").map_or_else(|| "node".into(), PathBuf::from)
    }

    #[test]
    fn random_command_line() {
        let cmd = random_command(Path::new("some dir/node"));
        assert_eq!(cmd.get_program(), "some dir/node");
        assert_eq!(
            cmd.get_args().collect::<Vec<_>>(),
            [
                "-e",
                "process.stdout.write(require('node:crypto').randomBytes(24).toString('hex'))"
            ]
        );
        assert!(cmd
            .get_envs()
            .any(|(k, v)| k == "NODE_OPTIONS" && v.is_none()));
        assert_eq!(RANDOM_TIMEOUT, Duration::from_secs(10));
    }

    #[test]
    fn random_output_validation() {
        let good = "0123456789abcdef".repeat(3);
        assert_eq!(parse_random_hex(good.as_bytes()), Ok(good.clone()));
        for bad in [
            String::new(),
            good[1..].to_string(),
            format!("{good}0"),
            format!("{good}\n"),
            format!(" {}", &good[1..]),
            good.to_uppercase(),
            format!("g{}", &good[1..]),
        ] {
            assert!(parse_random_hex(bad.as_bytes()).is_err(), "{bad:?}");
        }
    }

    #[test]
    fn random_call_with_node() {
        let first = run_random(random_command(&node()), RANDOM_TIMEOUT).unwrap();
        let second = run_random(random_command(&node()), RANDOM_TIMEOUT).unwrap();
        assert_eq!(first.len(), 48);
        assert_ne!(first, second);
    }

    #[test]
    fn random_call_failures() {
        let run = |script: &str, timeout| {
            let mut cmd = command(&node());
            cmd.args(["-e", script]).stdout(Stdio::piped());
            run_random(cmd, timeout)
        };
        assert_eq!(
            run("process.stdout.write('abc')", RANDOM_TIMEOUT),
            Err("reponse inattendue")
        );
        let failing = "process.stdout.write('a'.repeat(48)); process.exitCode = 1";
        assert_eq!(run(failing, RANDOM_TIMEOUT), Err("Node a echoue"));
        let started = Instant::now();
        assert_eq!(
            run("setTimeout(() => {}, 60000)", Duration::from_millis(300)),
            Err("delai depasse")
        );
        assert!(started.elapsed() < Duration::from_secs(10));
        assert_eq!(
            run_random(random_command(Path::new("no-such-node")), RANDOM_TIMEOUT),
            Err("Node ne demarre pas")
        );
    }

    #[test]
    fn a_folder_that_is_not_a_cluster_is_left_alone() {
        let dir = scratch("foreign");
        let paths = Paths::new(&dir);
        fs::create_dir_all(paths.pgdata()).unwrap();
        fs::write(paths.pgdata().join("keep"), "x").unwrap();
        assert!(ensure_cluster(Path::new("nowhere"), &node(), &paths).is_err());
        assert!(paths.pgdata().join("keep").is_file());
    }

    #[test]
    fn server_config_detection() {
        let dir = scratch("config");
        let paths = Paths::new(&dir);
        assert!(!paths.has_server_config());
        fs::write(dir.join("kilo-server.json.archive-20260101_0000"), "{}").unwrap();
        assert!(paths.has_server_config());
    }

    #[test]
    fn postmaster_pid_file() {
        let text = "42\n/data\n1700000000\n5433\n\n127.0.0.1\n  123 0\nready   \n";
        assert_eq!(parse_postmaster_pid(text), Some((42, 5433, true)));
        assert_eq!(
            parse_postmaster_pid("42\n/d\n1\n5433\n\n\n\nstarting\n"),
            Some((42, 5433, false))
        );
        assert_eq!(parse_postmaster_pid("42\n"), None);
    }

    #[test]
    fn verbatim_prefix() {
        assert_eq!(
            strip_verbatim(Path::new(r"\\?\C:\a b\postgres")),
            PathBuf::from(r"C:\a b\postgres")
        );
        let unc = Path::new(r"\\?\UNC\srv\share");
        assert_eq!(strip_verbatim(unc), unc);
    }
}
