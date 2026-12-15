import type { KiloEvent } from '@kilo/core';
import type { EventStore } from './event-store.js';

/** State is derived only from events; apply must be pure and return a new state. */
export interface Projection<S> {
  initial: S;
  apply(state: S, event: KiloEvent): S;
}

export async function project<S>(
  store: Pick<EventStore, 'all'>,
  projection: Projection<S>,
): Promise<S> {
  let state = projection.initial;
  for (const event of await store.all()) state = projection.apply(state, event);
  return state;
}

/** Stub: remaining quantity per lot, summed from signed stock.moved events. Real projections come in M1. */
export type StockState = Readonly<Record<string, number>>;

export const StockProjection: Projection<StockState> = {
  initial: {},
  apply(state, event) {
    if (event.type !== 'stock.moved') return state;
    const { lotId, quantity } = event.payload;
    return { ...state, [lotId]: (state[lotId] ?? 0) + quantity };
  },
};
