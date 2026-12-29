// Pure DNS wire format (RFC 1035), only what DNS-SD over mDNS needs: PTR, SRV, TXT, A. No I/O.
// Names are arrays of labels, so an instance label may hold spaces and dots without escaping.
// Decoding reads untrusted network bytes: every length and compression pointer is checked.

export type DnsName = readonly string[];

export const DNS_TYPE = { A: 1, PTR: 12, TXT: 16, SRV: 33, ANY: 255 } as const;

interface RecordBase {
  name: DnsName;
  /** Seconds. 0 is a goodbye. */
  ttl: number;
  /** mDNS cache-flush bit: set on records owned by one host only. */
  flush?: boolean;
}

export type DnsRecord = RecordBase &
  (
    | { type: 'PTR'; target: DnsName }
    | { type: 'SRV'; priority: number; weight: number; port: number; target: DnsName }
    | { type: 'TXT'; entries: string[] }
    | { type: 'A'; address: string }
  );

export interface DnsQuestion {
  name: DnsName;
  type: number;
  /** mDNS "QU" bit: the querier accepts a unicast answer. */
  unicast?: boolean;
}

export interface DnsMessage {
  id: number;
  response: boolean;
  questions: DnsQuestion[];
  answers: DnsRecord[];
  additionals: DnsRecord[];
}

export const DNS_MAX_PACKET = 9000;
const MAX_LABEL = 63;
const MAX_NAME = 255;
const MAX_TXT_STRING = 255;
const CLASS_IN = 1;
const TOP_BIT = 0x8000;

export class DnsFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DnsFormatError';
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Cuts a string so that its UTF-8 form holds at most `maxBytes`, never splitting a character. */
export function truncateUtf8(value: string, maxBytes: number): string {
  let out = '';
  let size = 0;
  for (const ch of value) {
    size += encoder.encode(ch).length;
    if (size > maxBytes) break;
    out += ch;
  }
  return out;
}

export function sameName(a: DnsName, b: DnsName): boolean {
  return a.length === b.length && a.every((l, i) => l.toLowerCase() === b[i]!.toLowerCase());
}

class Writer {
  private readonly bytes: number[] = [];
  u8(n: number): void {
    this.bytes.push(n & 0xff);
  }
  u16(n: number): void {
    this.u8(n >>> 8);
    this.u8(n);
  }
  u32(n: number): void {
    this.u16(n >>> 16);
    this.u16(n);
  }
  raw(data: Uint8Array): void {
    for (const b of data) this.bytes.push(b);
  }
  name(name: DnsName): void {
    let total = 1;
    for (const label of name) {
      const data = encoder.encode(label);
      total += data.length + 1;
      if (data.length === 0 || data.length > MAX_LABEL) throw new DnsFormatError('invalid label');
      this.u8(data.length);
      this.raw(data);
    }
    if (total > MAX_NAME) throw new DnsFormatError('name too long');
    this.u8(0);
  }
  done(): Uint8Array {
    if (this.bytes.length > DNS_MAX_PACKET) throw new DnsFormatError('packet too large');
    return Uint8Array.from(this.bytes);
  }
}

function rdata(r: DnsRecord): Uint8Array {
  const w = new Writer();
  switch (r.type) {
    case 'PTR':
      w.name(r.target);
      break;
    case 'SRV':
      w.u16(r.priority);
      w.u16(r.weight);
      w.u16(r.port);
      w.name(r.target);
      break;
    case 'TXT':
      for (const entry of r.entries) {
        const data = encoder.encode(entry);
        if (data.length > MAX_TXT_STRING) throw new DnsFormatError('TXT string too long');
        w.u8(data.length);
        w.raw(data);
      }
      if (r.entries.length === 0) w.u8(0);
      break;
    case 'A': {
      const octets = r.address.split('.');
      if (octets.length !== 4 || !octets.every((o) => /^\d{1,3}$/.test(o) && Number(o) <= 255)) {
        throw new DnsFormatError('invalid IPv4 address');
      }
      for (const o of octets) w.u8(Number(o));
      break;
    }
  }
  return w.done();
}

export function encodeDnsMessage(m: DnsMessage): Uint8Array {
  const w = new Writer();
  w.u16(m.id);
  w.u16(m.response ? 0x8400 : 0); // response + authoritative answer
  w.u16(m.questions.length);
  w.u16(m.answers.length);
  w.u16(0);
  w.u16(m.additionals.length);
  for (const q of m.questions) {
    w.name(q.name);
    w.u16(q.type);
    w.u16(q.unicast ? CLASS_IN | TOP_BIT : CLASS_IN);
  }
  for (const r of [...m.answers, ...m.additionals]) {
    w.name(r.name);
    w.u16(DNS_TYPE[r.type]);
    w.u16(r.flush ? CLASS_IN | TOP_BIT : CLASS_IN);
    w.u32(r.ttl);
    const data = rdata(r);
    w.u16(data.length);
    w.raw(data);
  }
  return w.done();
}

class Reader {
  pos = 0;
  constructor(readonly data: Uint8Array) {}

  private need(at: number, n: number): void {
    if (at + n > this.data.length) throw new DnsFormatError('truncated packet');
  }
  u8(): number {
    this.need(this.pos, 1);
    return this.data[this.pos++]!;
  }
  u16(): number {
    return this.u8() * 256 + this.u8();
  }
  u32(): number {
    return this.u16() * 65536 + this.u16();
  }
  take(n: number): Uint8Array {
    this.need(this.pos, n);
    const out = this.data.subarray(this.pos, this.pos + n);
    this.pos += n;
    return out;
  }
  name(): string[] {
    const labels: string[] = [];
    let at = this.pos;
    let resume: number | undefined;
    // A pointer must go strictly before the previous start: no loop is possible.
    let floor = this.pos;
    let total = 1;
    for (;;) {
      this.need(at, 1);
      const len = this.data[at]!;
      if ((len & 0xc0) === 0xc0) {
        this.need(at, 2);
        const target = (len & 0x3f) * 256 + this.data[at + 1]!;
        if (target >= floor) throw new DnsFormatError('invalid compression pointer');
        resume ??= at + 2;
        floor = target;
        at = target;
        continue;
      }
      if ((len & 0xc0) !== 0) throw new DnsFormatError('invalid label type');
      at += 1;
      if (len === 0) break;
      this.need(at, len);
      total += len + 1;
      if (total > MAX_NAME) throw new DnsFormatError('name too long');
      labels.push(decoder.decode(this.data.subarray(at, at + len)));
      at += len;
    }
    this.pos = resume ?? at;
    return labels;
  }
}

/** One resource record; undefined for a type we do not use. */
function record(r: Reader): DnsRecord | undefined {
  const name = r.name();
  const type = r.u16();
  const cls = r.u16();
  const ttl = r.u32();
  const length = r.u16();
  const end = r.pos + length;
  if (end > r.data.length) throw new DnsFormatError('truncated record');
  const base = { name, ttl, flush: (cls & TOP_BIT) !== 0 };
  let out: DnsRecord | undefined;
  if (type === DNS_TYPE.PTR) out = { ...base, type: 'PTR', target: r.name() };
  else if (type === DNS_TYPE.SRV) {
    const priority = r.u16();
    const weight = r.u16();
    const port = r.u16();
    out = { ...base, type: 'SRV', priority, weight, port, target: r.name() };
  } else if (type === DNS_TYPE.TXT) {
    const entries: string[] = [];
    while (r.pos < end) {
      const s = decoder.decode(r.take(r.u8()));
      if (s !== '') entries.push(s);
    }
    out = { ...base, type: 'TXT', entries };
  } else if (type === DNS_TYPE.A) {
    if (length !== 4) throw new DnsFormatError('invalid A record');
    out = { ...base, type: 'A', address: Array.from(r.take(4)).join('.') };
  } else r.take(length);
  if (r.pos !== end) throw new DnsFormatError('record length mismatch');
  return out;
}

/** Throws DnsFormatError on any malformed input. Authority records are read and dropped. */
export function decodeDnsMessage(data: Uint8Array): DnsMessage {
  if (data.length > DNS_MAX_PACKET) throw new DnsFormatError('packet too large');
  const r = new Reader(data);
  const id = r.u16();
  const flags = r.u16();
  const counts = [r.u16(), r.u16(), r.u16(), r.u16()] as const;
  const questions: DnsQuestion[] = [];
  for (let i = 0; i < counts[0]; i++) {
    const name = r.name();
    const type = r.u16();
    const cls = r.u16();
    questions.push({ name, type, unicast: (cls & TOP_BIT) !== 0 });
  }
  const section = (n: number): DnsRecord[] => {
    const out: DnsRecord[] = [];
    for (let i = 0; i < n; i++) {
      const rec = record(r);
      if (rec) out.push(rec);
    }
    return out;
  };
  const answers = section(counts[1]);
  section(counts[2]);
  const additionals = section(counts[3]);
  return { id, response: (flags & 0x8000) !== 0, questions, answers, additionals };
}
