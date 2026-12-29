// K-PLT-160: announces the server as `_kilo._tcp.local` (DNS-SD over mDNS) with node `dgram`.
// Best effort: nothing here may stop the server or delay a request.
import { createSocket, type RemoteInfo, type Socket } from 'node:dgram';
import {
  MDNS_ADDRESS,
  MDNS_PORT,
  announcement,
  answersFor,
  decodeDnsMessage,
  encodeDnsMessage,
  isLanHost,
  type DnsMessage,
  type DnsRecord,
  type KiloAdvertisement,
} from '@kilo/core';
import { lanInterfaces, sameSubnet, type LanInterface } from './interfaces.js';

export const ANNOUNCE_INTERVAL_MS = 60_000;
/** RFC 6762 section 6: a record is not multicast again within one second. */
const MULTICAST_MIN_GAP_MS = 1_000;
/** Answers to one-shot ("legacy") queriers use a short life. */
const LEGACY_TTL = 10;

export interface AdvertiserOptions {
  port: number;
  version: string;
  hostId: string;
  /** Current store name (settings). Read at start and before each periodic announce. */
  storeName: () => Promise<string>;
  interfaces?: () => LanInterface[];
  warn?: (message: string) => void;
  now?: () => number;
  /** Tests only. */
  socket?: Socket;
  mdnsPort?: number;
  announceIntervalMs?: number;
}

export class MdnsAdvertiser {
  private socket: Socket | undefined;
  private name = '';
  private timers: NodeJS.Timeout[] = [];
  private readonly joined = new Set<string>();
  private lastMulticast = -Infinity;
  /** Sends are serialised: the outgoing interface is a socket option. */
  private tail: Promise<void> = Promise.resolve();
  private warned = false;
  private stopped = false;

  constructor(private readonly o: AdvertiserOptions) {}

  private get mdnsPort(): number {
    return this.o.mdnsPort ?? MDNS_PORT;
  }

  private warn(message: string): void {
    (this.o.warn ?? ((m: string) => console.warn(m)))(`WARNING: network discovery: ${message}`);
  }

  private interfaces(): LanInterface[] {
    return (this.o.interfaces ?? lanInterfaces)();
  }

  /** False, with a warning, when the port cannot be bound. Never throws. */
  async start(): Promise<boolean> {
    try {
      const socket = this.o.socket ?? createSocket({ type: 'udp4', reuseAddr: true });
      await new Promise<void>((resolve, reject) => {
        socket.once('error', reject);
        socket.bind(this.mdnsPort, () => {
          socket.off('error', reject);
          resolve();
        });
      });
      if (this.stopped) {
        socket.close();
        return false;
      }
      this.socket = socket;
      socket.on('error', (err) => this.warn(err.message));
      socket.on('message', (data, from) => this.receive(data, from));
      try {
        socket.setMulticastTTL(255);
        socket.setMulticastLoopback(true);
      } catch (err) {
        this.warn((err as Error).message);
      }
      this.joinGroups();
      await this.refreshName();
      await this.announce();
      if (this.stopped) return false;
      // Second announcement, in case the first packet was lost.
      this.schedule(setTimeout(() => void this.announce(), 1_000));
      this.schedule(
        setInterval(() => {
          this.joinGroups();
          void this.refreshName().then(() => this.announce());
        }, this.o.announceIntervalMs ?? ANNOUNCE_INTERVAL_MS),
      );
      return true;
    } catch (err) {
      this.warn(`not available (${(err as Error).message}). The server runs without it.`);
      return false;
    }
  }

  /** Goodbye (TTL 0), then closes. Safe to call twice. */
  async stop(): Promise<void> {
    this.stopped = true;
    const socket = this.socket;
    if (!socket) return;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    await this.announce(0);
    this.socket = undefined;
    await new Promise<void>((resolve) => socket.close(() => resolve()));
  }

  private schedule(timer: NodeJS.Timeout): void {
    timer.unref();
    this.timers.push(timer);
  }

  private async refreshName(): Promise<void> {
    try {
      this.name = await this.o.storeName();
    } catch (err) {
      this.warn(`store name not readable (${(err as Error).message})`);
    }
  }

  /** Cable or Wi-Fi may come up after the server: join new interfaces as they appear. */
  private joinGroups(): void {
    const current = new Set(this.interfaces().map((i) => i.address));
    for (const address of this.joined) if (!current.has(address)) this.joined.delete(address);
    for (const address of current) {
      if (this.joined.has(address)) continue;
      try {
        this.socket?.addMembership(MDNS_ADDRESS, address);
        this.joined.add(address);
      } catch (err) {
        // Two addresses on one card share the membership.
        if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') {
          this.warn(`${address}: ${(err as Error).message}`);
        }
      }
    }
  }

  private advertisement(addresses: string[]): KiloAdvertisement {
    const { port, version, hostId } = this.o;
    return { storeName: this.name, version, port, hostId, addresses };
  }

  private send(message: DnsMessage, port: number, address: string, via?: string): Promise<void> {
    const run = this.tail.then(
      () =>
        new Promise<void>((resolve) => {
          const socket = this.socket;
          if (!socket) return resolve();
          try {
            if (via) socket.setMulticastInterface(via);
            socket.send(encodeDnsMessage(message), port, address, (err) => {
              if (err) this.sendFailed(err);
              resolve();
            });
          } catch (err) {
            this.sendFailed(err as Error);
            resolve();
          }
        }),
    );
    this.tail = run;
    return run;
  }

  private sendFailed(err: Error): void {
    if (!this.warned) this.warn(`send failed (${err.message})`);
    this.warned = true;
  }

  /** On each interface, with that interface's own address. */
  private async multicast(
    build: (ad: KiloAdvertisement) => { answers: DnsRecord[]; additionals: DnsRecord[] },
  ): Promise<void> {
    this.lastMulticast = (this.o.now ?? Date.now)();
    await Promise.all(
      this.interfaces().map((i) => {
        const { answers, additionals } = build(this.advertisement([i.address]));
        return this.send(
          { id: 0, response: true, questions: [], answers, additionals },
          this.mdnsPort,
          MDNS_ADDRESS,
          i.address,
        );
      }),
    );
  }

  private announce(ttl?: number): Promise<void> {
    return this.multicast((ad) => ({ answers: announcement(ad, ttl), additionals: [] }));
  }

  private receive(data: Buffer, from: RemoteInfo): void {
    try {
      // Never answer off the store network (no reflection to a forged public address).
      if (!isLanHost(from.address)) return;
      const query = decodeDnsMessage(data);
      if (query.response || query.questions.length === 0) return;
      if (from.port === this.mdnsPort) {
        if ((this.o.now ?? Date.now)() - this.lastMulticast < MULTICAST_MIN_GAP_MS) return;
        const all = this.interfaces().map((i) => i.address);
        if (answersFor(this.advertisement(all), query.questions).answers.length === 0) return;
        void this.multicast((ad) => answersFor(ad, query.questions));
        return;
      }
      // One-shot querier: unicast back, echoing its id and questions.
      const all = this.interfaces();
      const near = all.filter((i) => sameSubnet(i, from.address));
      const addresses = (near.length > 0 ? near : all).map((i) => i.address);
      const found = answersFor(this.advertisement(addresses), query.questions);
      if (found.answers.length === 0) return;
      const short = (r: DnsRecord): DnsRecord => ({ ...r, ttl: LEGACY_TTL, flush: false });
      void this.send(
        {
          id: query.id,
          response: true,
          questions: query.questions.map((q) => ({ ...q, unicast: false })),
          answers: found.answers.map(short),
          additionals: found.additionals.map(short),
        },
        from.port,
        from.address,
      );
    } catch {
      // Malformed packet from the network: ignored.
    }
  }
}
