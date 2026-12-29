//! K-PLT-158: one Kilo Serveur per user. With a hidden window at login, opening the app again must
//! show the running one, not start a second database. The first instance listens on a loopback
//! port written in its data folder. Standard library only.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::Path;
use std::time::Duration;

const PORT_FILE: &str = "instance.port";
const SHOW: &str = "kilo-serveur show";
const PING: &str = "kilo-serveur ping";
const ANSWER: &str = "kilo-serveur ok";

pub enum Claim {
    Primary(TcpListener),
    /// Another instance answered (and was asked to show its window if `show`).
    Secondary,
}

fn line(stream: &TcpStream) -> Option<String> {
    stream.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    let mut text = String::new();
    BufReader::new(stream.take(64)).read_line(&mut text).ok()?;
    Some(text.trim_end().to_string())
}

fn ask(port: u16, show: bool) -> Option<()> {
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_millis(500)).ok()?;
    writeln!(stream, "{}", if show { SHOW } else { PING }).ok()?;
    (line(&stream)? == ANSWER).then_some(())
}

pub fn claim(data_dir: &Path, show: bool) -> std::io::Result<Claim> {
    let file = data_dir.join(PORT_FILE);
    let running = std::fs::read_to_string(&file)
        .ok()
        .and_then(|t| t.trim().parse().ok())
        .and_then(|port| ask(port, show));
    if running.is_some() {
        return Ok(Claim::Secondary);
    }
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?;
    std::fs::create_dir_all(data_dir)?;
    std::fs::write(file, listener.local_addr()?.port().to_string())?;
    Ok(Claim::Primary(listener))
}

/// Answers other instances for the life of the process.
pub fn serve(listener: TcpListener, on_show: impl Fn() + Send + 'static) {
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            let request = line(&stream);
            if matches!(request.as_deref(), Some(SHOW) | Some(PING)) {
                let _ = writeln!(stream, "{ANSWER}");
                if request.as_deref() == Some(SHOW) {
                    on_show();
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;

    #[test]
    fn second_instance_shows_the_first() {
        let dir = std::env::temp_dir().join(format!("kilo-instance-{}", std::process::id()));
        let Claim::Primary(listener) = claim(&dir, true).unwrap() else {
            panic!("expected to be first");
        };
        let (tx, rx) = mpsc::channel();
        serve(listener, move || tx.send(()).unwrap());
        assert!(matches!(claim(&dir, false).unwrap(), Claim::Secondary));
        assert!(rx.recv_timeout(Duration::from_millis(200)).is_err());
        assert!(matches!(claim(&dir, true).unwrap(), Claim::Secondary));
        assert!(rx.recv_timeout(Duration::from_secs(2)).is_ok());
    }
}
