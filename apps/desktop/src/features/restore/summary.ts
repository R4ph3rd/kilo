import type { KiloEvent } from '@kilo/core';

export interface RegisterSeen {
  deviceId: string;
  events: number;
  lastAt: string;
}

export interface RestoreSummary {
  products: number;
  lots: number;
  stockLines: number;
  tickets: number;
  users: number;
  /** Last closed business day (`day.closed`), or null. */
  lastClosure: string | null;
  /** Registers of the store other than this one, seen in the pulled events. */
  others: RegisterSeen[];
}

/** What the pulled log holds. Pure: counts events, reads nothing else. */
export function summarize(events: readonly KiloEvent[], ownDeviceId: string): RestoreSummary {
  const out: RestoreSummary = {
    products: 0,
    lots: 0,
    stockLines: 0,
    tickets: 0,
    users: 0,
    lastClosure: null,
    others: [],
  };
  const seen = new Map<string, RegisterSeen>();
  for (const e of events) {
    switch (e.type) {
      case 'product.created':
        out.products++;
        break;
      case 'lot.created':
        out.lots++;
        break;
      case 'stock.moved':
        out.stockLines++;
        break;
      case 'sale.completed':
        out.tickets++;
        break;
      case 'user.created':
        out.users++;
        break;
      case 'day.closed':
        if (out.lastClosure === null || e.payload.day > out.lastClosure)
          out.lastClosure = e.payload.day;
        break;
      default:
    }
    if (e.deviceId === ownDeviceId) continue;
    const r = seen.get(e.deviceId) ?? { deviceId: e.deviceId, events: 0, lastAt: e.at };
    r.events++;
    if (e.at > r.lastAt) r.lastAt = e.at;
    seen.set(e.deviceId, r);
  }
  out.others = [...seen.values()].sort((a, b) => a.deviceId.localeCompare(b.deviceId));
  return out;
}
