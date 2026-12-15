import { newId } from '@kilo/core';
import { IndexedDbEventStore, openKiloDb, type EventStore } from '@kilo/db';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export interface Services {
  /** Null while the local database opens. Never depends on the network. */
  store: EventStore | null;
  /** Reason the local database could not open, or null. */
  error: string | null;
  /** Tries to open the local database again. */
  retry: () => void;
}

const ServicesContext = createContext<Services>({ store: null, error: null, retry: () => {} });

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
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);
  useEffect(() => {
    if (injected) return;
    let cancelled = false;
    openKiloDb()
      .then((db) => {
        if (!cancelled) {
          setStore(new IndexedDbEventStore(db, { storeId: STORE_ID, deviceId: deviceId() }));
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error && e.message ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [injected, attempt]);
  return (
    <ServicesContext.Provider value={{ store: injected ?? store, error, retry }}>
      {children}
    </ServicesContext.Provider>
  );
}

export function useServices(): Services {
  return useContext(ServicesContext);
}
