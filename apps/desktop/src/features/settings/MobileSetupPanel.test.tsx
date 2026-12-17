import { act, fireEvent, render, screen } from '@testing-library/react';
import { parseSetupPayload } from '@kilo/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { makeStore, MANAGER } from '../../test/helpers';

const URL_OK = 'https://sync.example.test';
const GRANT = { url: URL_OK, storeId: 'store-1', deviceId: 'register-1', token: 'secret-token' };
const down = (async () => {
  throw new Error('down');
}) as never;

function answer(status: number, json: unknown, expiresIn = 300_000) {
  const fn = vi.fn(async () => ({
    status,
    json: async () =>
      status === 200
        ? { ...(json as object), expiresAt: new Date(Date.now() + expiresIn).toISOString() }
        : json,
  }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '#/settings';
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function open() {
  render(<App store={makeStore()} initialUser={MANAGER} fetch={down} />);
}

describe('Application mobile panel in Réglages', () => {
  it('requests a code with the manager token and shows the QR, countdown and provisional hint', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    const fetch = answer(200, { code: 'ABCD2345', storeId: 'store-1', role: 'mobile' });
    open();
    expect(await screen.findByTestId('provisional-m71')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('settings.mobile.show') }));
    const qr = await screen.findByRole('img', { name: t('settings.mobile.qrLabel') });
    expect(qr).toBeInTheDocument();
    const [url, init] = fetch.mock.calls[0] as unknown as [
      string,
      { headers: Record<string, string> },
    ];
    expect(url).toBe(`${URL_OK}/v1/stores/store-1/mobile-pairing-codes`);
    expect(init.headers.authorization).toBe('Bearer secret-token');
    expect(screen.getByTestId('mobile-countdown')).toHaveTextContent('5:00');
    expect(await screen.findByText(t('settings.mobile.created'))).toBeInTheDocument();
    // The code never appears as text: the QR label hides the payload.
    expect(screen.queryByText(/ABCD2345/)).not.toBeInTheDocument();
    expect(
      parseSetupPayload(
        `kilo-setup:1?url=${encodeURIComponent(URL_OK)}&code=ABCD2345&store=store-1`,
      ).code,
    ).toBe('ABCD2345');
    expect(screen.getByRole('button', { name: t('settings.mobile.renew') })).toBeInTheDocument();
  });

  it('shows the expiry and offers a new code once the 5 minutes are over', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    answer(200, { code: 'ABCD2345', storeId: 'store-1', role: 'mobile' }, 2000);
    open();
    fireEvent.click(await screen.findByRole('button', { name: t('settings.mobile.show') }));
    await screen.findByTestId('mobile-countdown');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 3200));
    });
    expect(await screen.findByText(t('settings.mobile.expired'))).toBeInTheDocument();
    expect(screen.queryByTestId('mobile-countdown')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('settings.mobile.renew') })).toBeInTheDocument();
  });

  it('explains an unpaired store without calling the server', async () => {
    const fetch = answer(200, {});
    open();
    fireEvent.click(await screen.findByRole('button', { name: t('settings.mobile.show') }));
    expect(await screen.findByText(t('settings.mobile.error.unpaired'))).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says so when the server is unreachable, without crashing', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );
    open();
    fireEvent.click(await screen.findByRole('button', { name: t('settings.mobile.show') }));
    expect(await screen.findByText(t('settings.mobile.error.offline'))).toBeInTheDocument();
  });

  it('reports a refusal (device is not a manager device)', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    answer(403, { error: 'forbidden' });
    open();
    fireEvent.click(await screen.findByRole('button', { name: t('settings.mobile.show') }));
    expect(await screen.findByText(t('settings.mobile.error.forbidden'))).toBeInTheDocument();
  });
});
