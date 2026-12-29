import { describe, expect, it } from 'vitest';
import { DNS_TYPE, decodeDnsMessage, encodeDnsMessage, type DnsRecord } from './dns.js';
import {
  KILO_SERVICE,
  announcement,
  answersFor,
  collectServers,
  kiloNames,
  type KiloAdvertisement,
} from './dns-sd.js';

const ad: KiloAdvertisement = {
  storeName: 'Vrac & Co',
  version: '0.1.0',
  port: 3000,
  hostId: 'abcd1234',
  addresses: ['192.168.1.20'],
};
const from = (records: DnsRecord[], source = '192.168.1.20') =>
  records.map((record) => ({ record, source }));

describe('DNS-SD records of a Kilo server', () => {
  it('announces PTR, SRV, TXT and A, and says goodbye with TTL 0', () => {
    const records = announcement(ad);
    expect(records.map((r) => r.type)).toEqual(['PTR', 'SRV', 'TXT', 'A']);
    expect(records.find((r) => r.type === 'TXT')).toMatchObject({
      entries: ['txtvers=1', 'name=Vrac & Co', 'version=0.1.0', 'port=3000'],
    });
    expect(records[0]!.flush).toBeUndefined(); // shared record
    expect(announcement(ad, 0).every((r) => r.ttl === 0)).toBe(true);
  });

  it('keeps every record encodable whatever the store name', () => {
    const records = announcement({ ...ad, storeName: `É\n${'é'.repeat(300)}` });
    const bytes = encodeDnsMessage({
      id: 0,
      response: true,
      questions: [],
      answers: records,
      additionals: [],
    });
    expect(decodeDnsMessage(bytes).answers).toHaveLength(4);
  });

  it('answers PTR, SRV, TXT, A and the service list, and ignores other names', () => {
    const { instance, host } = kiloNames(ad);
    const ask = (name: readonly string[], type: number) =>
      answersFor(ad, [{ name, type }]).answers.map((r) => r.type);
    const ptr = answersFor(ad, [{ name: ['_KILO', '_tcp', 'LOCAL'], type: DNS_TYPE.PTR }]);
    expect(ptr.answers.map((r) => r.type)).toEqual(['PTR']);
    expect(ptr.additionals.map((r) => r.type)).toEqual(['SRV', 'TXT', 'A']);
    expect(ask(instance, DNS_TYPE.SRV)).toEqual(['SRV']);
    expect(ask(instance, DNS_TYPE.TXT)).toEqual(['TXT']);
    expect(ask(host, DNS_TYPE.A)).toEqual(['A']);
    expect(ask(['_services', '_dns-sd', '_udp', 'local'], DNS_TYPE.PTR)).toEqual(['PTR']);
    expect(ask(['_ipp', '_tcp', 'local'], DNS_TYPE.PTR)).toEqual([]);
    expect(ask(KILO_SERVICE, DNS_TYPE.A)).toEqual([]);
  });

  it('reads back a browsed server, keeping only LAN addresses', () => {
    const mixed = announcement({ ...ad, addresses: ['192.168.1.20', '8.8.8.8'] });
    expect(collectServers(from(mixed))).toEqual([
      {
        instance: 'Vrac & Co (abcd)',
        storeName: 'Vrac & Co',
        version: '0.1.0',
        port: 3000,
        addresses: ['192.168.1.20'],
      },
    ]);
    expect(collectServers(from(announcement({ ...ad, addresses: [] })))[0]!.addresses).toEqual([
      '192.168.1.20',
    ]);
    expect(collectServers(from(announcement(ad, 0)))).toEqual([]);
    expect(collectServers(from(announcement({ ...ad, addresses: [] }), '8.8.8.8'))).toEqual([]);
  });
});
