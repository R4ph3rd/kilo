// K-PLT-163: data this version cannot read is announced, never shown as synced, blocks nothing.
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryEventStore, type SyncTransport } from '@kilo/db';
import type { KiloEvent } from '@kilo/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { CLOCK, MANAGER } from '../../test/helpers';

const wait = { timeout: 5000 };
const IDENTITY = { storeId: 'store-1', deviceId: 'register-1' };

/** A server holding one event of a type this build does not know. */
async function newerServer(): Promise<SyncTransport> {
  const other = new MemoryEventStore({ storeId: 'store-1', deviceId: 'register-2' });
  await other.append({ type: 'settings.changed', actor: 'u', payload: { key: 'a', value: 1 } });
  const events = (await other.all()).map(
    (e) => ({ ...e, type: 'loyalty.granted' }) as unknown as KiloEvent,
  );
  return {
    push: async () => ({ accepted: 0, duplicates: 0, cursor: 0 }),
    pull: async (_store, after) => ({
      events: structuredClone(events.slice(after)),
      cursor: events.length,
      more: false,
    }),
  };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('kilo.identity', JSON.stringify(IDENTITY));
  window.location.hash = '#/settings';
});

async function start(signedIn: boolean) {
  render(
    <App
      store={new MemoryEventStore(IDENTITY)}
      clock={CLOCK}
      initialUser={signedIn ? MANAGER : undefined}
      transport={await newerServer()}
    />,
  );
}

describe('mise à jour nécessaire', () => {
  it('says so, never reads « Synchronisé », and leaves every section open', async () => {
    await start(true);
    const notice = await screen.findByTestId('needs-update', {}, wait);
    expect(notice).toHaveTextContent(t('sync.needsUpdate.title'));
    expect(notice).toHaveTextContent(t('sync.needsUpdate.body'));
    expect(screen.queryByText('Synchronisé')).toBeNull();
    for (const route of ['sale', 'reception', 'labels'] as const) {
      fireEvent.click(screen.getByRole('button', { name: t(`nav.${route}`) }));
      expect(screen.getByTestId('needs-update')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).toBeNull();
    }
  });

  it('is shown before sign-in too', async () => {
    await start(false);
    expect(await screen.findByTestId('needs-update', {}, wait)).toBeInTheDocument();
    expect(screen.queryByText('Synchronisé')).toBeNull();
  });

  it('is absent when everything can be read', async () => {
    render(<App store={new MemoryEventStore(IDENTITY)} clock={CLOCK} initialUser={MANAGER} />);
    await screen.findByRole('button', { name: t('auth.logout') }, wait);
    expect(screen.queryByTestId('needs-update')).toBeNull();
  });
});
