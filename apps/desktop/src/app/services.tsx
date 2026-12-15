import {
  newId,
  type CashDrawer,
  type ScaleReader,
  type TicketPrinter,
  type User,
} from '@kilo/core';
import {
  CachedLookup,
  createKilo,
  IndexedDbDraftStore,
  IndexedDbEventStore,
  MemoryDraftStore,
  openDraftDb,
  SimulatedDrawer,
  SimulatedScale,
  type DraftStore,
  OpenFoodFactsLookup,
  openKiloDb,
  type EventStore,
  HttpTransport,
  SyncEngine,
  type FetchLike,
  type Kilo,
  type ProductLookup,
  type SyncStatus,
  type SyncTransport,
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

export interface SyncSettings {
  url: string;
  /** Device credential. Kept in localStorage: acceptable for the MVP (device-level secret, not a user PIN). */
  token: string;
  storeId: string;
}

export interface SyncInfo {
  state: 'synced' | 'syncing' | 'offline';
  pending: number;
}

export interface Session {
  user: User | null;
  signIn: (user: User) => void;
  /** Ends the in-memory session. Nothing is persisted. */
  signOut: () => void;
}

/** Device ports of the till. Simulators until a hardware model is chosen. */
export interface Devices {
  scale: ScaleReader;
  drawer: CashDrawer;
  /** Null: the screen prints through the browser (app/print.tsx). */
  printer: TicketPrinter | null;
}

export interface Services {
  /** Null while the local database opens. Never depends on the network. */
  store: EventStore | null;
  /** Reason the local database could not open, or null. */
  error: string | null;
  /** Tries to open the local database again. */
  retry: () => void;
  /** Receiving, stock and register API over the local store; null until a user is signed in. */
  kilo: Kilo | null;
  /** Open Food Facts lookup (cascade step 3). Offline it reports `unavailable`. */
  lookup: ProductLookup;
  /** Signed-in user id, recorded on events. */
  actor: string;
  /** Increments after every command and when the store head moves. */
  version: number;
  /** Scale, drawer and printer ports. */
  devices: Devices;
  /** Current time, UTC ISO 8601 (the injected clock in tests). */
  now: () => string;
  /** Held tickets: drafts outside the event log. */
  drafts: DraftStore;
  session: Session;
  sync: SyncInfo;
  syncSettings: SyncSettings;
  saveSyncSettings: (next: SyncSettings) => void;
  /** True when a server URL and a token are set (or a transport is injected). */
  syncConfigured: boolean;
  /** Runs one push and pull cycle now. Never throws. */
  syncNow: () => Promise<void>;
}

const offlineLookup: ProductLookup = {
  lookup: async () => ({ status: 'unavailable', reason: 'offline' }),
};

const defaultNow = () => new Date().toISOString();
const DEFAULT_SETTINGS: SyncSettings = { url: '', token: '', storeId: 'store-local' };

const defaultDevices: Devices = {
  scale: new SimulatedScale(),
  drawer: new SimulatedDrawer(),
  printer: null,
};

const ServicesContext = createContext<Services>({
  store: null,
  error: null,
  retry: () => {},
  kilo: null,
  lookup: offlineLookup,
  actor: 'system',
  version: 0,
  devices: defaultDevices,
  now: () => new Date().toISOString(),
  drafts: new MemoryDraftStore(),
  session: { user: null, signIn: () => {}, signOut: () => {} },
  sync: { state: 'offline', pending: 0 },
  syncSettings: DEFAULT_SETTINGS,
  saveSyncSettings: () => {},
  syncConfigured: false,
  syncNow: async () => {},
});

const DEVICE_KEY = 'kilo.deviceId';
const SYNC_KEY = 'kilo.sync';
const STORE_ID = 'store-local';
const SYNC_INTERVAL_MS = 15_000;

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

function loadSettings(): SyncSettings {
  try {
    const raw = JSON.parse(
      localStorage.getItem(SYNC_KEY) ?? 'null',
    ) as Partial<SyncSettings> | null;
    return {
      url: typeof raw?.url === 'string' ? raw.url : '',
      token: typeof raw?.token === 'string' ? raw.token : '',
      storeId: typeof raw?.storeId === 'string' && raw.storeId !== '' ? raw.storeId : STORE_ID,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function defaultLookup(): ProductLookup {
  const fetchFn: FetchLike =
    typeof window.fetch === 'function'
      ? (url, init) => window.fetch(url, init)
      : () => Promise.reject(new Error('fetch unavailable'));
  return new CachedLookup(new OpenFoodFactsLookup({ fetch: fetchFn }));
}

/** Transport used while no server is configured: never started, only refreshPending runs. */
const NO_TRANSPORT: SyncTransport = {
  push: () => Promise.reject(new Error('sync not configured')),
  pull: () => Promise.reject(new Error('sync not configured')),
};

/**
 * Creates the IndexedDB event store once, unless a store is injected (tests use MemoryEventStore).
 * Owns the in-memory session, the Kilo API bound to the signed-in user and the sync engine.
 */
export function ServicesProvider({
  store: injected,
  lookup,
  initialUser = null,
  device,
  transport: injectedTransport,
  syncIntervalMs = SYNC_INTERVAL_MS,
  clock,
  devices: injectedDevices,
  drafts: injectedDrafts,
  children,
}: {
  store?: EventStore;
  lookup?: ProductLookup;
  /** Starts with this user signed in (tests); the app itself starts signed out. */
  initialUser?: User | null;
  /** Device id used by the sync engine; defaults to the persisted one. */
  device?: string;
  /** Replaces the HTTP transport (tests). */
  transport?: SyncTransport;
  syncIntervalMs?: number;
  clock?: () => string;
  /** Replaces the simulated scale, drawer and printer (tests). */
  devices?: Partial<Devices>;
  /** Replaces the IndexedDB draft store (tests). */
  drafts?: DraftStore;
  children: ReactNode;
}) {
  const [store, setStore] = useState<EventStore | null>(injected ?? null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [version, setVersion] = useState(0);
  const [user, setUser] = useState<User | null>(initialUser);
  const [settings, setSettings] = useState<SyncSettings>(loadSettings);
  const [status, setStatus] = useState<SyncStatus>({ state: 'synced', pending: 0 });
  const engineRef = useRef<SyncEngine | null>(null);
  const retry = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);
  const deviceRef = useRef(device ?? deviceId());
  useEffect(() => {
    if (injected) return;
    let cancelled = false;
    openKiloDb()
      .then((db) => {
        if (!cancelled) {
          setStore(new IndexedDbEventStore(db, { storeId: STORE_ID, deviceId: deviceRef.current }));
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
  const actor = user?.id ?? 'system';
  const devices = useMemo<Devices>(
    () => ({ ...defaultDevices, ...injectedDevices }),
    [injectedDevices],
  );
  const [openedDrafts, setOpenedDrafts] = useState<DraftStore | null>(null);
  useEffect(() => {
    if (injectedDrafts || typeof indexedDB === 'undefined') return;
    let cancelled = false;
    openDraftDb()
      .then((db) => {
        if (!cancelled) setOpenedDrafts(new IndexedDbDraftStore(db));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [injectedDrafts]);
  const fallbackDrafts = useMemo(() => new MemoryDraftStore(), []);
  const drafts = injectedDrafts ?? openedDrafts ?? fallbackDrafts;
  const kilo = useMemo(
    () =>
      current && user
        ? createKilo({
            store: current,
            clock: clock ?? (() => new Date().toISOString()),
            actor,
            role: user.role,
          })
        : null,
    [current, user, actor, clock],
  );
  const lookupValue = useMemo(() => lookup ?? defaultLookup(), [lookup]);

  const configured =
    injectedTransport !== undefined || (settings.url !== '' && settings.token !== '');

  // Every append or import (this tab or the sync engine) re-renders readers and refreshes the pending count.
  useEffect(() => {
    if (!current) return;
    return current.subscribe(() => {
      setVersion((v) => v + 1);
      void engineRef.current?.refreshPending().catch(() => undefined);
    });
  }, [current]);

  // The sync engine never sits on a command's path (invariant 2): it only reads the store.
  useEffect(() => {
    if (!current) return;
    const transport =
      injectedTransport ??
      (settings.url !== '' && settings.token !== ''
        ? new HttpTransport(settings.url, settings.token)
        : NO_TRANSPORT);
    const engine = new SyncEngine({
      store: current,
      transport,
      storeId: settings.storeId,
      deviceId: device ?? deviceRef.current,
      intervalMs: syncIntervalMs,
    });
    engineRef.current = engine;
    const unsubscribe = engine.status$.subscribe(setStatus);
    void engine.refreshPending().catch(() => undefined);
    if (configured) engine.start();
    const onOnline = () => {
      if (configured) void engine.syncNow();
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      engine.stop();
      unsubscribe();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [current, settings, injectedTransport, configured, device, syncIntervalMs]);

  const saveSyncSettings = useCallback((next: SyncSettings) => {
    try {
      localStorage.setItem(SYNC_KEY, JSON.stringify(next));
    } catch {
      // storage refused: the settings still apply for this session
    }
    setSettings(next);
  }, []);
  const syncNow = useCallback(async () => {
    await engineRef.current?.syncNow();
  }, []);
  const session = useMemo<Session>(
    () => ({ user, signIn: setUser, signOut: () => setUser(null) }),
    [user],
  );
  const sync = useMemo<SyncInfo>(
    () => ({
      state: configured ? status.state : 'offline',
      pending: status.pending,
    }),
    [configured, status],
  );

  return (
    <ServicesContext.Provider
      value={{
        store: current,
        error,
        retry,
        kilo,
        lookup: lookupValue,
        actor,
        version,
        devices,
        now: clock ?? defaultNow,
        drafts,
        session,
        sync,
        syncSettings: settings,
        saveSyncSettings,
        syncConfigured: configured,
        syncNow,
      }}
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
