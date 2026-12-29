import { PUSHED_SEQ_KEY } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';

/** Validated receipts of this device that the server has not received yet. Local read only. */
export function useUnsyncedReceipts(): number {
  const { store, version, sync } = useServices();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!store) return;
    let alive = true;
    const read = async () => {
      const pushed = Number((await store.getMeta(PUSHED_SEQ_KEY)) ?? 0);
      const events = await store.ownAfter(Number.isSafeInteger(pushed) ? pushed : 0);
      const ids = events.flatMap((e) =>
        e.type === 'delivery.validated' ? [e.payload.deliveryId] : [],
      );
      if (alive) setCount(new Set(ids).size);
    };
    read().catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [store, version, sync.pending, sync.lastSyncAt]);
  return count;
}
