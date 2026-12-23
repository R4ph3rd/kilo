import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryEventStore } from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { burst, CLOCK } from '../../test/helpers';
import { managerKilo, seedPos, type PosSeed } from '../../test/pos';
import { browserEnv, resizeSeam, type CanvasLike, type ResizeEnv } from '../storefront/imageUpload';
import { onCameraScan, publishCameraScan } from '../receiving/cameraScanBus';

const URL_OK = 'https://sync.example.test';
const GRANT = {
  url: URL_OK,
  storeId: 'store-1',
  deviceId: 'mobile-abc',
  token: 'mobile-token',
  role: 'mobile',
};
const win = window as unknown as Record<string, unknown>;
const down = (async () => {
  throw new Error('down');
}) as never;

let store: MemoryEventStore;
let seed: PosSeed;
let kilo: ReturnType<typeof managerKilo>;

beforeEach(async () => {
  localStorage.clear();
  win['Capacitor'] = {};
  window.location.hash = '#/sale';
  store = new MemoryEventStore({ storeId: 'store-1', deviceId: 'mobile-abc' });
  kilo = managerKilo(store);
  seed = await seedPos(kilo);
});
afterEach(() => {
  localStorage.clear();
  delete win['Capacitor'];
  vi.unstubAllGlobals();
  resizeSeam.env = browserEnv;
});

function stubResize() {
  const env: ResizeEnv = {
    decode: async () => ({ width: 2400, height: 1600, source: {} }),
    createCanvas: () =>
      ({
        width: 1,
        height: 1,
        getContext: () => ({
          drawImage: () => undefined,
          fillRect: () => undefined,
          fillStyle: '',
        }),
        toBlob: (done: (b: Blob | null) => void) =>
          done(new Blob(['jpeg'], { type: 'image/jpeg' })),
      }) as unknown as CanvasLike,
    ground: () => '',
  };
  resizeSeam.env = env;
}

async function openPaired() {
  localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
  render(<App store={store} clock={CLOCK} fetch={down} requireIdentityChoice />);
  await screen.findByTestId('mobile-shell');
}

async function openPhotos() {
  await openPaired();
  await userEvent.click(screen.getByRole('tab', { name: t('mobile.tab.photos') }));
  await screen.findByTestId('mobile-photos');
}

async function chooseTomates() {
  await userEvent.type(
    await screen.findByRole('searchbox', { name: t('mobile.photos.search') }),
    'tomates',
  );
  await userEvent.click(await screen.findByRole('button', { name: 'Tomates grappe' }));
  await screen.findByTestId('mobile-photo-product');
}

const pickPhoto = () =>
  userEvent.upload(
    screen.getByLabelText(t('mobile.photos.take')),
    new File(['x'], 'photo.png', { type: 'image/png' }),
  );

describe('mobile shell', () => {
  it('unpaired: a single pairing screen, never the installer, SideNav or till', async () => {
    render(<App store={store} clock={CLOCK} fetch={down} requireIdentityChoice />);
    expect(await screen.findByTestId('mobile-pairing')).toBeInTheDocument();
    expect(screen.getByTestId('mobile-scan')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByText(t('installer.open'))).not.toBeInTheDocument();
    expect(screen.queryByText(t('auth.firstRun.title'))).not.toBeInTheDocument();
  });

  it('paired: two tabs, logout, and nothing of the desktop app', async () => {
    await openPaired();
    expect(screen.getByRole('tab', { name: t('mobile.tab.reception') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: t('mobile.tab.photos') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('auth.logout') })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByText(t('nav.sale'))).not.toBeInTheDocument();
    expect(await screen.findByTestId('mobile-reception')).toBeInTheDocument();
  });

  it('a mobile-paired identity gets the shell outside Capacitor too', async () => {
    delete win['Capacitor'];
    await openPaired();
    expect(screen.getByTestId('mobile-shell')).toBeInTheDocument();
  });

  it('is not used outside the mobile app', async () => {
    delete win['Capacitor'];
    render(<App store={store} clock={CLOCK} fetch={down} requireIdentityChoice />);
    expect(await screen.findByText(t('auth.firstRun.title'))).toBeInTheDocument();
    expect(screen.queryByTestId('mobile-shell')).not.toBeInTheDocument();
  });
});

describe('Réception tab', () => {
  it('says a delivery must be open when a camera code arrives with none', async () => {
    await openPaired();
    // The manual entry stands in for the camera: same path.
    await userEvent.type(screen.getByLabelText(t('mobile.scan.manual')), 'ORDER-1{Enter}');
    expect(await screen.findByText(t('mobile.reception.noDelivery'))).toBeInTheDocument();
  });

  it('camera codes reach the open delivery handler', () => {
    const seen: string[] = [];
    expect(publishCameraScan('X')).toBe(false);
    const off = onCameraScan((raw) => seen.push(raw));
    expect(publishCameraScan('3017620422003')).toBe(true);
    off();
    expect(seen).toEqual(['3017620422003']);
    expect(publishCameraScan('X')).toBe(false);
  });
});

describe('Photos produits tab', () => {
  it('resizes, uploads with the mobile token, then saves the photo on the product', async () => {
    stubResize();
    const fetch = vi.fn(async () => ({ status: 201, json: async () => ({ imageId: 'img-7' }) }));
    vi.stubGlobal('fetch', fetch);
    await openPhotos();
    await chooseTomates();
    await pickPhoto();
    expect(await screen.findByText(t('mobile.photos.preview'))).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: t('mobile.photos.send') }));
    expect(
      await screen.findByText(t('mobile.photos.sent', { name: 'Tomates grappe' })),
    ).toBeInTheDocument();
    const [url, init] = fetch.mock.calls[0] as unknown as [
      string,
      { headers: Record<string, string> },
    ];
    expect(url).toBe(`${URL_OK}/v1/storefront/images`);
    expect(init.headers.authorization).toBe('Bearer mobile-token');
    await waitFor(async () => expect(await kilo.queries.productPhoto(seed.tomates)).toBe('img-7'));
  });

  it('offline: says so, keeps the photo, and a retry sends it', async () => {
    stubResize();
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue({ status: 201, json: async () => ({ imageId: 'img-8' }) });
    vi.stubGlobal('fetch', fetch);
    await openPhotos();
    await chooseTomates();
    await pickPhoto();
    await userEvent.click(await screen.findByRole('button', { name: t('mobile.photos.send') }));
    expect(await screen.findByText(t('mobile.photos.err.offline'))).toBeInTheDocument();
    expect(await kilo.queries.productPhoto(seed.tomates)).toBeUndefined();
    await userEvent.click(screen.getByRole('button', { name: t('mobile.photos.retry') }));
    expect(
      await screen.findByText(t('mobile.photos.sent', { name: 'Tomates grappe' })),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(2);
    await waitFor(async () => expect(await kilo.queries.productPhoto(seed.tomates)).toBe('img-8'));
  });

  it('a scanned barcode selects its product', async () => {
    await openPhotos();
    await screen.findByTestId('camera-scanner');
    await waitFor(() => {
      burst('3017620422003');
      expect(screen.getByTestId('mobile-photo-product')).toBeInTheDocument();
    });
    expect(screen.getByText('Lentilles vertes 500 g')).toBeInTheDocument();
  });

  it('an unknown code is said, not guessed', async () => {
    await openPhotos();
    await userEvent.type(screen.getByLabelText(t('mobile.scan.manual')), '9999999999999{Enter}');
    expect(await screen.findByText(t('mobile.photos.unknown'))).toBeInTheDocument();
    expect(screen.queryByTestId('mobile-photo-product')).not.toBeInTheDocument();
  });
});
