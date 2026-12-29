//! K-PLT-171: finds the Kilo servers of the store network (`_kilo._tcp.local`, DNS-SD over mDNS),
//! because the web view cannot open UDP sockets. Same wire format and same reading rules as
//! `packages/core/src/mdns/` (`dns.ts`, `collectServers`) and `apps/server/src/mdns/browse.ts`.
//!
//! std only, so that `rustc --edition 2021 --test src/mdns.rs` runs the tests on a host without the
//! desktop libraries. Every byte read from the network is untrusted.

use std::io::ErrorKind;
use std::net::{IpAddr, Ipv4Addr, SocketAddr, SocketAddrV4, ToSocketAddrs, UdpSocket};
use std::time::{Duration, Instant};

const MDNS_ADDRESS: Ipv4Addr = Ipv4Addr::new(224, 0, 0, 251);
const MDNS_PORT: u16 = 5353;
const KILO_SERVICE: [&str; 3] = ["_kilo", "_tcp", "local"];
const DEFAULT_STORE_LABEL: &str = "Kilo";

const TYPE_A: u16 = 1;
const TYPE_PTR: u16 = 12;
const TYPE_TXT: u16 = 16;
const TYPE_SRV: u16 = 33;
const CLASS_IN: u16 = 1;
const TOP_BIT: u16 = 0x8000;

const MAX_PACKET: usize = 9000;
const MAX_NAME: usize = 255;
const MAX_RECORDS: usize = 2_000;
const MAX_INTERFACES: usize = 8;
const MIN_TIMEOUT_MS: u64 = 200;
const MAX_TIMEOUT_MS: u64 = 5_000;
const POLL: Duration = Duration::from_millis(20);
const PACKETS_PER_POLL: usize = 64;

/// Same fields as `DiscoveredServer` of `@kilo/core`.
#[derive(Debug, Clone, PartialEq)]
pub struct DiscoveredServer {
    /// DNS-SD instance label, unique on the network.
    pub instance: String,
    pub store_name: String,
    pub version: String,
    pub port: u16,
    /// LAN IPv4 addresses only.
    pub addresses: Vec<String>,
}

type Name = Vec<String>;

#[derive(Debug, Clone, PartialEq)]
enum Data {
    Ptr(Name),
    Srv { port: u16, target: Name },
    Txt(Vec<String>),
    A(Ipv4Addr),
}

#[derive(Debug, Clone, PartialEq)]
struct Record {
    name: Name,
    ttl: u32,
    data: Data,
}

#[derive(Debug, Clone, PartialEq)]
struct Received {
    record: Record,
    source: Ipv4Addr,
}

/// Position in a packet. Every read is bounds checked; None means a malformed packet.
struct Reader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    fn take(&mut self, n: usize) -> Option<&'a [u8]> {
        let end = self.pos.checked_add(n)?;
        let out = self.data.get(self.pos..end)?;
        self.pos = end;
        Some(out)
    }

    fn u8(&mut self) -> Option<u8> {
        Some(self.take(1)?[0])
    }

    fn u16(&mut self) -> Option<u16> {
        let b = self.take(2)?;
        Some(u16::from_be_bytes([b[0], b[1]]))
    }

    fn u32(&mut self) -> Option<u32> {
        let b = self.take(4)?;
        Some(u32::from_be_bytes([b[0], b[1], b[2], b[3]]))
    }

    fn name(&mut self) -> Option<Name> {
        let mut labels = Vec::new();
        let mut at = self.pos;
        let mut resume = None;
        // A pointer must go strictly before the previous start: no loop is possible.
        let mut floor = self.pos;
        let mut total = 1;
        loop {
            let len = usize::from(*self.data.get(at)?);
            if len & 0xc0 == 0xc0 {
                let target = (len & 0x3f) * 256 + usize::from(*self.data.get(at + 1)?);
                if target >= floor {
                    return None;
                }
                resume.get_or_insert(at + 2);
                floor = target;
                at = target;
                continue;
            }
            if len & 0xc0 != 0 {
                return None;
            }
            at += 1;
            if len == 0 {
                break;
            }
            let label = self.data.get(at..at + len)?;
            total += len + 1;
            if total > MAX_NAME {
                return None;
            }
            labels.push(String::from_utf8_lossy(label).into_owned());
            at += len;
        }
        self.pos = resume.unwrap_or(at);
        Some(labels)
    }

    /// One resource record; `Some(None)` for a type we do not use.
    fn record(&mut self) -> Option<Option<Record>> {
        let name = self.name()?;
        let kind = self.u16()?;
        let _class = self.u16()?;
        let ttl = self.u32()?;
        let length = usize::from(self.u16()?);
        let end = self.pos.checked_add(length)?;
        if end > self.data.len() {
            return None;
        }
        let data = match kind {
            TYPE_PTR => Some(Data::Ptr(self.name()?)),
            TYPE_SRV => {
                let _priority = self.u16()?;
                let _weight = self.u16()?;
                let port = self.u16()?;
                Some(Data::Srv {
                    port,
                    target: self.name()?,
                })
            }
            TYPE_TXT => {
                let mut entries = Vec::new();
                while self.pos < end {
                    let n = usize::from(self.u8()?);
                    let text = self.take(n)?;
                    if !text.is_empty() {
                        entries.push(String::from_utf8_lossy(text).into_owned());
                    }
                }
                Some(Data::Txt(entries))
            }
            TYPE_A => {
                if length != 4 {
                    return None;
                }
                let b = self.take(4)?;
                Some(Data::A(Ipv4Addr::new(b[0], b[1], b[2], b[3])))
            }
            _ => {
                self.take(length)?;
                None
            }
        };
        if self.pos != end {
            return None;
        }
        Some(data.map(|data| Record { name, ttl, data }))
    }
}

/// Answer and additional records of a DNS response. None for a query or any malformed packet.
fn decode_response(packet: &[u8]) -> Option<Vec<Record>> {
    if packet.len() > MAX_PACKET {
        return None;
    }
    let mut r = Reader {
        data: packet,
        pos: 0,
    };
    let _id = r.u16()?;
    let flags = r.u16()?;
    let counts = [r.u16()?, r.u16()?, r.u16()?, r.u16()?];
    if flags & 0x8000 == 0 {
        return None;
    }
    for _ in 0..counts[0] {
        r.name()?;
        r.take(4)?;
    }
    let mut out = Vec::new();
    // Authority records (the second section) are read and dropped.
    for (section, &count) in counts.iter().enumerate().skip(1) {
        for _ in 0..count {
            if let Some(record) = r.record()? {
                if section != 2 {
                    out.push(record);
                }
            }
        }
    }
    Some(out)
}

/// PTR query for `_kilo._tcp.local`. `unicast` sets the mDNS "QU" bit.
fn encode_query(unicast: bool) -> Vec<u8> {
    let mut out = vec![0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0];
    for label in KILO_SERVICE {
        out.push(label.len() as u8);
        out.extend_from_slice(label.as_bytes());
    }
    out.push(0);
    out.extend_from_slice(&TYPE_PTR.to_be_bytes());
    let class = if unicast {
        CLASS_IN | TOP_BIT
    } else {
        CLASS_IN
    };
    out.extend_from_slice(&class.to_be_bytes());
    out
}

fn same_name<A: AsRef<str>, B: AsRef<str>>(a: &[A], b: &[B]) -> bool {
    a.len() == b.len()
        && a.iter()
            .zip(b)
            .all(|(x, y)| x.as_ref().to_lowercase() == y.as_ref().to_lowercase())
}

/// The IPv4 part of `isLanHost` (`packages/core/src/network/lan-host.ts`): 127/8, 10/8,
/// 172.16/12, 192.168/16 and 169.254/16.
fn is_lan(ip: Ipv4Addr) -> bool {
    ip.is_loopback() || ip.is_private() || ip.is_link_local()
}

/// Text from the network: no control characters, at most 200 bytes.
fn clean(value: &str) -> String {
    let flat: String = value
        .chars()
        .map(|c| {
            if c.is_control() || c == '\u{2028}' || c == '\u{2029}' {
                ' '
            } else {
                c
            }
        })
        .collect();
    let mut out = String::new();
    for c in flat.trim().chars() {
        if out.len() + c.len_utf8() > 200 {
            break;
        }
        out.push(c);
    }
    out.trim().to_string()
}

/// `collectServers` of `@kilo/core`: the Kilo servers described by the received records.
fn collect_servers(received: &[Received]) -> Vec<DiscoveredServer> {
    let mut out: Vec<DiscoveredServer> = Vec::new();
    for Received {
        record: ptr,
        source,
    } in received
    {
        let Data::Ptr(instance) = &ptr.data else {
            continue;
        };
        if !same_name(&ptr.name, &KILO_SERVICE) || ptr.ttl == 0 {
            continue;
        }
        if instance.len() != 4 || !same_name(&instance[1..], &KILO_SERVICE) {
            continue;
        }
        let mine = || {
            received
                .iter()
                .filter(|x| x.source == *source)
                .map(|x| &x.record)
        };
        let srv = mine().find_map(|x| match &x.data {
            Data::Srv { port, target } if same_name(&x.name, instance) => Some((*port, target)),
            _ => None,
        });
        let Some((port, host)) = srv.filter(|(port, _)| *port != 0) else {
            continue;
        };
        let txt = mine().find_map(|x| match &x.data {
            Data::Txt(entries) if same_name(&x.name, instance) => Some(entries),
            _ => None,
        });
        let value = |key: &str| -> String {
            txt.and_then(|entries| {
                entries
                    .iter()
                    .find_map(|e| e.strip_prefix(key)?.strip_prefix('='))
            })
            .map(clean)
            .unwrap_or_default()
        };
        let mut addresses: Vec<String> = mine()
            .filter_map(|x| match x.data {
                Data::A(ip) if same_name(&x.name, host) && is_lan(ip) => Some(ip.to_string()),
                _ => None,
            })
            .collect();
        if addresses.is_empty() && is_lan(*source) {
            addresses.push(source.to_string());
        }
        if addresses.is_empty() {
            continue;
        }
        let label = instance[0].clone();
        let mut known = match out.iter().position(|s| s.instance == label) {
            Some(i) => out.remove(i).addresses,
            None => Vec::new(),
        };
        for address in addresses {
            if !known.contains(&address) {
                known.push(address);
            }
        }
        let store_name = value("name");
        out.push(DiscoveredServer {
            instance: label,
            store_name: if store_name.is_empty() {
                DEFAULT_STORE_LABEL.to_string()
            } else {
                store_name
            },
            version: value("version"),
            port,
            addresses: known,
        });
    }
    out.sort_by(|a, b| a.instance.cmp(&b.instance));
    out
}

/// IPv4 addresses of this computer on the store network, as far as std can tell: the source
/// address the system picks for a few local destinations (a UDP `connect` sends nothing), and the
/// addresses its own name resolves to (all the adapters on Windows).
fn local_addresses() -> Vec<Ipv4Addr> {
    let mut found = Vec::new();
    let mut add = |ip: IpAddr| {
        if let IpAddr::V4(ip) = ip {
            if is_lan(ip) && !ip.is_loopback() && !found.contains(&ip) {
                found.push(ip);
            }
        }
    };
    let destinations = [
        MDNS_ADDRESS,
        Ipv4Addr::new(192, 168, 0, 1),
        Ipv4Addr::new(192, 168, 1, 1),
        Ipv4Addr::new(10, 0, 0, 1),
        Ipv4Addr::new(172, 16, 0, 1),
        Ipv4Addr::new(169, 254, 0, 1),
    ];
    for destination in destinations {
        let source = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).and_then(|s| {
            s.connect((destination, MDNS_PORT))?;
            s.local_addr()
        });
        if let Ok(address) = source {
            add(address.ip());
        }
    }
    let host = std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .or_else(|_| std::fs::read_to_string("/etc/hostname"));
    if let Ok(host) = host {
        if let Ok(addresses) = (host.trim(), 0).to_socket_addrs() {
            addresses.for_each(|a| add(a.ip()));
        }
    }
    found.truncate(MAX_INTERFACES);
    found
}

/// A socket, where it sends the query, and the query it sends.
struct Query {
    socket: UdpSocket,
    destination: SocketAddrV4,
    packet: Vec<u8>,
}

/// The sockets of one browse. Any of them may fail to open: the others still work.
fn queries() -> Vec<Query> {
    let interfaces = local_addresses();
    let group = SocketAddrV4::new(MDNS_ADDRESS, MDNS_PORT);
    let mut out = Vec::new();
    // Port 5353, to hear multicast answers. Taken (another responder, with std we cannot share
    // it): the one-shot queries below are enough.
    if let Ok(socket) = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, MDNS_PORT)) {
        for interface in std::iter::once(&Ipv4Addr::UNSPECIFIED).chain(&interfaces) {
            // The default and a listed interface may be the same one: that error is harmless.
            let _ = socket.join_multicast_v4(&MDNS_ADDRESS, interface);
        }
        out.push(Query {
            socket,
            destination: group,
            packet: encode_query(false),
        });
    }
    // One-shot queries from ephemeral ports: answered by unicast. std has no IP_MULTICAST_IF, but
    // a socket bound to an interface address sends its multicast through that interface.
    for interface in std::iter::once(Ipv4Addr::UNSPECIFIED).chain(interfaces) {
        if let Ok(socket) = UdpSocket::bind((interface, 0)) {
            out.push(Query {
                socket,
                destination: group,
                packet: encode_query(true),
            });
        }
    }
    for query in &out {
        let _ = query.socket.set_multicast_ttl_v4(255);
        let _ = query.socket.set_multicast_loop_v4(true);
    }
    out
}

fn ask(queries: &[Query]) {
    for q in queries {
        let _ = q.socket.send_to(&q.packet, q.destination);
    }
}

/// Sends the queries, then reads the answers until `timeout`. A lost packet is asked again.
fn browse(queries: Vec<Query>, timeout: Duration) -> Vec<DiscoveredServer> {
    let queries: Vec<Query> = queries
        .into_iter()
        // A blocking socket would outlive the timeout.
        .filter(|q| q.socket.set_nonblocking(true).is_ok())
        .collect();
    let start = Instant::now();
    let mut retry = Some(start + timeout / 3);
    let mut received: Vec<Received> = Vec::new();
    let mut buffer = [0u8; MAX_PACKET + 1];
    ask(&queries);
    while !queries.is_empty() && start.elapsed() < timeout {
        if retry.is_some_and(|at| Instant::now() >= at) {
            retry = None;
            ask(&queries);
        }
        for q in &queries {
            for _ in 0..PACKETS_PER_POLL {
                match q.socket.recv_from(&mut buffer) {
                    Ok((length, SocketAddr::V4(from))) => {
                        for record in decode_response(&buffer[..length]).unwrap_or_default() {
                            let item = Received {
                                record,
                                source: *from.ip(),
                            };
                            if received.len() < MAX_RECORDS && !received.contains(&item) {
                                received.push(item);
                            }
                        }
                    }
                    Ok(_) => {}
                    Err(e) if e.kind() == ErrorKind::WouldBlock => break,
                    // Windows reports ICMP errors and oversized datagrams here: keep reading.
                    Err(_) => {}
                }
            }
        }
        std::thread::sleep(POLL.min(timeout.saturating_sub(start.elapsed())));
    }
    collect_servers(&received)
}

/// Blocks for `timeout_ms`, clamped to 200-5000. Never fails: no network gives an empty list.
pub fn discover(timeout_ms: f64) -> Vec<DiscoveredServer> {
    let timeout = clamp_timeout(timeout_ms);
    browse(queries(), timeout)
}

fn clamp_timeout(timeout_ms: f64) -> Duration {
    // `as` saturates, and turns NaN into 0.
    Duration::from_millis((timeout_ms as u64).clamp(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS))
}

#[cfg(test)]
mod tests {
    use super::*;

    // Bytes (hex) of the Node advertiser (`apps/server/src/mdns/advertiser.ts`) and of the core
    // encoder. COMPRESSED is hand written (core never compresses) and read by the core decoder.
    const QUERY_UNICAST: &str =
        "000000000001000000000000055f6b696c6f045f746370056c6f63616c00000c8001";
    const QUERY_MULTICAST: &str =
        "000000000001000000000000055f6b696c6f045f746370056c6f63616c00000c0001";
    const UNICAST_ANSWER: &str =
        "000084000001000100000004055f6b696c6f045f746370056c6f63616c00000c0001055f6b696c6f045f746370056c6f63616c00000c00010000000a002e1b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c001b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c00002100010000000a001b000000000bb80d6b696c6f2d6162636431323334056c6f63616c001b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c00001000010000000a003c09747874766572733d31196e616d653d56726163202620436f2e20c389706963657269650d76657273696f6e3d312e322e3309706f72743d333030300d6b696c6f2d6162636431323334056c6f63616c00000100010000000a0004c0a801140d6b696c6f2d6162636431323334056c6f63616c00000100010000000a00040a000005";
    const ANNOUNCE_A: &str =
        "000084000000000400000000055f6b696c6f045f746370056c6f63616c00000c000100000078002e1b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c001b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c000021800100000078001b000000000bb80d6b696c6f2d6162636431323334056c6f63616c001b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c000010800100000078003c09747874766572733d31196e616d653d56726163202620436f2e20c389706963657269650d76657273696f6e3d312e322e3309706f72743d333030300d6b696c6f2d6162636431323334056c6f63616c0000018001000000780004c0a80114";
    const ANNOUNCE_B: &str =
        "000084000000000400000000055f6b696c6f045f746370056c6f63616c00000c000100000078002e1b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c001b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c000021800100000078001b000000000bb80d6b696c6f2d6162636431323334056c6f63616c001b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c000010800100000078003c09747874766572733d31196e616d653d56726163202620436f2e20c389706963657269650d76657273696f6e3d312e322e3309706f72743d333030300d6b696c6f2d6162636431323334056c6f63616c00000180010000007800040a000005";
    const GOODBYE: &str =
        "000084000000000400000000055f6b696c6f045f746370056c6f63616c00000c000100000000002e1b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c001b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c000021800100000000001b000000000bb80d6b696c6f2d6162636431323334056c6f63616c001b56726163202620436f2e20c3897069636572696520286162636429055f6b696c6f045f746370056c6f63616c000010800100000000003c09747874766572733d31196e616d653d56726163202620436f2e20c389706963657269650d76657273696f6e3d312e322e3309706f72743d333030300d6b696c6f2d6162636431323334056c6f63616c0000018001000000000004c0a80114";
    const COMPRESSED: &str =
        "000084000000000100000003055f6b696c6f045f746370056c6f63616c00000c00010000000a00070453686f70c00cc028002100010000000a000f000000000bb8066b696c6f2d31c017c028001000010000000a0014096e616d653d53686f700976657273696f6e3d32c041000100010000000a0004c0a80114";

    const LAN: Ipv4Addr = Ipv4Addr::new(192, 168, 1, 20);

    fn bytes(hex: &str) -> Vec<u8> {
        (0..hex.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).unwrap())
            .collect()
    }

    fn received(hex: &str, source: Ipv4Addr) -> Vec<Received> {
        decode_response(&bytes(hex))
            .expect("fixture decodes")
            .into_iter()
            .map(|record| Received { record, source })
            .collect()
    }

    fn server(addresses: &[&str]) -> DiscoveredServer {
        DiscoveredServer {
            instance: "Vrac & Co. Épicerie (abcd)".into(),
            store_name: "Vrac & Co. Épicerie".into(),
            version: "1.2.3".into(),
            port: 3000,
            addresses: addresses.iter().map(|a| a.to_string()).collect(),
        }
    }

    fn name(labels: &[&str]) -> Name {
        labels.iter().map(|l| l.to_string()).collect()
    }

    /// PTR, SRV, TXT and A records of one server, as received from `source`.
    fn records(entries: &[&str], port: u16, a: &[Ipv4Addr], source: Ipv4Addr) -> Vec<Received> {
        let instance = name(&["Shop", "_kilo", "_tcp", "local"]);
        let host = name(&["kilo-1", "local"]);
        let record = |name: Name, data: Data| Received {
            record: Record {
                name,
                ttl: 10,
                data,
            },
            source,
        };
        let mut out = vec![
            record(name(&KILO_SERVICE), Data::Ptr(instance.clone())),
            record(
                instance.clone(),
                Data::Srv {
                    port,
                    target: host.clone(),
                },
            ),
            record(
                instance,
                Data::Txt(entries.iter().map(|e| e.to_string()).collect()),
            ),
        ];
        out.extend(a.iter().map(|ip| record(host.clone(), Data::A(*ip))));
        out
    }

    #[test]
    fn query_matches_the_core_encoder() {
        assert_eq!(encode_query(true), bytes(QUERY_UNICAST));
        assert_eq!(encode_query(false), bytes(QUERY_MULTICAST));
        assert_eq!(decode_response(&encode_query(true)), None);
    }

    #[test]
    fn reads_the_answers_of_the_node_advertiser() {
        let both = server(&["192.168.1.20", "10.0.0.5"]);
        assert_eq!(collect_servers(&received(UNICAST_ANSWER, LAN)), [both]);
        // Multicast announcements: one per interface, each with its own address.
        let mut all = received(ANNOUNCE_A, LAN);
        all.extend(received(ANNOUNCE_B, Ipv4Addr::new(10, 0, 0, 5)));
        assert_eq!(
            collect_servers(&all),
            [server(&["192.168.1.20", "10.0.0.5"])]
        );
    }

    #[test]
    fn a_goodbye_lists_nothing() {
        assert_eq!(collect_servers(&received(GOODBYE, LAN)), []);
    }

    #[test]
    fn reads_compressed_names() {
        assert_eq!(
            collect_servers(&received(COMPRESSED, LAN)),
            [DiscoveredServer {
                instance: "Shop".into(),
                store_name: "Shop".into(),
                version: "2".into(),
                port: 3000,
                addresses: vec!["192.168.1.20".into()],
            }]
        );
    }

    #[test]
    fn refuses_compression_loops_and_forward_pointers() {
        let with_name = |name: &[u8]| {
            let mut packet = vec![0, 0, 0x84, 0, 0, 0, 0, 1, 0, 0, 0, 0];
            packet.extend_from_slice(name);
            packet.extend_from_slice(&[0, 1, 0, 1, 0, 0, 0, 1, 0, 4, 10, 0, 0, 1]);
            decode_response(&packet)
        };
        assert!(with_name(&[1, b'a', 0]).is_some());
        // To itself, forward, back into its own labels (loop), and out of the packet.
        assert_eq!(with_name(&[0xc0, 12]), None);
        assert_eq!(with_name(&[0xc0, 14, 0]), None);
        assert_eq!(with_name(&[1, b'a', 0xc0, 12]), None);
        assert_eq!(with_name(&[0xff, 0xff]), None);
        // Reserved label type, and a name longer than 255 bytes.
        assert_eq!(with_name(&[0x40, 0]), None);
        let mut long = [&[63u8][..], &[b'a'; 63]].concat().repeat(4);
        long.push(0);
        assert_eq!(with_name(&long), None);
    }

    #[test]
    fn malformed_packets_never_panic() {
        for hex in [UNICAST_ANSWER, COMPRESSED] {
            let good = bytes(hex);
            for length in 0..good.len() {
                assert_eq!(decode_response(&good[..length]), None, "cut at {length}");
            }
            for i in 0..good.len() {
                for value in [0, 1, 0x3f, 0x40, 0x80, 0xc0, 0xff] {
                    let mut packet = good.clone();
                    packet[i] = value;
                    if let Some(records) = decode_response(&packet) {
                        let all: Vec<Received> = records
                            .into_iter()
                            .map(|record| Received {
                                record,
                                source: LAN,
                            })
                            .collect();
                        collect_servers(&all);
                    }
                }
            }
        }
        // Pseudo-random bytes behind a response header.
        let mut seed = 0x2545_f491u32;
        for round in 0..20_000 {
            let mut packet = vec![0, 0, 0x84, 0, 0, 0, 0, 3, 0, 0, 0, 0];
            for _ in 0..round % 80 {
                seed ^= seed << 13;
                seed ^= seed >> 17;
                seed ^= seed << 5;
                packet.push(seed as u8);
            }
            decode_response(&packet);
        }
        assert_eq!(decode_response(&[0; MAX_PACKET + 1]), None);
    }

    #[test]
    fn lan_addresses_follow_is_lan_host() {
        for ip in [
            "127.0.0.1",
            "10.1.2.3",
            "172.16.0.1",
            "172.31.255.254",
            "192.168.0.1",
            "169.254.1.1",
        ] {
            assert!(is_lan(ip.parse().unwrap()), "{ip}");
        }
        for ip in [
            "8.8.8.8",
            "100.64.0.1",
            "172.15.0.1",
            "172.32.0.1",
            "192.0.2.2",
            "224.0.0.251",
            "0.0.0.0",
            "255.255.255.255",
        ] {
            assert!(!is_lan(ip.parse().unwrap()), "{ip}");
        }
    }

    #[test]
    fn keeps_lan_addresses_only_and_falls_back_to_the_sender() {
        let public = Ipv4Addr::new(8, 8, 8, 8);
        let addresses =
            |a: &[Ipv4Addr], source| match collect_servers(&records(&[], 3000, a, source)).pop() {
                Some(s) => s.addresses,
                None => Vec::new(),
            };
        assert_eq!(
            addresses(&[public, Ipv4Addr::new(10, 0, 0, 1)], LAN),
            ["10.0.0.1"]
        );
        assert_eq!(addresses(&[public], LAN), ["192.168.1.20"]);
        assert_eq!(addresses(&[], LAN), ["192.168.1.20"]);
        assert!(addresses(&[public], public).is_empty());
    }

    #[test]
    fn cleans_txt_values_and_refuses_unusable_records() {
        let long = format!("version={}", "é".repeat(150));
        let found = collect_servers(&records(&["name= A\nB\u{2028}C\u{7}", &long], 80, &[], LAN));
        assert_eq!(found[0].store_name, "A B C");
        assert_eq!(found[0].version, "é".repeat(100));
        let found = collect_servers(&records(&["name=  ", "nameless=x"], 80, &[], LAN));
        assert_eq!(found[0].store_name, "Kilo");
        assert_eq!(found[0].version, "");

        assert_eq!(collect_servers(&records(&[], 0, &[], LAN)), []);
        // SRV missing, or sent by another host than the PTR.
        let mut split = records(&[], 80, &[], LAN);
        split[1].source = Ipv4Addr::new(192, 168, 1, 99);
        assert_eq!(collect_servers(&split), []);
        // Instance of another service.
        let mut other = records(&[], 80, &[], LAN);
        other[0].record.data = Data::Ptr(name(&["Shop", "_ipp", "_tcp", "local"]));
        assert_eq!(collect_servers(&other), []);
    }

    #[test]
    fn clamps_the_timeout() {
        for (given, expected) in [
            (-1.0, 200),
            (f64::NAN, 200),
            (0.0, 200),
            (1500.7, 1500),
            (5000.0, 5000),
            (1e30, 5000),
        ] {
            assert_eq!(clamp_timeout(given), Duration::from_millis(expected));
        }
    }

    /// The socket loop against a fake responder on loopback: junk, then the advertiser's answer.
    #[test]
    fn browses_until_the_timeout() {
        let responder = UdpSocket::bind("127.0.0.1:0").unwrap();
        responder
            .set_read_timeout(Some(Duration::from_secs(5)))
            .unwrap();
        let SocketAddr::V4(destination) = responder.local_addr().unwrap() else {
            panic!("IPv4 expected")
        };
        let answering = std::thread::spawn(move || {
            let mut buffer = [0u8; 100];
            let (length, from) = responder.recv_from(&mut buffer).unwrap();
            assert_eq!(&buffer[..length], &encode_query(true)[..]);
            responder.send_to(b"junk", from).unwrap();
            responder.send_to(&[0; 9100], from).unwrap();
            responder.send_to(&bytes(UNICAST_ANSWER), from).unwrap();
            // The query is asked again.
            assert!(responder.recv_from(&mut buffer).is_ok());
        });
        let start = Instant::now();
        let found = browse(
            vec![Query {
                socket: UdpSocket::bind("127.0.0.1:0").unwrap(),
                destination,
                packet: encode_query(true),
            }],
            Duration::from_millis(300),
        );
        let elapsed = start.elapsed();
        answering.join().unwrap();
        assert_eq!(found, [server(&["192.168.1.20", "10.0.0.5"])]);
        assert!(elapsed >= Duration::from_millis(300) && elapsed < Duration::from_secs(2));
    }

    #[test]
    fn discover_returns_on_time_on_any_host() {
        let start = Instant::now();
        discover(200.0);
        assert!(start.elapsed() < Duration::from_secs(4));
    }
}
