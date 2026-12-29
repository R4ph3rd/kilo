import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryEventStore, type SyncFetch } from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { canOpen, homeRoute, isMobileDeviceId, isMobileIdentity } from '../../app/access';
import { ROUTES } from '../../app/router';
import { t } from '../../i18n';
import { makeStore } from '../../test/helpers';

const URL_OK = 'https://sync.example.test';
const QR = `kilo-setup:1?url=${encodeURIComponent(URL_OK)}&code=ABCD2345&store=store-1`;
const GRANT = {
  storeId: 'store-1',
  deviceId: 'mobile-abc',
  token: 'mobile-token',
  role: 'mobile',
};
const win = window as unknown as Record<string, unknown>;

function fakeFetch(respond: () => { status: number; json?: unknown } | Error) {
  const calls: { url: string; body?: string }[] = [];
  const fn = (async (url: string, init?: { body?: string }) => {
    calls.push({ url, body: init?.body });
    const r = respond();
    if (r instanceof Error) throw r;
    return { status: r.status, json: async () => r.json ?? {} };
  }) as unknown as SyncFetch & { calls: typeof calls };
  fn.calls = calls;
  return fn;
}

function openFirstRun(fetch: SyncFetch, store: MemoryEventStore = makeStore()) {
  window.location.hash = '#/sale';
  return render(<App store={store} fetch={fetch} requireIdentityChoice />);
}

async function paste(text: string) {
  fireEvent.change(await screen.findByLabelText(t('installer.mobile.paste')), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole('button', { name: t('installer.mobile.submit') }));
}

beforeEach(() => {
  localStorage.clear();
  win['Capacitor'] = {};
});
afterEach(() => {
  localStorage.clear();
  delete win['Capacitor'];
  delete win['BarcodeDetector'];
  vi.unstubAllGlobals();
});

describe('mobile access rule', () => {
  it('opens only Réception on a mobile device', () => {
    expect(isMobileDeviceId('mobile-1')).toBe(true);
    expect(isMobileDeviceId('register-1')).toBe(false);
    for (const r of ROUTES) expect(canOpen('receiver', r, true)).toBe(r === 'reception');
    expect(canOpen('manager', 'settings', true)).toBe(false);
    expect(canOpen('manager', 'settings')).toBe(true);
    expect(homeRoute('receiver', ROUTES, true)).toBe('reception');
  });
});

describe('mobile detection', () => {
  it('uses the role, and the prefix only without a role', () => {
    expect(isMobileIdentity({ deviceId: 'x-1', role: 'mobile' })).toBe(true);
    expect(isMobileIdentity({ deviceId: 'mobile-1', role: 'register' })).toBe(false);
    expect(isMobileIdentity({ deviceId: 'mobile-1' })).toBe(true);
    expect(isMobileIdentity({ deviceId: 'register-1' })).toBe(false);
    expect(isMobileIdentity(null)).toBe(false);
  });

  it('treats a stored identity without role as mobile by prefix', async () => {
    localStorage.setItem(
      'kilo.sync',
      JSON.stringify({ url: URL_OK, storeId: 'store-1', deviceId: 'mobile-old', token: 't' }),
    );
    window.location.hash = '#/sale';
    render(
      <App store={makeStore()} fetch={fakeFetch(() => new Error('down'))} requireIdentityChoice />,
    );
    expect(await screen.findByTestId('mobile-shell')).toBeInTheDocument();
  });

  it('treats a role-mobile device with any id as mobile', async () => {
    localStorage.setItem(
      'kilo.sync',
      JSON.stringify({
        url: URL_OK,
        storeId: 'store-1',
        deviceId: 'phone-1',
        token: 't',
        role: 'mobile',
      }),
    );
    window.location.hash = '#/sale';
    render(
      <App store={makeStore()} fetch={fakeFetch(() => new Error('down'))} requireIdentityChoice />,
    );
    expect(await screen.findByTestId('mobile-shell')).toBeInTheDocument();
  });
});

describe('mobile first run', () => {
  it('logout keeps the device id and a new code re-pairs the same device', async () => {
    const fetch = fakeFetch(() => ({ status: 200, json: GRANT }));
    // The store already holds events written under this mobile identity.
    const store = new MemoryEventStore({ storeId: 'store-1', deviceId: 'mobile-abc' });
    openFirstRun(fetch, store);
    await paste(QR);
    fireEvent.click(await screen.findByRole('button', { name: t('auth.logout') }));
    expect(await screen.findByTestId('mobile-scan')).toBeInTheDocument();
    expect((await store.all()).length).toBeGreaterThan(0);
    expect(localStorage.getItem('kilo.mobileDeviceId')).toBe('mobile-abc');
    await paste(QR.replace('ABCD2345', 'EFGH6789'));
    expect(await screen.findByRole('button', { name: t('auth.logout') })).toBeInTheDocument();
    expect(JSON.parse(fetch.calls.filter((c) => c.url.endsWith('/pair'))[1]?.body ?? '{}')).toEqual(
      {
        code: 'EFGH6789',
        deviceId: 'mobile-abc',
      },
    );
    expect(screen.queryByText(t('installer.mobile.error.foreign'))).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('kilo.sync')!).deviceId).toBe('mobile-abc');
  });

  it('is not offered outside the mobile app', async () => {
    delete win['Capacitor'];
    openFirstRun(fakeFetch(() => ({ status: 200, json: GRANT })));
    expect(await screen.findByText(t('auth.firstRun.title'))).toBeInTheDocument();
    expect(screen.queryByTestId('mobile-scan')).not.toBeInTheDocument();
  });

  it('pairs from the pasted text, lands on Réception without the other sections, and logout clears the token', async () => {
    const fetch = fakeFetch(() => ({ status: 200, json: GRANT }));
    openFirstRun(fetch);
    await paste(QR);
    expect(await screen.findByRole('button', { name: t('auth.logout') })).toBeInTheDocument();
    expect(fetch.calls[0]?.url).toBe(`${URL_OK}/pair`);
    expect(JSON.parse(fetch.calls[0]?.body ?? '{}')).toEqual({ code: 'ABCD2345' });
    expect(JSON.parse(localStorage.getItem('kilo.sync')!).token).toBe('mobile-token');
    // The phone shell: two tabs, no side navigation, no till or Gestion.
    expect(screen.getByTestId('mobile-shell')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: t('mobile.tab.reception') })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: t('mobile.tab.photos') })).toBeInTheDocument();
    for (const k of ['nav.sale', 'nav.closing', 'nav.prices', 'nav.settings'] as const) {
      expect(screen.queryByText(t(k))).not.toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole('button', { name: t('auth.logout') }));
    expect(await screen.findByTestId('mobile-scan')).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
  });

  it('keeps the session after a restart while the token is stored', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify({ url: URL_OK, ...GRANT }));
    window.location.hash = '#/sale';
    render(
      <App store={makeStore()} fetch={fakeFetch(() => new Error('down'))} requireIdentityChoice />,
    );
    expect(await screen.findByRole('button', { name: t('auth.logout') })).toBeInTheDocument();
    expect(await screen.findByTestId('mobile-shell')).toBeInTheDocument();
  });

  it('pairs from the pasted text on a device without BarcodeDetector (iOS), as mobile', async () => {
    delete win['BarcodeDetector'];
    const fetch = fakeFetch(() => ({ status: 200, json: GRANT }));
    openFirstRun(fetch);
    await screen.findByTestId('mobile-scan');
    expect(
      screen.queryByRole('button', { name: t('installer.mobile.scan') }),
    ).not.toBeInTheDocument();
    await paste(QR);
    expect(await screen.findByRole('button', { name: t('auth.logout') })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('kilo.sync')!).role).toBe('mobile');
  });

  it('states the wait after too many attempts', async () => {
    openFirstRun(fakeFetch(() => ({ status: 429 })));
    await paste(QR);
    expect(
      await screen.findByText(t('installer.mobile.error.locked', { minutes: 15 })),
    ).toBeInTheDocument();
  });

  it('refuses a /pair answer for another store than the QR, storing nothing', async () => {
    const fetch = fakeFetch(() => ({ status: 200, json: { ...GRANT, storeId: 'store-2' } }));
    openFirstRun(fetch);
    await paste(QR);
    expect(await screen.findByText(t('installer.mobile.error.storeMismatch'))).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
    expect(localStorage.getItem('kilo.identity')).toBeNull();
    expect(localStorage.getItem('kilo.mobileDeviceId')).toBeNull();
  });

  it('reports an expired or used code', async () => {
    const fetch = fakeFetch(() => ({ status: 400 }));
    openFirstRun(fetch);
    await paste(QR);
    expect(await screen.findByText(t('installer.mobile.error.invalid'))).toBeInTheDocument();
    expect(localStorage.getItem('kilo.sync')).toBeNull();
  });

  it('refuses an insecure URL without contacting the server', async () => {
    const fetch = fakeFetch(() => ({ status: 200, json: GRANT }));
    openFirstRun(fetch);
    await paste('kilo-setup:1?url=http%3A%2F%2Fexample.com&code=ABCD2345&store=store-1');
    expect(await screen.findByText(t('installer.mobile.error.insecure'))).toBeInTheDocument();
    expect(fetch.calls).toHaveLength(0);
  });

  it('refuses text that is not a Kilo setup code', async () => {
    const fetch = fakeFetch(() => ({ status: 200, json: GRANT }));
    openFirstRun(fetch);
    await paste('hello');
    expect(await screen.findByText(t('installer.mobile.error.payload'))).toBeInTheDocument();
    expect(fetch.calls).toHaveLength(0);
  });

  it('scans through a mocked camera and BarcodeDetector', async () => {
    const stop = vi.fn();
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop }] })) },
    });
    win['BarcodeDetector'] = class {
      async detect() {
        return [{ rawValue: QR }];
      }
    };
    window.HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
    const fetch = fakeFetch(() => ({ status: 200, json: GRANT }));
    openFirstRun(fetch);
    fireEvent.click(await screen.findByRole('button', { name: t('installer.mobile.scan') }));
    expect(await screen.findByRole('button', { name: t('auth.logout') })).toBeInTheDocument();
    expect(stop).toHaveBeenCalled();
    expect(fetch.calls[0]?.url).toBe(`${URL_OK}/pair`);
  });

  it('falls back to the text field when the camera is refused', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: {
        getUserMedia: vi.fn(async () => {
          throw new Error('denied');
        }),
      },
    });
    win['BarcodeDetector'] = class {
      async detect() {
        return [];
      }
    };
    openFirstRun(fakeFetch(() => ({ status: 200, json: GRANT })));
    fireEvent.click(await screen.findByRole('button', { name: t('installer.mobile.scan') }));
    expect(await screen.findByText(t('installer.mobile.error.camera'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('installer.mobile.paste'))).toBeInTheDocument();
  });

  it('shows the camera through CameraPreview and stops the tracks on cancel and on unmount', async () => {
    const stop = vi.fn();
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop }] })) },
    });
    win['BarcodeDetector'] = class {
      async detect() {
        return [];
      }
    };
    window.HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
    const view = openFirstRun(fakeFetch(() => ({ status: 200, json: GRANT })));
    fireEvent.click(await screen.findByRole('button', { name: t('installer.mobile.scan') }));
    expect(await screen.findByLabelText(t('installer.mobile.camera'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('installer.mobile.stop') }));
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole('button', { name: t('installer.mobile.scan') }));
    await screen.findByLabelText(t('installer.mobile.camera'));
    view.unmount();
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
  });
});
