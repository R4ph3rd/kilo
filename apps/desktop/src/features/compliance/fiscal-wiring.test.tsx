import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WebCryptoSigner, type Signer } from '@kilo/core';
import { createKilo, createUser, MemoryEventStore } from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { ServicesProvider, useServices } from '../../app/services';
import type { KeyPairStore } from '../../app/signer';
import { SOFTWARE_VERSION } from '../../app/version';
import { t } from '../../i18n';
import { makeStore, MANAGER } from '../../test/helpers';
import { CASHIER, makeRig, renderPos, type Rig } from '../../test/pos';
import { ErrorBoundary } from './ErrorBoundary';

const download = vi.hoisted(() => vi.fn());
vi.mock('../../lib/download', () => ({ downloadText: download }));

const waitUi = { timeout: 5000 };
const ctl = { now: '2026-03-10T09:00:00.000Z' };

type Tech = { kind: string; detail?: string };
async function tech(store: MemoryEventStore): Promise<Tech[]> {
  return (await store.all())
    .filter((e) => e.type === 'tech.event')
    .map((e) => e.payload as unknown as Tech);
}

function pressPin(pin: string) {
  for (const d of pin) fireEvent.click(screen.getByRole('button', { name: d }));
}
async function pick(name: string, pin: string) {
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }));
  pressPin(pin);
  fireEvent.click(screen.getByRole('button', { name: t('auth.signin.submit') }));
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  download.mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe('JET wiring in the auth flow', () => {
  async function usersStore() {
    const store = makeStore();
    await createUser(store, { name: 'Alice', role: 'manager', pin: '123456', actor: 'system' });
    await createUser(store, { name: 'Bob', role: 'cashier', pin: '567890', actor: 'system' });
    return store;
  }

  it('records sign-in, the software version once, and sign-out', async () => {
    const store = await usersStore();
    render(<App store={store} device={store.deviceId} />);
    await pick('Alice', '123456');
    await waitFor(async () => {
      const kinds = (await tech(store)).map((e) => e.kind);
      expect(kinds).toContain('sign_in');
      expect(kinds.filter((k) => k === 'software_version')).toHaveLength(1);
    }, waitUi);
    const alice = (await store.all()).find((e) => e.type === 'user.created')!;
    const id = (alice.payload as { user: { id: string } }).user.id;
    expect((await tech(store)).find((e) => e.kind === 'sign_in')?.detail).toBe(id);

    fireEvent.click(await screen.findByRole('button', { name: t('auth.logout') }));
    await waitFor(async () => expect((await tech(store)).map((e) => e.kind)).toContain('sign_out'));
    // A second sign-in on the same software version does not write a second version event.
    await pick('Bob', '567890');
    await waitFor(async () =>
      expect((await tech(store)).filter((e) => e.kind === 'sign_in')).toHaveLength(2),
    );
    expect((await tech(store)).filter((e) => e.kind === 'software_version')).toHaveLength(1);
  });

  it('records a wrong PIN with the user id and never the PIN', async () => {
    const store = await usersStore();
    render(<App store={store} device={store.deviceId} />);
    await pick('Alice', '999999');
    await waitFor(async () =>
      expect((await tech(store)).map((e) => e.kind)).toContain('pin_failed'),
    );
    const failed = (await tech(store)).find((e) => e.kind === 'pin_failed')!;
    expect(failed.detail).not.toBe('unknown');
    expect(JSON.stringify(await store.all())).not.toContain('999999');
  });

  it('asks a manager with missing store items to configure the store, from any screen', async () => {
    const store = await usersStore();
    // The name is set (the till opens); the address, SIRET and VAT number are still missing.
    await createKilo({ store, clock: () => ctl.now, actor: 'seed', role: 'manager' }).setSetting(
      'store.name',
      'Vrac du Marché',
    );
    render(<App store={store} device={store.deviceId} />);
    await pick('Alice', '123456');
    expect(await screen.findByText(t('setup.banner.title'), undefined, waitUi)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('setup.banner.action') }));
    expect(await screen.findByTestId('store-setup')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/settings');
  });
});

describe('error reporting', () => {
  function Boom(): never {
    throw new Error('screen exploded');
  }

  it('shows a notice with a way back and reports the failure', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onError = vi.fn();
    render(
      <ErrorBoundary onError={onError}>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText(t('app.crash.title'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('app.crash.retry') })).toBeInTheDocument();
    expect(onError).toHaveBeenCalledWith('ui', 'screen exploded');
  });

  it('writes an error event to the journal and never throws', async () => {
    const store = makeStore();
    function Probe() {
      const { reportError } = useServices();
      return (
        <button type="button" onClick={() => void reportError('print', 'paper jam')}>
          report
        </button>
      );
    }
    render(
      <ServicesProvider store={store} initialUser={MANAGER} clock={() => ctl.now}>
        <Probe />
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'report' }));
    await waitFor(async () =>
      expect(await tech(store)).toContainEqual({ kind: 'error', detail: 'print: paper jam' }),
    );
  });
});

describe('production signer', () => {
  it('generates the key once, keeps it, and registers its public key', async () => {
    let pair: CryptoKeyPair | null = null;
    let saves = 0;
    const keyStore: KeyPairStore = {
      load: async () => pair,
      save: async (p) => {
        pair = p;
        saves += 1;
      },
    };
    const store = makeStore();
    const first = render(
      <App store={store} initialUser={MANAGER} keyStore={keyStore} device={store.deviceId} />,
    );
    await waitFor(
      async () =>
        expect((await store.all()).some((e) => e.type === 'device.key_registered')).toBe(true),
      waitUi,
    );
    first.unmount();
    render(<App store={store} initialUser={MANAGER} keyStore={keyStore} device={store.deviceId} />);
    await screen.findByTestId('store-setup', undefined, waitUi);
    expect(saves).toBe(1);
    expect(pair!.privateKey.extractable).toBe(false);
    const registered = (await store.all()).filter((e) => e.type === 'device.key_registered');
    expect(registered).toHaveLength(1);
  });
});

describe('receipt: signature, version, mentions, duplicate', () => {
  let rig: Rig;
  let signer: Signer;
  let printed: string[];
  beforeEach(async () => {
    rig = await makeRig();
    signer = await WebCryptoSigner.generate();
    for (const [k, v] of Object.entries({
      'store.vatMention': 'Prix TTC, TVA incluse',
      'store.returnsNotice': 'Pas de reprise.',
      'store.softwareMention': 'Logiciel de caisse Kilo, version {version}',
    }))
      await rig.kilo.setSetting(k, v);
    printed = [];
    window.print = vi.fn(() => {
      printed.push(document.body.textContent ?? '');
    });
  });

  const view = (user = MANAGER) => {
    window.location.hash = '#/sale';
    return render(
      <App
        store={rig.store}
        clock={() => ctl.now}
        initialUser={user}
        device={rig.store.deviceId}
        devices={{ scale: rig.scale, drawer: rig.drawer, printer: null }}
        drafts={rig.drafts}
        signer={signer}
      />,
    );
  };

  it('prints the signature fingerprint, the software version and the legal mentions', async () => {
    const user = userEvent.setup();
    view();
    await user.click(await screen.findByTestId(`tile-${rig.seed.lentilles}`));
    await user.click(screen.getByRole('button', { name: /^Encaisser/ }));
    await user.click(screen.getByRole('switch', { name: t('pos.pay.print') }));
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await waitFor(() => expect(printed).toHaveLength(1), waitUi);
    expect(printed[0]).toMatch(/Signature : [0-9A-F]{8}/);
    expect(printed[0]).toContain(`Kilo version ${SOFTWARE_VERSION}`);
    expect(printed[0]).toContain(`Logiciel de caisse Kilo, version ${SOFTWARE_VERSION}`);
    expect(printed[0]).toContain('Prix TTC, TVA incluse');
    expect(printed[0]).not.toContain('DUPLICATA');
  });

  it('a reprint records a numbered duplicate and prints DUPLICATA n° k', async () => {
    const seller = createKilo({
      store: rig.store,
      clock: () => ctl.now,
      actor: 'seed',
      deviceId: rig.store.deviceId,
      role: 'manager',
      signer,
    });
    const { sale } = await seller.completeSale({
      lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 1000 }],
      payments: [{ method: 'cash', amountMicros: 2_500_000 }],
    });
    const user = userEvent.setup();
    for (const copy of [1, 2]) {
      window.location.hash = '#/returns';
      const { unmount } = render(
        <App
          store={rig.store}
          clock={() => ctl.now}
          initialUser={CASHIER}
          device={rig.store.deviceId}
          devices={{ scale: rig.scale, drawer: rig.drawer, printer: null }}
          drafts={rig.drafts}
          signer={signer}
        />,
      );
      const row = (await screen.findAllByRole('row', undefined, waitUi))[1]!;
      await user.click(row);
      await user.click(await screen.findByRole('button', { name: t('pos.returns.duplicate') }));
      await waitFor(() => expect(printed).toHaveLength(copy), waitUi);
      expect(printed[copy - 1]).toContain(t('pos.print.duplicate', { copy }));
      expect(printed[copy - 1]).toMatch(/Signature : [0-9A-F]{8}/);
      unmount();
    }
    const copies = (await rig.store.all()).filter((e) => e.type === 'ticket.duplicated');
    expect(copies.map((e) => (e.payload as { copyNumber: number }).copyNumber)).toEqual([1, 2]);
    expect(copies.every((e) => (e.payload as { saleId: string }).saleId === sale.id)).toBe(true);
  });
});

describe('registre export goes through the journal', () => {
  it('writes an export event with the CSV download', async () => {
    const rig = await makeRig();
    window.location.hash = '#/register';
    render(
      <App
        store={rig.store}
        clock={() => ctl.now}
        initialUser={MANAGER}
        device={rig.store.deviceId}
        drafts={rig.drafts}
      />,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: t('register.export') }));
    await waitFor(() => expect(download).toHaveBeenCalled(), waitUi);
    await waitFor(async () =>
      expect(await tech(rig.store)).toContainEqual({ kind: 'export', detail: 'registre CSV' }),
    );
  });
});

describe('guided store setup', () => {
  it('pre-fills the legal mentions, requires the name, and opens the till once saved', async () => {
    const rig = await makeRig('');
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const guide = await screen.findByTestId('store-setup');
    const field = (key: string) =>
      within(guide).getByLabelText(new RegExp(t(key).replace(/[().*+?]/g, '\\$&')));
    expect(field('setup.field.footer')).toHaveValue('Merci de votre visite');
    expect(field('setup.field.vatMention')).toHaveValue('Prix TTC, TVA incluse');
    expect(field('setup.field.softwareMention')).toHaveValue(
      'Logiciel de caisse Kilo, version {version}',
    );
    // No name: refused, nothing saved.
    await user.click(within(guide).getByRole('button', { name: t('setup.save') }));
    expect(await within(guide).findByText(t('setup.nameRequired'))).toBeInTheDocument();
    expect((await rig.kilo.queries.settings())['store.name']).toBeUndefined();
    await user.clear(field('setup.field.returnsNotice'));
    await user.type(field('setup.field.returnsNotice'), 'Reprise sous 3 jours');
    await user.type(field('setup.field.name'), 'Vrac du Marché');
    await user.click(within(guide).getByRole('button', { name: t('setup.save') }));
    expect(await screen.findByTestId('catalogue-grid', undefined, waitUi)).toBeInTheDocument();
    const s = await rig.kilo.queries.settings();
    expect(s['store.name']).toBe('Vrac du Marché');
    expect(s['store.returnsNotice']).toBe('Reprise sous 3 jours');
    expect(s['store.receiptFooter']).toBe('Merci de votre visite');
  });

  it('tells a cashier the configuration is incomplete and keeps the till closed', async () => {
    const rig = await makeRig('');
    renderPos(rig, 'sale', CASHIER);
    const notice = await screen.findByTestId('setup-incomplete');
    expect(within(notice).getByText('Configuration du magasin incomplète')).toBeInTheDocument();
    expect(screen.queryByTestId('catalogue-grid')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Encaisser/ })).toBeNull();
  });

  it('does not nag a manager on the till once the name is set', async () => {
    const rig = await makeRig('Épicerie du Marché');
    renderPos(rig, 'sale');
    expect(await screen.findByTestId('catalogue-grid')).toBeInTheDocument();
    expect(screen.queryByTestId('store-setup')).toBeNull();
    void act;
  });
});
