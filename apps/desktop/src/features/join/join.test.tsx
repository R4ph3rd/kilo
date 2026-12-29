import { act, fireEvent, render, screen } from '@testing-library/react';
import { type DiscoveredServer, type KiloEvent } from '@kilo/core';
import * as db from '@kilo/db';
import { MemoryEventStore, type SyncFetch, type SyncTransport } from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { makeStore, MANAGER } from '../../test/helpers';
import { discoverServers, serverUrls } from './discovery';
import { joinStore, typedServerUrl } from './joinClient';
import { JOIN_KEY } from './joinSession';
import { lanAddress } from './lanAddress';

const GRANT = { storeId: 'store-1', deviceId: 'till-2', token: 'device-token', role: 'register' };
const SHOP: DiscoveredServer = {
  instance: 'Kilo Vrac',
  storeName: 'Vrac des Halles',
  version: '1',
  port: 3000,
  addresses: ['192.168.1.20', '10.0.0.5'],
};

type Reply = { status: number; json?: unknown; retryAfter?: string } | Error;

function fakeFetch(replies: Record<string, Reply[]>) {
  const calls: { url: string; authorization: string; body?: string }[] = [];
  const fn = (async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
    // Réglages also reads the backup status; it is not what these tests count.
    if (url.endsWith('/backup-status')) return { status: 404, json: async () => ({}) };
    calls.push({ url, authorization: init?.headers?.['authorization'] ?? '', body: init?.body });
    const key = Object.keys(replies).find((path) => url.endsWith(path));
    const queue = key ? replies[key]! : [];
    const reply = queue.length > 1 ? queue.shift()! : queue[0];
    if (!reply) throw new Error(`unexpected ${url}`);
    if (reply instanceof Error) throw reply;
    return {
      status: reply.status,
      json: async () => reply.json ?? {},
      headers: { get: (n: string) => (n === 'retry-after' ? (reply.retryAfter ?? null) : null) },
    };
  }) as unknown as SyncFetch;
  return { fn, calls };
}

let events: KiloEvent[] = [];
const transport: SyncTransport = {
  push: async (_s, _d, batch) => ({ accepted: batch.map((e) => e.id) }) as never,
  pull: async (_s, after) =>
    ({ events: after === 0 ? events : [], cursor: events.length, more: false }) as never,
};

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const heading = (name: string) => screen.findByRole('heading', { name });
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const digits = (code: string) => {
  for (const d of code) click(d);
};
const sim = (servers: DiscoveredServer[]) => {
  const found = vi.fn(async () => servers);
  vi.stubGlobal('__kiloDiscoverServers', found);
  return found;
};

function start(fetch: SyncFetch, props: Partial<Parameters<typeof App>[0]> = {}) {
  const store = new MemoryEventStore({ storeId: 'store-1', deviceId: 'till-2' });
  return render(
    <App store={store} requireIdentityChoice fetch={fetch} transport={transport} {...props} />,
  );
}

async function open() {
  fireEvent.click(await screen.findByRole('button', { name: t('join.open') }));
  await heading(t('join.store.title'));
}

async function toCode(address = '192.168.1.20:3000') {
  await open();
  type(new RegExp(t('join.store.address')), address);
  click(t('firstRun.next'));
  click(t('firstRun.next'));
  await heading(t('join.code.title'));
}

beforeEach(async () => {
  localStorage.clear();
  window.location.hash = '';
  const server = new MemoryEventStore({ storeId: 'store-1', deviceId: 'kilo-server' });
  await db.createUser(server, { name: 'Camille', role: 'manager', pin: '246813', actor: 'system' });
  events = await server.all();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

describe('Rejoindre un magasin', () => {
  it('lists the stores found, joins with the code and shows the sign-in of the store', async () => {
    const found = sim([SHOP]);
    const fetch = fakeFetch({ '/join': [{ status: 200, json: GRANT }] });
    start(fetch.fn);
    await open();
    expect(await screen.findByRole('radio', { name: SHOP.storeName })).toBeChecked();
    click(t('join.store.refresh'));
    await screen.findByRole('radio', { name: SHOP.storeName });
    expect(found).toHaveBeenCalledTimes(2);
    click(t('firstRun.next'));
    expect(screen.getByLabelText(new RegExp(t('join.name.label')))).toHaveValue(
      t('join.name.defaultTill'),
    );
    click(t('firstRun.next'));
    digits('004821');
    await act(async () => click(t('join.submit')));
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
    expect(screen.getAllByText(/Camille/).length).toBeGreaterThan(0);
    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0]!.url).toBe('http://192.168.1.20:3000/join');
    expect(JSON.parse(fetch.calls[0]!.body!)).toEqual({ code: '004821', deviceName: 'Caisse' });
    expect(JSON.parse(localStorage.getItem('kilo.sync')!)).toEqual({
      url: 'http://192.168.1.20:3000',
      storeId: 'store-1',
      deviceId: 'till-2',
      token: 'device-token',
    });
    expect(localStorage.getItem(JOIN_KEY)).toBeNull();
  });

  it('tries the next address when one does not answer', async () => {
    sim([SHOP]);
    const fetch = fakeFetch({
      '192.168.1.20:3000/join': [new Error('down')],
      '10.0.0.5:3000/join': [{ status: 200, json: GRANT }],
    });
    start(fetch.fn);
    await open();
    await screen.findByRole('radio', { name: SHOP.storeName });
    click(t('firstRun.next'));
    click(t('firstRun.next'));
    digits('123456');
    await act(async () => click(t('join.submit')));
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('kilo.sync')!).url).toBe('http://10.0.0.5:3000');
  });

  it('asks for the address when nothing is found, and refuses a public http address', async () => {
    sim([]);
    start(fakeFetch({}).fn);
    await open();
    expect(await screen.findByText(t('join.store.none'))).toBeInTheDocument();
    type(new RegExp(t('join.store.address')), 'http://kilo.example.com');
    click(t('firstRun.next'));
    expect(screen.getByText(t('join.store.error.insecure'))).toBeInTheDocument();
    click(t('firstRun.back'));
    expect(await heading(t('auth.firstRun.title'))).toBeInTheDocument();
    expect(localStorage.getItem(JOIN_KEY)).toBeNull();
  });

  it('without Tauri only asks for the address', async () => {
    start(fakeFetch({}).fn);
    await open();
    expect(screen.queryByRole('button', { name: t('join.store.refresh') })).toBeNull();
    expect(screen.getByLabelText(new RegExp(t('join.store.address')))).toBeInTheDocument();
  });

  it.each([
    ['a refused code', { status: 400, json: { error: 'invalid_code' } }, t('join.error.invalid')],
    ['a server that does not answer', new Error('down'), t('join.error.network')],
    ['a device off the store network', { status: 403 }, t('join.error.lanOnly')],
    ['a server fault', { status: 500 }, t('join.error.fault')],
  ] as const)('explains %s, then succeeds', async (_n, reply, message) => {
    const fetch = fakeFetch({ '/join': [reply, { status: 200, json: GRANT }] });
    start(fetch.fn);
    await toCode();
    digits('111111');
    await act(async () => click(t('join.submit')));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
    // A refused code is cleared; otherwise the same one is sent again.
    if (screen.getByRole('button', { name: t('join.submit') }).hasAttribute('disabled')) {
      digits('222222');
    }
    await act(async () => click(t('join.submit')));
    expect(await heading(t('auth.signin.title'))).toBeInTheDocument();
  });

  it('shows the wait after too many attempts and blocks until it is over', async () => {
    const fetch = fakeFetch({ '/join': [{ status: 429, retryAfter: '900' }] });
    start(fetch.fn);
    await toCode();
    vi.useFakeTimers();
    digits('111111');
    await act(async () => click(t('join.submit')));
    expect(screen.getByText(t('join.error.locked', { minutes: 15 }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('join.submit') })).toBeDisabled();
    await act(async () => vi.advanceTimersByTimeAsync(900_000));
    expect(screen.queryByText(t('join.error.locked', { minutes: 15 }))).toBeNull();
    expect(screen.getByRole('button', { name: t('join.submit') })).toBeEnabled();
  });

  it('phone app: offers the QR scan, sends its name and refuses a till code', async () => {
    vi.stubGlobal('Capacitor', {});
    sim([SHOP]);
    const fetch = fakeFetch({
      '/join': [
        { status: 200, json: GRANT },
        { status: 200, json: { ...GRANT, role: 'mobile', deviceId: 'mobile-9' } },
      ],
    });
    start(fetch.fn);
    await open();
    expect(screen.queryByRole('radio')).toBeNull();
    click(t('join.store.scan'));
    expect(screen.getByTestId('mobile-pairing')).toBeInTheDocument();
    await toCode('192.168.1.20');
    digits('111111');
    await act(async () => click(t('join.submit')));
    expect(await screen.findByText(t('join.error.phoneCode'))).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
    digits('222222');
    await act(async () => click(t('join.submit')));
    expect(await screen.findByTestId('mobile-shell')).toBeInTheDocument();
    expect(JSON.parse(fetch.calls[1]!.body!).deviceName).toBe(t('join.name.defaultPhone'));
    expect(fetch.calls[1]!.url).toBe('http://192.168.1.20:3000/join');
  });
});

describe('Ajouter un appareil', () => {
  const URL_LOCAL = 'http://127.0.0.1:3000';
  const PAIRED = { url: URL_LOCAL, storeId: 'store-1', deviceId: 'till-1', token: 'secret-token' };
  const code = (n: string): Reply => ({
    status: 200,
    json: { code: n, expiresAt: new Date(Date.now() + 600_000).toISOString() },
  });

  function settings(fetch: SyncFetch) {
    localStorage.setItem('kilo.sync', JSON.stringify(PAIRED));
    window.location.hash = '#/settings';
    render(<App store={makeStore()} initialUser={MANAGER} fetch={fetch} transport={transport} />);
  }

  it('shows the code, the LAN address, the countdown and « Nouveau code »', async () => {
    sim([SHOP]);
    const fetch = fakeFetch({ '/join-codes': [code('482913'), code('111222')] });
    settings(fetch.fn);
    await screen.findByTestId('add-device');
    vi.useFakeTimers({ toFake: ['setInterval', 'Date'] });
    await act(async () => click(t('addDevice.create')));
    expect(fetch.calls[0]).toMatchObject({
      url: `${URL_LOCAL}/v1/stores/store-1/join-codes`,
      authorization: 'Bearer secret-token',
      body: JSON.stringify({ role: 'till' }),
    });
    expect(screen.getByText('482')).toBeInTheDocument();
    expect(screen.getByText('913')).toBeInTheDocument();
    expect(screen.getByText('http://192.168.1.20:3000')).toBeInTheDocument();
    expect(screen.getByText(t('addDevice.sameNetwork'))).toBeInTheDocument();
    expect(screen.getByText(t('addDevice.code.expiresIn', { time: '10:00' }))).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: t('addDevice.qr.label') })).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(601_000));
    expect(screen.getByText('Code expiré')).toBeInTheDocument();
    await act(async () => click(t('addDevice.code.renew')));
    expect(screen.getByText('222')).toBeInTheDocument();
  });

  it('adds the setup QR of the mobile app for a phone, with the LAN address', async () => {
    sim([SHOP]);
    const mobile: Reply = {
      status: 200,
      json: { code: 'ABCD2345', expiresAt: new Date(Date.now() + 300_000).toISOString() },
    };
    const fetch = fakeFetch({
      '/join-codes': [code('482913')],
      '/mobile-pairing-codes': [mobile],
    });
    settings(fetch.fn);
    await screen.findByTestId('add-device');
    fireEvent.click(screen.getByRole('radio', { name: t('addDevice.role.phone.title') }));
    await act(async () => click(t('addDevice.create')));
    const qr = await screen.findByRole('img', { name: t('addDevice.qr.label') });
    expect(qr).toBeInTheDocument();
    expect(JSON.parse(fetch.calls[0]!.body!)).toEqual({ role: 'phone' });
    expect(fetch.calls[1]!.authorization).toBe('Bearer secret-token');
  });

  it('uses the address the server sends with its codes, without browsing the network', async () => {
    const found = sim([]);
    const lanUrls = ['http://192.168.1.77:3000', 'http://10.0.0.9:3000'];
    const expiresAt = new Date(Date.now() + 300_000).toISOString();
    settings(
      fakeFetch({
        '/join-codes': [{ status: 200, json: { code: '482913', expiresAt, lanUrls } }],
        '/mobile-pairing-codes': [{ status: 200, json: { code: 'ABCD2345', expiresAt, lanUrls } }],
      }).fn,
    );
    await screen.findByTestId('add-device');
    fireEvent.click(screen.getByRole('radio', { name: t('addDevice.role.phone.title') }));
    await act(async () => click(t('addDevice.create')));
    expect(await screen.findByRole('img', { name: t('addDevice.qr.label') })).toBeInTheDocument();
    expect(screen.getByText('http://192.168.1.77:3000')).toBeInTheDocument();
    expect(found).not.toHaveBeenCalled();
  });

  it('keeps the code alone for a phone when the LAN address is unknown', async () => {
    sim([]);
    const fetch = fakeFetch({ '/join-codes': [code('482913')] });
    settings(fetch.fn);
    await screen.findByTestId('add-device');
    fireEvent.click(screen.getByRole('radio', { name: t('addDevice.role.phone.title') }));
    await act(async () => click(t('addDevice.create')));
    expect(await screen.findByText(t('addDevice.qr.unavailable'))).toBeInTheDocument();
    expect(screen.queryByText(t('addDevice.address'))).toBeNull();
    expect(fetch.calls).toHaveLength(1);
  });

  it.each([
    [{ status: 403 }, 'addDevice.error.forbidden'],
    [new Error('down'), 'addDevice.error.offline'],
    [{ status: 500 }, 'addDevice.error.fault'],
  ] as const)('explains a failure %#', async (reply, key) => {
    settings(fakeFetch({ '/join-codes': [reply] }).fn);
    await screen.findByTestId('add-device');
    await act(async () => click(t('addDevice.create')));
    expect(await screen.findByText(t(key))).toBeInTheDocument();
  });
});

describe('join helpers', () => {
  it('reads a typed address under the LAN http policy', () => {
    expect(typedServerUrl('192.168.1.20')).toEqual({ ok: true, url: 'http://192.168.1.20:3000' });
    expect(typedServerUrl('caisse.local:4100')).toEqual({
      ok: true,
      url: 'http://caisse.local:4100',
    });
    expect(typedServerUrl('https://kilo.example.com')).toEqual({
      ok: true,
      url: 'https://kilo.example.com',
    });
    expect(typedServerUrl('http://8.8.8.8:3000')).toEqual({ ok: false, reason: 'insecure' });
    expect(typedServerUrl('  ')).toEqual({ ok: false, reason: 'badUrl' });
  });

  it('moves on when an address hangs', async () => {
    const fetch = (async (url: string) =>
      url.startsWith('http://a')
        ? new Promise(() => {})
        : { status: 200, json: async () => GRANT }) as unknown as SyncFetch;
    const done = await joinStore(
      ['http://a', 'http://b'],
      { code: '1', deviceName: 'x' },
      fetch,
      10,
    );
    expect(done.url).toBe('http://b');
  });

  it('keeps only LAN addresses of discovered servers, and picks the own one by port', async () => {
    sim([
      { ...SHOP, addresses: ['8.8.8.8', '192.168.1.20'] },
      { ...SHOP, instance: 'o', port: 4 },
    ]);
    expect((await discoverServers())[0]!.addresses).toEqual(['192.168.1.20']);
    expect(await lanAddress('http://127.0.0.1:3000')).toBe('http://192.168.1.20:3000');
    expect(await lanAddress('http://127.0.0.1:5')).toBeNull();
    expect(await lanAddress('http://192.168.1.9:3000')).toBe('http://192.168.1.9:3000');
    expect(serverUrls({ ...SHOP, addresses: ['fe80::1'] })).toEqual(['http://[fe80::1]:3000']);
  });
});

describe('lanUrls sent by the server (K-PLT-174)', () => {
  it('wins over discovery for the main till, and is checked', async () => {
    const found = sim([SHOP]);
    expect(await lanAddress('http://127.0.0.1:3000', ['http://192.168.1.77:3000'])).toBe(
      'http://192.168.1.77:3000',
    );
    expect(found).not.toHaveBeenCalled();
    // Public, loopback or non-http entries are not shown: discovery answers instead.
    expect(
      await lanAddress('http://127.0.0.1:3000', [
        'http://8.8.8.8:3000',
        'http://127.0.0.1:3000',
        'javascript:alert(1)',
        7,
      ]),
    ).toBe('http://192.168.1.20:3000');
    expect(await lanAddress('http://127.0.0.1:3000', [])).toBe('http://192.168.1.20:3000');
    expect(await lanAddress('http://192.168.1.9:3000', ['http://192.168.1.77:3000'])).toBe(
      'http://192.168.1.9:3000',
    );
  });
});
