// DNS-SD (RFC 6763) of the Kilo server: which records to publish, what to answer, and how to read
// the answers of a browse. Pure: no I/O.
import { isLanHost } from '../network/lan-host.js';
import {
  DNS_TYPE,
  sameName,
  truncateUtf8,
  type DnsName,
  type DnsQuestion,
  type DnsRecord,
} from './dns.js';

export const KILO_SERVICE: DnsName = ['_kilo', '_tcp', 'local'];
const META_SERVICE: DnsName = ['_services', '_dns-sd', '_udp', 'local'];
export const MDNS_ADDRESS = '224.0.0.251';
export const MDNS_PORT = 5353;
export const MDNS_TTL = 120;
export const DEFAULT_STORE_LABEL = 'Kilo';

export interface KiloAdvertisement {
  storeName: string;
  version: string;
  port: number;
  /** Stable short id of this server: keeps two stores of the same name apart. */
  hostId: string;
  addresses: string[];
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

const clean = (s: string, maxBytes: number): string =>
  truncateUtf8(s.replace(CONTROL, ' ').trim(), maxBytes).trim();

export function kiloNames(ad: KiloAdvertisement): { instance: DnsName; host: DnsName } {
  const label = clean(ad.storeName, 50) || DEFAULT_STORE_LABEL;
  return {
    instance: [`${label} (${ad.hostId.slice(0, 4)})`, ...KILO_SERVICE],
    host: [`kilo-${ad.hostId}`, 'local'],
  };
}

function records(ad: KiloAdvertisement, ttl: number) {
  const { instance, host } = kiloNames(ad);
  const ptr: DnsRecord = { type: 'PTR', name: KILO_SERVICE, ttl, target: instance };
  const meta: DnsRecord = { type: 'PTR', name: META_SERVICE, ttl, target: KILO_SERVICE };
  const srv: DnsRecord = {
    type: 'SRV',
    name: instance,
    ttl,
    flush: true,
    priority: 0,
    weight: 0,
    port: ad.port,
    target: host,
  };
  const txt: DnsRecord = {
    type: 'TXT',
    name: instance,
    ttl,
    flush: true,
    entries: [
      'txtvers=1',
      `name=${clean(ad.storeName, 200) || DEFAULT_STORE_LABEL}`,
      `version=${clean(ad.version, 60)}`,
      `port=${ad.port}`,
    ],
  };
  const a: DnsRecord[] = ad.addresses.map((address) => ({
    type: 'A',
    name: host,
    ttl,
    flush: true,
    address,
  }));
  return { ptr, meta, srv, txt, a };
}

/** Unsolicited announcement. `ttl` 0 makes it the goodbye. */
export function announcement(ad: KiloAdvertisement, ttl: number = MDNS_TTL): DnsRecord[] {
  const r = records(ad, ttl);
  return [r.ptr, r.srv, r.txt, ...r.a];
}

/** Records answering the questions; both lists empty when none is about us. */
export function answersFor(
  ad: KiloAdvertisement,
  questions: DnsQuestion[],
): { answers: DnsRecord[]; additionals: DnsRecord[] } {
  const r = records(ad, MDNS_TTL);
  const answers = new Set<DnsRecord>();
  const extra = new Set<DnsRecord>();
  for (const q of questions) {
    for (const rec of [r.ptr, r.meta, r.srv, r.txt, ...r.a]) {
      if (q.type !== DNS_TYPE.ANY && q.type !== DNS_TYPE[rec.type]) continue;
      if (sameName(q.name, rec.name)) answers.add(rec);
    }
  }
  if (answers.has(r.ptr)) [r.srv, r.txt, ...r.a].forEach((x) => extra.add(x));
  if (answers.has(r.srv)) r.a.forEach((x) => extra.add(x));
  return { answers: [...answers], additionals: [...extra].filter((x) => !answers.has(x)) };
}

export interface DiscoveredServer {
  /** DNS-SD instance label, unique on the network. */
  instance: string;
  storeName: string;
  version: string;
  port: number;
  /** LAN IPv4 addresses only. */
  addresses: string[];
}

/**
 * Builds the list of Kilo servers from received records (untrusted). `source` of each record is
 * the sender address, used when a server publishes no usable A record.
 */
export function collectServers(
  received: { record: DnsRecord; source: string }[],
): DiscoveredServer[] {
  const out = new Map<string, DiscoveredServer>();
  for (const { record: ptr, source } of received) {
    if (ptr.type !== 'PTR' || !sameName(ptr.name, KILO_SERVICE) || ptr.ttl === 0) continue;
    const instance = ptr.target;
    if (instance.length !== 4 || !sameName(instance.slice(1), KILO_SERVICE)) continue;
    const mine = received.filter((x) => x.source === source).map((x) => x.record);
    const srv = mine.find((x) => x.type === 'SRV' && sameName(x.name, instance));
    if (srv?.type !== 'SRV' || srv.port === 0) continue;
    const txt = mine.find((x) => x.type === 'TXT' && sameName(x.name, instance));
    const value = (key: string): string => {
      if (txt?.type !== 'TXT') return '';
      const entry = txt.entries.find((e) => e.startsWith(`${key}=`));
      return entry ? clean(entry.slice(key.length + 1), 200) : '';
    };
    const published = mine
      .filter((x) => x.type === 'A' && sameName(x.name, srv.target))
      .map((x) => (x as { address: string }).address)
      .filter((a) => isLanHost(a));
    const addresses = published.length > 0 ? published : isLanHost(source) ? [source] : [];
    if (addresses.length === 0) continue;
    const label = instance[0]!;
    const known = out.get(label);
    out.set(label, {
      instance: label,
      storeName: value('name') || DEFAULT_STORE_LABEL,
      version: value('version'),
      port: srv.port,
      addresses: [...new Set([...(known?.addresses ?? []), ...addresses])],
    });
  }
  return [...out.values()].sort((a, b) => (a.instance < b.instance ? -1 : 1));
}
