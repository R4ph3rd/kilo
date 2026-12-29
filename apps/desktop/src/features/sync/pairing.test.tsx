import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  createKilo,
  InProcessTransport,
  MemoryEventStore,
  pairDevice,
  SyncEngine,
  type SyncFetch,
} from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '@kilo/server';
import { App } from '../../App';
import type { IdentityStore } from '../../app/identity';
import { t } from '../../i18n';
import { CLOCK, makeStore, MANAGER, seedKilo } from '../../test/helpers';

const waitUi = { timeout: 5000 };
const URL_OK = 'https://sync.example.test';

/** A fetch that answers pairing with a fixed status or identity. */
function fakeFetch(
  respond: () => { status: number; json?: unknown } | Error,
): SyncFetch & { calls: string[] } {
  const calls: string[] = [];
  const fn = (async (url: string) => {
    calls.push(url);
    const r = respond();
    if (r instanceof Error) throw r;
    return { status: r.status, json: async () => r.json ?? {} };
  }) as unknown as SyncFetch & { calls: string[] };
  fn.calls = calls;
  return fn;
}

const GRANT = { storeId: 'store-1', deviceId: 'register-1', token: 'secret-token' };

function fill(url: string, code: string) {
  fireEvent.change(screen.getByLabelText(t('settings.sync.url')), { target: { value: url } });
  fireEvent.change(screen.getByLabelText(t('settings.sync.pair.code')), {
    target: { value: code },
  });
  fireEvent.click(screen.getByRole('button', { name: t('settings.sync.pair.submit') }));
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '#/settings';
});
afterEach(() => localStorage.clear());

describe('pairing in Réglages', () => {
  it('pairs a fresh device, stores the credentials and shows the identity read-only', async () => {
    const store = new MemoryEventStore({ storeId: 'x', deviceId: 'y' });
    const fetch = fakeFetch(() => ({ status: 200, json: GRANT }));
    render(<App store={store} initialUser={MANAGER} fetch={fetch} />);
    fill(URL_OK, 'abcd-efgh');
    expect(
      await screen.findByText(t('settings.sync.pair.done'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('kilo.sync')!)).toEqual({ url: URL_OK, ...GRANT });
    expect(screen.getByLabelText(t('settings.sync.storeIdShown'))).toHaveValue('store-1');
    expect(screen.getByLabelText(t('settings.sync.deviceIdShown'))).toHaveValue('register-1');
    expect(screen.getByLabelText(t('settings.sync.deviceIdShown'))).toHaveAttribute('readonly');
    expect(fetch.calls[0]).toBe(`${URL_OK}/pair`);
  });

  it('unpairs without deleting events', async () => {
    const store = new MemoryEventStore({ storeId: 'store-1', deviceId: 'register-1' });
    await seedKilo(store).createSupplier({ name: 'Terres du Sud' });
    // The JET records the software version at start: only business events are compared.
    const business = async () => (await store.all()).filter((e) => e.type !== 'tech.event');
    const before = (await business()).length;
    localStorage.setItem('kilo.sync', JSON.stringify({ url: URL_OK, ...GRANT }));
    render(<App store={store} initialUser={MANAGER} fetch={fakeFetch(() => new Error('down'))} />);
    fireEvent.click(await screen.findByRole('button', { name: t('settings.sync.unpair') }));
    expect(await screen.findByText(t('settings.sync.unpaired'))).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
    expect(JSON.parse(localStorage.getItem('kilo.identity')!)).toEqual({
      storeId: 'store-1',
      deviceId: 'register-1',
    });
    expect((await business()).length).toBe(before);
  });

  it.each([
    ['an invalid code (400)', () => ({ status: 400 }), 'settings.sync.pair.error.invalid'],
    ['an unreachable server', () => new Error('offline'), 'settings.sync.pair.error.unreachable'],
  ] as const)('reports %s', async (_n, respond, key) => {
    render(<App store={makeStore()} initialUser={MANAGER} fetch={fakeFetch(respond)} />);
    fill(URL_OK, 'ABCDEFGH');
    expect(await screen.findByText(t(key), undefined, waitUi)).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
  });

  it.each([
    ['Retry-After', '120', 2],
    ['15 minutes without it', null, 15],
  ])('states the wait of %s after too many attempts', async (_n, retryAfter, minutes) => {
    const fetch = (async () => ({
      status: 429,
      headers: { get: () => retryAfter },
      json: async () => ({}),
    })) as unknown as SyncFetch;
    render(<App store={makeStore()} initialUser={MANAGER} fetch={fetch} />);
    fill(URL_OK, 'ABCDEFGH');
    expect(
      await screen.findByText(t('settings.sync.pair.error.locked', { minutes }), undefined, waitUi),
    ).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
  });

  it('refuses an insecure URL without contacting the server', async () => {
    const fetch = fakeFetch(() => ({ status: 200, json: GRANT }));
    render(<App store={makeStore()} initialUser={MANAGER} fetch={fetch} />);
    fill('http://sync.example.test', 'ABCDEFGH');
    expect(
      await screen.findByText(t('settings.sync.pair.error.insecure'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(fetch.calls).toHaveLength(0);
    expect(localStorage.getItem('kilo.sync')).toBeNull();
  });

  it('shows the LAN http notice only for plain http on the store LAN', async () => {
    render(
      <App store={makeStore()} initialUser={MANAGER} fetch={fakeFetch(() => ({ status: 200 }))} />,
    );
    fill('http://10.154.229.27:3000', 'ABCDEFGH');
    expect(await screen.findByText(t('lanHttp.title'), undefined, waitUi)).toBeInTheDocument();
    fill(URL_OK, 'ABCDEFGH');
    await waitFor(() => expect(screen.queryByText(t('lanHttp.title'))).not.toBeInTheDocument());
    fill('http://localhost:3000', 'ABCDEFGH');
    expect(screen.queryByText(t('lanHttp.title'))).not.toBeInTheDocument();
  });

  it('does not crash on a saved insecure URL', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify({ url: 'http://evil.test', ...GRANT }));
    render(<App store={makeStore()} initialUser={MANAGER} />);
    expect(
      await screen.findByText(t('settings.sync.title'), undefined, waitUi),
    ).toBeInTheDocument();
  });

  it('refuses to pair a device that holds events of another store, and deletes nothing', async () => {
    const store = makeStore(); // events carry store "s" and device "d"
    await seedKilo(store).createSupplier({ name: 'Terres du Sud' });
    const before = await store.all();
    render(
      <App
        store={store}
        initialUser={MANAGER}
        device="d"
        fetch={fakeFetch(() => ({ status: 200, json: GRANT }))}
      />,
    );
    fill(URL_OK, 'ABCDEFGH');
    expect(
      await screen.findByText(t('settings.sync.pair.error.foreign'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
    expect(await store.all()).toEqual(before);
  });

  it('pairs a device that holds events when the code was issued for its own identity', async () => {
    const store = makeStore();
    await seedKilo(store).createSupplier({ name: 'Terres du Sud' });
    render(
      <App
        store={store}
        initialUser={MANAGER}
        device="d"
        fetch={fakeFetch(() => ({
          status: 200,
          json: { storeId: 's', deviceId: 'd', token: 'tk' },
        }))}
      />,
    );
    fill(URL_OK, 'ABCDEFGH');
    expect(
      await screen.findByText(t('settings.sync.pair.done'), undefined, waitUi),
    ).toBeInTheDocument();
  });
});

describe('first run', () => {
  it('asks to pair first: no offline-only choice, no identity created', async () => {
    render(<App store={makeStore()} requireIdentityChoice />);
    expect(
      await screen.findByLabelText(t('settings.sync.pair.code'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.queryByText(/hors ligne seulement/i)).toBeNull();
    expect(screen.queryByLabelText(t('auth.bootstrap.name'))).toBeNull();
    expect(localStorage.getItem('kilo.identity')).toBeNull();
  });

  it('pairs before the manager bootstrap', async () => {
    render(
      <App
        store={makeStore()}
        requireIdentityChoice
        fetch={fakeFetch(() => ({ status: 200, json: GRANT }))}
      />,
    );
    await screen.findByLabelText(t('settings.sync.url'), undefined, waitUi);
    fill(URL_OK, 'ABCDEFGH');
    expect(
      await screen.findByLabelText(t('auth.bootstrap.name'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('kilo.identity')!)).toEqual({
      storeId: 'store-1',
      deviceId: 'register-1',
    });
  });
});

function memoryIdentityStore(initial: { storeId: string; deviceId: string } | null) {
  const box = { value: initial };
  const store: IdentityStore & { box: typeof box } = {
    box,
    load: async () => box.value,
    save: async (i) => {
      box.value = i;
    },
  };
  return store;
}

describe('identity kept next to the events', () => {
  it('restores the identity from the database when localStorage was lost', async () => {
    const store = new MemoryEventStore({ storeId: 'store-1', deviceId: 'register-1' });
    await seedKilo(store).createSupplier({ name: 'Terres du Sud' });
    const idStore = memoryIdentityStore({ storeId: 'store-1', deviceId: 'register-1' });
    render(<App store={store} requireIdentityChoice identityStore={idStore} />);
    expect(
      await screen.findByLabelText(t('auth.bootstrap.name'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('kilo.identity')!)).toEqual({
      storeId: 'store-1',
      deviceId: 'register-1',
    });
    expect(localStorage.getItem('kilo.sync')).toBeNull();
  });

  it('never adopts the identity of a stored event: it asks to pair again, relabels nothing', async () => {
    // The first event belongs to another register of the store (pulled from the server).
    const store = new MemoryEventStore({ storeId: 'store-1', deviceId: 'register-2' });
    await seedKilo(store).createSupplier({ name: 'Terres du Sud' });
    const before = await store.all();
    const idStore = memoryIdentityStore(null);
    render(<App store={store} requireIdentityChoice identityStore={idStore} />);
    expect(
      await screen.findByLabelText(t('settings.sync.pair.code'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(localStorage.getItem('kilo.identity')).toBeNull();
    expect(idStore.box.value).toBeNull();
    expect(await store.all()).toEqual(before);
  });

  it('writes the paired identity into the database when pairing', async () => {
    const idStore = memoryIdentityStore(null);
    render(
      <App
        store={makeStore()}
        requireIdentityChoice
        identityStore={idStore}
        fetch={fakeFetch(() => ({ status: 200, json: GRANT }))}
      />,
    );
    await screen.findByLabelText(t('settings.sync.url'), undefined, waitUi);
    fill(URL_OK, 'ABCDEFGH');
    await screen.findByLabelText(t('auth.bootstrap.name'), undefined, waitUi);
    expect(idStore.box.value).toEqual({ storeId: 'store-1', deviceId: 'register-1' });
  });

  it('copies an identity held only by localStorage into the database', async () => {
    localStorage.setItem(
      'kilo.identity',
      JSON.stringify({ storeId: 'local-abcd1234', deviceId: 'dev-old' }),
    );
    const idStore = memoryIdentityStore(null);
    render(
      <App
        store={new MemoryEventStore({ storeId: 'local-abcd1234', deviceId: 'dev-old' })}
        requireIdentityChoice
        identityStore={idStore}
      />,
    );
    await screen.findByLabelText(t('auth.bootstrap.name'), undefined, waitUi);
    await waitFor(() =>
      expect(idStore.box.value).toEqual({ storeId: 'local-abcd1234', deviceId: 'dev-old' }),
    );
  });
});

/** In-process fetch: routes the HTTP calls of the desktop to `buildApp`. */
function appFetch(app: ReturnType<typeof buildApp>): SyncFetch {
  return async (url, init) => {
    const u = new URL(url);
    const res = await app.inject({
      method: init.method as 'GET' | 'POST',
      url: u.pathname + u.search,
      headers: init.headers,
      ...(init.body === undefined ? {} : { payload: init.body }),
    });
    return { status: res.statusCode, json: async () => res.json() as unknown };
  };
}

describe('desktop engine against the real server', () => {
  const ADMIN = 'admin-test-token';
  let previous: string | undefined;
  beforeEach(() => {
    previous = process.env.KILO_ADMIN_TOKEN;
    process.env.KILO_ADMIN_TOKEN = ADMIN;
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.KILO_ADMIN_TOKEN;
    else process.env.KILO_ADMIN_TOKEN = previous;
  });

  async function issue(app: ReturnType<typeof buildApp>, body: object): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: { authorization: `Bearer ${ADMIN}` },
      payload: body,
    });
    expect(res.statusCode).toBe(200);
    return (res.json() as { code: string }).code;
  }

  it('pairs, pushes its events and pulls the ones of another register', async () => {
    const app = buildApp();
    const fetch = appFetch(app);
    const code = await issue(app, { storeId: 'store-1', deviceId: 'register-1' });
    // The real app opens its store under the paired identity; mirror that here.
    const store = new MemoryEventStore({ storeId: 'store-1', deviceId: 'register-1' });
    render(<App store={store} initialUser={MANAGER} fetch={fetch} />);
    fill('https://sync.example.test', `${code.slice(0, 4)}-${code.slice(4)}`);
    expect(
      await screen.findByText(t('settings.sync.pair.done'), undefined, waitUi),
    ).toBeInTheDocument();
    const creds = JSON.parse(localStorage.getItem('kilo.sync')!) as { token: string };

    // Another register of the same store, paired the same way, receives a delivery.
    const otherCode = await issue(app, { storeId: 'store-1', deviceId: 'register-2' });
    const other = await pairDevice('https://sync.example.test', otherCode, fetch);
    const otherStore = new MemoryEventStore({ storeId: other.storeId, deviceId: other.deviceId });
    await createKilo({ store: otherStore, clock: CLOCK, actor: 'b' }).createSupplier({
      name: 'Bio Plaine',
    });
    await new SyncEngine({
      store: otherStore,
      transport: new InProcessTransport(app, other.token),
      storeId: other.storeId,
      deviceId: other.deviceId,
      intervalMs: 60_000,
    }).syncNow();

    // The desktop records a supplier, then syncs.
    await createKilo({ store, clock: CLOCK, actor: 'a' }).createSupplier({ name: 'Terres du Sud' });
    fireEvent.click(screen.getByRole('button', { name: t('settings.sync.now') }));

    await waitFor(async () => {
      const serverEvents = await app.inject({
        method: 'GET',
        url: '/v1/stores/store-1/events?after=0&limit=100',
        headers: { authorization: `Bearer ${creds.token}` },
      });
      const onServer = (serverEvents.json() as { events: { deviceId: string; type: string }[] })
        .events;
      expect(
        onServer.filter((e) => e.deviceId === 'register-1' && e.type !== 'tech.event'),
      ).toHaveLength(1);
      expect((await store.all()).some((e) => e.deviceId === 'register-2')).toBe(true);
    }, waitUi);
    within(screen.getByRole('banner')).getByRole('status');
  });
});
