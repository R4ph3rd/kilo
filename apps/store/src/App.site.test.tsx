import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_PRESETS, themeCss } from '@kilo/design-system/theme';
import shipped from '../site/site.config.json?raw';
import { App } from './App';
import { resetFirstPage } from './components/PageTitle';
import { DEMO_STOREFRONT } from './lib/demo';
import { resetSiteLog } from './site/load';

/** `site`: the text of site.config.json, or undefined for no file. */
function mockFetch(site?: string | object) {
  return vi.fn((url: string) => {
    const reply = (body: unknown, status = 200) =>
      Promise.resolve({
        ok: status === 200,
        status,
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
      } as Response);
    if (url === 'config.json') return reply({ apiBaseUrl: '' });
    if (url === '/v1/public/storefront') return reply(DEMO_STOREFRONT);
    return site === undefined ? reply('', 404) : reply(site);
  }) as unknown as typeof fetch;
}

const sections = (...list: object[]) => ({ version: 1, sections: list });
const s = (type: string, extra: object = {}) => ({ id: type, type, visible: true, ...extra });
const ready = () => screen.findByRole('banner');
const headings = () =>
  screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent ?? '');

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = '';
  resetFirstPage();
  resetSiteLog();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('site configuration', () => {
  async function homeHtml(site?: string) {
    const { container } = render(<App fetchImpl={mockFetch(site)} />);
    await ready();
    // React ids differ between two renders.
    const html = container.innerHTML.replace(/:r[0-9a-z]+:/g, ':id:');
    cleanup();
    return html;
  }

  it('renders the same home with the shipped file and with no file', async () => {
    const none = await homeHtml();
    expect(await homeHtml(shipped)).toBe(none);
    expect(none).not.toContain('<style');
    expect(none).not.toContain('kl-ticker');
  });

  it('keeps the default order: hero, banners, offers, featured, categories, intro, stories', async () => {
    render(<App fetchImpl={mockFetch(shipped)} />);
    await ready();
    const text = document.querySelector('main')!.textContent!;
    const order = [
      'Découvrir la boutique',
      'Offres et paniers en cours',
      'Nos coups de cœur',
      'Nos rayons',
      'Quelle que soit votre semaine',
      'Le vrac, c’est moins d’emballages',
      'Préparez ici, retirez en magasin',
    ].map((needle) => text.indexOf(needle));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('follows the array order, visibility, titles and limits', async () => {
    const site = sections(
      s('categories', { title: 'Nos étals', limit: 2 }),
      s('featured', { title: 'La sélection', limit: 1 }),
      s('offers', { visible: false }),
      s('text', { headline: 'Bienvenue', eyebrow: 'Depuis 2020' }),
      { ...s('text', { headline: 'À bientôt' }), id: 'fin' },
      s('hours', { title: 'Nous trouver', note: 'Entrée par la cour.' }),
    );
    render(<App fetchImpl={mockFetch(site)} />);
    await ready();
    expect(headings()).toEqual([
      'Nos étals',
      'La sélection',
      'Bienvenue',
      'À bientôt',
      'Nous trouver',
    ]);
    expect(screen.getAllByTestId(/^category-tile-/)).toHaveLength(2);
    expect(screen.getAllByTestId(/^product-card-/)).toHaveLength(1);
    expect(screen.queryByTestId(/^offer-card-/)).not.toBeInTheDocument();
    expect(screen.getByText('Depuis 2020')).toBeInTheDocument();
    expect(screen.getByText('Entrée par la cour.')).toBeInTheDocument();
    const main = within(screen.getByRole('main'));
    expect(main.getByText('12 rue des Halles')).toBeInTheDocument();
    expect(main.getByText('Mar-Sam')).toBeInTheDocument();
    // No footer in the list, and no hero: the shop name takes the h1.
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Épicerie du Marché');
  });

  it('applies hero texts, footer options, a logo and images from site/', async () => {
    const site = {
      version: 1,
      logo: 'images/logo.png',
      sections: [
        s('hero', {
          headline: ['Bio', 'Et', 'Bon'],
          kicker: [],
          ctaLabel: 'Voir',
          note: '',
          images: ['images/a.jpg', 'images/b.jpg'],
        }),
        s('story', { bulkImage: 'images/c.jpg' }),
        s('footer', { hoursTitle: 'Ouverture', showPickup: false }),
      ],
    };
    render(<App fetchImpl={mockFetch(site)} />);
    await ready();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('BioEtBon');
    expect(screen.getByRole('button', { name: 'Voir' })).toBeInTheDocument();
    const srcs = [...document.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    for (const name of ['logo.png', 'a.jpg', 'b.jpg', 'c.jpg'])
      expect(srcs).toContain(`site/images/${name}`);
    // The logo sits in the header's own logo slot, inside the home link, decorative.
    const logo = document.querySelector('.kl-sh__logo--img img')!;
    expect(logo).toHaveAttribute('src', 'site/images/logo.png');
    expect(logo).toHaveAttribute('alt', '');
    expect(logo.closest('a')).not.toBeNull();
    const footer = within(screen.getByRole('contentinfo'));
    expect(footer.getByRole('heading', { name: 'Ouverture' })).toBeInTheDocument();
    expect(footer.queryByText('Retrait en magasin')).not.toBeInTheDocument();
  });

  it.each([
    ['hidden', sections(s('footer', { visible: false }))],
    ['absent', sections(s('featured'))],
  ])('keeps the legal link at the bottom when the footer is %s', async (_case, site) => {
    render(<App fetchImpl={mockFetch(site)} />);
    await ready();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mentions légales' }));
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Mentions légales');
  });

  it('injects the theme stylesheet', async () => {
    render(<App fetchImpl={mockFetch({ ...sections(), theme: { preset: 'bio-nature' } })} />);
    await ready();
    expect(screen.getByTestId('site-theme').textContent).toBe(
      themeCss(THEME_PRESETS['bio-nature'].theme),
    );
  });

  const invalid = { ...sections(s('video')), theme: { preset: 'primeur' } };

  it('falls back to the default and lists the errors in development', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<App fetchImpl={mockFetch(invalid)} dev />);
    await ready();
    const panel = screen.getByTestId('site-errors');
    expect(panel).toHaveTextContent('Configuration du site invalide');
    expect(panel).toHaveTextContent('$.sections[0].type : Type de section inconnu');
    expect(screen.getByText('Offres et paniers en cours')).toBeInTheDocument();
    expect(screen.queryByTestId('site-theme')).not.toBeInTheDocument();
  });

  it('in production shows nothing and logs once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (let i = 0; i < 2; i++) {
      render(<App fetchImpl={mockFetch(invalid)} dev={false} />);
      await ready();
      expect(screen.queryByTestId('site-errors')).not.toBeInTheDocument();
      cleanup();
    }
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('treats an HTML answer as no file', async () => {
    render(<App fetchImpl={mockFetch('<!doctype html><html></html>')} dev />);
    await ready();
    expect(screen.queryByTestId('site-errors')).not.toBeInTheDocument();
  });
});

describe('category names', () => {
  const slug = 'legumineuses_pk';
  const pilot = {
    ...DEMO_STOREFRONT,
    categories: [{ id: slug, name: slug, illustration: 'vrac-sale' }],
    products: DEMO_STOREFRONT.products.slice(0, 2).map((p) => ({ ...p, categoryId: slug })),
  };
  const fetchImpl = () => {
    const base = mockFetch();
    return vi.fn((url: string) =>
      url === '/v1/public/storefront'
        ? Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve(pilot),
          } as Response)
        : base(url),
    ) as unknown as typeof fetch;
  };

  it('shows the French label on the home tile and keeps the id in the URL', async () => {
    render(<App fetchImpl={fetchImpl()} />);
    const tile = await screen.findByTestId(`category-tile-${slug}`);
    expect(tile).toHaveTextContent('Légumineuses');
    expect(tile).not.toHaveTextContent(slug);
    expect(tile.closest('a') ?? tile.querySelector('a')).toHaveAttribute(
      'href',
      `#/categorie/${slug}`,
    );
  });

  it('shows the French label on the category page title and filters', async () => {
    window.location.hash = `#/categorie/${slug}`;
    render(<App fetchImpl={fetchImpl()} />);
    await ready();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Légumineuses');
    expect(screen.getAllByText('Légumineuses').length).toBeGreaterThan(1);
    expect(screen.queryByText(slug)).not.toBeInTheDocument();
  });
});
