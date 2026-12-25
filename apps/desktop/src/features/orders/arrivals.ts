import { createContext, useCallback, useContext, useState } from 'react';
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
  const placed = useKiloQuery(async (k) =>
    (await k.queries.orders({ status: 'placed' })).map((o) => ({ id: o.id, number: o.number })),
  );
  const [known, setKnown] = useState<ReadonlySet<string> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [latest, setLatest] = useState<string | null>(null);
  if (placed) {
    const added = known ? placed.filter((o) => !known.has(o.id)) : [];
    if (!known || added.length > 0) {
      setKnown(new Set([...(known ?? []), ...placed.map((o) => o.id)]));
      if (added.length > 0) {
        setFresh(new Set([...fresh, ...added.map((o) => o.id)]));
        setLatest(added[added.length - 1]!.number);
      }
    }
  }
  const markSeen = useCallback((id: string) => {
    setFresh((f) => (f.has(id) ? new Set([...f].filter((x) => x !== id)) : f));
  }, []);
  const dismiss = useCallback(() => setLatest(null), []);
  return { toAccept: placed?.length ?? 0, fresh, latest, markSeen, dismiss };
}
