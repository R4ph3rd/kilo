import { describe, expect, it } from 'vitest';
import {
  DNS_TYPE,
  DnsFormatError,
  decodeDnsMessage,
  encodeDnsMessage,
  truncateUtf8,
  type DnsMessage,
} from './dns.js';

const message: DnsMessage = {
  id: 0x1234,
  response: true,
  questions: [{ name: ['_kilo', '_tcp', 'local'], type: DNS_TYPE.PTR, unicast: true }],
  answers: [
    {
      type: 'PTR',
      name: ['_kilo', '_tcp', 'local'],
      ttl: 120,
      flush: false,
      target: ['Épicerie Dr. Vrac', '_kilo', '_tcp', 'local'],
    },
  ],
  additionals: [
    {
      type: 'SRV',
      name: ['x', 'local'],
      ttl: 120,
      flush: true,
      priority: 0,
      weight: 0,
      port: 3000,
      target: ['kilo-ab', 'local'],
    },
    { type: 'TXT', name: ['x', 'local'], ttl: 0, flush: true, entries: ['name=É', 'port=3000'] },
    { type: 'A', name: ['kilo-ab', 'local'], ttl: 120, flush: true, address: '192.168.1.20' },
  ],
};

const header = (answers: number) => [0, 0, 0x84, 0, 0, 0, 0, answers, 0, 0, 0, 0];

describe('DNS codec', () => {
  it('round trips PTR, SRV, TXT and A records, UTF-8 labels with dots and spaces', () => {
    expect(decodeDnsMessage(encodeDnsMessage(message))).toEqual(message);
  });

  it('writes the header and a question as on the wire', () => {
    const bytes = encodeDnsMessage({
      id: 0,
      response: false,
      questions: [{ name: ['a', 'local'], type: DNS_TYPE.PTR }],
      answers: [],
      additionals: [],
    });
    expect([...bytes]).toEqual([
      0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 97, 5, 108, 111, 99, 97, 108, 0, 0, 12, 0, 1,
    ]);
  });

  it('follows compression pointers and skips unknown records', () => {
    const bytes = Uint8Array.from([
      ...header(2),
      // offset 12: "local", AAAA record with 16 bytes
      5,
      108,
      111,
      99,
      97,
      108,
      0,
      0,
      28,
      0,
      1,
      0,
      0,
      0,
      120,
      0,
      16,
      ...new Array<number>(16).fill(0),
      // PTR "a" + pointer to 12 -> "b" + pointer to 12
      1,
      97,
      0xc0,
      12,
      0,
      12,
      0,
      1,
      0,
      0,
      0,
      120,
      0,
      4,
      1,
      98,
      0xc0,
      12,
    ]);
    expect(decodeDnsMessage(bytes).answers).toEqual([
      {
        type: 'PTR',
        name: ['a', 'local'],
        ttl: 120,
        flush: false,
        target: ['b', 'local'],
      },
    ]);
  });

  it.each([
    ['a pointer to itself', [...header(1), 0xc0, 12, 0, 12]],
    ['a pointer loop', [...header(1), 1, 97, 0xc0, 12, 0, 12]],
    ['a forward pointer', [...header(1), 0xc0, 20, 0, 12]],
    ['a truncated name', [...header(1), 9, 97]],
    ['a reserved label type', [...header(1), 0x40, 0]],
    ['a record longer than the packet', [...header(1), 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 9, 1]],
    ['an A record of 2 bytes', [...header(1), 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 2, 1, 2]],
    ['a missing record', header(3)],
    ['a short header', [0, 0, 0]],
  ])('refuses %s', (_name, bytes) => {
    expect(() => decodeDnsMessage(Uint8Array.from(bytes))).toThrow(DnsFormatError);
  });

  it('never throws anything else on random bytes', () => {
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) & 0xff;
    for (let n = 0; n < 2000; n++) {
      const bytes = Uint8Array.from([
        ...header(1 + (n % 3)),
        ...Array.from({ length: n % 80 }, next),
      ]);
      try {
        decodeDnsMessage(bytes);
      } catch (err) {
        expect(err).toBeInstanceOf(DnsFormatError);
      }
    }
  });

  it('refuses to encode an oversized label or a bad address', () => {
    const bad = (answers: DnsMessage['answers']) => () => encodeDnsMessage({ ...message, answers });
    expect(bad([{ type: 'A', name: ['a'.repeat(64)], ttl: 1, address: '1.2.3.4' }])).toThrow();
    expect(bad([{ type: 'A', name: ['a'], ttl: 1, address: '1.2.3.256' }])).toThrow();
  });

  it('truncates on a character boundary', () => {
    expect(truncateUtf8('aéé', 4)).toBe('aé');
  });
});
