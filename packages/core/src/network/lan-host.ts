// Pure rule (no I/O): which hostnames may receive plain http (checklist M6-6, provisional).

function parseIPv4(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const o = m.slice(1).map(Number);
  return o.every((n) => n <= 255) ? o : null;
}

/**
 * True when a hostname designates a machine on the store LAN or this machine (pure).
 * Accepts: localhost, 127/8, ::1, 10/8, 172.16/12, 192.168/16, 169.254/16, IPv6 ULA fc00::/7 and
 * link-local fe80::/10, names ending in `.local`, and dotless names (e.g. `kilo-server`).
 * Refuses public IPs, public domain names, and 100.64/10 (carrier-grade NAT: shared with other
 * customers of the ISP, so not a private network; a Tailscale-style address needs https).
 * Brackets around IPv6 literals are tolerated.
 */
export function isLanHost(hostname: string): boolean {
  let h = hostname.trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  if (h.endsWith('.')) h = h.slice(0, -1);
  if (h === '') return false;
  if (h.includes(':')) {
    if (h === '::1') return true;
    if (!/^[0-9a-f:.]+$/.test(h)) return false;
    const first = h.split(':')[0] ?? '';
    if (first === '') return false;
    const v = parseInt(first, 16);
    if (Number.isNaN(v)) return false;
    return (v & 0xfe00) === 0xfc00 || (v & 0xffc0) === 0xfe80;
  }
  const ip = parseIPv4(h);
  if (ip) {
    const [a, b] = ip as [number, number, number, number];
    return (
      a === 127 ||
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254)
    );
  }
  if (/^[0-9.]+$/.test(h)) return false; // malformed numeric: never a name
  return h === 'localhost' || h.endsWith('.local') || !h.includes('.');
}
