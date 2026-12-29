// K-PLT-160: finds the Kilo servers of the store network. Used by tests and Node clients; the
// desktop web view cannot open UDP sockets.
import { createSocket, type Socket } from 'node:dgram';
import {
  DNS_TYPE,
  KILO_SERVICE,
  MDNS_ADDRESS,
  MDNS_PORT,
  collectServers,
  decodeDnsMessage,
  encodeDnsMessage,
  type DiscoveredServer,
  type DnsRecord,
} from '@kilo/core';
import { lanInterfaces } from './interfaces.js';

export interface BrowseOptions {
  /** Tests only: query this address and port instead of the multicast group. */
  target?: { address: string; port: number };
}

const MAX_RECORDS = 2_000;

/** One-shot mDNS query; servers answer by unicast. Resolves after `timeoutMs`, never rejects. */
export async function discoverKiloServers(
  timeoutMs: number,
  options: BrowseOptions = {},
): Promise<DiscoveredServer[]> {
  const received: { record: DnsRecord; source: string }[] = [];
  let socket: Socket | undefined;
  let retry: NodeJS.Timeout | undefined;
  try {
    const s = createSocket('udp4');
    socket = s;
    s.on('error', () => undefined);
    s.on('message', (data, from) => {
      try {
        const m = decodeDnsMessage(data);
        if (!m.response) return;
        for (const record of [...m.answers, ...m.additionals]) {
          if (received.length < MAX_RECORDS) received.push({ record, source: from.address });
        }
      } catch {
        // Malformed packet: ignored.
      }
    });
    await new Promise<void>((resolve) => s.bind(0, resolve));
    const query = encodeDnsMessage({
      id: 0,
      response: false,
      questions: [{ name: KILO_SERVICE, type: DNS_TYPE.PTR, unicast: true }],
      answers: [],
      additionals: [],
    });
    const ask = async (): Promise<void> => {
      const send = (port: number, address: string): Promise<void> =>
        new Promise((resolve) => s.send(query, port, address, () => resolve()));
      if (options.target) return send(options.target.port, options.target.address);
      for (const i of lanInterfaces()) {
        try {
          s.setMulticastInterface(i.address);
          await send(MDNS_PORT, MDNS_ADDRESS);
        } catch {
          // This interface cannot multicast: try the others.
        }
      }
    };
    await ask();
    // A lost packet is asked again.
    retry = setTimeout(() => void ask().catch(() => undefined), Math.floor(timeoutMs / 3));
    await new Promise((resolve) => setTimeout(resolve, timeoutMs));
  } catch {
    // No network: an empty list.
  } finally {
    clearTimeout(retry);
    socket?.close();
  }
  return collectServers(received);
}
