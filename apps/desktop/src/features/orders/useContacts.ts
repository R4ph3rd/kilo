import type { OrderContact } from '@kilo/core';
import { useEffect, useRef, useState } from 'react';
import { useServices } from '../../app/services';
import { fetchContacts, type ApiFailure } from './api';

export interface Contacts {
  byOrder: ReadonlyMap<string, OrderContact>;
  /** Why the last fetch failed; null while it works or before the first answer. */
  failure: ApiFailure | null;
}

/**
 * Names and phones of the orders on screen, held in memory only for as long as the screen shows
 * them. Refetched when the list changes or the server comes back.
 */
export function useContacts(orderIds: string[]): Contacts {
  const { syncSettings, sync } = useServices();
  const [byOrder, setByOrder] = useState<ReadonlyMap<string, OrderContact>>(new Map());
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const key = [...orderIds].sort().join(',');
  const online = sync.state !== 'offline';
  const server = useRef(syncSettings);
  useEffect(() => {
    server.current = syncSettings;
  }, [syncSettings]);
  useEffect(() => {
    if (key === '') return;
    let live = true;
    void fetchContacts(server.current, key.split(',')).then((r) => {
      if (!live) return;
      if (r.ok) {
        setByOrder(new Map(r.value.map((c) => [c.orderId, c])));
        setFailure(null);
      } else setFailure(r.reason);
    });
    return () => {
      live = false;
    };
  }, [key, online]);
  return { byOrder, failure };
}
