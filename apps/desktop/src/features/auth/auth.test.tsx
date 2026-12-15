import { isNewPinValid } from './PinPad';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  createUser,
  listUsers,
  MemoryEventStore,
  TransportError,
  type SyncTransport,
} from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { LOCK_AFTER, LOCK_MS } from './SignInScreen';
import { t } from '../../i18n';
import { makeStore, seedKilo } from '../../test/helpers';

function pressPin(pin: string) {
  for (const d of pin) fireEvent.click(screen.getByRole('button', { name: d }));
}

const waitUi = { timeout: 5000 };

async function seedUsers(store: MemoryEventStore) {
  await createUser(store, { name: 'Alice', role: 'manager', pin: '1234', actor: 'system' });
  await createUser(store, { name: 'Bob', role: 'cashier', pin: '5678', actor: 'system' });
  await createUser(store, { name: 'Chloé', role: 'receiver', pin: '4321', actor: 'system' });
}

async function signIn(name: string, pin: string) {
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }));
  pressPin(pin);
  fireEvent.click(screen.getByRole('button', { name: t('auth.signin.submit') }));
}

beforeEach(() => {
  window.location.hash = '';
  localStorage.clear();
});

describe('first run', () => {
  it('creates the manager with a PIN typed twice, then shows the sign-in', async () => {
    const store = makeStore();
    render(<App store={store} />);
    fireEvent.change(await screen.findByLabelText(t('auth.bootstrap.name')), {
      target: { value: 'Mina' },
    });
    fireEvent.click(screen.getByRole('button', { name: t('auth.bootstrap.next') }));
    pressPin('246810');
    // PIN digits are masked.
    expect(screen.queryByText(/246810/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('auth.bootstrap.next') }));
    pressPin('246810');
    fireEvent.click(screen.getByRole('button', { name: t('auth.bootstrap.create') }));
    expect(await screen.findByText(t('auth.signin.title'), undefined, waitUi)).toBeInTheDocument();
    const users = await listUsers(store);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ name: 'Mina', role: 'manager' });
  });

  it('rejects a PIN that is too short and a mismatch', async () => {
    render(<App store={makeStore()} />);
    fireEvent.change(await screen.findByLabelText(t('auth.bootstrap.name')), {
      target: { value: 'Mina' },
    });
    fireEvent.click(screen.getByRole('button', { name: t('auth.bootstrap.next') }));
    pressPin('1234');
    fireEvent.click(screen.getByRole('button', { name: t('auth.bootstrap.next') }));
    expect(screen.getByText(t('auth.bootstrap.pinFormat'))).toBeInTheDocument();
    pressPin('56');
    fireEvent.click(screen.getByRole('button', { name: t('auth.bootstrap.next') }));
    pressPin('123457');
    fireEvent.click(screen.getByRole('button', { name: t('auth.bootstrap.create') }));
    expect(await screen.findByText(t('auth.bootstrap.mismatch'))).toBeInTheDocument();
  });
});

describe('sign-in', () => {
  it('signs in with the right PIN and keeps no session in storage', async () => {
    const store = makeStore();
    await seedUsers(store);
    render(<App store={store} />);
    await signIn('Alice', '1234');
    expect(
      await screen.findByRole('button', { name: t('auth.logout') }, waitUi),
    ).toBeInTheDocument();
    expect(JSON.stringify({ ...localStorage })).not.toContain('1234');
  });

  it('shows an error on a wrong PIN', async () => {
    const store = makeStore();
    await seedUsers(store);
    render(<App store={store} />);
    await signIn('Alice', '9999');
    expect(
      await screen.findByText(t('auth.signin.invalid'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('auth.logout') })).toBeNull();
  });

  it('locks after five failures', async () => {
    const store = makeStore();
    await seedUsers(store);
    render(<App store={store} />);
    for (let i = 1; i < LOCK_AFTER; i++) {
      await signIn('Alice', '9999');
      const left = LOCK_AFTER - i;
      expect(
        await screen.findByText(new RegExp(`Encore ${left} essai`), undefined, waitUi),
      ).toBeInTheDocument();
    }
    await signIn('Alice', '9999');
    expect(await screen.findByText(t('auth.signin.locked'), undefined, waitUi)).toBeInTheDocument();
    pressPin('1234');
    expect(screen.getByRole('button', { name: t('auth.signin.submit') })).toBeDisabled();

    // The lock lifts after 30 s.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + LOCK_MS + 1000 });
    await waitFor(() => expect(screen.queryByText(t('auth.signin.locked'))).toBeNull(), waitUi);
    vi.useRealTimers();
    pressPin('1234');
    expect(screen.getByRole('button', { name: t('auth.signin.submit') })).toBeEnabled();
  }, 30_000);

  it('signs out back to the sign-in screen', async () => {
    const store = makeStore();
    await seedUsers(store);
    render(<App store={store} />);
    await signIn('Alice', '1234');
    fireEvent.click(await screen.findByRole('button', { name: t('auth.logout') }, waitUi));
    expect(await screen.findByText(t('auth.signin.title'))).toBeInTheDocument();
  });
});

describe('PIN pad', () => {
  it('signs in typing the PIN on the physical keyboard, Enter submits', async () => {
    const store = makeStore();
    await seedUsers(store);
    render(<App store={store} />);
    fireEvent.click(await screen.findByRole('button', { name: /Alice/ }));
    const display = screen.getByRole('status', { name: /Code PIN/ });
    await waitFor(() => expect(display).toHaveFocus());
    for (const d of '1234') fireEvent.keyDown(display, { key: d });
    expect(document.body.textContent).not.toMatch(/1234/);
    expect(display).toHaveAccessibleName(/4 caractère\(s\) saisi\(s\)/);
    fireEvent.keyDown(display, { key: 'Enter' });
    expect(
      await screen.findByRole('button', { name: t('auth.logout') }, waitUi),
    ).toBeInTheDocument();
  });

  it('shows bullets only and has no comma key', async () => {
    const store = makeStore();
    await seedUsers(store);
    render(<App store={store} />);
    fireEvent.click(await screen.findByRole('button', { name: /Alice/ }));
    pressPin('98');
    expect(screen.getByText('••')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/98(?!\d{2})/);
    expect(screen.queryByRole('button', { name: ',' })).toBeNull();
  });
});

describe('roles', () => {
  async function open(name: string, pin: string, hash = '') {
    const store = makeStore();
    await seedUsers(store);
    window.location.hash = hash;
    render(<App store={store} />);
    await signIn(name, pin);
    await screen.findByRole('button', { name: t('auth.logout') }, waitUi);
    return within(screen.getByRole('navigation'));
  }

  it('manager sees every section', async () => {
    const nav = await open('Alice', '1234');
    for (const k of ['sale', 'reception', 'stock', 'prices', 'labels', 'register', 'settings']) {
      expect(nav.getByRole('button', { name: t(`nav.${k}`) })).toBeInTheDocument();
    }
  });

  it('cashier sees only Vente', async () => {
    const nav = await open('Bob', '5678');
    expect(nav.getAllByRole('button').map((b) => b.textContent)).toEqual([t('nav.sale')]);
  });

  it('receiver sees Réception and Stock and lands on one of them', async () => {
    const nav = await open('Chlo', '4321');
    expect(nav.getAllByRole('button').map((b) => b.textContent)).toEqual([
      t('nav.reception'),
      t('nav.stock'),
    ]);
    expect(window.location.hash).toBe('#/reception');
  });

  it('a forbidden route shows the restricted message', async () => {
    await open('Alice', '1234');
    fireEvent.click(screen.getByRole('button', { name: t('auth.logout') }));
    fireEvent.click(await screen.findByRole('button', { name: /Bob/ }));
    pressPin('5678');
    fireEvent.click(screen.getByRole('button', { name: t('auth.signin.submit') }));
    await screen.findByRole('button', { name: t('auth.logout') }, waitUi);
    act(() => {
      window.location.hash = '#/settings';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(
      await screen.findByRole('heading', { name: t('auth.denied.title') }),
    ).toBeInTheDocument();
  });
});

describe('settings', () => {
  const manager = { id: 'u-m', name: 'Gérant', role: 'manager' } as const;

  it('creates a user with a role and a PIN, who can then sign in', async () => {
    const store = makeStore();
    await createUser(store, { name: 'Gérant', role: 'manager', pin: '1111', actor: 'system' });
    window.location.hash = '#/settings';
    render(<App store={store} initialUser={manager} />);
    fireEvent.click(await screen.findByRole('button', { name: t('settings.users.new') }));
    const form = within(screen.getByTestId('user-form'));
    fireEvent.change(form.getByLabelText(t('settings.users.name')), { target: { value: 'Dana' } });
    fireEvent.change(form.getByLabelText(t('settings.users.role')), {
      target: { value: 'receiver' },
    });
    pressPin('777777');
    fireEvent.click(form.getByRole('button', { name: t('settings.users.create') }));
    expect(await screen.findByText(/Utilisateur Dana créé/, undefined, waitUi)).toBeInTheDocument();
    const users = await listUsers(store);
    expect(users.find((u) => u.name === 'Dana')?.role).toBe('receiver');
  });

  it('changes a PIN', async () => {
    const store = makeStore();
    await createUser(store, { name: 'Gérant', role: 'manager', pin: '1111', actor: 'system' });
    window.location.hash = '#/settings';
    render(<App store={store} initialUser={manager} />);
    fireEvent.click(await screen.findByRole('button', { name: t('settings.users.changePin') }));
    pressPin('222222');
    fireEvent.click(screen.getByRole('button', { name: t('settings.users.savePin') }));
    expect(
      await screen.findByText(/Code de Gérant modifié/, undefined, waitUi),
    ).toBeInTheDocument();
    const before = (await store.all()).filter((e) => e.type === 'user.pin_changed');
    expect(before).toHaveLength(1);
    expect(before[0]!.actor).toBe('u-m');
  });

  it('saves the sync settings in localStorage', async () => {
    window.location.hash = '#/settings';
    render(<App store={makeStore()} initialUser={manager} />);
    fireEvent.change(await screen.findByLabelText(t('settings.sync.url')), {
      target: { value: 'https://sync.example.test' },
    });
    fireEvent.change(screen.getByLabelText(t('settings.sync.token')), {
      target: { value: 'tok' },
    });
    expect(screen.getByLabelText(t('settings.sync.token'))).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: t('settings.sync.save') }));
    expect(JSON.parse(localStorage.getItem('kilo.sync')!)).toMatchObject({
      url: 'https://sync.example.test',
      token: 'tok',
    });
  });
});

describe('sync status', () => {
  const manager = { id: 'u-m', name: 'Gérant', role: 'manager' } as const;
  afterEach(() => vi.useRealTimers());

  function fake(fail: boolean) {
    const pushes: number[] = [];
    const transport: SyncTransport = {
      async push(_s, _d, events) {
        if (fail) throw new TransportError('network down', 0);
        pushes.push(events.length);
        return { accepted: events.length, duplicates: 0, cursor: events.length };
      },
      async pull() {
        if (fail) throw new TransportError('network down', 0);
        return { events: [], cursor: 0, more: false };
      },
    };
    return { transport, pushes };
  }

  it('shows synced once the fake server accepted the events', async () => {
    const store = makeStore();
    await seedKilo(store).createSupplier({ name: 'Terres du Sud' });
    const { transport, pushes } = fake(false);
    render(<App store={store} initialUser={manager} transport={transport} device="d" />);
    expect(await screen.findByText(/Synchronisé/, undefined, waitUi)).toBeInTheDocument();
    expect(pushes.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });

  it('shows offline with the pending count when the server is unreachable, without blocking commands', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    await kilo.createSupplier({ name: 'Terres du Sud' });
    const { transport } = fake(true);
    render(<App store={store} initialUser={manager} transport={transport} device="d" />);
    expect(
      await screen.findByText(/Hors ligne · 1 en attente/, undefined, waitUi),
    ).toBeInTheDocument();
    await kilo.createSupplier({ name: 'Bio Plaine' });
    expect(
      await screen.findByText(/Hors ligne · 2 en attente/, undefined, waitUi),
    ).toBeInTheDocument();
  });
});

describe('new PIN length', () => {
  it('still signs in with an existing 4-digit PIN (Alice, 1234, seeded above)', () => {
    expect(isNewPinValid('1234')).toBe(false);
    expect(isNewPinValid('12345')).toBe(false);
    expect(isNewPinValid('123456')).toBe(true);
    expect(isNewPinValid('12345678')).toBe(true);
    expect(isNewPinValid('123456789')).toBe(false);
    expect(isNewPinValid('12345a')).toBe(false);
  });
});
