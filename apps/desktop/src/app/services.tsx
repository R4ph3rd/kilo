import { newId } from '@kilo/core';
import {
  CachedLookup,
  createKilo,
  IndexedDbEventStore,
  OpenFoodFactsLookup,
  openKiloDb,
  type EventStore,
  type FetchLike,
  type Kilo,
  type ProductLookup,
} from '@kilo/db';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface Services {
  /** Null while the local database opens. Never depends on the network. */
  store: EventStore | null;
  /** Reason the local database could not open, or null. */
  error: string | null;
  /** Tries to open the local database again. */
  retry: () => void;
  /** Receiving, stock and register API over the local store; null until the store is open. */
  kilo: Kilo | null;
  /** Open Food Facts lookup (cascade step 3). Offline it reports `unavailable`. */
  lookup: ProductLookup;
  /** User id recorded on events. */
  actor: string;
  /** Increments after every command and when the store head moves. */
  version: number;
}

const offlineLookup: ProductLookup = {
  lookup: async () => ({ status: 'unavailable', reason: 'offline' }),
};

const ServicesContext = createContext<Services>({
  store: null,
  error: null,
  retry: () => {},
  kilo: null,
  lookup: offlineLookup,
  actor: 'local-manager',
  version: 0,
});

const DEVICE_KEY = 'kilo.deviceId';
const STORE_ID = 'store-local';
/** Placeholder until sign-in lands (K-PLT-006, K-RCV-004). */
export const PLACEHOLDER_ACTOR = 'local-manager';
const HEAD_POLL_MS = 2000;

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

function defaultLookup(): ProductLookup {
  const fetchFn: FetchLike =
    typeof window.fetch === 'function'
      ? (url, init) => window.fetch(url, init)
      : () => Promise.reject(new Error('fetch unavailable'));
  return new CachedLookup(new OpenFoodFactsLookup({ fetch: fetchFn }));
}

/** Wraps every command so subscribers re-render once it settles; queries and state pass through. */
function observed(kilo: Kilo, bump: () => void): Kilo {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(kilo)) {
    if (typeof value === 'function' && key !== 'state') {
      out[key] = async (...args: unknown[]) => {
        try {
          return await (value as (...a: unknown[]) => Promise<unknown>)(...args);
        } finally {
          bump();
        }
      };
    } else out[key] = value;
  }
  return out as unknown as Kilo;
}

/** Creates the IndexedDB event store once, unless a store is injected (tests use MemoryEventStore). */
export function ServicesProvider({
  store: injected,
  lookup,
  actor = PLACEHOLDER_ACTOR,
  clock,
  children,
}: {
  store?: EventStore;
  lookup?: ProductLookup;
  actor?: string;
  clock?: () => string;
  children: ReactNode;
}) {
  const [store, setStore] = useState<EventStore | null>(injected ?? null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [version, setVersion] = useState(0);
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

  const current = injected ?? store;
  const kilo = useMemo(
    () =>
      current
        ? observed(
            createKilo({
              store: current,
              clock: clock ?? (() => new Date().toISOString()),
              actor,
            }),
            () => setVersion((v) => v + 1),
          )
        : null,
    [current, actor, clock],
  );
  const lookupValue = useMemo(() => lookup ?? defaultLookup(), [lookup]);

  // Another tab or the sync module may append events: watch the log head (cheap), at most every 2 s.
  useEffect(() => {
    if (!current) return;
    let last = -1;
    let alive = true;
    const tick = () => {
      current
        .head()
        .then((h) => {
          if (!alive) return;
          if (last !== -1 && h.seq !== last) setVersion((v) => v + 1);
          last = h.seq;
        })
        .catch(() => undefined);
    };
    tick();
    const timer = setInterval(tick, HEAD_POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [current]);

  return (
    <ServicesContext.Provider
      value={{ store: current, error, retry, kilo, lookup: lookupValue, actor, version }}
    >
      {children}
    </ServicesContext.Provider>
  );
}

export function useServices(): Services {
  return useContext(ServicesContext);
}

/** The Kilo API plus a version that changes after each event; re-renders on new events. */
export function useKiloState(): { kilo: Kilo | null; version: number } {
  const { kilo, version } = useServices();
  return { kilo, version };
}

/** Runs an async read against the Kilo API and re-runs it after every event. */
export function useKiloQuery<T>(
  read: (kilo: Kilo) => Promise<T>,
  extra: unknown[] = [],
): T | undefined {
  const { kilo, version } = useKiloState();
  const [value, setValue] = useState<T>();
  const readRef = useRef(read);
  useEffect(() => {
    readRef.current = read;
  });
  const key = JSON.stringify(extra);
  useEffect(() => {
    if (!kilo) return;
    let alive = true;
    readRef
      .current(kilo)
      .then((v) => {
        if (alive) setValue(v);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [kilo, version, key]);
  return value;
}
