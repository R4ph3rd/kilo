import type {
  CashDrawer,
  LabelPrinter,
  ScaleReader,
  Signer,
  TicketPrinter,
  User,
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
  assertSecureServerUrl,
  HttpTransport,
  pairDevice,
  TransportError,
  SyncEngine,
  type FetchLike,
  type Kilo,
  type PairedIdentity,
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
  loadMobileDeviceId,
  PAIRING_CODE_LENGTH,
  reconcileIdentity,
  saveIdentity,
  saveMobileDeviceId,
  saveSync,
  type DeviceIdentity,
  type IdentityStore,
  type SyncSettings,
} from './identity';
import {
  createArchiveClient,
  type ArchiveClient,
  type ArchiveFetch,
} from '../features/compliance/archives';
import { createNewSigner, loadOrCreateSigner, type KeyPairStore } from './signer';
import { SOFTWARE_VERSION } from './version';
import { publishTestHook } from './testHook';
import { normalizeServerUrl } from './serverUrl';
import { DEFAULT_LOCKOUT_S, retryAfterSeconds } from '../lib/lockout';

export type { DeviceIdentity, SyncSettings };

/** Why a pairing attempt did not complete. */
export type PairFailure =
  'invalid' | 'locked' | 'unreachable' | 'insecure' | 'badUrl' | 'foreign' | 'storeMismatch';
export type PairOutcome =
  | { ok: true }
  /** `waitSeconds`: with `locked`, how long the server asks to wait. */
  | { ok: false; reason: PairFailure; waitSeconds?: number };

export interface SyncInfo {
  state: 'synced' | 'syncing' | 'offline';
  pending: number;
  /** End of the last successful cycle of the current engine (the restore screen waits for it). */
  lastSyncAt?: string;
  /** Last failure message while offline. */
  error?: string;
  /** Chain conflict: needs a human, not a retry. */
  conflict?: boolean;
  /** Remote events refused on import this session (hash or chain mismatch). */
  rejected?: number;
  /** Remote events imported since the engine started (restore progress). */
  receivedTotal?: number;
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
  pair: (url: string, code: string, expectedStoreId?: string) => Promise<PairOutcome>;
  /**
   * Stores credentials the server granted without a code (local setup and pairing, K-PLT-159),
   * the same way `pair` does. Refuses (`foreign`) a device holding another identity's events.
   */
  adoptPairing: (url: string, granted: PairedIdentity) => Promise<PairOutcome>;
  /** The HTTP fetch of pairing and sync (injected in tests). */
  request: SyncFetch;
  /**
   * A Kilo acting as `user` before any sign-in (the first-run trial load); null while the local
   * database is closed.
   */
  kiloFor: (user: User) => Kilo | null;
  /** Forgets the credentials. The identity and every event stay. */
  unpair: () => void;
  /** True when a valid server URL and a token are set (or a transport is injected). */
  syncConfigured: boolean;
  /** Runs one push and pull cycle now. Never throws. */
  syncNow: () => Promise<void>;
  /** FISCAL: state of the register signing key. `unavailable`: closures stay unsigned. */
  signerState: 'loading' | 'ready' | 'unavailable';
  /**
   * FISCAL: the till is closed (no unsigned sale): the register key cannot be loaded. Never true
   * for a test store that injects no signer at all.
   */
  tillLocked: boolean;
  /**
   * FISCAL: generates and stores a new register key, then reloads the Kilo services with it.
   * Returns false when the key could not be created. Old signatures stay valid for the old key.
   */
  createSigningKey: () => Promise<boolean>;
  /** Server archive client; null while the device is not paired. */
  archives: ArchiveClient | null;
  /** JET: a wrong PIN, recorded before any user is signed in. Never carries the PIN. Never throws. */
  recordFailedPin: (userId: string | null) => Promise<void>;
  /** JET: an application error (kind and short detail). Best effort, never throws. */
  reportError: (kind: string, detail: string) => Promise<void>;
  /**
   * Restore (M5-1, placeholder): journals that this new register replaces the register
   * `replacedDeviceId` of the store. No user is needed (it happens before sign-in). Returns false on failure.
   */
  recordRestoreChoice: (replacedDeviceId: string) => Promise<boolean>;
  /**
   * Trial dataset load (K-PLT-060): makes the store clock return `iso` (the dataset time) until it is
   * called with null, which restores the real clock. Only the pilot loader uses it.
   */
  setClockOverride: (iso: string | null) => void;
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
  adoptPairing: async () => ({ ok: false, reason: 'unreachable' }),
  request: (url, init) => window.fetch(url, init),
  kiloFor: () => null,
  unpair: () => {},
  syncConfigured: false,
  syncNow: async () => {},
  signerState: 'unavailable',
  tillLocked: false,
  createSigningKey: async () => false,
  archives: null,
  recordFailedPin: async () => {},
  reportError: async () => {},
  recordRestoreChoice: async () => false,
  setClockOverride: () => {},
});

/** Mutable holder of the dataset time while a trial dataset loads (null: the real store clock). */
class ClockOverride {
  private iso: string | null = null;
  get(): string | null {
    return this.iso;
  }
  set(iso: string | null): void {
    this.iso = iso;
  }
}

const SYNC_INTERVAL_MS = 15_000;

const windowRequest: SyncFetch = (url, init) => window.fetch(url, init);

/** A server URL the transport will accept (https, or http on localhost). Never throws. */
function usableUrl(url: string): boolean {
  if (normalizeServerUrl(url) === null) return false;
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
  signer: injectedSigner,
  keyStore,
  archiveFetch,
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
  /** Tests: the register signer. Without it (and without `keyStore`) an injected store runs unsigned. */
  signer?: Signer | null;
  /** Tests: runs the production signer path (generate once, keep) over this key store. */
  keyStore?: KeyPairStore;
  /** Fetch used for the archive endpoints (tests); defaults to the window fetch. */
  archiveFetch?: ArchiveFetch;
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
  // FISCAL: the signing key is generated once and kept; commands wait for it so no ticket or Z is
  // ever written unsigned by a race (the wait is local, never the network).
  const productionSigner = injectedSigner === undefined && (!injected || keyStore !== undefined);
  const [loadedSigner, setLoadedSigner] = useState<Signer | null | undefined>(undefined);
  useEffect(() => {
    if (!productionSigner) return;
    let cancelled = false;
    void loadOrCreateSigner(keyStore).then((s) => {
      if (!cancelled) setLoadedSigner(s);
    });
    return () => {
      cancelled = true;
    };
  }, [productionSigner, keyStore]);
  const [createdSigner, setCreatedSigner] = useState<Signer | null>(null);
  const signer: Signer | null =
    createdSigner ?? (productionSigner ? (loadedSigner ?? null) : (injectedSigner ?? null));
  const signerResolved = !productionSigner || loadedSigner !== undefined;
  const signerState: Services['signerState'] = !signerResolved
    ? 'loading'
    : signer
      ? 'ready'
      : 'unavailable';
  const tillLocked = signerState === 'unavailable' && (productionSigner || injectedSigner === null);
  const createSigningKey = useCallback(async () => {
    const created = await createNewSigner(keyStore);
    if (!created) return false;
    setCreatedSigner(created);
    return true;
  }, [keyStore]);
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
  // The store clock: the injected or real one, or the dataset time while a trial dataset loads.
  const [clockBox] = useState(() => new ClockOverride());
  const setClockOverride = useCallback(
    (iso: string | null) => {
      clockBox.set(iso);
    },
    [clockBox],
  );
  const storeClock = useCallback(
    () => clockBox.get() ?? (clock ?? defaultNow)(),
    [clock, clockBox],
  );
  const kilo = useMemo(
    () =>
      current && user && signerResolved
        ? createKilo({
            store: current,
            clock: storeClock,
            actor,
            deviceId,
            role: user.role,
            softwareVersion: SOFTWARE_VERSION,
            ...(signer ? { signer } : {}),
          })
        : null,
    [current, user, actor, deviceId, storeClock, signer, signerResolved],
  );
  useEffect(() => {
    if (current) publishTestHook({ store: current, kilo, scale: devices.scale });
  }, [current, kilo, devices.scale]);
  const kiloFor = useCallback(
    (actorUser: User) =>
      current
        ? createKilo({
            store: current,
            clock: storeClock,
            actor: actorUser.id,
            deviceId,
            role: actorUser.role,
            softwareVersion: SOFTWARE_VERSION,
            ...(signer ? { signer } : {}),
          })
        : null,
    [current, deviceId, storeClock, signer],
  );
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
        ? new HttpTransport(
            normalizeServerUrl(settings.url) ?? settings.url,
            settings.token,
            pairFetch,
          )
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

  const adoptPairing = useCallback(
    async (url: string, granted: PairedIdentity): Promise<PairOutcome> => {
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
      // Only the mobile role is kept locally (it limits the sections); other roles are as before.
      const { role, ...base } = granted;
      const roleField = role === 'mobile' ? { role } : {};
      const next: SyncSettings = { url, ...base, ...roleField };
      const own = { storeId: granted.storeId, deviceId: granted.deviceId, ...roleField };
      if (granted.role === 'mobile') saveMobileDeviceId(granted.deviceId);
      saveSync(next);
      saveIdentity(own);
      await identityStoreRef.current?.save(own).catch(() => undefined);
      setIdentity(own);
      setSettings(next);
      return { ok: true };
    },
    [current, identity],
  );
  const pair = useCallback(
    async (rawUrl: string, rawCode: string, expectedStoreId?: string): Promise<PairOutcome> => {
      const url = normalizeServerUrl(rawUrl);
      if (url === null) return { ok: false, reason: 'badUrl' };
      if (!usableUrl(url)) return { ok: false, reason: 'insecure' };
      const code = normalizePairingCode(rawCode);
      if (code.length !== PAIRING_CODE_LENGTH) return { ok: false, reason: 'invalid' };
      let granted;
      // `pairDevice` keeps the status but not the headers: the wait is read on the way.
      let waitSeconds = DEFAULT_LOCKOUT_S;
      const fetchNotingWait: SyncFetch = async (input, init) => {
        const send: SyncFetch = pairFetch ?? ((u, i) => globalThis.fetch(u, i));
        const res = await send(input, init);
        if (res.status === 429) waitSeconds = retryAfterSeconds(res);
        return res;
      };
      try {
        granted = await pairDevice(url, code, fetchNotingWait, loadMobileDeviceId() ?? undefined);
      } catch (e) {
        const status = e instanceof TransportError ? e.status : 0;
        if (status === 400) return { ok: false, reason: 'invalid' };
        if (status === 429) return { ok: false, reason: 'locked', waitSeconds };
        return { ok: false, reason: 'unreachable' };
      }
      // A setup QR names its store: another store's answer is refused before anything is stored.
      if (expectedStoreId !== undefined && granted.storeId !== expectedStoreId) {
        return { ok: false, reason: 'storeMismatch' };
      }
      return adoptPairing(url, granted);
    },
    [pairFetch, adoptPairing],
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
  // JET: a sign-in is recorded once its Kilo exists (it needs the signed-in actor).
  const pendingSignIn = useRef<string | null>(null);
  useEffect(() => {
    const id = pendingSignIn.current;
    if (!kilo || id === null || id !== user?.id) return;
    pendingSignIn.current = null;
    void kilo.recordSignIn(id).catch(() => undefined);
  }, [kilo, user]);
  // JET: the software version, once per app start (a restart on the same version writes nothing).
  const started = useRef(false);
  useEffect(() => {
    if (!kilo || started.current) return;
    started.current = true;
    void kilo.recordStart().catch(() => undefined);
  }, [kilo]);
  const kiloRef = useRef<Kilo | null>(null);
  useEffect(() => {
    kiloRef.current = kilo;
  }, [kilo]);
  const session = useMemo<Session>(
    () => ({
      user,
      signIn: (next) => {
        pendingSignIn.current = next.id;
        setUser(next);
      },
      signOut: () => {
        if (user) void kiloRef.current?.recordSignOut(user.id).catch(() => undefined);
        setUser(null);
      },
    }),
    [user],
  );
  const recordFailedPin = useCallback(
    async (userId: string | null) => {
      if (!current) return;
      try {
        await createKilo({
          store: current,
          clock: clock ?? (() => new Date().toISOString()),
          actor: userId ?? 'system',
          deviceId,
          softwareVersion: SOFTWARE_VERSION,
        }).recordFailedPin(userId);
      } catch {
        // the journal never blocks a sign-in attempt
      }
    },
    [current, clock, deviceId],
  );
  const reportError = useCallback(async (kind: string, detail: string) => {
    try {
      await kiloRef.current?.reportError(kind, detail);
    } catch {
      // an error report never raises another one
    }
  }, []);
  const recordRestoreChoice = useCallback(
    async (replacedDeviceId: string) => {
      if (!current) return false;
      try {
        await createKilo({
          store: current,
          clock: clock ?? (() => new Date().toISOString()),
          actor: 'system',
          deviceId,
          softwareVersion: SOFTWARE_VERSION,
        }).recordRegisterReplaced(replacedDeviceId);
        // false: already journaled for this register (idempotent), the choice stands
        return true;
      } catch {
        return false;
      }
    },
    [current, clock, deviceId],
  );
  const archives = useMemo<ArchiveClient | null>(
    () =>
      paired && usableUrl(settings.url)
        ? createArchiveClient({
            url: normalizeServerUrl(settings.url) ?? settings.url,
            token: settings.token,
            storeId: settings.storeId,
            ...(archiveFetch ? { fetch: archiveFetch } : {}),
          })
        : null,
    [paired, settings, archiveFetch],
  );
  const sync = useMemo<SyncInfo>(
    () => ({
      state: configured ? status.state : 'offline',
      pending: status.pending,
      ...(status.lastSyncAt ? { lastSyncAt: status.lastSyncAt } : {}),
      ...(status.error ? { error: status.error } : {}),
      ...(status.conflict ? { conflict: true } : {}),
      ...(status.rejected ? { rejected: status.rejected } : {}),
      ...(status.receivedTotal !== undefined ? { receivedTotal: status.receivedTotal } : {}),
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
        adoptPairing,
        request: pairFetch ?? windowRequest,
        kiloFor,
        unpair,
        syncConfigured: configured,
        syncNow,
        signerState,
        tillLocked,
        createSigningKey,
        archives,
        recordFailedPin,
        reportError,
        recordRestoreChoice,
        setClockOverride,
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
