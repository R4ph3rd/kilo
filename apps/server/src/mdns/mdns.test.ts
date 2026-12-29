import { createSocket, type Socket } from 'node:dgram';
import { EventEmitter } from 'node:events';
import { GENESIS_HASH, hashEvent, type KiloEvent, type UnhashedEvent } from '@kilo/core';
import {
  DNS_TYPE,
  KILO_SERVICE,
  decodeDnsMessage,
  encodeDnsMessage,
  type DnsMessage,
} from '@kilo/core';
import { afterEach, describe, expect, it } from 'vitest';
import { discoverKiloServers } from '../app';
import { MemoryServerEventRepository } from '../repository';
import { MdnsAdvertiser, type AdvertiserOptions } from './advertiser';
import { isMdnsEnabled, storeNameReader } from './service';

const query = (id = 0): Buffer =>
  Buffer.from(
    encodeDnsMessage({
      id,
      response: false,
      questions: [{ name: KILO_SERVICE, type: DNS_TYPE.PTR }],
      answers: [],
      additionals: [],
    }),
  );

interface Sent {
  message: DnsMessage;
  port: number;
  address: string;
  via: string;
}

/** A socket that records what it would put on the network. */
class FakeSocket extends EventEmitter {
  sent: Sent[] = [];
  groups: string[] = [];
  closed = false;
  private via = '';
  constructor(private readonly bindError?: Error) {
    super();
  }
  bind(_port: number, done: () => void) {
    queueMicrotask(() => (this.bindError ? this.emit('error', this.bindError) : done()));
  }
  setMulticastTTL() {}
  setMulticastLoopback() {}
  setMulticastInterface(address: string) {
    this.via = address;
  }
  addMembership(_group: string, address: string) {
    this.groups.push(address);
  }
  send(data: Uint8Array, port: number, address: string, done: (err: Error | null) => void) {
    this.sent.push({ message: decodeDnsMessage(data), port, address, via: this.via });
    done(null);
  }
  close(done?: () => void) {
    this.closed = true;
    done?.();
  }
}

const interfaces = () => [
  { address: '192.168.1.20', netmask: '255.255.255.0' },
  { address: '10.0.0.5', netmask: '255.0.0.0' },
];
const base: AdvertiserOptions = {
  port: 3000,
  version: '1.2.3',
  hostId: 'abcd1234',
  storeName: async () => 'Vrac & Co',
  interfaces,
};
const flush = () => new Promise((r) => setImmediate(r));

const started: MdnsAdvertiser[] = [];
afterEach(async () => {
  await Promise.all(started.splice(0).map((a) => a.stop()));
});

async function fake(extra: Partial<AdvertiserOptions> = {}) {
  const socket = new FakeSocket();
  let clock = 10_000;
  const advertiser = new MdnsAdvertiser({
    ...base,
    socket: socket as unknown as Socket,
    now: () => clock,
    ...extra,
  });
  started.push(advertiser);
  expect(await advertiser.start()).toBe(true);
  const receive = async (data: Buffer, address: string, port: number) => {
    socket.emit('message', data, { address, port });
    await flush();
  };
  return { socket, advertiser, receive, advance: (ms: number) => (clock += ms) };
}

const addresses = (m: DnsMessage) =>
  [...m.answers, ...m.additionals].flatMap((r) => (r.type === 'A' ? [r.address] : []));

describe('mDNS advertiser', () => {
  it('joins and announces on each interface with its own address, then says goodbye', async () => {
    const { socket, advertiser } = await fake();
    expect(socket.groups).toEqual(['192.168.1.20', '10.0.0.5']);
    expect(socket.sent.map((s) => [s.address, s.port, s.via, addresses(s.message)])).toEqual([
      ['224.0.0.251', 5353, '192.168.1.20', ['192.168.1.20']],
      ['224.0.0.251', 5353, '10.0.0.5', ['10.0.0.5']],
    ]);
    socket.sent = [];
    await advertiser.stop();
    await advertiser.stop();
    expect(socket.sent).toHaveLength(2);
    expect(socket.sent[0]!.message.answers.every((r) => r.ttl === 0)).toBe(true);
    expect(socket.closed).toBe(true);
  });

  it('answers a multicast query by multicast, at most once a second', async () => {
    const { socket, receive, advance } = await fake();
    socket.sent = [];
    await receive(query(), '192.168.1.30', 5353);
    expect(socket.sent).toHaveLength(0); // just announced
    advance(1_000);
    await receive(query(), '192.168.1.30', 5353);
    await receive(query(), '192.168.1.30', 5353);
    expect(socket.sent).toHaveLength(2);
    expect(socket.sent[0]!.message.answers.map((r) => r.type)).toEqual(['PTR']);
  });

  it('answers a one-shot query by unicast, with the address on the same subnet', async () => {
    const { socket, receive } = await fake();
    socket.sent = [];
    await receive(query(77), '192.168.1.30', 50_000);
    expect(socket.sent).toHaveLength(1);
    const [reply] = socket.sent;
    expect([reply!.address, reply!.port, reply!.message.id]).toEqual(['192.168.1.30', 50_000, 77]);
    expect(reply!.message.questions).toHaveLength(1);
    expect(addresses(reply!.message)).toEqual(['192.168.1.20']);
    expect(reply!.message.answers[0]).toMatchObject({ ttl: 10 });
  });

  it('stays silent for public peers, responses, other services and garbage', async () => {
    const { socket, receive, advance } = await fake();
    socket.sent = [];
    advance(5_000);
    await receive(query(), '8.8.8.8', 50_000);
    await receive(Buffer.from([1, 2, 3]), '192.168.1.30', 5353);
    await receive(
      Buffer.from(
        encodeDnsMessage({
          id: 0,
          response: false,
          questions: [{ name: ['_ipp', '_tcp', 'local'], type: DNS_TYPE.PTR }],
          answers: [],
          additionals: [],
        }),
      ),
      '192.168.1.30',
      5353,
    );
    expect(socket.sent).toHaveLength(0);
  });

  it('re-announces periodically with the current store name', async () => {
    let name = 'Avant';
    const { socket } = await fake({ storeName: async () => name, announceIntervalMs: 20 });
    name = 'Après';
    await new Promise((r) => setTimeout(r, 80));
    expect(JSON.stringify(socket.sent.at(-1)!.message)).toContain('name=Après');
  });

  it('only warns when the port cannot be bound', async () => {
    const warnings: string[] = [];
    const advertiser = new MdnsAdvertiser({
      ...base,
      socket: new FakeSocket(new Error('bind EADDRINUSE')) as unknown as Socket,
      warn: (m) => warnings.push(m),
    });
    await expect(advertiser.start()).resolves.toBe(false);
    expect(warnings[0]).toContain('EADDRINUSE');
    await advertiser.stop();
  });

  it('is found by discoverKiloServers over a real UDP socket', async () => {
    const socket = createSocket('udp4');
    // Loopback stands for the store network here.
    const advertiser = new MdnsAdvertiser({
      ...base,
      socket,
      mdnsPort: 0,
      interfaces: () => [{ address: '127.0.0.1', netmask: '255.0.0.0' }],
      warn: () => undefined,
    });
    // Port 0 cannot be a multicast destination: announcements fail quietly.
    started.push(advertiser);
    expect(await advertiser.start()).toBe(true);
    const found = await discoverKiloServers(300, {
      target: { address: '127.0.0.1', port: socket.address().port },
    });
    expect(found).toEqual([
      {
        instance: 'Vrac & Co (abcd)',
        storeName: 'Vrac & Co',
        version: '1.2.3',
        port: 3000,
        addresses: ['127.0.0.1'],
      },
    ]);
  });
});

describe('LAN announce settings', () => {
  it('is on by default in embedded mode only, KILO_MDNS overrides', () => {
    expect(isMdnsEnabled({}, true)).toBe(true);
    expect(isMdnsEnabled({}, false)).toBe(false);
    expect(isMdnsEnabled({ KILO_MDNS: '1' }, false)).toBe(true);
    expect(isMdnsEnabled({ KILO_MDNS: '0' }, true)).toBe(false);
  });

  it('reads the latest store name, following new events', async () => {
    const repo = new MemoryServerEventRepository();
    let seq = 0;
    const set = async (value: string, at: string) => {
      const unhashed = {
        id: `e${++seq}`,
        storeId: 'store-1',
        deviceId: 'till',
        seq,
        at,
        actor: 'u1',
        type: 'settings.changed',
        payload: { key: 'store.name', value },
      } as UnhashedEvent;
      const hash = await hashEvent(GENESIS_HASH, unhashed);
      await repo.addAll('store-1', [{ ...unhashed, prevHash: GENESIS_HASH, hash } as KiloEvent]);
    };
    const read = storeNameReader(repo);
    expect(await read()).toBe('');
    await set('Ancien', '2026-01-02T00:00:00.000Z');
    expect(await read()).toBe('Ancien');
    await set('Nouveau', '2026-01-03T00:00:00.000Z');
    await set('En retard', '2026-01-01T00:00:00.000Z');
    expect(await read()).toBe('Nouveau');
  });
});
