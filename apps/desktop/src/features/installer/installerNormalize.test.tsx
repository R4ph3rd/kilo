import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryEventStore, type SyncFetch } from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { normalizeServerUrl } from '../../app/serverUrl';
import { t } from '../../i18n';
import { MANAGER } from '../../test/helpers';
import { createSetupApi, type InstallerFetch } from './api';
import { InstallerScreen } from './InstallerScreen';

const waitUi = { timeout: 5000 };
const GRANT = { storeId: 'store-1', deviceId: 'register-1', token: 'secret-token' };

describe('normalizeServerUrl', () => {
  it.each([
    ['http:10.1.2.3:3000', 'http://10.1.2.3:3000'],
    ['https:kilo.example', 'https://kilo.example'],
    ['  http://10.1.2.3:3000/  ', 'http://10.1.2.3:3000'],
    ['https://kilo.example/api//', 'https://kilo.example/api'],
    ['HTTP://Kilo.Local:3000?x=1#y', 'http://kilo.local:3000'],
  ])('%j becomes %j', (raw, expected) => expect(normalizeServerUrl(raw)).toBe(expected));

  it.each(['//host', '\\\\host', 'host:3000x', '', '   ', '/relative'])(
    '%j has no canonical form or cannot be used',
    (raw) => {
      const n = normalizeServerUrl(raw);
      expect(n === null || !/^https?:\/\//.test(n)).toBe(true);
    },
  );
});

describe('installer API builds every request from the parsed address', () => {
  const okFetch = () =>
    vi.fn<InstallerFetch>(async () => ({
      status: 200,
      json: async () => ({ configured: false, version: '1', setupTokenRequired: true }),
    }));

  it.each([
    ['http:10.1.2.3:3000', 'http://10.1.2.3:3000/setup/status'],
    ['https:kilo.example', 'https://kilo.example/setup/status'],
    ['http://10.1.2.3:3000/', 'http://10.1.2.3:3000/setup/status'],
  ])('%j fetches %j', async (raw, expected) => {
    const fetchFn = okFetch();
    await createSetupApi(raw, 'tok', fetchFn).status();
    expect(fetchFn.mock.calls[0]![0]).toBe(expected);
  });

  it.each(['//host:3000', '\\\\host:3000', 'host:3000'])('%j never fetches', async (raw) => {
    const fetchFn = okFetch();
    await expect(createSetupApi(raw, 'tok', fetchFn).status()).rejects.toBeTruthy();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('installer screen', () => {
  beforeEach(() => localStorage.clear());

  it.each([
    ['http:10.1.2.3:3000', 'http://10.1.2.3:3000/setup/status'],
    ['https:kilo.example', 'https://kilo.example/setup/status'],
  ])('%j reaches the server at its absolute address', async (raw, expected) => {
    const fetchFn = vi.fn<InstallerFetch>(async () => ({
      status: 200,
      json: async () => ({ configured: false, version: '1', setupTokenRequired: true }),
    }));
    render(<InstallerScreen fetch={fetchFn} />);
    fireEvent.change(screen.getByLabelText(t('installer.welcome.url')), { target: { value: raw } });
    fireEvent.change(screen.getByLabelText(t('installer.welcome.token')), {
      target: { value: 'tok' },
    });
    const next = screen.getByRole('button', { name: t('installer.next') });
    await waitFor(() => expect(next).toBeEnabled(), waitUi);
    fireEvent.click(next);
    await screen.findByText(t('installer.db.title'), undefined, waitUi);
    for (const c of fetchFn.mock.calls) expect(c[0]).toMatch(/^https?:\/\//);
    expect(fetchFn.mock.calls[0]![0]).toBe(expected);
  });

  it.each(['//kilo.example:3000', '\\\\kilo.example:3000', 'kilo.example:3000'])(
    'refuses %j with no request',
    async (raw) => {
      const fetchFn = vi.fn<InstallerFetch>();
      render(<InstallerScreen fetch={fetchFn} />);
      fireEvent.change(screen.getByLabelText(t('installer.welcome.url')), {
        target: { value: raw },
      });
      fireEvent.change(screen.getByLabelText(t('installer.welcome.token')), {
        target: { value: 'tok' },
      });
      const next = screen.getByRole('button', { name: t('installer.next') });
      if (!(next as HTMLButtonElement).disabled) fireEvent.click(next);
      await screen.findByRole('alert', undefined, waitUi);
      expect(fetchFn).not.toHaveBeenCalled();
    },
  );
});

describe('pairing and saved address', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#/settings';
  });
  afterEach(() => localStorage.clear());

  function spyFetch(): SyncFetch & { calls: string[] } {
    const calls: string[] = [];
    const fn = (async (url: string) => {
      calls.push(url);
      return { status: 200, json: async () => GRANT };
    }) as unknown as SyncFetch & { calls: string[] };
    fn.calls = calls;
    return fn;
  }

  it('pairs through the parsed address and saves the normalised one', async () => {
    const fetch = spyFetch();
    render(
      <App
        store={new MemoryEventStore({ storeId: 'x', deviceId: 'y' })}
        initialUser={MANAGER}
        fetch={fetch}
      />,
    );
    fireEvent.change(screen.getByLabelText(t('settings.sync.url')), {
      target: { value: 'http:10.1.2.3:3000' },
    });
    fireEvent.change(screen.getByLabelText(t('settings.sync.pair.code')), {
      target: { value: 'abcd-efgh' },
    });
    fireEvent.click(screen.getByRole('button', { name: t('settings.sync.pair.submit') }));
    await screen.findByText(t('settings.sync.pair.done'), undefined, waitUi);
    expect(fetch.calls[0]).toBe('http://10.1.2.3:3000/pair');
    expect(JSON.parse(localStorage.getItem('kilo.sync')!).url).toBe('http://10.1.2.3:3000');
  });

  it('sync requests from an old saved `http:host` address never go relative', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify({ url: 'http:10.1.2.3:3000', ...GRANT }));
    const fetch = spyFetch();
    render(
      <App
        store={new MemoryEventStore({ storeId: 'store-1', deviceId: 'register-1' })}
        initialUser={MANAGER}
        fetch={fetch}
      />,
    );
    await waitFor(() => expect(fetch.calls.length).toBeGreaterThan(0), waitUi);
    for (const c of fetch.calls) expect(c).toMatch(/^http:\/\/10\.1\.2\.3:3000\//);
  });
});
