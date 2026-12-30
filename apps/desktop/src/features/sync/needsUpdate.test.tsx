// K-PLT-163: data this version cannot read is announced, never shown as synced, blocks nothing.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryEventStore, type SyncTransport } from '@kilo/db';
import type { KiloEvent } from '@kilo/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { CLOCK, MANAGER } from '../../test/helpers';
import { makeRig } from '../../test/pos';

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

/** The `outdated` state of the top bar indicator. */
const outdatedState = () => document.querySelector('.kl-sync--outdated');

describe('mise à jour nécessaire', () => {
  it('says so, never reads « Synchronisé », and leaves every section open', async () => {
    await start(true);
    const notice = await screen.findByTestId('needs-update', {}, wait);
    expect(notice).toHaveTextContent(t('sync.needsUpdate.title'));
    expect(notice).toHaveTextContent(t('sync.needsUpdate.body'));
    expect(screen.queryByText('Synchronisé')).toBeNull();
    for (const route of ['sale', 'reception', 'labels'] as const) {
      fireEvent.click(screen.getByRole('button', { name: t(`nav.${route}`) }));
      // The till shows the top bar state only: a banner would move its tiles.
      expect(screen.queryByTestId('needs-update') === null).toBe(route === 'sale');
      expect(outdatedState()).not.toBeNull();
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

  it('on the till, a change of state during an open ticket moves no tile', async () => {
    const user = userEvent.setup();
    const rig = await makeRig();
    let newer = false;
    const server = await newerServer();
    const transport: SyncTransport = {
      push: server.push,
      pull: async (store, after) =>
        newer ? server.pull(store, after, 100) : { events: [], cursor: after, more: false },
    };
    localStorage.setItem(
      'kilo.identity',
      JSON.stringify({ storeId: 's', deviceId: rig.store.deviceId }),
    );
    window.location.hash = '#/sale';
    render(
      <App
        store={rig.store}
        clock={CLOCK}
        initialUser={MANAGER}
        transport={transport}
        device={rig.store.deviceId}
        devices={{ scale: rig.scale, drawer: rig.drawer, printer: rig.printer }}
        drafts={rig.drafts}
      />,
    );
    await user.click(await screen.findByTestId(`tile-${rig.seed.lentilles}`));
    const panel = screen.getByTestId('ticket-panel');
    expect(await within(panel).findByText('Lentilles vertes 500 g')).toBeInTheDocument();
    const tiles = () => screen.getAllByTestId(/^tile-/);
    const before = tiles();
    const grid = before[0]!.parentElement!;
    const above = () => {
      let n = 0;
      for (let el: Element | null = grid; el; el = el.parentElement) {
        for (let s = el.previousElementSibling; s; s = s.previousElementSibling) n++;
      }
      return n;
    };
    const countAbove = above();
    newer = true;
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(
      () => expect(screen.getByText('Mise à jour nécessaire')).toBeInTheDocument(),
      wait,
    );
    expect(screen.queryByTestId('needs-update')).toBeNull();
    // The same nodes in the same order, and nothing new above the grid.
    expect(tiles()).toEqual(before);
    expect(above()).toBe(countAbove);
  });
});
