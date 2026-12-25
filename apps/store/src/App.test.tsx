import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { DEMO_STOREFRONT } from './lib/demo';
import { resetFirstPage } from './components/PageTitle';

const json = (body: unknown, ok = true, status = 200) =>
  Promise.resolve({ ok, status, json: () => Promise.resolve(body) } as Response);

function mockFetch(storefrontOk = true) {
  return vi.fn((url: string) => {
    if (url === 'config.json') return json({ apiBaseUrl: 'http://shop.test' });
    if (url === 'http://shop.test/v1/public/ordering') return json({}, false, 404);
    if (url === 'http://shop.test/v1/public/storefront')
      return storefrontOk ? json(DEMO_STOREFRONT) : json({}, false, 503);
    return Promise.reject(new Error('unexpected ' + url));
  }) as unknown as typeof fetch;
}

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = '';
  resetFirstPage();
});
afterEach(cleanup);

describe('store app', () => {
  it('loads the storefront through the real fetch path', async () => {
    const f = mockFetch();
    render(<App fetchImpl={f} />);
    expect(await screen.findByText('Offres et paniers en cours')).toBeInTheDocument();
    expect(f).toHaveBeenCalledWith('http://shop.test/v1/public/storefront', { headers: {} });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('moves focus to the home heading after a route change, not on first load', async () => {
    window.location.hash = '#/panier';
    render(<App fetchImpl={mockFetch()} />);
    await screen.findByRole('heading', { level: 1 });
    window.location.hash = '#/';
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: /Local/ })).toHaveFocus(),
    );
  });

  it('shows a French error with retry, never a blank page', async () => {
    const f = mockFetch(false);
    render(<App fetchImpl={f} />);
    expect(await screen.findByTestId('load-error')).toHaveTextContent('momentanément injoignable');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(6));
  });

  it('shows a friendly state when the server has no storefront yet', async () => {
    const f = vi.fn((url: string) =>
      url === 'config.json'
        ? json({ apiBaseUrl: '' })
        : json({ error: 'store_not_found' }, false, 404),
    ) as unknown as typeof fetch;
    render(<App fetchImpl={f} />);
    expect(await screen.findByTestId('load-error')).toHaveTextContent('pas encore configurée');
  });

  it('shows a config error when config.json is missing', async () => {
    const f = vi.fn(() => json({}, false, 404)) as unknown as typeof fetch;
    render(<App fetchImpl={f} />);
    expect(await screen.findByTestId('load-error')).toHaveTextContent('configuration');
  });

  it('blocks adding an out of stock product', async () => {
    window.location.hash = '#/produit/p-salade';
    render(<App fetchImpl={mockFetch()} />);
    expect(await screen.findByRole('button', { name: 'Indisponible' })).toBeDisabled();
  });

  it('opens the Bientôt notice from Commander and sends nothing', async () => {
    const f = mockFetch();
    window.location.hash = '#/produit/p-citrons';
    render(<App fetchImpl={f} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Ajouter au panier' }));
    window.location.hash = '#/panier';
    await userEvent.click(await screen.findByRole('button', { name: 'Commander' }));
    expect(
      await screen.findByText(/Bientôt disponible : la commande en ligne/),
    ).toBeInTheDocument();
    expect(screen.getByText('Décision provisoire')).toBeInTheDocument();
    // config, storefront and the ordering question: nothing is sent.
    expect(f).toHaveBeenCalledTimes(3);
    expect(window.localStorage.getItem('kilo.store.cart.v1')).not.toMatch(/Micros/);
  });
});
