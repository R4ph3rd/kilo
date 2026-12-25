import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { MANAGER, makeStore } from '../../test/helpers';
import { CASHIER, makeRig, renderPos, type Rig } from '../../test/pos';
import { resizeSeam, browserEnv, type CanvasLike, type ResizeEnv } from './imageUpload';

const URL_OK = 'https://sync.example.test';
const GRANT = { url: URL_OK, storeId: 'store-1', deviceId: 'register-1', token: 'secret-token' };
const down = (async () => {
  throw new Error('down');
}) as never;

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  resizeSeam.env = browserEnv;
});

const open = (sub = 'management/storefront') => renderPos(rig, sub);
const tab = async (name: string) => {
  await userEvent.click(await screen.findByRole('button', { name }));
};
const online = (id: string) =>
  rig.kilo.queries.storefrontProducts().then((r) => r.find((p) => p.productId === id)!);

describe('Gestion > Boutique en ligne: access and tabs', () => {
  it('is a section of Gestion with Produits, Bannières, Offres, Retrait and Aperçu', async () => {
    open('management');
    await userEvent.click(
      await screen.findByRole('button', { name: t('management.section.storefront') }),
    );
    for (const k of ['products', 'banners', 'offers', 'pickup', 'preview'])
      expect(screen.getByRole('button', { name: t(`storefront.tab.${k}`) })).toBeInTheDocument();
    expect(await screen.findByTestId('storefront-products')).toBeInTheDocument();
  });
  it('is closed to a cashier', async () => {
    renderPos(rig, 'management/storefront', CASHIER);
    await screen.findByRole('heading', { name: t('auth.denied.title') });
    expect(screen.queryByTestId('storefront')).toBeNull();
  });
});

describe('Produits', () => {
  it('publishes a product, shows the online price and availability, and confirms under the switch', async () => {
    open();
    const sw = await screen.findByRole('switch', {
      name: t('storefront.products.publishOne', { name: 'Lentilles vertes 500 g' }),
    });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(sw);
    expect(await screen.findByText(t('storefront.products.published'))).toBeInTheDocument();
    await waitFor(async () =>
      expect((await online(rig.seed.lentilles)).settings.published).toBe(true),
    );
    // What the customer sees, read-only: price per piece and availability.
    const row = screen.getByRole('row', { name: /Lentilles vertes 500 g/ });
    await waitFor(() => expect(within(row).getByText(/2,50/)).toBeInTheDocument());
    expect(within(row).getByText(t('storefront.availability.in_stock'))).toBeInTheDocument();
    // The confirmation goes away by itself.
    await waitFor(() => expect(screen.queryByText(t('storefront.products.published'))).toBeNull(), {
      timeout: 4000,
    });
    // Unpublishing is another event, nothing is deleted.
    await userEvent.click(
      screen.getByRole('switch', {
        name: t('storefront.products.publishOne', { name: 'Lentilles vertes 500 g' }),
      }),
    );
    await waitFor(async () =>
      expect((await online(rig.seed.lentilles)).settings.published).toBe(false),
    );
  });

  it('filters by name, category and published only', async () => {
    await rig.kilo.saveProductOnline({ productId: rig.seed.tomates, published: true });
    open();
    await screen.findByText('Riz basmati');
    await userEvent.type(
      screen.getByRole('searchbox', { name: t('storefront.products.search') }),
      'tomat',
    );
    expect(screen.queryByText('Riz basmati')).toBeNull();
    expect(screen.getByText('Tomates grappe')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('searchbox', { name: t('storefront.products.search') }));
    await userEvent.selectOptions(screen.getByLabelText(t('storefront.products.category')), 'Vrac');
    expect(screen.queryByText('Tomates grappe')).toBeNull();
    expect(screen.getByText('Riz basmati')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(t('storefront.products.category')), '');
    await userEvent.click(
      screen.getByRole('button', { name: t('storefront.products.onlyPublished') }),
    );
    expect(screen.queryByText('Riz basmati')).toBeNull();
    expect(screen.getByText('Tomates grappe')).toBeInTheDocument();
  });

  it('publishes a whole shelf at once', async () => {
    open();
    await screen.findByText('Riz basmati');
    await userEvent.selectOptions(
      screen.getByLabelText(t('storefront.products.category')),
      'Légumes',
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: t('storefront.products.publishShelf', { category: 'Légumes' }),
      }),
    );
    expect(
      await screen.findByText(t('storefront.products.bulkDone', { count: 1 })),
    ).toBeInTheDocument();
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.published).toBe(true),
    );
    expect((await online(rig.seed.riz)).settings.published).toBe(false);
  });

  it('edits rank, featured and description, with a counter and a limit of 500 characters', async () => {
    open();
    await userEvent.click(
      await screen.findByRole('button', {
        name: t('storefront.products.editOne', { name: 'Tomates grappe' }),
      }),
    );
    const editor = await screen.findByTestId('product-editor');
    const box = within(editor).getByLabelText(t('storefront.products.description'));
    expect(box).toHaveAttribute('maxlength', '500');
    await userEvent.click(box);
    await userEvent.paste('x'.repeat(600));
    expect((box as HTMLInputElement).value).toHaveLength(500);
    expect(
      within(editor).getByText(t('storefront.counter', { count: 500, max: 500 })),
    ).toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.type(box, 'Tomates du jardin');
    expect(
      within(editor).getByText(t('storefront.counter', { count: 17, max: 500 })),
    ).toBeInTheDocument();
    await userEvent.type(within(editor).getByLabelText(t('storefront.products.rank')), 'abc');
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.products.save') }),
    );
    expect(await within(editor).findByText(t('storefront.products.rankError'))).toBeInTheDocument();
    await userEvent.clear(within(editor).getByLabelText(t('storefront.products.rank')));
    await userEvent.type(within(editor).getByLabelText(t('storefront.products.rank')), '3');
    await userEvent.click(
      within(editor).getByRole('switch', { name: t('storefront.products.featured') }),
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.products.save') }),
    );
    expect(
      await within(editor).findByText(t('storefront.products.saved', { name: 'Tomates grappe' })),
    ).toBeInTheDocument();
    const s = (await online(rig.seed.tomates)).settings;
    expect(s).toMatchObject({ description: 'Tomates du jardin', sortRank: 3, featured: true });
    expect(s.published).toBe(false);
  });
});

describe('Photos', () => {
  const stubResize = (): ResizeEnv => {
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
    return env;
  };
  const answer = (status: number, body: unknown = {}) => {
    const fn = vi.fn(async () => ({ status, json: async () => body }));
    vi.stubGlobal('fetch', fn);
    return fn;
  };
  const openPaired = async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    window.location.hash = '#/management/storefront';
    render(
      <App store={rig.store} initialUser={MANAGER} fetch={down} device={rig.store.deviceId} />,
    );
    await userEvent.click(
      await screen.findByRole('button', {
        name: t('storefront.products.editOne', { name: 'Tomates grappe' }),
      }),
    );
    return screen.findByTestId('product-editor');
  };
  const pickFile = (editor: HTMLElement, type = 'image/png') =>
    userEvent.upload(
      within(editor).getByLabelText(t('storefront.image.choose')),
      new File(['x'], 'photo.png', { type }),
    );

  it('resizes, uploads with the device token, previews from the public URL, saves, then removes the reference', async () => {
    stubResize();
    const fetch = answer(201, { imageId: 'img-42' });
    const editor = await openPaired();
    await pickFile(editor);
    expect(await within(editor).findByText(t('storefront.image.uploaded'))).toBeInTheDocument();
    const [url, init] = (fetch.mock.calls as unknown as [string][]).find(([u]) =>
      u.endsWith('/v1/storefront/images'),
    ) as unknown as [string, { headers: Record<string, string> }];
    expect(url).toBe(`${URL_OK}/v1/storefront/images`);
    expect(init.headers.authorization).toBe('Bearer secret-token');
    expect(within(editor).getByRole('img', { name: 'Tomates grappe' })).toHaveAttribute(
      'src',
      `${URL_OK}/v1/public/images/img-42`,
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.products.save') }),
    );
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.imageId).toBe('img-42'),
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.image.remove') }),
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.products.save') }),
    );
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.imageId).toBeUndefined(),
    );
  });

  it('removes a phone photo with « Retirer la photo » then Enregistrer, and a plain save keeps it', async () => {
    await rig.kilo.setProductPhoto({ productId: rig.seed.tomates, imageId: 'phone-1' });
    const editor = await openPaired();
    const save = () =>
      userEvent.click(within(editor).getByRole('button', { name: t('storefront.products.save') }));
    // A save that does not touch the image keeps the phone photo.
    await save();
    await within(editor).findByText(t('storefront.products.saved', { name: 'Tomates grappe' }));
    expect((await online(rig.seed.tomates)).settings.imageId).toBe('phone-1');
    // Removing then saving leaves the product without image.
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.image.remove') }),
    );
    await save();
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.imageId).toBeUndefined(),
    );
  });

  it('does not resend an old image removal on a later save of the same editor session', async () => {
    await rig.kilo.setProductPhoto({ productId: rig.seed.tomates, imageId: 'phone-1' });
    const editor = await openPaired();
    const save = () =>
      userEvent.click(within(editor).getByRole('button', { name: t('storefront.products.save') }));
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.image.remove') }),
    );
    await save();
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.imageId).toBeUndefined(),
    );
    await rig.kilo.setProductPhoto({ productId: rig.seed.tomates, imageId: 'phone-5' });
    await userEvent.type(within(editor).getByLabelText(t('storefront.products.description')), 'x');
    await save();
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.description).toContain('x'),
    );
    expect((await online(rig.seed.tomates)).settings.imageId).toBe('phone-5');
  });

  it('does not resend an old image pick on a later save with nothing changed', async () => {
    stubResize();
    answer(201, { imageId: 'desk-1' });
    const editor = await openPaired();
    const save = () =>
      userEvent.click(within(editor).getByRole('button', { name: t('storefront.products.save') }));
    await pickFile(editor);
    await within(editor).findByText(t('storefront.image.uploaded'));
    await save();
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.imageId).toBe('desk-1'),
    );
    await rig.kilo.setProductPhoto({ productId: rig.seed.tomates, imageId: 'phone-9' });
    await save();
    await new Promise((r) => setTimeout(r, 50));
    expect((await online(rig.seed.tomates)).settings.imageId).toBe('phone-9');
  });

  it('keeps a phone photo that arrives after the editor opened when saving without touching the image', async () => {
    const editor = await openPaired();
    await rig.kilo.setProductPhoto({ productId: rig.seed.tomates, imageId: 'phone-2' });
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.products.save') }),
    );
    await within(editor).findByText(t('storefront.products.saved', { name: 'Tomates grappe' }));
    expect((await online(rig.seed.tomates)).settings.imageId).toBe('phone-2');
  });

  it('does not overwrite a newer phone photo when publishing', async () => {
    await rig.kilo.setProductPhoto({ productId: rig.seed.tomates, imageId: 'phone-3' });
    await openPaired();
    await rig.kilo.setProductPhoto({ productId: rig.seed.tomates, imageId: 'phone-4' });
    await userEvent.click(
      screen.getByRole('switch', {
        name: t('storefront.products.publishOne', { name: 'Tomates grappe' }),
      }),
    );
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.published).toBe(true),
    );
    expect((await online(rig.seed.tomates)).settings.imageId).toBe('phone-4');
  });

  it.each([
    [403, 'forbidden'],
    [413, 'too_large'],
    [415, 'unsupported'],
    [429, 'rate_limited'],
  ])('shows a French message for a %i answer', async (status, reason) => {
    stubResize();
    answer(status, { error: 'x' });
    const editor = await openPaired();
    await pickFile(editor);
    expect(
      await within(editor).findByText(t(`storefront.image.err.${reason}`)),
    ).toBeInTheDocument();
    expect(within(editor).queryByText(t('storefront.image.uploaded'))).toBeNull();
  });

  it('says the server is unreachable when offline, and the rest of the form still saves', async () => {
    stubResize();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const editor = await openPaired();
    await pickFile(editor);
    expect(await within(editor).findByText(t('storefront.image.err.offline'))).toBeInTheDocument();
    await userEvent.type(
      within(editor).getByLabelText(t('storefront.products.description')),
      'Sans photo',
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.products.save') }),
    );
    await waitFor(async () =>
      expect((await online(rig.seed.tomates)).settings.description).toBe('Sans photo'),
    );
  });

  it('refuses a device that is not paired, and a file that cannot be read', async () => {
    const fetch = answer(201, { imageId: 'never' });
    stubResize();
    open();
    await userEvent.click(
      await screen.findByRole('button', {
        name: t('storefront.products.editOne', { name: 'Tomates grappe' }),
      }),
    );
    const editor = await screen.findByTestId('product-editor');
    await pickFile(editor);
    expect(await within(editor).findByText(t('storefront.image.err.unpaired'))).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    resizeSeam.env = { ...stubResize(), decode: async () => Promise.reject(new Error('bad')) };
    await pickFile(editor);
    expect(
      await within(editor).findByText(t('storefront.image.err.unsupported')),
    ).toBeInTheDocument();
  });
});

describe('Bannières', () => {
  it('creates a banner (Paris time stored as UTC), then edits and retires it with a confirmation', async () => {
    open();
    await tab(t('storefront.tab.banners'));
    expect(await screen.findByText(t('storefront.banners.empty.title'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('storefront.banners.new') }));
    const editor = await screen.findByTestId('banner-editor');
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.banners.save') }),
    );
    expect(await within(editor).findByText(t('storefront.banners.err.title'))).toBeInTheDocument();
    await userEvent.type(
      within(editor).getByLabelText(t('storefront.banners.title')),
      'Soldes de janvier',
    );
    await userEvent.type(
      within(editor).getByLabelText(t('storefront.banners.text')),
      'Jusqu’à moins 20 %',
    );
    fireEvent.change(within(editor).getByLabelText(t('storefront.period.from')), {
      target: { value: '2026-01-10T09:30' },
    });
    fireEvent.change(within(editor).getByLabelText(t('storefront.period.to')), {
      target: { value: '2026-01-05T09:00' },
    });
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.banners.save') }),
    );
    expect(await within(editor).findByText(t('storefront.banners.err.period'))).toBeInTheDocument();
    fireEvent.change(within(editor).getByLabelText(t('storefront.period.to')), {
      target: { value: '2026-01-20T18:00' },
    });
    // Link to a shelf.
    await userEvent.selectOptions(
      within(editor).getByLabelText(t('storefront.banners.link')),
      'category',
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.banners.save') }),
    );
    expect(await within(editor).findByText(t('storefront.banners.err.target'))).toBeInTheDocument();
    await userEvent.selectOptions(
      within(editor).getByLabelText(t('storefront.banners.target.category')),
      'Vrac',
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.banners.save') }),
    );
    expect(
      await screen.findByText(t('storefront.banners.saved', { title: 'Soldes de janvier' })),
    ).toBeInTheDocument();
    const [b] = await rig.kilo.queries.storefrontBanners();
    expect(b).toMatchObject({
      title: 'Soldes de janvier',
      startsAt: '2026-01-10T08:30:00.000Z',
      endsAt: '2026-01-20T17:00:00.000Z',
      link: { kind: 'category', targetId: 'Vrac' },
      active: true,
    });

    // Edit.
    await userEvent.click(
      await screen.findByRole('button', {
        name: t('storefront.banners.editOne', { title: 'Soldes de janvier' }),
      }),
    );
    const again = await screen.findByTestId('banner-editor');
    expect(within(again).getByLabelText(t('storefront.period.from'))).toHaveValue(
      '2026-01-10T09:30',
    );
    await userEvent.clear(within(again).getByLabelText(t('storefront.banners.title')));
    await userEvent.type(within(again).getByLabelText(t('storefront.banners.title')), 'Soldes');
    await userEvent.click(
      within(again).getByRole('button', { name: t('storefront.banners.save') }),
    );
    await waitFor(async () =>
      expect((await rig.kilo.queries.storefrontBanners())[0]!.title).toBe('Soldes'),
    );

    // Retire: confirmation first, nothing deleted.
    await userEvent.click(
      await screen.findByRole('button', {
        name: t('storefront.banners.retireOne', { title: 'Soldes' }),
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: t('common.cancel') }));
    expect((await rig.kilo.queries.storefrontBanners()).length).toBe(1);
    await userEvent.click(
      screen.getByRole('button', { name: t('storefront.banners.retireOne', { title: 'Soldes' }) }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('storefront.retire'),
      }),
    );
    expect(
      await screen.findByText(t('storefront.banners.retired', { title: 'Soldes' })),
    ).toBeInTheDocument();
    expect(await rig.kilo.queries.storefrontBanners()).toEqual([]);
    expect((await rig.kilo.queries.storefrontBanners({ includeRemoved: true }))[0]!.removed).toBe(
      true,
    );
    // The filter shows retired banners again.
    expect(screen.queryByText(t('storefront.banners.state.removed'))).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: t('storefront.banners.showRemoved') }),
    );
    expect(await screen.findByText(t('storefront.banners.state.removed'))).toBeInTheDocument();
  });
});

describe('Offres', () => {
  const addItem = async (editor: HTMLElement, name: string, qty: string) => {
    await userEvent.selectOptions(
      within(editor).getByLabelText(t('storefront.offers.addProduct')),
      name,
    );
    await userEvent.click(within(editor).getByRole('button', { name: t('storefront.offers.add') }));
    await userEvent.type(
      await within(editor)
        .findByLabelText(t('storefront.offers.qtyGrams', { name }))
        .catch(() => within(editor).getByLabelText(t('storefront.offers.qtyPieces', { name }))),
      qty,
    );
  };
  const newOffer = async () => {
    open();
    await tab(t('storefront.tab.offers'));
    await userEvent.click(await screen.findByRole('button', { name: t('storefront.offers.new') }));
    return screen.findByTestId('offer-editor');
  };

  it('shows the provisional hint: offers are displayed online only (D7)', async () => {
    open();
    await tab(t('storefront.tab.offers'));
    expect(await screen.findByTestId('provisional-m8d7')).toHaveTextContent(t('provisional.m8d7'));
  });

  it('creates a basket: shows the regular price and the saving, stores grams and milli-units', async () => {
    const editor = await newOffer();
    await userEvent.type(
      within(editor).getByLabelText(t('storefront.offers.title')),
      'Panier du marché',
    );
    await addItem(editor, 'Lentilles vertes 500 g', '3');
    await addItem(editor, 'Tomates grappe', '500');
    // 3 x 2,50 + 0,5 kg x 4,00 = 9,50
    await waitFor(() => expect(within(editor).getByText(/9,50/)).toBeInTheDocument());
    await userEvent.type(within(editor).getByLabelText(t('storefront.offers.price')), '7,60');
    expect(
      within(editor).getByText(t('storefront.offers.savingValue', { percent: 20 })),
    ).toBeInTheDocument();
    expect(within(editor).queryByTestId('margin-warning')).toBeNull();
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.save') }),
    );
    expect(
      await screen.findByText(t('storefront.offers.saved', { title: 'Panier du marché' })),
    ).toBeInTheDocument();
    const [o] = await rig.kilo.queries.storefrontOffers();
    expect(o).toMatchObject({
      kind: 'basket',
      title: 'Panier du marché',
      priceTtcMicros: 7_600_000,
      items: [
        { productId: rig.seed.lentilles, quantity: 3000 },
        { productId: rig.seed.tomates, quantity: 500 },
      ],
    });
  });

  it('validates a basket: items, quantity and price', async () => {
    const editor = await newOffer();
    await userEvent.type(within(editor).getByLabelText(t('storefront.offers.title')), 'Vide');
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.save') }),
    );
    expect(await within(editor).findByText(t('storefront.offers.err.items'))).toBeInTheDocument();
    await addItem(editor, 'Lentilles vertes 500 g', '0');
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.save') }),
    );
    expect(
      await within(editor).findByText(t('storefront.offers.err.quantity')),
    ).toBeInTheDocument();
    await userEvent.clear(
      within(editor).getByLabelText(
        t('storefront.offers.qtyPieces', { name: 'Lentilles vertes 500 g' }),
      ),
    );
    await userEvent.type(
      within(editor).getByLabelText(
        t('storefront.offers.qtyPieces', { name: 'Lentilles vertes 500 g' }),
      ),
      '2',
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.save') }),
    );
    expect(await within(editor).findByText(t('storefront.offers.err.price'))).toBeInTheDocument();
    expect(await rig.kilo.queries.storefrontOffers()).toEqual([]);
  });

  it('warns, without blocking, when the basket price pushes the margin under the target', async () => {
    const editor = await newOffer();
    await userEvent.type(within(editor).getByLabelText(t('storefront.offers.title')), 'Prix cassé');
    await addItem(editor, 'Lentilles vertes 500 g', '3');
    await userEvent.type(within(editor).getByLabelText(t('storefront.offers.price')), '3,00');
    expect(await within(editor).findByTestId('margin-warning')).toHaveTextContent(
      t('storefront.offers.marginWarn.basket'),
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.save') }),
    );
    await waitFor(async () => expect((await rig.kilo.queries.storefrontOffers()).length).toBe(1));
  });

  it('creates a percent promo on a whole shelf; validates the percentage; warns on the margin', async () => {
    const editor = await newOffer();
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.kind.percent') }),
    );
    await userEvent.type(
      within(editor).getByLabelText(t('storefront.offers.title')),
      'Épicerie -50',
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.save') }),
    );
    expect(
      await within(editor).findByText(t('storefront.offers.err.products')),
    ).toBeInTheDocument();
    await userEvent.selectOptions(
      within(editor).getByLabelText(t('storefront.offers.addCategory')),
      'Épicerie',
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.addShelf') }),
    );
    expect(
      within(editor).getByRole('button', {
        name: t('storefront.offers.removeItem', { name: 'Lentilles vertes 500 g' }),
      }),
    ).toBeInTheDocument();
    for (const bad of ['', '0', '95', 'abc']) {
      const field = within(editor).getByLabelText(t('storefront.offers.percent'));
      await userEvent.clear(field);
      if (bad) await userEvent.type(field, bad);
      await userEvent.click(
        within(editor).getByRole('button', { name: t('storefront.offers.save') }),
      );
      expect(
        await within(editor).findByText(t('storefront.offers.err.percent')),
      ).toBeInTheDocument();
    }
    expect(await rig.kilo.queries.storefrontOffers()).toEqual([]);
    const field = within(editor).getByLabelText(t('storefront.offers.percent'));
    await userEvent.clear(field);
    await userEvent.type(field, '10');
    expect(within(editor).queryByTestId('margin-warning')).toBeNull();
    await userEvent.clear(field);
    await userEvent.type(field, '50');
    expect(await within(editor).findByTestId('margin-warning')).toHaveTextContent(
      'Lentilles vertes 500 g',
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: t('storefront.offers.save') }),
    );
    await waitFor(async () =>
      expect((await rig.kilo.queries.storefrontOffers())[0]).toMatchObject({
        kind: 'percent',
        percentBps: 5000,
        productIds: [rig.seed.lentilles],
      }),
    );
  });

  it('retires an offer after a confirmation', async () => {
    await rig.kilo.saveOffer({
      kind: 'percent',
      title: 'Promo riz',
      productIds: [rig.seed.riz],
      percentBps: 1000,
      validFrom: '2026-01-01T00:00:00.000Z',
      validTo: '2099-01-01T00:00:00.000Z',
    });
    open();
    await tab(t('storefront.tab.offers'));
    await userEvent.click(
      await screen.findByRole('button', {
        name: t('storefront.offers.retireOne', { title: 'Promo riz' }),
      }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('storefront.retire'),
      }),
    );
    expect(
      await screen.findByText(t('storefront.offers.retired', { title: 'Promo riz' })),
    ).toBeInTheDocument();
    expect(await rig.kilo.queries.storefrontOffers()).toEqual([]);
    expect(await rig.kilo.queries.storefrontOffers({ includeRemoved: true })).toHaveLength(1);
  });
});

describe('Retrait', () => {
  it('prefills the name from the store settings, then saves the pickup info', async () => {
    open();
    await tab(t('storefront.tab.pickup'));
    const name = await screen.findByLabelText(/Nom du magasin affiché/);
    expect(name).toHaveValue('Épicerie du Marché');
    expect(screen.getByText(t('storefront.pickup.prefilled'))).toBeInTheDocument();
    await userEvent.type(
      screen.getByLabelText(t('storefront.pickup.address')),
      '12 rue des Halles, Lyon',
    );
    await userEvent.type(screen.getByLabelText(t('storefront.pickup.phone')), '04 78 00 00 00');
    await userEvent.type(screen.getByLabelText(t('storefront.pickup.hours')), 'Mar-Sam 9h-19h');
    await userEvent.type(
      screen.getByLabelText(t('storefront.pickup.instructions')),
      'Sonnez à l’entrée',
    );
    await userEvent.click(screen.getByRole('button', { name: t('storefront.pickup.save') }));
    expect(await screen.findByText(t('storefront.pickup.saved'))).toBeInTheDocument();
    expect(await rig.kilo.queries.storefrontPickup()).toEqual({
      storeName: 'Épicerie du Marché',
      address: '12 rue des Halles, Lyon',
      phone: '04 78 00 00 00',
      hours: 'Mar-Sam 9h-19h',
      pickupInstructions: 'Sonnez à l’entrée',
    });
  });

  it('requires a store name', async () => {
    open();
    await tab(t('storefront.tab.pickup'));
    const name = await screen.findByLabelText(/Nom du magasin affiché/);
    await userEvent.clear(name);
    await userEvent.click(screen.getByRole('button', { name: t('storefront.pickup.save') }));
    expect(await screen.findByText(t('storefront.pickup.err.storeName'))).toBeInTheDocument();
    expect(await rig.kilo.queries.storefrontPickup()).toBeNull();
  });
});

describe('Aperçu', () => {
  it('shows the store link, copies it, opens it, and explains the network and the next version', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    window.location.hash = '#/management/storefront';
    render(<App store={makeStore()} initialUser={MANAGER} fetch={down} />);
    await userEvent.click(await screen.findByRole('button', { name: t('storefront.tab.preview') }));
    expect(await screen.findByTestId('storefront-url')).toHaveValue(`${URL_OK}/boutique/`);
    expect(screen.getByText(t('storefront.preview.network'))).toBeInTheDocument();
    expect(screen.getByTestId('provisional-m8d2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('storefront.preview.copy') }));
    expect(writeText).toHaveBeenCalledWith(`${URL_OK}/boutique/`);
    expect(await screen.findByText(t('storefront.preview.copied'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('storefront.preview.open') }));
    expect(opened).toHaveBeenCalledWith(`${URL_OK}/boutique/`, '_blank', 'noopener');
    opened.mockRestore();
  });

  it('says so when the device is not paired', async () => {
    open();
    await tab(t('storefront.tab.preview'));
    expect(await screen.findByText(t('storefront.preview.unpaired'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('storefront.preview.open') })).toBeNull();
  });
});
