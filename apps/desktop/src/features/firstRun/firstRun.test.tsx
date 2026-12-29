import { act, fireEvent, render, screen } from '@testing-library/react';
import type { AutoSetupDataset, KiloEvent } from '@kilo/core';
import * as db from '@kilo/db';
import {
  createKilo,
  MemoryEventStore,
  type EventStore,
  type SyncFetch,
  type SyncTransport,
} from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { CLOCK } from '../../test/helpers';
import type { LocalServerInfo } from './localServer';
import { PENDING_TRIAL_KEY } from './pendingTrial';

vi.mock('@kilo/db', async (original) => ({
  ...(await original<typeof db>()),
  loadPilotDataset: vi.fn(),
}));
vi.mock('../settings/pilotFixtures', () => ({
  TRIAL_KINDS: ['bulk', 'greengrocer'],
  loadTrialFixture: vi.fn(async (kind: string) => ({
    kind,
    users: [
      { ref: 'manager', name: 'Alex Gérant', role: 'manager', pin: '482913' },
      { ref: 'c1', name: 'Sam Caisse', role: 'cashier', pin: '275846' },
    ],
  })),
}));

const URL_LOCAL = 'http://127.0.0.1:4310';
const GRANT = { storeId: 'store-1', deviceId: 'till-1', token: 'device-token', role: 'manager' };
let managerId = '';
const PIN = '246813';

/** What the server holds once set up: the manager account. */
async function serverEvents(): Promise<KiloEvent[]> {
  const server = new MemoryEventStore({ storeId: 'store-1', deviceId: 'kilo-server' });
  const made = await db.createUser(server, {
    name: 'Camille',
    role: 'manager',
    pin: PIN,
    actor: 'system',
  });
  managerId = made.id;
  return server.all();
}

let events: KiloEvent[] = [];

/** Pushes are accepted, pulls answer the server's events once. */
const transport: SyncTransport = {
  push: async (_s, _d, batch) => ({ accepted: batch.map((e) => e.id) }) as never,
  pull: async (_s, after) =>
    ({
      events: after === 0 ? events : [],
      cursor: events.length,
      more: false,
    }) as never,
};

type Reply = { status: number; json?: unknown; retryAfter?: string } | Error;

function fakeFetch(replies: Record<string, Reply[]>) {
  const calls: { path: string; authorization: string; body?: string }[] = [];
  const fn = (async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
    const path = url.replace(URL_LOCAL, '');
    calls.push({ path, authorization: init?.headers?.['authorization'] ?? '', body: init?.body });
    const queue = replies[path] ?? [];
    const reply = queue.length > 1 ? queue.shift()! : queue[0];
    if (!reply) throw new Error(`unexpected ${path}`);
    if (reply instanceof Error) throw reply;
    return {
      status: reply.status,
      headers: { get: (n: string) => (n === 'retry-after' ? (reply.retryAfter ?? null) : null) },
      json: async () => reply.json ?? {},
    };
  }) as unknown as SyncFetch;
  return { fn, calls };
}

const setupOk = (dataset: AutoSetupDataset, trialKind: 'bulk' | 'greengrocer' | null): Reply => ({
  status: 200,
  json: { storeId: 'store-1', managerUserId: managerId, dataset, trialKind, pairing: GRANT },
});

function localServer(info: Partial<LocalServerInfo>) {
  const read = vi.fn(async () => ({
    url: URL_LOCAL,
    setupSecret: null,
    localPairSecret: null,
    ...info,
  }));
  vi.stubGlobal('__kiloLocalServer', read);
  return read;
}

let store: EventStore;
function start(fetch: SyncFetch) {
  return render(<App store={store} requireIdentityChoice fetch={fetch} transport={transport} />);
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const digits = (pin: string) => {
  for (const d of pin) click(d);
};
const heading = (name: string) => screen.findByRole('heading', { name });

async function toDataset(dataset: AutoSetupDataset) {
  await heading(t('firstRun.store.title'));
  type(new RegExp(t('firstRun.store.name')), 'Vrac des Halles');
  type(new RegExp(t('firstRun.store.address')), '2 place des Halles\n44000 Nantes');
  click(t('firstRun.next'));
  type(new RegExp(t('auth.bootstrap.name')), 'Camille');
  click(t('firstRun.next'));
  digits(PIN);
  click(t('firstRun.next'));
  digits(PIN);
  click(t('firstRun.next'));
  fireEvent.click(screen.getByRole('radio', { name: t(`firstRun.data.${dataset}.title`) }));
}

beforeEach(async () => {
  localStorage.clear();
  window.location.hash = '';
  store = new MemoryEventStore({ storeId: 'store-1', deviceId: 'till-1' });
  events = await serverEvents();
  vi.mocked(db.loadPilotDataset).mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe('when the wizard shows', () => {
  it('never shows without a local server (web build)', async () => {
    start(fakeFetch({}).fn);
    expect(await heading(t('auth.firstRun.title'))).toBeInTheDocument();
    expect(screen.queryByText(t('firstRun.store.title'))).not.toBeInTheDocument();
  });

  it('keeps the usual screen when there is no local server address', async () => {
    localServer({ url: null });
    start(fakeFetch({}).fn);
    expect(await heading(t('auth.firstRun.title'))).toBeInTheDocument();
  });

  it('keeps the usual screen when the command fails', async () => {
    vi.stubGlobal('__kiloLocalServer', () => Promise.reject(new Error('no command')));
    start(fakeFetch({}).fn);
    expect(await heading(t('auth.firstRun.title'))).toBeInTheDocument();
  });

  it('leaves a paired till alone', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify({ url: URL_LOCAL, ...GRANT }));
    const read = localServer({ setupSecret: 's' });
    start(fakeFetch({}).fn);
    expect(await heading(t('auth.bootstrap.title'))).toBeInTheDocument();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('setup wizard', () => {
  it('validates each step and shows the contract messages', async () => {
    localServer({ setupSecret: 's' });
    start(fakeFetch({}).fn);
    await heading(t('firstRun.store.title'));
    click(t('firstRun.next'));
    expect(screen.getByText(t('setup.auto.error.storeName'))).toBeInTheDocument();
    expect(screen.getByText(t('setup.auto.error.addressLines'))).toBeInTheDocument();
    type(new RegExp(t('firstRun.store.name')), 'Vrac');
    type(new RegExp(t('firstRun.store.address')), 'a\nb\nc\nd\ne');
    click(t('firstRun.next'));
    expect(screen.getByText(t('setup.auto.error.addressLines'))).toBeInTheDocument();
    type(new RegExp(t('firstRun.store.address')), 'a');
    click(t('firstRun.next'));
    click(t('firstRun.next'));
    expect(screen.getByText(t('setup.auto.error.managerName'))).toBeInTheDocument();
    type(new RegExp(t('auth.bootstrap.name')), 'Camille');
    click(t('firstRun.next'));
    digits('12345');
    click(t('firstRun.next'));
    expect(screen.getByText(t('setup.auto.error.managerPin'))).toBeInTheDocument();
    digits('6');
    click(t('firstRun.next'));
    digits('000000');
    click(t('firstRun.next'));
    expect(screen.getByText(t('auth.bootstrap.mismatch'))).toBeInTheDocument();
    digits('123456');
    click(t('firstRun.next'));
    click(t('firstRun.next'));
    expect(screen.getByText(t('setup.auto.error.dataset'))).toBeInTheDocument();
  });

  it('sets up an empty store, stores the pairing and opens the till', async () => {
    localServer({ setupSecret: 'setup-secret' });
    const fetch = fakeFetch({ '/setup/auto': [setupOk('empty', null)] });
    start(fetch.fn);
    await toDataset('empty');
    click(t('firstRun.next'));
    expect(await heading(t('firstRun.ready.title'))).toBeInTheDocument();
    expect(fetch.calls[0]).toMatchObject({
      path: '/setup/auto',
      authorization: 'Bearer setup-secret',
    });
    expect(JSON.parse(fetch.calls[0]!.body!)).toEqual({
      storeName: 'Vrac des Halles',
      addressLines: ['2 place des Halles', '44000 Nantes'],
      managerName: 'Camille',
      managerPin: PIN,
      dataset: 'empty',
    });
    expect(JSON.parse(localStorage.getItem('kilo.sync')!)).toEqual({
      url: URL_LOCAL,
      storeId: 'store-1',
      deviceId: 'till-1',
      token: 'device-token',
    });
    expect(db.loadPilotDataset).not.toHaveBeenCalled();
    expect(screen.queryByRole('table')).toBeNull();
    // Nothing secret is shown or kept.
    expect(document.body.textContent).not.toMatch(/setup-secret|device-token|127\.0\.0\.1|246813/);
    expect(JSON.stringify(localStorage)).not.toContain('setup-secret');
    click(t('firstRun.ready.open'));
    expect(await screen.findByRole('button', { name: t('auth.logout') })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/sale');
  });

  it('loads the trial dataset, then writes the store name and address again', async () => {
    localServer({ setupSecret: 's' });
    vi.mocked(db.loadPilotDataset).mockImplementation(async (kilo, _d, opts) => {
      opts.onProgress?.({ phase: 'setup', done: 1, total: 2 });
      await kilo.setSetting('store.name', 'Jeu d’essai');
      return {} as never;
    });
    start(fakeFetch({ '/setup/auto': [setupOk('trial-primeur', 'greengrocer')] }).fn);
    await toDataset('trial-primeur');
    click(t('firstRun.next'));
    click(t('trial.confirm.action'));
    expect(await heading(t('firstRun.ready.title'))).toBeInTheDocument();
    expect(screen.getByText(t('firstRun.ready.body'))).toBeInTheDocument();
    expect(vi.mocked(db.loadPilotDataset).mock.calls[0]![1]).toMatchObject({ kind: 'greengrocer' });
    const settings = await createKilo({ store, clock: CLOCK, actor: 'x' }).queries.settings();
    expect(settings['store.name']).toBe('Vrac des Halles');
    expect(settings['store.address']).toBe('2 place des Halles\n44000 Nantes');
  });

  it('says so when the trial dataset did not load, and still writes the store name', async () => {
    localServer({ setupSecret: 's' });
    vi.mocked(db.loadPilotDataset).mockRejectedValue(new Error('boom'));
    start(fakeFetch({ '/setup/auto': [setupOk('trial-vrac', 'bulk')] }).fn);
    await toDataset('trial-vrac');
    click(t('firstRun.next'));
    click(t('trial.confirm.action'));
    expect(await screen.findByText(t('firstRun.ready.trialFailed'))).toBeInTheDocument();
    const settings = await createKilo({ store, clock: CLOCK, actor: 'x' }).queries.settings();
    expect(settings['store.name']).toBe('Vrac des Halles');
  });

  it('retries by itself after 2 s while another setup runs', async () => {
    localServer({ setupSecret: 's' });
    const fetch = fakeFetch({
      '/setup/auto': [
        { status: 409, json: { error: 'setup_in_progress' } },
        setupOk('empty', null),
      ],
    });
    start(fetch.fn);
    await toDataset('empty');
    const before = Date.now();
    click(t('firstRun.next'));
    expect(await heading(t('firstRun.ready.title'))).toBeInTheDocument();
    expect(Date.now() - before).toBeGreaterThanOrEqual(1900);
    expect(fetch.calls.filter((c) => c.path === '/setup/auto')).toHaveLength(2);
  });

  it.each([
    ['401', { status: 401 }, 'firstRun.error.unauthorized'],
    ['a server that is not running', new Error('down'), 'firstRun.error.unreachable'],
    ['a server fault', { status: 500 }, 'firstRun.error.fault'],
  ] as const)('explains %s and offers « Réessayer »', async (_n, reply, key) => {
    const read = localServer({ setupSecret: 's' });
    const fetch = fakeFetch({ '/setup/auto': [reply, setupOk('empty', null)] });
    start(fetch.fn);
    await toDataset('empty');
    click(t('firstRun.next'));
    expect(await screen.findByText(t(key))).toBeInTheDocument();
    const reads = read.mock.calls.length;
    click(t('firstRun.retry'));
    expect(await heading(t('firstRun.ready.title'))).toBeInTheDocument();
    // The secret is read again, the server renews it at each start.
    expect(read.mock.calls.length).toBeGreaterThan(reads);
  });

  it.each([
    ['the wait of Retry-After', '120', 2],
    ['15 minutes without Retry-After', undefined, 15],
  ])('states %s when locked out', async (_n, retryAfter, minutes) => {
    localServer({ setupSecret: 's' });
    start(fakeFetch({ '/setup/auto': [{ status: 429, retryAfter }] }).fn);
    await toDataset('empty');
    click(t('firstRun.next'));
    expect(await screen.findByText(t('firstRun.error.locked', { minutes }))).toBeInTheDocument();
  });

  it.each([
    ['trial-vrac', 'bulk'],
    ['trial-primeur', 'greengrocer'],
  ] as const)('asks to confirm %s before setting anything up', async (dataset, kind) => {
    localServer({ setupSecret: 's' });
    const fetch = fakeFetch({ '/setup/auto': [setupOk(dataset, kind)] });
    start(fetch.fn);
    await toDataset(dataset);
    expect(
      screen.getByRole('radio', { name: t(`firstRun.data.${dataset}.title`) }),
    ).toHaveAccessibleDescription(t(`firstRun.data.${dataset}.description`));
    expect(t(`firstRun.data.${dataset}.description`)).toContain('ne pourra pas être vidé');
    click(t('firstRun.next'));
    const dialog = screen.getByRole('dialog', {
      name: t('trial.confirm.title', { kind: t(`trial.kind.${kind}`) }),
    });
    expect(dialog).toHaveTextContent(t('trial.confirm.body'));
    click(t('common.cancel'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetch.calls).toHaveLength(0);
    expect(db.loadPilotDataset).not.toHaveBeenCalled();
  });

  it('lists the trial accounts and warns that their PINs are public', async () => {
    localServer({ setupSecret: 's' });
    vi.mocked(db.loadPilotDataset).mockResolvedValue({} as never);
    start(fakeFetch({ '/setup/auto': [setupOk('trial-vrac', 'bulk')] }).fn);
    await toDataset('trial-vrac');
    click(t('firstRun.next'));
    click(t('trial.confirm.action'));
    await heading(t('firstRun.ready.title'));
    const table = screen.getByRole('table', { name: t('trial.accounts.title') });
    expect(table).toHaveTextContent('Alex Gérant');
    expect(table).toHaveTextContent(t('auth.role.manager'));
    expect(table).toHaveTextContent('482913');
    expect(table).toHaveTextContent(t('auth.role.cashier'));
    expect(table).toHaveTextContent('275846');
    expect(screen.getByText(t('firstRun.ready.pins.title'))).toBeInTheDocument();
    expect(
      screen.getByText(t('firstRun.ready.pins.body', { name: 'Camille' })),
    ).toBeInTheDocument();
  });

  it('lists after a failed load only the trial accounts that were created', async () => {
    localServer({ setupSecret: 's' });
    vi.mocked(db.loadPilotDataset).mockImplementation(async (_k, _d, opts) => {
      await db.createUser(opts.store, {
        name: 'Sam Caisse',
        role: 'cashier',
        pin: '275846',
        actor: 'system',
      });
      throw new Error('boom');
    });
    start(fakeFetch({ '/setup/auto': [setupOk('trial-vrac', 'bulk')] }).fn);
    await toDataset('trial-vrac');
    click(t('firstRun.next'));
    click(t('trial.confirm.action'));
    await heading(t('firstRun.ready.title'));
    const table = screen.getByRole('table', { name: t('trial.accounts.title') });
    expect(table).toHaveTextContent('275846');
    expect(table).not.toHaveTextContent('482913');
  });

  it('goes back to the step of a field the server refuses', async () => {
    localServer({ setupSecret: 's' });
    const refused = {
      status: 400,
      json: {
        error: 'invalid_body',
        fields: [{ field: 'managerName', messageKey: 'setup.auto.error.managerName' }],
      },
    };
    start(fakeFetch({ '/setup/auto': [refused] }).fn);
    await toDataset('empty');
    click(t('firstRun.next'));
    expect(await screen.findByText(t('setup.auto.error.managerName'))).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(t('auth.bootstrap.name')))).toHaveValue('Camille');
  });

  it('pairs locally when the store turns out to be set up already', async () => {
    localServer({ setupSecret: 's', localPairSecret: 'p' });
    const fetch = fakeFetch({
      '/setup/auto': [{ status: 403, json: { error: 'forbidden' } }],
      '/setup/local-pair': [{ status: 200, json: GRANT }],
    });
    start(fetch.fn);
    await toDataset('empty');
    click(t('firstRun.next'));
    expect(await heading(t('firstRun.ready.title'))).toBeInTheDocument();
    expect(fetch.calls[1]!.authorization).toBe('Bearer p');
  });

  it('keeps today’s installer reachable as « Installation avancée » and comes back', async () => {
    localServer({ setupSecret: 's' });
    start(fakeFetch({}).fn);
    await heading(t('firstRun.store.title'));
    type(new RegExp(t('firstRun.store.name')), 'Vrac');
    click(t('firstRun.advanced'));
    expect(screen.getByRole('button', { name: t('installer.open') })).toBeInTheDocument();
    click(t('firstRun.advancedBack'));
    expect(screen.getByLabelText(new RegExp(t('firstRun.store.name')))).toHaveValue('Vrac');
  });
});

describe('set up store, till not paired', () => {
  it('pairs silently and shows the sign-in screen', async () => {
    localServer({ localPairSecret: 'pair-secret' });
    const fetch = fakeFetch({ '/setup/local-pair': [{ status: 200, json: GRANT }] });
    start(fetch.fn);
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
    expect(screen.getAllByText(/Camille/).length).toBeGreaterThan(0);
    expect(fetch.calls).toMatchObject([
      { path: '/setup/local-pair', authorization: 'Bearer pair-secret' },
    ]);
    expect(JSON.parse(localStorage.getItem('kilo.sync')!).token).toBe('device-token');
  });

  it.each([
    ['401', { status: 401 }, 'firstRun.error.unauthorized'],
    ['a server that is not running', new Error('down'), 'firstRun.error.unreachable'],
  ] as const)('explains %s and pairs on « Réessayer »', async (_n, reply, key) => {
    localServer({ localPairSecret: 'p' });
    start(fakeFetch({ '/setup/local-pair': [reply, { status: 200, json: GRANT }] }).fn);
    expect(await screen.findByText(t(key))).toBeInTheDocument();
    await act(async () => click(t('firstRun.retry')));
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
  });

  it('states the real wait when the pairing is locked out', async () => {
    localServer({ localPairSecret: 'p' });
    start(fakeFetch({ '/setup/local-pair': [{ status: 429, retryAfter: '900' }] }).fn);
    expect(
      await screen.findByText(t('firstRun.error.locked', { minutes: 15 })),
    ).toBeInTheDocument();
  });

  it('falls back to the usual screen when the till holds another store’s events', async () => {
    store = new MemoryEventStore({ storeId: 'other', deviceId: 'old' });
    await createKilo({ store, clock: CLOCK, actor: 'seed' }).createSupplier({
      name: 'Terres du Sud',
    });
    localServer({ localPairSecret: 'p' });
    start(fakeFetch({ '/setup/local-pair': [{ status: 200, json: GRANT }] }).fn);
    expect(await heading(t('auth.firstRun.title'))).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
  });
});

describe('first boot: the server has not written its secrets yet', () => {
  const none = { url: URL_LOCAL, setupSecret: null, localPairSecret: null };

  it('checks again every 2 s and shows the wizard once the secret is there', async () => {
    vi.useFakeTimers();
    let ready = false;
    const read = vi.fn(async () => (ready ? { ...none, setupSecret: 's' } : none));
    vi.stubGlobal('__kiloLocalServer', read);
    start(fakeFetch({}).fn);
    await tick(10);
    expect(screen.getByText(t('firstRun.serverStarting'))).toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(1);
    await tick(4000);
    expect(read).toHaveBeenCalledTimes(3);
    ready = true;
    await tick(2000);
    expect(screen.getByRole('heading', { name: t('firstRun.store.title') })).toBeInTheDocument();
  });

  it('« Continuer sans attendre » shows the usual screen at once and ends the wait', async () => {
    vi.useFakeTimers();
    const read = localServer({});
    start(fakeFetch({}).fn);
    await tick(10);
    click(t('firstRun.skipWait'));
    await tick(10);
    expect(screen.getByRole('heading', { name: t('auth.firstRun.title') })).toBeInTheDocument();
    await tick(70_000);
    expect(screen.getByRole('heading', { name: t('auth.firstRun.title') })).toBeInTheDocument();
    expect(read.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('gives up after 60 s and shows the usual screen', async () => {
    vi.useFakeTimers();
    const read = localServer({});
    start(fakeFetch({}).fn);
    await tick(58_000);
    expect(screen.getByText(t('firstRun.serverStarting'))).toBeInTheDocument();
    await tick(4000);
    expect(screen.getByRole('heading', { name: t('auth.firstRun.title') })).toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(31);
  });
});

describe('automatic backup', () => {
  const status = (over: object = {}): Reply => ({
    status: 200,
    json: {
      enabled: true,
      folder: '/donnees/backups',
      lastSuccessAt: null,
      lastResult: null,
      errorCode: null,
      ...over,
    },
  });
  const ready = async (reply: Reply) => {
    localServer({ setupSecret: 's' });
    const fetch = fakeFetch({
      '/setup/auto': [setupOk('empty', null)],
      '/v1/stores/store-1/backup-status': [reply],
    });
    start(fetch.fn);
    await toDataset('empty');
    click(t('firstRun.next'));
    await heading(t('firstRun.ready.title'));
    return fetch;
  };

  it('says on the ready screen that the first backup is coming, and where', async () => {
    const fetch = await ready(status());
    expect(
      await screen.findByText(t('backup.pending', { folder: '/donnees/backups' })),
    ).toBeInTheDocument();
    expect(fetch.calls.at(-1)).toMatchObject({
      path: '/v1/stores/store-1/backup-status',
      authorization: 'Bearer device-token',
    });
  });

  it('shows the date of the last backup in Europe/Paris and a failed attempt', async () => {
    await ready(
      status({ lastSuccessAt: '2026-12-28T23:30:00Z', lastResult: 'failed', errorCode: 'ENOSPC' }),
    );
    expect(
      await screen.findByText(
        t('backup.last', { date: '29/12/2026 00:30', folder: '/donnees/backups' }),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(t('backup.failed', { code: 'ENOSPC' }))).toBeInTheDocument();
  });

  it.each([
    ['no automatic backup runs', status({ enabled: false, folder: null })],
    ['the route is refused', { status: 403 }],
    ['the server is gone', new Error('down')],
  ] as const)('shows no line when %s', async (_n, reply) => {
    await ready(reply);
    await act(async () => {});
    expect(screen.queryByText(/sauvegarde/i)).not.toBeInTheDocument();
  });

  it('is shown to the manager in Réglages', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify({ url: URL_LOCAL, ...GRANT }));
    window.location.hash = '#/settings';
    render(
      <App
        store={store}
        initialUser={{ id: 'm', name: 'Camille', role: 'manager' }}
        fetch={fakeFetch({ '/v1/stores/store-1/backup-status': [status()] }).fn}
        transport={transport}
      />,
    );
    const panel = await screen.findByTestId('backup-status');
    expect(panel).toHaveTextContent('/donnees/backups');
    expect(panel).toHaveTextContent(t('backup.title'));
  });
});

describe('trial load cut short', () => {
  const PENDING = {
    storeId: 'store-1',
    kind: 'bulk',
    storeName: 'Vrac des Halles',
    addressLines: ['2 place des Halles', '44000 Nantes'],
  };
  const restart = () => {
    localStorage.setItem('kilo.sync', JSON.stringify({ url: URL_LOCAL, ...GRANT }));
    localStorage.setItem(PENDING_TRIAL_KEY, JSON.stringify(PENDING));
    start(fakeFetch({}).fn);
  };
  const settings = () => createKilo({ store, clock: CLOCK, actor: 'x' }).queries.settings();

  it('keeps a note while the wizard loads the dataset, without PIN or secret', async () => {
    localServer({ setupSecret: 'setup-secret' });
    let note: string | null = null;
    vi.mocked(db.loadPilotDataset).mockImplementation(async () => {
      note = localStorage.getItem(PENDING_TRIAL_KEY);
      return {} as never;
    });
    start(fakeFetch({ '/setup/auto': [setupOk('trial-vrac', 'bulk')] }).fn);
    await toDataset('trial-vrac');
    click(t('firstRun.next'));
    click(t('trial.confirm.action'));
    await heading(t('firstRun.ready.title'));
    expect(JSON.parse(note!)).toEqual(PENDING);
    expect(note).not.toContain(PIN);
    expect(note).not.toContain('secret');
    expect(localStorage.getItem(PENDING_TRIAL_KEY)).toBeNull();
  });

  it('loads it at the next start, lists the public PINs, then shows the sign-in', async () => {
    await store.importRemote(events);
    vi.mocked(db.loadPilotDataset).mockResolvedValue({} as never);
    restart();
    expect(await heading(t('firstRun.ready.title'))).toBeInTheDocument();
    expect(screen.getByText(t('firstRun.ready.pins.title'))).toBeInTheDocument();
    expect(
      screen.getByText(t('firstRun.ready.pins.body', { name: 'Camille' })),
    ).toBeInTheDocument();
    const table = screen.getByRole('table', { name: t('trial.accounts.title') });
    expect(table).toHaveTextContent('482913');
    expect(table).toHaveTextContent('275846');
    expect(screen.queryByRole('heading', { name: t('auth.signin.title') })).toBeNull();
    click(t('firstRun.next'));
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
    expect(vi.mocked(db.loadPilotDataset).mock.calls[0]![1]).toMatchObject({ kind: 'bulk' });
    expect((await settings())['store.name']).toBe('Vrac des Halles');
    expect(localStorage.getItem(PENDING_TRIAL_KEY)).toBeNull();
  });

  it('after a failed load, lists only the accounts created, not the manager’s name', async () => {
    await store.importRemote(events);
    vi.mocked(db.loadPilotDataset).mockImplementation(async (_k, _d, opts) => {
      await db.createUser(opts.store, {
        name: 'Sam Caisse',
        role: 'cashier',
        pin: '275846',
        actor: 'system',
      });
      throw new Error('boom');
    });
    restart();
    expect(await screen.findByText(t('firstRun.ready.trialFailed'))).toBeInTheDocument();
    const table = screen.getByRole('table', { name: t('trial.accounts.title') });
    expect(table).toHaveTextContent('275846');
    expect(table).not.toHaveTextContent('Alex Gérant');
    click(t('firstRun.next'));
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
  });

  it('never loads into a store that holds business data, only writes the answers back', async () => {
    await store.importRemote(events);
    await createKilo({ store, clock: CLOCK, actor: 'seed' }).createSupplier({ name: 'Sud' });
    restart();
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
    expect(db.loadPilotDataset).not.toHaveBeenCalled();
    expect((await settings())['store.address']).toBe('2 place des Halles\n44000 Nantes');
    expect(localStorage.getItem(PENDING_TRIAL_KEY)).toBeNull();
  });

  it('warns when only part of the dataset was written before the stop', async () => {
    await store.importRemote(events);
    await createKilo({ store, clock: CLOCK, actor: 'seed', role: 'manager' }).setSetting(
      'store.trial',
      'pilot:bulk:1',
    );
    restart();
    expect(await screen.findByText(t('firstRun.resume.partial'))).toBeInTheDocument();
    expect(db.loadPilotDataset).not.toHaveBeenCalled();
    click(t('firstRun.next'));
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
  });

  it('says so when the dataset does not load, and lets the manager continue', async () => {
    vi.mocked(db.loadPilotDataset).mockRejectedValue(new Error('boom'));
    restart();
    expect(await screen.findByText(t('firstRun.ready.trialFailed'))).toBeInTheDocument();
    click(t('firstRun.next'));
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
    expect(localStorage.getItem(PENDING_TRIAL_KEY)).toBeNull();
  });
});
