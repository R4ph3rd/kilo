// Order read model of the till (M9). Pure over the projection.
import {
  decodeOrderSettings,
  ORDER_SETTINGS_KEY,
  orderToTillDraft,
  projectOrders,
  type CurrentPrice,
  type Id,
  type Order,
  type OrderSettings,
  type OrderStatus,
  type TillDraft,
} from '@kilo/core';
import type { KiloState } from './state.js';

export function createOrderQueries(state: KiloState, ctx: { now: () => string }) {
  const order = (id: Id): Order | null =>
    projectOrders(state.orders).find((o) => o.id === id) ?? null;

  return {
    /** Orders, oldest first; `status` filters (one or several). */
    orders(filter: { status?: OrderStatus | OrderStatus[] } = {}): Order[] {
      const wanted = filter.status === undefined ? null : [filter.status].flat();
      return projectOrders(state.orders).filter((o) => !wanted || wanted.includes(o.status));
    },
    order,
    orderSettings(): OrderSettings {
      return decodeOrderSettings(state.settings.get(ORDER_SETTINGS_KEY));
    },
    /**
     * Till lines of an order at the current prices (D3): weight lines have no weight yet, lines
     * with `orderPrice` must copy it to the draft line. Null for an unknown order.
     */
    orderTillDraft(id: Id, at: string = ctx.now()): TillDraft | null {
      const o = order(id);
      if (!o) return null;
      const current: Record<string, CurrentPrice> = {};
      for (const line of o.lines) {
        const snap = state.currentSnapshot(line.productId, at);
        const product = state.products.get(line.productId);
        if (snap && product)
          current[line.productId] = {
            unitPriceMicros: snap.unitPriceMicros,
            priceSnapshotId: snap.id,
            vatBps: product.vatBps,
          };
      }
      return orderToTillDraft(o, current);
    },
  };
}
