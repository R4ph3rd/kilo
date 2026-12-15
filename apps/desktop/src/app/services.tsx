import type { CashDrawer, LabelPrinter, ScaleReader, TicketPrinter, User } from '@kilo/core';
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
  assertSecureServerUrl,
  HttpTransport,
  pairDevice,
  TransportError,
  SyncEngine,
  type FetchLike,
  type Kilo,
  type ProductLookup,
  type SyncFetch,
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
import {
  clearSync,
  EMPTY_SYNC,
  generateIdentity,
  loadIdentity,
  loadSync,
  normalizePairingCode,
  idbIdentityStore,
  PAIRING_CODE_LENGTH,
  reconcileIdentity,
  saveIdentity,
  saveSync,
  type DeviceIdentity,
  type IdentityStore,
  type SyncSettings,
} from './identity';
import { publishTestHook } from './testHook';

export type { DeviceIdentity, SyncSettings };

/** Why a pairing attempt did not complete. */
export type PairFailure = 'invalid' | 'locked' | 'unreachable' | 'insecure' | 'badUrl' | 'foreign';
export type PairOutcome = { ok: true } | { ok: false; reason: PairFailure };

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
  /** Null: the Étiquettes screen prints through the browser (features/labels/browserPrinter.ts). */
  labelPrinter: LabelPrinter | null;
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
  /** Pairing credentials; empty strings while the device is not paired. */
  syncSettings: SyncSettings;
  /** The identity events are written under; null until the first-run choice is made. */
  identity: DeviceIdentity | null;
  /** True once a pairing code was exchanged for credentials. */
  paired: boolean;
  /**
   * Exchanges a one-time pairing code for the device identity. Refuses (`foreign`) when the device
   * already holds events under another store or device id: nothing is re-labelled or deleted.
   */
  pair: (url: string, code: string) => Promise<PairOutcome>;
  /** Forgets the credentials. The identity and every event stay. */
  unpair: () => void;
  /** True when a valid server URL and a token are set (or a transport is injected). */
  syncConfigured: boolean;
  /** Runs one push and pull cycle now. Never throws. */
  syncNow: () => Promise<void>;
}

const offlineLookup: ProductLookup = {
  lookup: async () => ({ status: 'unavailable', reason: 'offline' }),
};

const defaultNow = () => new Date().toISOString();

const defaultDevices: Devices = {
  scale: new SimulatedScale(),
  drawer: new SimulatedDrawer(),
  printer: null,
  labelPrinter: null,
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
  syncSettings: EMPTY_SYNC,
  identity: null,
  paired: false,
  pair: async () => ({ ok: false, reason: 'unreachable' }),
  unpair: () => {},
  syncConfigured: false,
  syncNow: async () => {},
});

const SYNC_INTERVAL_MS = 15_000;

/** A server URL the transport will accept (https, or http on localhost). Never throws. */
function usableUrl(url: string): boolean {
  try {
    assertSecureServerUrl(url);
    return true;
  } catch {
    return false;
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
  fetch: pairFetch,
  requireIdentityChoice = false,
  identityStore: injectedIdentityStore,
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
  /** Device id used by the sync engine with an injected store (tests). */
  device?: string;
  /** Replaces the HTTP transport (tests). */
  transport?: SyncTransport;
  /** Fetch used for pairing and sync (tests); defaults to the window fetch. */
  fetch?: SyncFetch;
  /** Tests: show the first-run choice even with an injected store. */
  requireIdentityChoice?: boolean;
  /** Replaces the IndexedDB `meta` store that keeps the paired identity (tests). */
  identityStore?: IdentityStore;
  syncIntervalMs?: number;
  clock?: () => string;
  /** Replaces the simulated scale, drawer and printer (tests). */
  devices?: Partial<Devices>;
  /** Replaces the IndexedDB draft store (tests). */
  drafts?: DraftStore;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState<{ store: EventStore; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [version, setVersion] = useState(0);
  const [user, setUser] = useState<User | null>(initialUser);
  // Only opens the store before pairing; never persisted. A new device takes its identity from the server.
  const [provisional] = useState<DeviceIdentity>(generateIdentity);
  const [identity, setIdentity] = useState<DeviceIdentity | null>(() => {
    const stored = loadIdentity();
    if (stored) return device ? { ...stored, deviceId: device } : stored;
    if (injected && !requireIdentityChoice) {
      return {
        storeId: provisional.storeId,
        deviceId: device ?? provisional.deviceId,
      };
    }
    return null;
  });
  const [settings, setSettings] = useState<SyncSettings>(() => loadSync() ?? EMPTY_SYNC);
  const [status, setStatus] = useState<SyncStatus>({ state: 'synced', pending: 0 });
  const engineRef = useRef<SyncEngine | null>(null);
  const identityStoreRef = useRef<IdentityStore | null>(injectedIdentityStore ?? null);
  // Injected store with an injected identity store (tests): same reconciliation as a real open.
  useEffect(() => {
    if (!injected || !injectedIdentityStore) return;
    let cancelled = false;
    void reconcileIdentity(loadIdentity(), injectedIdentityStore).then((restored) => {
      if (!cancelled && restored) setIdentity((now) => now ?? restored);
    });
    return () => {
      cancelled = true;
    };
  }, [injected, injectedIdentityStore]);
  const retry = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);
  const storeId = (identity ?? provisional).storeId;
  const deviceId = (identity ?? provisional).deviceId;
  useEffect(() => {
    if (injected) return;
    let cancelled = false;
    openKiloDb()
      .then(async (db) => {
        const next = new IndexedDbEventStore(db, { storeId, deviceId });
        const idStore = injectedIdentityStore ?? idbIdentityStore(db);
        identityStoreRef.current = idStore;
        // The identity is read from the database itself, never from the first stored event.
        const settled = await reconcileIdentity(loadIdentity(), idStore);
        if (identity === null && settled && !cancelled) {
          setIdentity(device ? { ...settled, deviceId: device } : settled);
          return;
        }
        if (!cancelled) setOpened({ store: next, key: `${storeId}/${deviceId}` });
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error && e.message ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
    // identity is read once per (storeId, deviceId) pair
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injected, attempt, storeId, deviceId, identity === null]);

  // A store opened under another identity is never handed out while the new one opens.
  const current = injected ?? (opened?.key === `${storeId}/${deviceId}` ? opened.store : null);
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
            deviceId,
            role: user.role,
          })
        : null,
    [current, user, actor, deviceId, clock],
  );
  useEffect(() => {
    if (current) publishTestHook({ store: current, kilo, scale: devices.scale });
  }, [current, kilo, devices.scale]);
  const lookupValue = useMemo(() => lookup ?? defaultLookup(), [lookup]);

  const paired = settings.token !== '' && settings.url !== '';
  const configured = injectedTransport !== undefined || (paired && usableUrl(settings.url));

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
    if (!identity) return;
    // HttpTransport throws on a disallowed URL: an unusable saved URL means "not configured".
    const transport =
      injectedTransport ??
      (paired && usableUrl(settings.url)
        ? new HttpTransport(settings.url, settings.token, pairFetch)
        : NO_TRANSPORT);
    const engine = new SyncEngine({
      store: current,
      transport,
      storeId: identity.storeId,
      deviceId: identity.deviceId,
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
  }, [
    current,
    settings,
    paired,
    identity,
    injectedTransport,
    pairFetch,
    configured,
    syncIntervalMs,
  ]);

  const pair = useCallback(
    async (rawUrl: string, rawCode: string): Promise<PairOutcome> => {
      const url = rawUrl.trim();
      try {
        new URL(url);
      } catch {
        return { ok: false, reason: 'badUrl' };
      }
      if (!usableUrl(url)) return { ok: false, reason: 'insecure' };
      const code = normalizePairingCode(rawCode);
      if (code.length !== PAIRING_CODE_LENGTH) return { ok: false, reason: 'invalid' };
      let granted;
      try {
        granted = await pairDevice(url, code, pairFetch);
      } catch (e) {
        const status = e instanceof TransportError ? e.status : 0;
        if (status === 400) return { ok: false, reason: 'invalid' };
        if (status === 429) return { ok: false, reason: 'locked' };
        return { ok: false, reason: 'unreachable' };
      }
      // Never re-label: events written under another store or device id stay as they are.
      const events = current ? await current.all() : [];
      const foreign = events.some(
        (e) =>
          e.storeId !== granted.storeId ||
          (identity !== null &&
            e.deviceId === identity.deviceId &&
            e.deviceId !== granted.deviceId),
      );
      if (foreign) return { ok: false, reason: 'foreign' };
      const next: SyncSettings = { url, ...granted };
      const own = { storeId: granted.storeId, deviceId: granted.deviceId };
      saveSync(next);
      saveIdentity(own);
      await identityStoreRef.current?.save(own).catch(() => undefined);
      setIdentity(own);
      setSettings(next);
      return { ok: true };
    },
    [current, identity, pairFetch],
  );
  const unpair = useCallback(() => {
    // The identity stays: events already written keep their store and device id.
    if (identity) saveIdentity(identity);
    clearSync();
    setSettings(EMPTY_SYNC);
  }, [identity]);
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
        identity,
        paired,
        pair,
        unpair,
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
