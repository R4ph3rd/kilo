import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryEventStore } from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { storybookUrl } from './app/storybook';

const openDb = vi.hoisted(() => ({ fn: undefined as undefined | (() => Promise<unknown>) }));
vi.mock('@kilo/db', async (orig) => {
  const actual = await orig<typeof import('@kilo/db')>();
  return { ...actual, openKiloDb: () => (openDb.fn ? openDb.fn() : actual.openKiloDb()) };
});
import { t } from './i18n';
import { THEME_KEY } from './app/theme';

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true });
}

function renderApp() {
  return render(
    <App
      store={new MemoryEventStore({ storeId: 's', deviceId: 'd' })}
      initialUser={{ id: 'u', name: 'Gérant', role: 'manager' }}
    />,
  );
}

describe('App shell', () => {
  beforeEach(() => {
    window.location.hash = '';
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    setOnline(true);
  });

  it('navigation switches sections', async () => {
    renderApp();
    // No store name yet: the till shows the guided setup to a manager.
    expect(await screen.findByTestId('store-setup')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Stock/ }));
    expect(
      await screen.findByRole('heading', { name: t('empty.stock.title') }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe('#/stock');
  });

  it('follows hash changes', async () => {
    renderApp();
    act(() => {
      window.location.hash = '#/register';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(
      await screen.findByRole('heading', { name: t('empty.register.title') }),
    ).toBeInTheDocument();
  });

  it('theme toggle persists and sets data-theme', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /Réglages/ }));
    fireEvent.click(screen.getByRole('switch', { name: t('settings.theme.dark') }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('shows offline with the pending count while no server is configured', async () => {
    renderApp();
    expect(await screen.findByText(/hors ligne · 0 en attente/i)).toBeInTheDocument();
  });

  it('shows the storybook link in settings', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /Réglages/ }));
    expect(screen.getByRole('button', { name: t('settings.storybook') })).toBeInTheDocument();
  });
});

describe('t()', () => {
  it('returns the key for missing entries', () => {
    expect(t('does.not.exist')).toBe('does.not.exist');
  });
  it('fills params', () => {
    expect(t('auth.pin.maskedCount', { count: 3 })).toBe('3 caractère(s) saisi(s)');
  });
});

describe('storybook link', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>)['__TAURI_INTERNALS__'];
    delete (window as unknown as Record<string, unknown>)['Capacitor'];
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('web build opens /storybook/', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /Réglages/ }));
    fireEvent.click(screen.getByRole('button', { name: t('settings.storybook') }));
    expect(open).toHaveBeenCalledWith('/storybook/', '_blank', 'noopener');
  });

  it('native builds hide the button without a hosted URL', () => {
    (window as unknown as Record<string, unknown>)['__TAURI_INTERNALS__'] = {};
    vi.stubEnv('VITE_STORYBOOK_URL', '');
    expect(storybookUrl()).toBeNull();
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /Réglages/ }));
    expect(screen.queryByRole('button', { name: t('settings.storybook') })).toBeNull();
  });

  it('native builds open the configured hosted URL', () => {
    (window as unknown as Record<string, unknown>)['__TAURI_INTERNALS__'] = {};
    vi.stubEnv('VITE_STORYBOOK_URL', 'https://ds.example.test/');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /Réglages/ }));
    fireEvent.click(screen.getByRole('button', { name: t('settings.storybook') }));
    expect(open).toHaveBeenCalledWith('https://ds.example.test/', '_blank', 'noopener');
  });
});

describe('local storage failure', () => {
  afterEach(() => {
    openDb.fn = undefined;
  });

  it('shows a danger banner without the raw browser reason and retries', async () => {
    window.location.hash = '';
    openDb.fn = () => Promise.reject(new Error('quota exceeded'));
    render(<App />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t('storage.error.title'));
    expect(alert).toHaveTextContent(t('storage.error.body'));
    expect(alert).not.toHaveTextContent('quota exceeded');
    openDb.fn = () => new Promise(() => {});
    fireEvent.click(screen.getByRole('button', { name: t('storage.error.retry') }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
