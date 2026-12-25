import {
  GENESIS_HASH,
  hashEvent,
  type KiloEvent,
  type OrderLine,
  type UnhashedEvent,
} from '@kilo/core';
import type { Rig } from './pos';

/** A frozen web price line; the snapshot id is the till one of the product when known. */
export const orderLine = (
  productId: string,
  kind: 'unit' | 'weight',
  quantity: number,
  priceMicros: number,
  label: string,
): OrderLine => ({
  productId,
  kind,
  quantity,
  priceSnapshot: {
    id: `web-${productId}`,
    unitPriceTtcMicros: priceMicros,
    listPriceTtcMicros: priceMicros,
    vatBps: 550,
    label,
  },
});

/** The server's own chain of each store (`kilo-server` stream). */
const chains = new WeakMap<object, { seq: number; hash: string }>();

/** Delivers a server-written `order.placed` as sync would. */
export async function placeOrder(
  rig: Rig,
  o: {
    id: string;
    number: string;
    start: string;
    lines: OrderLine[];
  },
): Promise<void> {
  const head = chains.get(rig.store) ?? { seq: 0, hash: GENESIS_HASH };
  const event = {
    id: `srv-${o.id}`,
    storeId: 's',
    deviceId: 'kilo-server',
    seq: head.seq + 1,
    at: '2026-01-05T08:00:00.000Z',
    actor: 'system',
    type: 'order.placed',
    payload: {
      orderId: o.id,
      number: o.number,
      customerId: `c-${o.id}`,
      slot: {
        start: o.start,
        end: new Date(Date.parse(o.start) + 30 * 60_000).toISOString(),
      },
      lines: o.lines,
      estimatedTotalMicros: 1_000_000,
    },
  } as UnhashedEvent;
  const hash = await hashEvent(head.hash, event);
  chains.set(rig.store, { seq: head.seq + 1, hash });
  await rig.store.importRemote([{ ...event, prevHash: head.hash, hash } as KiloEvent]);
}
