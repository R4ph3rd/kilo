//! K-PLT-158: start Kilo Serveur when the user logs in. Windows: the user's Run key, written with
//! `reg.exe`. macOS: a LaunchAgent. Other systems: nothing. Standard library only.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub const MINIMIZED_ARG: &str = "--minimized";
/// Must stay the product name: the Tauri uninstaller removes the Run value of that name.
pub const RUN_VALUE_NAME: &str = "Kilo Serveur";
pub const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
const AGENT_LABEL: &str = "fr.kilo.serveur";

pub fn supported() -> bool {
    cfg!(any(windows, target_os = "macos"))
}

/// Data of the Run value: the quoted program and `--minimized`.
pub fn run_command_line(exe: &Path) -> String {
    format!("\"{}\" {MINIMIZED_ARG}", exe.display())
}

pub fn reg_add_args(exe: &Path) -> Vec<OsString> {
    [
        "add",
        RUN_KEY,
        "/v",
        RUN_VALUE_NAME,
        "/t",
        "REG_SZ",
        "/d",
        &run_command_line(exe),
        "/f",
    ]
    .iter()
    .map(OsString::from)
    .collect()
}

pub fn reg_delete_args() -> Vec<OsString> {
    ["delete", RUN_KEY, "/v", RUN_VALUE_NAME, "/f"]
        .iter()
        .map(OsString::from)
        .collect()
}

pub fn agent_path(home: &Path) -> PathBuf {
    home.join("Library")
        .join("LaunchAgents")
        .join(format!("{AGENT_LABEL}.plist"))
}

pub fn agent_plist(exe: &Path) -> String {
    let exe = exe
        .to_string_lossy()
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
         <!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n\
         <plist version=\"1.0\">\n<dict>\n\
         <key>Label</key><string>{AGENT_LABEL}</string>\n\
         <key>ProgramArguments</key><array><string>{exe}</string><string>{MINIMIZED_ARG}</string></array>\n\
         <key>RunAtLoad</key><true/>\n\
         </dict>\n</plist>\n"
    )
}

fn reg(args: Vec<OsString>) -> std::io::Result<bool> {
    let system_root = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
    #[allow(unused_mut)]
    let mut cmd = Command::new(Path::new(&system_root).join("System32").join("reg.exe"));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
}

/// Turns start at login on or off for the current user.
pub fn apply(enabled: bool, exe: &Path, home: &Path) -> Result<(), String> {
    let fail = |e: std::io::Error| format!("demarrage automatique : {e}");
    if cfg!(windows) {
        if enabled {
            if !reg(reg_add_args(exe)).map_err(fail)? {
                return Err("demarrage automatique : reg.exe a echoue".into());
            }
        } else {
            // Fails when the value is already absent.
            reg(reg_delete_args()).map_err(fail)?;
        }
    } else if cfg!(target_os = "macos") {
        let path = agent_path(home);
        if enabled {
            if let Some(dir) = path.parent() {
                std::fs::create_dir_all(dir).map_err(fail)?;
            }
            std::fs::write(path, agent_plist(exe)).map_err(fail)?;
        } else if path.exists() {
            std::fs::remove_file(path).map_err(fail)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn run_key_command_line() {
        let exe = Path::new(r"C:\Users\Zoé M\AppData\Local\Kilo Serveur\kilo-serveur.exe");
        assert_eq!(
            run_command_line(exe),
            "\"C:\\Users\\Zoé M\\AppData\\Local\\Kilo Serveur\\kilo-serveur.exe\" --minimized"
        );
        let args = reg_add_args(exe);
        assert_eq!(args[0], "add");
        assert_eq!(args[3], "Kilo Serveur");
        assert_eq!(args[7], OsString::from(run_command_line(exe)));
        assert_eq!(reg_delete_args()[0], "delete");
    }

    #[test]
    fn launch_agent() {
        let plist = agent_plist(Path::new("/Applications/A&B.app/kilo"));
        assert!(plist.contains(
            "<string>/Applications/A&amp;B.app/kilo</string><string>--minimized</string>"
        ));
        assert!(agent_path(Path::new("/Users/z"))
            .ends_with("Library/LaunchAgents/fr.kilo.serveur.plist"));
    }
}
