import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Storefront } from '@kilo/core';
import { App } from './App';
import { DEMO_STOREFRONT } from './lib/demo';
import { resetFirstPage } from './components/PageTitle';
import { CART_STORAGE_KEY } from './lib/cart';

const CAPTION = 'Image générée par IA, non contractuelle';

const json = (body: unknown) =>
  Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);

/** The demo storefront with chosen products and offers carrying a server image. */
function storefront(generated: boolean): Storefront {
  const image = (id: string) => ({ imageId: `img-${id}`, imageGenerated: generated || undefined });
  return {
    ...DEMO_STOREFRONT,
    // One category and one pictured product, so every picture slot of the home depends on it alone.
    // The other basket items stay, without a picture, for the basket to be available.
    categories: DEMO_STOREFRONT.categories.filter((c) => c.id === 'Vrac salé'),
    products: DEMO_STOREFRONT.products
      .filter((p) => ['p-lentilles', 'p-carottes', 'p-poireaux', 'p-courges'].includes(p.id))
      .map((p) =>
        p.id === 'p-lentilles' ? { ...p, ...image(p.id) } : { ...p, imageId: undefined },
      ),
    offers: DEMO_STOREFRONT.offers
      .filter((o) => o.id !== 'o-panier-gouter')
      .map((o) => ({ ...o, ...image(o.id) })),
  };
}

function open(hash: string, generated: boolean) {
  window.location.hash = hash;
  const data = storefront(generated);
  const f = vi.fn((url: string) =>
    url === 'config.json' ? json({ apiBaseUrl: 'http://shop.test' }) : json(data),
  ) as unknown as typeof fetch;
  return render(<App fetchImpl={f} />);
}

const sources = (el: HTMLElement) =>
  [...el.querySelectorAll('img')].map((img) => img.getAttribute('src'));

const PRODUCT_SRC = 'http://shop.test/v1/public/images/img-p-lentilles';

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = '';
  resetFirstPage();
});
afterEach(cleanup);

describe('AI-generated pictures', () => {
  it('labels the product and offer cards of the home', async () => {
    open('', true);
    for (const id of ['product-card-p-lentilles', 'offer-card-o-panier-legumes']) {
      const card = await screen.findByTestId(id);
      expect(within(card).getByText(CAPTION)).toBeInTheDocument();
      expect(within(card).getByText('Image IA')).toBeInTheDocument();
    }
    expect(within(screen.getByTestId('offer-card-o-fruits')).getByText(CAPTION)).toBeVisible();
  });

  it('keeps a generated product picture out of the slots that cannot label it', async () => {
    const { container } = open('', true);
    await screen.findByTestId('product-card-p-lentilles');
    // Only the product card: not the hero plates, the category tile or the stories.
    expect(sources(container).filter((s) => s === PRODUCT_SRC)).toHaveLength(1);
  });

  it('feeds a personal photo to those slots, with no label anywhere', async () => {
    const { container } = open('', false);
    await screen.findByTestId('product-card-p-lentilles');
    expect(sources(container).filter((s) => s === PRODUCT_SRC).length).toBeGreaterThan(1);
    expect(screen.queryByText(CAPTION)).not.toBeInTheDocument();
  });

  it.each([
    ['#/produit/p-lentilles'],
    ['#/offre/o-panier-legumes'],
    ['#/offre/o-fruits'],
    ['#/categorie/all'],
  ])('labels %s when generated, and not with a personal photo', async (hash) => {
    open(hash, true);
    expect((await screen.findAllByText(CAPTION)).length).toBeGreaterThan(0);
    cleanup();
    resetFirstPage();
    open(hash, false);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(CAPTION)).not.toBeInTheDocument();
  });

  it.each([
    ['p:p-lentilles', 'p-lentilles'],
    ['o:o-panier-legumes', 'o-panier-legumes'],
  ])('cart line %s shows the personal photo only', async (key, id) => {
    const kind = key.startsWith('p:') ? 'product' : 'offer';
    const line = { key, kind, id, name: 'x', quantity: 1, weight: 500 };
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ v: 1, lines: [line] }));
    open('#/panier', true);
    expect(sources(await screen.findByTestId(`cart-line-${key}`))).toEqual([]);
    cleanup();
    resetFirstPage();
    open('#/panier', false);
    expect(sources(await screen.findByTestId(`cart-line-${key}`))).toEqual([
      `http://shop.test/v1/public/images/img-${id}`,
    ]);
  });
});
