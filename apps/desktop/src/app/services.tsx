import { newId } from '@kilo/core';
import { IndexedDbEventStore, openKiloDb, type EventStore } from '@kilo/db';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export interface Services {
  /** Null while the local database opens. Never depends on the network. */
  store: EventStore | null;
}

const ServicesContext = createContext<Services>({ store: null });

const DEVICE_KEY = 'kilo.deviceId';
const STORE_ID = 'store-local';

function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = newId();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return newId();
  }
}

/** Creates the IndexedDB event store once, unless a store is injected (tests use MemoryEventStore). */
export function ServicesProvider({
  store: injected,
  children,
}: {
  store?: EventStore;
  children: ReactNode;
}) {
  const [store, setStore] = useState<EventStore | null>(injected ?? null);
  useEffect(() => {
    if (injected) return;
    let cancelled = false;
    openKiloDb()
      .then((db) => {
        if (!cancelled) {
          setStore(new IndexedDbEventStore(db, { storeId: STORE_ID, deviceId: deviceId() }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [injected]);
  return (
    <ServicesContext.Provider value={{ store: injected ?? store }}>
      {children}
    </ServicesContext.Provider>
  );
}

export function useServices(): Services {
  return useContext(ServicesContext);
}
