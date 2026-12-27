import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Storefront } from '@kilo/core';
import { App } from './App';
import { DEMO_STOREFRONT } from './lib/demo';
import { resetFirstPage } from './components/PageTitle';
import { CART_STORAGE_KEY } from './lib/cart';

const PHOTOS_SENTENCE = /sont générées par intelligence artificielle/;

const json = (body: unknown) =>
  Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);

/** The demo storefront with chosen products and offers carrying a server image. */
function storefront(generated: boolean, pictured = ['p-lentilles']): Storefront {
  const image = (id: string) => ({ imageId: `img-${id}`, imageGenerated: generated || undefined });
  return {
    ...DEMO_STOREFRONT,
    // One category and one pictured product, so every picture slot of the home depends on it alone.
    // The other basket items stay, without a picture, for the basket to be available.
    categories: DEMO_STOREFRONT.categories.filter((c) => c.id === 'Vrac salé'),
    products: DEMO_STOREFRONT.products
      .filter((p) => ['p-lentilles', 'p-carottes', 'p-poireaux', 'p-courges'].includes(p.id))
      .map((p) =>
        pictured.includes(p.id)
          ? { ...p, ...image(p.id) }
          : { ...p, imageId: undefined, imageGenerated: undefined },
      ),
    offers: DEMO_STOREFRONT.offers
      .filter((o) => o.id !== 'o-panier-gouter')
      .map((o) => ({ ...o, ...image(o.id) })),
  };
}

function open(hash: string, generated: boolean, pictured?: string[]) {
  window.location.hash = hash;
  const data = storefront(generated, pictured);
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

const noAiLabel = () => {
  expect(screen.queryByText(/Image IA/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Image générée par IA/)).not.toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /Image IA|générée par IA/ })).not.toBeInTheDocument();
};

describe('AI-generated pictures', () => {
  it('marks products and baskets of the demo data as generated', () => {
    expect(DEMO_STOREFRONT.products.find((p) => p.id === 'p-lentilles')?.imageGenerated).toBe(true);
    expect(DEMO_STOREFRONT.offers.find((o) => o.id === 'o-panier-legumes')?.imageGenerated).toBe(
      true,
    );
  });

  it.each([true, false])(
    'feeds the picture to the card, the category tile and the stories (generated: %s)',
    async (generated) => {
      const { container } = open('', generated);
      const card = await screen.findByTestId('product-card-p-lentilles');
      expect(sources(card)).toEqual([PRODUCT_SRC]);
      expect(sources(screen.getByTestId('category-tile-Vrac salé'))).toEqual([PRODUCT_SRC]);
      expect(sources(container).filter((s) => s === PRODUCT_SRC).length).toBeGreaterThan(2);
      noAiLabel();
    },
  );

  it('feeds generated pictures to the hero plates', async () => {
    open('', true, ['p-lentilles', 'p-carottes']);
    await screen.findByTestId('product-card-p-lentilles');
    const hero = document.querySelector<HTMLElement>('.kl-bhero')!;
    expect(sources(hero)).toContain(PRODUCT_SRC);
    expect(sources(hero)).toContain('http://shop.test/v1/public/images/img-p-carottes');
  });

  it.each([
    ['#/produit/p-lentilles'],
    ['#/offre/o-panier-legumes'],
    ['#/offre/o-fruits'],
    ['#/categorie/all'],
  ])('shows the generated picture of %s without any label', async (hash) => {
    const { container } = open(hash, true);
    await screen.findByRole('heading', { level: 1 });
    expect(sources(container).some((s) => s?.startsWith('http://shop.test/'))).toBe(true);
    noAiLabel();
  });

  it.each([
    ['p:p-lentilles', 'p-lentilles'],
    ['o:o-panier-legumes', 'o-panier-legumes'],
  ])('cart line %s shows the generated picture', async (key, id) => {
    const kind = key.startsWith('p:') ? 'product' : 'offer';
    const line = { key, kind, id, name: 'x', quantity: 1, weight: 500 };
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ v: 1, lines: [line] }));
    open('#/panier', true);
    expect(sources(await screen.findByTestId(`cart-line-${key}`))).toEqual([
      `http://shop.test/v1/public/images/img-${id}`,
    ]);
    noAiLabel();
  });
});

describe('Mentions légales', () => {
  it('shows the store identity, the AI picture sentence and the price note', async () => {
    open('#/mentions-legales', true);
    await screen.findByRole('heading', { level: 1, name: 'Mentions légales' });
    const main = within(screen.getByRole('main'));
    expect(main.getByText(DEMO_STOREFRONT.store.name)).toBeInTheDocument();
    expect(main.getByText('12 rue des Halles')).toBeInTheDocument();
    expect(main.getByText('69001 Lyon')).toBeInTheDocument();
    expect(main.getByRole('heading', { name: 'Photos des produits' })).toBeInTheDocument();
    expect(main.getByText(PHOTOS_SENTENCE)).toBeInTheDocument();
    expect(main.getByText(/Le prix final est confirmé à la caisse/)).toBeInTheDocument();
  });

  it.each([
    [''],
    ['#/categorie/all'],
    ['#/produit/p-lentilles'],
    ['#/offre/o-fruits'],
    ['#/panier'],
    ['#/recherche?q=riz'],
    ['#/mentions-legales'],
  ])('is linked from the footer of %s', async (hash) => {
    open(hash, true);
    const footer = within(await screen.findByRole('contentinfo'));
    expect(footer.getByRole('link', { name: 'Mentions légales' })).toHaveAttribute(
      'href',
      '#/mentions-legales',
    );
  });
});
