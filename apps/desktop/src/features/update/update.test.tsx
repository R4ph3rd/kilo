import { invoke } from '@tauri-apps/api/core';
import { createKilo, MemoryDraftStore, type MemoryEventStore } from '@kilo/db';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { holdTicket, isTicketHeld } from '../../app/ticket';
import { t } from '../../i18n';
import { CLOCK, makeStore, MANAGER } from '../../test/helpers';
import { DAY_MS, UPDATE_KEY } from './schedule';
import { fakeGitHub, HASH, release } from './testRelease';
import { IDLE_MS, TICK_MS } from './UpdateProvider';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const UPDATE = {
  version: '9.0.0',
  url: 'https://github.com/R4ph3rd/kilo/releases/download/v9.0.0/Kilo-Installer-9.0.0-windows.exe',
  sha256: HASH,
};
const available = t('update.available', { version: '9.0.0' });
const known = () =>
  localStorage.setItem(UPDATE_KEY, JSON.stringify({ checkedAt: Date.now(), update: UPDATE }));

let store: MemoryEventStore;
let drafts: MemoryDraftStore;

async function start(route: string) {
  window.location.hash = `#/${route}`;
  const view = render(
    <App store={store} drafts={drafts} clock={CLOCK} initialUser={MANAGER} fetch={vi.fn()} />,
  );
  await act(async () => {});
  return view;
}
const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const confirmDialog = () =>
  screen.getByRole('dialog', { name: t('update.confirm.title', { version: '9.0.0' }) });
const confirm = () =>
  act(
    async () =>
      void fireEvent.click(
        within(confirmDialog()).getByRole('button', { name: t('update.install') }),
      ),
  );

beforeEach(async () => {
  localStorage.clear();
  store = makeStore();
  drafts = new MemoryDraftStore();
  await createKilo({ store, clock: CLOCK, actor: MANAGER.id, role: 'manager' }).setSetting(
    'store.name',
    'Vrac',
  );
  Object.assign(window, { __TAURI_INTERNALS__: {} });
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0)');
  vi.mocked(invoke).mockReset();
  vi.mocked(invoke).mockImplementation(async () => new Promise(() => {}));
});
afterEach(() => {
  delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

describe('update banner', () => {
  it('offers the new version outside the sale screen, and « Plus tard » hides it', async () => {
    known();
    await start('stock');
    expect(await screen.findByText(available)).toBeInTheDocument();
    await click(t('update.later'));
    expect(screen.queryByText(available)).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(UPDATE_KEY)!).snoozedUntil).toBeGreaterThan(Date.now());
  });

  it('never shows on the sale screen', async () => {
    known();
    await start('sale');
    expect(screen.queryByText(available)).not.toBeInTheDocument();
  });

  it('never shows while a ticket is held by the sale screen or persisted open', async () => {
    known();
    const release_ = holdTicket();
    await start('stock');
    expect(screen.queryByText(available)).not.toBeInTheDocument();
    await act(async () => release_());
    expect(await screen.findByText(available)).toBeInTheDocument();
  });

  it('stays hidden for a ticket left open in the draft store', async () => {
    known();
    vi.spyOn(drafts, 'loadOpen').mockResolvedValue({
      id: 'x',
      draft: {
        id: 'x',
        lines: [{ kind: 'free', categoryId: 'c', amountMicros: 1, vatBps: 550 }],
      },
    } as never);
    await start('stock');
    expect(screen.queryByText(available)).not.toBeInTheDocument();
  });

  it('shows nothing outside the Windows desktop app or offline', async () => {
    known();
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    await start('stock');
    expect(screen.queryByText(available)).not.toBeInTheDocument();
  });
});

describe('installation', () => {
  it('asks for confirmation, then calls install_update once', async () => {
    known();
    await start('stock');
    await click(t('update.install'));
    expect(within(confirmDialog()).getByText(t('update.confirm.body'))).toBeInTheDocument();
    expect(invoke).not.toHaveBeenCalled();
    await confirm();
    expect(invoke).toHaveBeenCalledWith('install_update', { url: UPDATE.url, sha256: HASH });
    expect(screen.getByRole('dialog', { name: t('update.installing.title') })).toBeInTheDocument();
  });

  it('warns about what is not yet sent to the server', async () => {
    known();
    window.location.hash = '#/stock';
    const transport = {
      push: () => Promise.reject(new Error('down')),
      pull: () => Promise.reject(new Error('down')),
    };
    render(
      <App
        store={store}
        drafts={drafts}
        clock={CLOCK}
        initialUser={MANAGER}
        transport={transport}
      />,
    );
    await act(async () => {});
    await click(t('update.install'));
    const count = (await store.all()).length;
    expect(
      within(confirmDialog()).getByText(t('update.confirm.pending', { count })),
    ).toBeInTheDocument();
  });

  it('does nothing when cancelled', async () => {
    known();
    await start('stock');
    await click(t('update.install'));
    await click(t('common.cancel'));
    expect(invoke).not.toHaveBeenCalled();
  });

  it('shows the French error of the command and lets the till work again', async () => {
    known();
    vi.mocked(invoke).mockRejectedValue('Le fichier téléchargé est abîmé.');
    await start('stock');
    await click(t('update.install'));
    await confirm();
    expect(screen.getByText('Le fichier téléchargé est abîmé.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('refuses when a ticket starts before the confirmation', async () => {
    known();
    await start('stock');
    await click(t('update.install'));
    const release_ = holdTicket();
    await confirm();
    expect(invoke).not.toHaveBeenCalled();
    await act(async () => release_());
  });
});

describe('sale screen', () => {
  it('holds the ticket while a free amount is being entered', async () => {
    await start('sale');
    expect(isTicketHeld()).toBe(false);
    fireEvent.click(await screen.findByText(t('pos.mode.free')));
    expect(isTicketHeld()).toBe(true);
  });
});

describe('daily check and Réglages', () => {
  it('checks once the till is idle, not while a ticket is open', async () => {
    vi.useFakeTimers();
    const github = fakeGitHub(release('9.0.0'));
    const release_ = holdTicket();
    await start('stock');
    await act(async () => void (await vi.advanceTimersByTimeAsync(IDLE_MS + 2 * TICK_MS)));
    expect(github).not.toHaveBeenCalled();
    await act(async () => release_());
    await act(async () => void (await vi.advanceTimersByTimeAsync(2 * TICK_MS)));
    expect(screen.getByText(available)).toBeInTheDocument();
    const calls = github.mock.calls.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(DAY_MS / 24)));
    expect(github).toHaveBeenCalledTimes(calls);
  });

  it('checks on demand and offers the installation', async () => {
    fakeGitHub(release('9.0.0'));
    await start('settings');
    await click(t('update.check'));
    expect(await screen.findByText(available)).toBeInTheDocument();
  });

  it('says it is up to date, and nothing when the check fails', async () => {
    fakeGitHub(release('0.0.0'));
    await start('settings');
    await click(t('update.check'));
    expect(await screen.findByText(t('update.upToDate'))).toBeInTheDocument();
    fakeGitHub(403);
    await click(t('update.check'));
    const panel = screen.getByTestId('update-panel');
    expect(within(panel).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(panel).queryByText(t('update.upToDate'))).not.toBeInTheDocument();
  });
});
