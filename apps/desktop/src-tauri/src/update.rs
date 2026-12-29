//! K-PLT-175: in-app update (contract: K-PLT-165, `apps/desktop/src/features/update/`). Checks the
//! release URL, downloads the installer and its `SHA256SUMS` with the curl of Windows, verifies the
//! SHA-256, starts the installer silently and a helper that relaunches the till when it ends.
//!
//! std only, so that `rustc --edition 2021 --test src/update.rs` runs the tests on a host without
//! the desktop libraries.

use std::fs::File;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub const ERR_NOT_WINDOWS: &str = "Mise à jour automatique disponible sur Windows uniquement.";
pub const ERR_UNKNOWN_FILE: &str = "Fichier de mise à jour non reconnu.";
pub const ERR_DOWNLOAD: &str =
    "Le téléchargement de la mise à jour a échoué. Vérifiez la connexion internet et réessayez.";
pub const ERR_DAMAGED: &str = "Le fichier téléchargé est abîmé ou modifié. Rien n'a été installé.";
pub const ERR_START: &str = "L'installation n'a pas pu démarrer.";

const RELEASE_PREFIX: &str = "https://github.com/R4ph3rd/kilo/releases/download/v";
const SUMS_NAME: &str = "SHA256SUMS";
const MAX_SUMS_BYTES: u64 = 64 * 1024;

// Windows process creation flags.
const DETACHED_PROCESS: u32 = 0x0000_0008;
const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, PartialEq)]
pub struct Request {
    pub url: String,
    pub sums_url: String,
    pub file_name: String,
    /// Lowercase.
    pub sha256: String,
}

/// Accepts only the installer of a final release of this repository, with the same version in the
/// tag and in the file name. The URL is compared as a whole: nothing else can appear in it.
pub fn parse_request(url: &str, sha256: &str) -> Option<Request> {
    let (version, file) = url.strip_prefix(RELEASE_PREFIX)?.split_once('/')?;
    let number = |p: &str| (1..=9).contains(&p.len()) && p.bytes().all(|b| b.is_ascii_digit());
    if version.split('.').count() != 3 || !version.split('.').all(number) {
        return None;
    }
    let file_name = format!("Kilo-Installer-{version}-windows.exe");
    if file != file_name || sha256.len() != 64 || !sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    Some(Request {
        url: url.to_string(),
        sums_url: format!("{RELEASE_PREFIX}{version}/{SUMS_NAME}"),
        file_name,
        sha256: sha256.to_ascii_lowercase(),
    })
}

/// The hash of exactly `name` in a `sha256sum` listing (`<hex>  <name>` or `<hex> *<name>`),
/// lowercase. Same rules as `parseSha256Sums` in `release.ts`.
pub fn parse_sums(text: &str, name: &str) -> Option<String> {
    text.lines().find_map(|line| {
        let (hash, rest) = (line.get(..64)?, line.get(64..)?);
        let file = rest.trim_start_matches([' ', '\t']);
        let found = hash.bytes().all(|b| b.is_ascii_hexdigit())
            && file.len() < rest.len()
            && file.strip_prefix('*').unwrap_or(file) == name;
        found.then(|| hash.to_ascii_lowercase())
    })
}

/// SHA-256 (FIPS 180-4).
pub struct Sha256 {
    state: [u32; 8],
    block: [u8; 64],
    filled: usize,
    length: u64,
}

const K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

impl Sha256 {
    pub fn new() -> Self {
        Sha256 {
            state: [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
                0x5be0cd19,
            ],
            block: [0; 64],
            filled: 0,
            length: 0,
        }
    }

    pub fn update(&mut self, mut data: &[u8]) {
        self.length = self.length.wrapping_add(data.len() as u64);
        while !data.is_empty() {
            let take = data.len().min(64 - self.filled);
            self.block[self.filled..self.filled + take].copy_from_slice(&data[..take]);
            self.filled += take;
            data = &data[take..];
            if self.filled == 64 {
                self.compress();
                self.filled = 0;
            }
        }
    }

    /// Lowercase hexadecimal digest.
    pub fn finish(mut self) -> String {
        let bits = self.length.wrapping_mul(8);
        self.update(&[0x80]);
        while self.filled != 56 {
            self.update(&[0]);
        }
        self.update(&bits.to_be_bytes());
        self.state.iter().map(|w| format!("{w:08x}")).collect()
    }

    fn compress(&mut self) {
        let mut w = [0u32; 64];
        for (word, bytes) in w.iter_mut().zip(self.block.chunks_exact(4)) {
            *word = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = self.state;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ (!e & g);
            let t1 = h
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);
            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        for (s, v) in self.state.iter_mut().zip([a, b, c, d, e, f, g, h]) {
            *s = s.wrapping_add(v);
        }
    }
}

fn sha256_file(path: &Path) -> io::Result<String> {
    let mut file = File::open(path)?;
    let mut hash = Sha256::new();
    let mut buffer = vec![0u8; 64 * 1024];
    loop {
        match file.read(&mut buffer) {
            Ok(0) => return Ok(hash.finish()),
            Ok(n) => hash.update(&buffer[..n]),
            Err(e) if e.kind() == io::ErrorKind::Interrupted => {}
            Err(e) => return Err(e),
        }
    }
}

/// The file must match both the line of `SHA256SUMS` and the hash given by the caller. Otherwise it
/// is renamed to `<name>.refuse`, so that nothing can run it by its name; it is not deleted.
pub fn verify(file: &Path, sums: &str, request: &Request) -> Result<(), String> {
    let listed = parse_sums(sums, &request.file_name);
    let expected = Some(request.sha256.as_str());
    if listed.as_deref() == expected && sha256_file(file).ok().as_deref() == expected {
        return Ok(());
    }
    let mut refused = file.as_os_str().to_owned();
    refused.push(".refuse");
    // A failed rename changes nothing for the caller: the file is not run.
    let _ = std::fs::rename(file, refused);
    Err(ERR_DAMAGED.to_string())
}

/// A folder of `base` that did not exist before.
pub fn unique_dir(base: &Path) -> io::Result<PathBuf> {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_nanos());
    let mut attempts = 0;
    loop {
        let dir = base.join(format!(
            "kilo-update-{}-{nanos}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        // `create_dir` fails on an existing folder: it is ours alone.
        match std::fs::create_dir(&dir) {
            Ok(()) => return Ok(dir),
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists && attempts < 10 => attempts += 1,
            Err(e) => return Err(e),
        }
    }
}

/// Arguments of `curl.exe`: HTTPS only, redirects included, and no endless transfer.
pub fn curl_args(url: &str, out: &Path) -> Vec<std::ffi::OsString> {
    let mut args: Vec<std::ffi::OsString> = [
        "-fL",
        "--proto",
        "=https",
        "--proto-redir",
        "=https",
        "--connect-timeout",
        "20",
        "--max-time",
        "900",
        "--speed-limit",
        "1024",
        "--speed-time",
        "60",
        "-o",
    ]
    .iter()
    .map(Into::into)
    .collect();
    args.push(out.into());
    args.push(url.into());
    args
}

/// A PowerShell single-quoted literal: nothing is expanded inside. PowerShell also ends it on the
/// typographic quotes U+2018 to U+201B, so each quote of any kind is doubled.
fn powershell_literal(text: &str) -> String {
    let mut literal = String::from("'");
    for c in text.chars() {
        if matches!(c, '\'' | '\u{2018}'..='\u{201B}') {
            literal.push(c);
        }
        literal.push(c);
    }
    literal.push('\'');
    literal
}

/// Arguments of `powershell.exe`: wait for the installer to end, then start the till again. The
/// script is one argument, which `Command` quotes; it holds no double quote of its own (Windows
/// paths cannot contain one). `Process::Start` takes the path literally, without wildcards.
pub fn relaunch_args(installer_pid: u32, exe: &str) -> Vec<String> {
    let script = format!(
        "Wait-Process -Id {installer_pid} -ErrorAction SilentlyContinue; \
         [void][System.Diagnostics.Process]::Start({})",
        powershell_literal(exe)
    );
    vec![
        "-NoProfile".into(),
        "-NonInteractive".into(),
        "-WindowStyle".into(),
        "Hidden".into(),
        "-Command".into(),
        script,
    ]
}

#[cfg(windows)]
fn creation_flags(command: &mut Command, flags: u32) {
    use std::os::windows::process::CommandExt;
    command.creation_flags(flags);
}

#[cfg(not(windows))]
fn creation_flags(_: &mut Command, _: u32) {}

/// A program without console window nor inherited handles.
fn quiet(program: &Path, flags: u32) -> Command {
    let mut command = Command::new(program);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    creation_flags(&mut command, flags);
    command
}

fn download(curl: &Path, url: &str, out: &Path) -> Result<(), String> {
    let status = quiet(curl, CREATE_NO_WINDOW)
        .args(curl_args(url, out))
        .status();
    match status {
        Ok(s) if s.success() => Ok(()),
        _ => Err(ERR_DOWNLOAD.to_string()),
    }
}

/// Starts the installer and the relaunch helper, both outliving this process.
fn start(installer: &Path, powershell: &Path) -> Option<()> {
    let exe = std::env::current_exe().ok()?;
    let exe = exe.to_str()?;
    if !powershell.is_file() {
        return None;
    }
    let mut setup = quiet(installer, CREATE_NEW_PROCESS_GROUP | DETACHED_PROCESS)
        .arg("/S")
        .spawn()
        .ok()?;
    // PowerShell is a console program that does not run reliably with DETACHED_PROCESS: a hidden
    // console of its own detaches it just as well.
    let helper = quiet(powershell, CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW)
        .args(relaunch_args(setup.id(), exe))
        .spawn();
    if helper.is_err() {
        // Without the helper the till would not come back. The installer has only just started.
        let _ = setup.kill();
        return None;
    }
    Some(())
}

/// The whole update. On success the caller must quit the app at once. Blocks while downloading.
pub fn install(url: &str, sha256: &str) -> Result<(), String> {
    if !cfg!(windows) {
        return Err(ERR_NOT_WINDOWS.to_string());
    }
    let request = parse_request(url, sha256).ok_or(ERR_UNKNOWN_FILE)?;
    // Full paths, never a search of PATH or of the current folder.
    let system32 = std::env::var_os("SystemRoot")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .ok_or(ERR_START)?
        .join("System32");
    let curl = system32.join("curl.exe");
    let dir = unique_dir(&std::env::temp_dir()).map_err(|_| ERR_DOWNLOAD)?;
    let installer = dir.join(&request.file_name);
    let sums = dir.join(SUMS_NAME);
    download(&curl, &request.url, &installer)?;
    download(&curl, &request.sums_url, &sums)?;
    let mut listing = String::new();
    File::open(&sums)
        .and_then(|f| f.take(MAX_SUMS_BYTES).read_to_string(&mut listing))
        // An unreadable listing matches nothing.
        .unwrap_or_default();
    verify(&installer, &listing, &request)?;
    let powershell = system32.join(r"WindowsPowerShell\v1.0\powershell.exe");
    start(&installer, &powershell).ok_or_else(|| ERR_START.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const ABC: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    const URL: &str =
        "https://github.com/R4ph3rd/kilo/releases/download/v1.2.3/Kilo-Installer-1.2.3-windows.exe";
    const NAME: &str = "Kilo-Installer-1.2.3-windows.exe";

    fn digest(data: &[u8]) -> String {
        let mut h = Sha256::new();
        h.update(data);
        h.finish()
    }

    #[test]
    fn sha256_nist_vectors() {
        assert_eq!(
            digest(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(digest(b"abc"), ABC);
        assert_eq!(
            digest(b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
        assert_eq!(
            digest(b"abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu"),
            "cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1"
        );
    }

    #[test]
    fn sha256_million_a_in_uneven_chunks() {
        let data = vec![b'a'; 1_000_000];
        let mut h = Sha256::new();
        for chunk in data.chunks(977) {
            h.update(chunk);
        }
        assert_eq!(
            h.finish(),
            "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"
        );
    }

    #[test]
    fn accepts_the_release_installer() {
        let r = parse_request(URL, &ABC.to_uppercase()).unwrap();
        assert_eq!(r.file_name, NAME);
        assert_eq!(r.sha256, ABC);
        assert_eq!(
            r.sums_url,
            "https://github.com/R4ph3rd/kilo/releases/download/v1.2.3/SHA256SUMS"
        );
    }

    #[test]
    fn refuses_any_other_url() {
        for url in [
            URL.replace("https:", "http:"),
            URL.replace("github.com", "github.com.evil.fr"),
            URL.replace("github.com", "github.com@evil.fr"),
            URL.replace("R4ph3rd", "other"),
            URL.replace("/v1.2.3/", "/v1.2.4/"),
            URL.replace("/v1.2.3/", "/1.2.3/"),
            URL.replace("/v1.2.3/", "/v1.2.3/../v1.2.3/"),
            URL.replace("/v1.2.3/", "/v1.2.3//"),
            URL.replace("1.2.3", "1.2"),
            URL.replace("1.2.3", "1.2.3.4"),
            URL.replace("1.2.3", "1..3"),
            URL.replace("1.2.3", "1.2.3-rc1"),
            URL.replace("-windows", "%2Dwindows"),
            format!("{URL}?x=1"),
            format!("{URL}#x"),
            format!("{URL}\""),
            format!("{URL}'"),
            format!("{URL}\n"),
            format!(" {URL}"),
        ] {
            assert_eq!(parse_request(&url, ABC), None, "{url}");
        }
    }

    #[test]
    fn refuses_a_malformed_hash() {
        for hash in ["", &ABC[1..], &format!("{ABC}0"), &ABC.replace('b', "g")] {
            assert_eq!(parse_request(URL, hash), None, "{hash}");
        }
    }

    #[test]
    fn sums_line_of_the_exact_name() {
        let other = "0".repeat(64);
        let upper = ABC.to_uppercase();
        let text = format!("{other}  {NAME}.sig\r\n{other}  x{NAME}\r\n{upper} *{NAME}\r\n");
        assert_eq!(parse_sums(&text, NAME).as_deref(), Some(ABC));
        assert_eq!(
            parse_sums(&format!("{ABC}\t{NAME}"), NAME).as_deref(),
            Some(ABC)
        );
        for bad in [
            format!("{ABC}{NAME}"),
            format!("{ABC}0 {NAME}"),
            format!("{}  {NAME}", &ABC[1..]),
            format!("{ABC}  {NAME} "),
            "é".repeat(80),
            String::new(),
        ] {
            assert_eq!(parse_sums(&bad, NAME), None, "{bad}");
        }
    }

    #[test]
    fn verify_keeps_a_matching_file_and_sets_aside_any_other() {
        let request = parse_request(URL, ABC).unwrap();
        let good = format!("{}  {NAME}\n", ABC.to_uppercase());
        let wrong = format!("{}  {NAME}\n", "0".repeat(64));
        for (content, sums, ok) in [
            ("abc", good.as_str(), true),
            ("abd", good.as_str(), false),
            ("abc", wrong.as_str(), false),
            ("abc", "", false),
        ] {
            let dir = unique_dir(&std::env::temp_dir()).unwrap();
            let file = dir.join(NAME);
            fs::write(&file, content).unwrap();
            let result = verify(&file, sums, &request);
            assert_eq!(result.is_ok(), ok);
            assert_eq!(file.exists(), ok);
            assert_eq!(dir.join(format!("{NAME}.refuse")).exists(), !ok);
            if !ok {
                assert_eq!(result, Err(ERR_DAMAGED.to_string()));
            }
            fs::remove_dir_all(&dir).unwrap();
        }
    }

    #[test]
    fn unique_dirs_differ() {
        let a = unique_dir(&std::env::temp_dir()).unwrap();
        let b = unique_dir(&std::env::temp_dir()).unwrap();
        assert_ne!(a, b);
        fs::remove_dir(a).unwrap();
        fs::remove_dir(b).unwrap();
    }

    #[test]
    fn curl_command_line() {
        let args = curl_args(URL, Path::new("out dir/f.exe"));
        let text: Vec<_> = args.iter().map(|a| a.to_str().unwrap()).collect();
        assert_eq!(
            text.join("|"),
            format!(
                "-fL|--proto|=https|--proto-redir|=https|--connect-timeout|20|--max-time|900|\
                 --speed-limit|1024|--speed-time|60|-o|out dir/f.exe|{URL}"
            )
        );
    }

    #[test]
    fn relaunch_command_line_quotes_the_path() {
        let args = relaunch_args(42, r"C:\Users\Léa d'Arc\$x; & (1) [a] `b\kilo.exe");
        assert_eq!(
            args[..5],
            [
                "-NoProfile",
                "-NonInteractive",
                "-WindowStyle",
                "Hidden",
                "-Command"
            ]
        );
        assert_eq!(
            args[5],
            r"Wait-Process -Id 42 -ErrorAction SilentlyContinue; [void][System.Diagnostics.Process]::Start('C:\Users\Léa d''Arc\$x; & (1) [a] `b\kilo.exe')"
        );
        assert_eq!(args.len(), 6);
    }

    #[test]
    fn relaunch_doubles_typographic_quotes() {
        assert_eq!(
            powershell_literal("a\u{2018}b\u{2019}c\u{201A}d\u{201B}"),
            "'a\u{2018}\u{2018}b\u{2019}\u{2019}c\u{201A}\u{201A}d\u{201B}\u{201B}'"
        );
    }

    #[cfg(not(windows))]
    #[test]
    fn other_systems_are_refused_first() {
        assert_eq!(install("nonsense", ""), Err(ERR_NOT_WINDOWS.to_string()));
    }
}
