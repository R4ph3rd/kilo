import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../i18n';
import { makeStore, renderApp, seedCatalogue, seedKilo } from '../test/helpers';
import { navigate, type Route } from './router';

/** K-PLT-175: a read that fails is tried again and said, never a screen blank for good. */

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const priceTabs = () => screen.queryByRole('button', { name: t('pricing.tab.manual') });
const notice = () => screen.queryByText(t('app.readFailed.title'));
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

/** Opens `from`, breaks every read of the store, then goes to `to`. */
async function failingOn(from: Route, to: Route) {
  const store = makeStore();
  await seedCatalogue(seedKilo(store));
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  renderApp(store, from);
  await screen.findByRole('navigation');
  await wait(100);
  const reads = vi.spyOn(store, 'since').mockRejectedValue(new Error('read failed'));
  act(() => navigate(to));
  return { store, reads, logged };
}

describe('a read that fails', () => {
  it('is tried again, so the screen appears once reading works, without any event', async () => {
    const { reads, logged } = await failingOn('stock', 'prices');
    await wait(100);
    expect(priceTabs()).toBeNull();
    reads.mockRestore();
    await waitFor(() => expect(priceTabs()).toBeInTheDocument(), { timeout: 4000 });
    expect(logged).toHaveBeenCalledWith('Kilo read failed', expect.any(Error));
  });

  it('says so while it keeps failing, and the notice goes once it works', async () => {
    const { reads } = await failingOn('stock', 'prices');
    await waitFor(() => expect(notice()).toBeInTheDocument(), { timeout: 4000 });
    expect(screen.getByText(t('app.readFailed.body'))).toBeInTheDocument();
    reads.mockRestore();
    await waitFor(() => expect(priceTabs()).toBeInTheDocument(), { timeout: 8000 });
    await waitFor(() => expect(notice()).toBeNull(), { timeout: 8000 });
  });

  it('shows no notice on the till, which must not move', async () => {
    await failingOn('stock', 'sale');
    await wait(1000);
    expect(notice()).toBeNull();
  });
});
