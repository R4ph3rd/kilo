import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import type { KeyPairStore } from '../../app/signer';
import { SOFTWARE_VERSION } from '../../app/version';
import { t } from '../../i18n';
import { MANAGER } from '../../test/helpers';
import { CASHIER, makeRig } from '../../test/pos';

const waitUi = { timeout: 5000 };

/** A key store that cannot read its key: the production signer ends up unavailable. */
function brokenStore(): KeyPairStore & { saved: CryptoKeyPair | null } {
  const s = {
    saved: null as CryptoKeyPair | null,
    load: async (): Promise<CryptoKeyPair | null> => {
      throw new Error('key store unreadable');
    },
    save: async (p: CryptoKeyPair) => {
      s.saved = p;
    },
  };
  return s;
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '#/sale';
});
afterEach(() => {
  window.location.hash = '';
});

describe('till closed without a signing key (FISCAL, no unsigned sale)', () => {
  it('closes the till for a cashier with the message and no link', async () => {
    const { store } = await makeRig();
    render(
      <App store={store} initialUser={CASHIER} keyStore={brokenStore()} device={store.deviceId} />,
    );
    expect(await screen.findByTestId('till-locked', undefined, waitUi)).toHaveTextContent(
      t('pos.locked.title'),
    );
    expect(screen.getByText(t('pos.locked.cashier'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('pos.locked.link') })).toBeNull();
    expect((await store.all()).some((e) => e.type === 'sale.completed')).toBe(false);
  });

  it('gives the manager a link to Conformité, where a new key reopens the till', async () => {
    const keys = brokenStore();
    const { store } = await makeRig();
    const user = userEvent.setup();
    render(<App store={store} initialUser={MANAGER} keyStore={keys} device={store.deviceId} />);
    await screen.findByTestId('till-locked', undefined, waitUi);
    await user.click(screen.getByRole('button', { name: t('pos.locked.link') }));
    await user.click(
      await screen.findByRole('button', { name: t('compliance.signer.createTitle') }, waitUi),
    );
    // the confirmation dialog: nothing is created before it is confirmed
    expect(keys.saved).toBeNull();
    await user.click(
      await screen.findByRole('button', { name: t('compliance.signer.createConfirm') }),
    );
    await waitFor(() => expect(keys.saved).not.toBeNull(), waitUi);
    expect(keys.saved!.privateKey.extractable).toBe(false);
    await waitFor(
      () => expect(screen.queryByText(t('compliance.signer.missing'))).toBeNull(),
      waitUi,
    );
    // the new key is registered at the next command (the sign-in or start entry)
    await waitFor(
      async () =>
        expect((await store.all()).some((e) => e.type === 'device.key_registered')).toBe(true),
      waitUi,
    );
    window.location.hash = '#/sale';
    await waitFor(() => expect(screen.queryByTestId('till-locked')).toBeNull(), waitUi);
  });

  it('does not lock a test store that injects no signer at all', async () => {
    const { store } = await makeRig();
    render(<App store={store} initialUser={MANAGER} device={store.deviceId} />);
    await screen.findByText(t('pos.mode.free'), undefined, waitUi);
    expect(screen.queryByTestId('till-locked')).toBeNull();
  });
});

describe('refunds and Z are closed too without a signing key', () => {
  it.each([
    ['returns', CASHIER, 'pos.locked.cashier'],
    ['closing', MANAGER, 'pos.locked.manager'],
  ] as const)('shows the locked till on #/%s', async (route, user, text) => {
    const { store } = await makeRig();
    window.location.hash = `#/${route}`;
    render(
      <App store={store} initialUser={user} keyStore={brokenStore()} device={store.deviceId} />,
    );
    expect(await screen.findByTestId('till-locked', undefined, waitUi)).toHaveTextContent(
      t('pos.locked.title'),
    );
    expect(screen.getByText(t(text))).toBeInTheDocument();
  });

  it('gives the manager the link on Retours, and leaves Retours usable when signing works', async () => {
    const { store } = await makeRig();
    window.location.hash = '#/returns';
    const view = render(
      <App store={store} initialUser={MANAGER} keyStore={brokenStore()} device={store.deviceId} />,
    );
    await screen.findByRole('button', { name: t('pos.locked.link') }, waitUi);
    view.unmount();
    localStorage.clear();
    render(<App store={store} initialUser={MANAGER} device={store.deviceId} />);
    await screen.findByText(t('pos.returns.find'), undefined, waitUi);
    expect(screen.queryByTestId('till-locked')).toBeNull();
  });
});

describe('software version', () => {
  it('is the build-injected version (the db constant only as a fallback)', () => {
    // vitest applies the vite `define`, so the build version is the one in use here.
    expect(SOFTWARE_VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(SOFTWARE_VERSION).not.toBe('0.0.0');
  });
});
