import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryEventStore } from '@kilo/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { t } from './i18n';
import { THEME_KEY } from './app/theme';

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true });
}

function renderApp() {
  return render(<App store={new MemoryEventStore({ storeId: 's', deviceId: 'd' })} />);
}

describe('App shell', () => {
  beforeEach(() => {
    window.location.hash = '';
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    setOnline(true);
  });

  it('navigation switches sections', () => {
    renderApp();
    expect(screen.getByRole('heading', { name: t('empty.sale.title') })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Stock/ }));
    expect(screen.getByRole('heading', { name: t('empty.stock.title') })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/stock');
  });

  it('follows hash changes', () => {
    renderApp();
    act(() => {
      window.location.hash = '#/register';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByRole('heading', { name: t('empty.register.title') })).toBeInTheDocument();
  });

  it('theme toggle persists and sets data-theme', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /Réglages/ }));
    fireEvent.click(screen.getByRole('switch', { name: t('settings.theme.dark') }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('offline event updates the sync status', () => {
    renderApp();
    expect(screen.queryByText(/hors ligne/i)).not.toBeInTheDocument();
    act(() => {
      setOnline(false);
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText(/hors ligne/i)).toBeInTheDocument();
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
    expect(t('nav.sale')).toBe('Vente');
  });
});
