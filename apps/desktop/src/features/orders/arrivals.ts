import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useKiloQuery } from '../../app/services';

export interface OrderArrivals {
  /** Orders to accept (nav badge). */
  toAccept: number;
  /** Orders that arrived since the app started and were not opened or accepted yet. */
  fresh: ReadonlySet<string>;
  /** Number of the latest arrival, until the « Commandes » screen is visited. */
  latest: string | null;
  markSeen: (orderId: string) => void;
  dismiss: () => void;
}

export const ArrivalsContext = createContext<OrderArrivals>({
  toAccept: 0,
  fresh: new Set(),
  latest: null,
  markSeen: () => {},
  dismiss: () => {},
});

export const useArrivals = (): OrderArrivals => useContext(ArrivalsContext);

/** Watches the orders to accept (they arrive by sync) for the badge and the discreet notice. */
export function useOrderArrivals(): OrderArrivals {
  /** Orders already counted; null until the first read, which announces nothing. */
  const known = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [latest, setLatest] = useState<string | null>(null);
  // State changes in the read's own callback, when the orders arrive: never during a render.
  const placed = useKiloQuery(async (k) => {
    const list = await k.queries.orders({ status: 'placed' });
    const seen = known.current;
    known.current = new Set([...(seen ?? []), ...list.map((o) => o.id)]);
    const added = seen ? list.filter((o) => !seen.has(o.id)) : [];
    if (added.length > 0) {
      setFresh((f) => new Set([...f, ...added.map((o) => o.id)]));
      setLatest(added[added.length - 1]!.number);
    }
    return list.length;
  });
  const markSeen = useCallback((id: string) => {
    setFresh((f) => (f.has(id) ? new Set([...f].filter((x) => x !== id)) : f));
  }, []);
  const dismiss = useCallback(() => setLatest(null), []);
  return { toAccept: placed ?? 0, fresh, latest, markSeen, dismiss };
}
