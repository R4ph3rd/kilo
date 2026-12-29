//! K-PLT-170: what the till reads about a Kilo Serveur installed on this computer: its loopback URL
//! and the two local secrets (contract: K-PLT-156, `apps/server/src/local-setup.ts`).
//!
//! std only, so that `rustc --edition 2021 --test src/local_server.rs` runs the tests on a host
//! without the desktop libraries. Nothing here logs: the values are secrets.

use std::ffi::OsString;
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};

/// Identifier of the Kilo Serveur app (`apps/server-launcher`), which owns the data folder.
const SERVER_APP_ID: &str = "fr.kilo.serveur";
const SETTINGS_FILE: &str = "launcher.json";
const SETUP_SECRET_FILE: &str = "setup-secret";
const LOCAL_PAIR_SECRET_FILE: &str = "local-pair-secret";
const DEFAULT_PORT: u16 = 3000;
const MAX_FILE_BYTES: u64 = 1024;

/// No `Debug` outside tests: the secrets must never be printable by accident.
#[cfg_attr(test, derive(Debug, PartialEq))]
#[derive(Default)]
pub struct LocalServer {
    pub url: Option<String>,
    pub setup_secret: Option<String>,
    pub local_pair_secret: Option<String>,
}

/// Data folder of Kilo Serveur, the same place as Tauri's `app_data_dir()` for that app.
/// `os` is `std::env::consts::OS`. None when the variable is missing or not an absolute path.
pub fn data_dir(os: &str, env: impl Fn(&str) -> Option<OsString>) -> Option<PathBuf> {
    let var = |name: &str| env(name).map(PathBuf::from).filter(|p| p.is_absolute());
    let base = match os {
        "windows" => var("APPDATA")?,
        "macos" => var("HOME")?.join("Library").join("Application Support"),
        "linux" => var("XDG_DATA_HOME").or_else(|| Some(var("HOME")?.join(".local/share")))?,
        _ => return None,
    };
    Some(base.join(SERVER_APP_ID))
}

/// Text of a regular file of at most 1 KB; None otherwise.
fn read_small(path: &Path) -> Option<String> {
    // Checked before opening: opening a named pipe would block.
    if !std::fs::metadata(path).ok()?.is_file() {
        return None;
    }
    let mut text = String::new();
    File::open(path)
        .ok()?
        .take(MAX_FILE_BYTES + 1)
        .read_to_string(&mut text)
        .ok()?;
    (text.len() as u64 <= MAX_FILE_BYTES).then_some(text)
}

/// A secret goes into an `Authorization` header: visible ASCII only, without spaces.
fn read_secret(path: &Path) -> Option<String> {
    let text = read_small(path)?;
    let secret = text.trim();
    (!secret.is_empty() && secret.bytes().all(|b| b.is_ascii_graphic())).then(|| secret.to_string())
}

/// Port of `launcher.json` (`{"port":3000}`, a flat object). Anything missing, malformed or out of
/// range gives the default port, as the launcher itself does.
fn parse_port(text: &str) -> u16 {
    fn saved(text: &str) -> Option<u16> {
        let body = text.trim().strip_prefix('{')?.strip_suffix('}')?;
        let value = body
            .split_once("\"port\"")?
            .1
            .trim_start()
            .strip_prefix(':')?;
        let value = value.split(',').next()?.trim();
        if !value.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        value.parse().ok().filter(|p| *p != 0)
    }
    saved(text).unwrap_or(DEFAULT_PORT)
}

/// Reads the folder now; nothing is cached, the server renews its secrets at each start.
pub fn read(dir: &Path) -> LocalServer {
    let settings = dir.join(SETTINGS_FILE);
    let url = settings.is_file().then(|| {
        let port = read_small(&settings).map_or(DEFAULT_PORT, |t| parse_port(&t));
        format!("http://127.0.0.1:{port}")
    });
    LocalServer {
        url,
        setup_secret: read_secret(&dir.join(SETUP_SECRET_FILE)),
        local_pair_secret: read_secret(&dir.join(LOCAL_PAIR_SECRET_FILE)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::sync::atomic::{AtomicUsize, Ordering};

    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            static NEXT: AtomicUsize = AtomicUsize::new(0);
            let path = std::env::temp_dir().join(format!(
                "kilo-local-server-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir_all(&path).unwrap();
            TempDir(path)
        }

        fn write(&self, name: &str, content: impl AsRef<[u8]>) {
            fs::write(self.0.join(name), content).unwrap();
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn root(name: &str) -> PathBuf {
        std::env::temp_dir().join(name)
    }

    fn dir_with(os: &str, vars: &[(&str, &Path)]) -> Option<PathBuf> {
        data_dir(os, |name| {
            vars.iter()
                .find(|(n, _)| *n == name)
                .map(|(_, v)| v.as_os_str().to_owned())
        })
    }

    #[test]
    fn data_dir_per_os() {
        let (app, home, xdg) = (root("appdata"), root("home"), root("xdg"));
        let vars = [("APPDATA", app.as_path()), ("HOME", home.as_path())];
        assert_eq!(
            dir_with("windows", &vars),
            Some(app.join("fr.kilo.serveur"))
        );
        assert_eq!(
            dir_with("macos", &vars),
            Some(home.join("Library/Application Support/fr.kilo.serveur"))
        );
        assert_eq!(
            dir_with("linux", &vars),
            Some(home.join(".local/share/fr.kilo.serveur"))
        );
        assert_eq!(
            dir_with("linux", &[("HOME", &home), ("XDG_DATA_HOME", &xdg)]),
            Some(xdg.join("fr.kilo.serveur"))
        );
    }

    #[test]
    fn data_dir_is_none_without_a_usable_variable() {
        assert_eq!(dir_with("windows", &[]), None);
        assert_eq!(dir_with("macos", &[("HOME", Path::new(""))]), None);
        assert_eq!(dir_with("linux", &[("HOME", Path::new("relative"))]), None);
        assert_eq!(dir_with("android", &[("HOME", &root("home"))]), None);
    }

    #[test]
    fn nothing_installed_gives_nulls() {
        let dir = TempDir::new();
        assert_eq!(read(&dir.0), LocalServer::default());
        assert_eq!(read(&dir.0.join("absent")), LocalServer::default());
    }

    #[test]
    fn reads_url_and_trimmed_secrets() {
        let dir = TempDir::new();
        dir.write(SETTINGS_FILE, r#"{"port":3100}"#);
        dir.write(SETUP_SECRET_FILE, "set-up_1\n");
        dir.write(LOCAL_PAIR_SECRET_FILE, "  pair2\r\n");
        assert_eq!(
            read(&dir.0),
            LocalServer {
                url: Some("http://127.0.0.1:3100".into()),
                setup_secret: Some("set-up_1".into()),
                local_pair_secret: Some("pair2".into()),
            }
        );
    }

    #[test]
    fn secrets_are_read_again_at_each_call() {
        let dir = TempDir::new();
        dir.write(SETUP_SECRET_FILE, "first");
        assert_eq!(read(&dir.0).setup_secret.as_deref(), Some("first"));
        dir.write(SETUP_SECRET_FILE, "second");
        assert_eq!(read(&dir.0).setup_secret.as_deref(), Some("second"));
        fs::remove_file(dir.0.join(SETUP_SECRET_FILE)).unwrap();
        assert_eq!(read(&dir.0).setup_secret, None);
    }

    #[test]
    fn refuses_bad_secret_files() {
        let dir = TempDir::new();
        let secret = |content: &[u8]| {
            dir.write(SETUP_SECRET_FILE, content);
            read(&dir.0).setup_secret
        };
        assert_eq!(secret(&[b'a'; 1024]).map(|s| s.len()), Some(1024));
        assert_eq!(secret(&[b'a'; 1025]), None);
        assert_eq!(secret(b""), None);
        assert_eq!(secret(b" \n"), None);
        assert_eq!(secret(b"two words"), None);
        assert_eq!(secret(b"a\r\nX-Other: 1"), None);
        assert_eq!(secret(&[0xff, 0xfe]), None);
        fs::create_dir(dir.0.join(LOCAL_PAIR_SECRET_FILE)).unwrap();
        assert_eq!(read(&dir.0).local_pair_secret, None);
    }

    #[test]
    fn settings_without_a_valid_port_use_the_default() {
        for text in [
            "",
            "not json",
            "{}",
            r#"{"other":1}"#,
            r#"{"port":0}"#,
            r#"{"port":70000}"#,
            r#"{"port":"3100"}"#,
            r#"{"port":31.5}"#,
            r#"{"port":+80}"#,
            r#"{"port":3100"#,
        ] {
            assert_eq!(parse_port(text), DEFAULT_PORT, "{text}");
        }
        assert_eq!(parse_port("{ \"port\" : 65535 }\n"), 65535);
        assert_eq!(parse_port(r#"{"a":true,"port":81,"b":2}"#), 81);

        let dir = TempDir::new();
        dir.write(SETTINGS_FILE, "{}");
        assert_eq!(read(&dir.0).url.as_deref(), Some("http://127.0.0.1:3000"));
    }
}
