import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as services from '../../app/services';
import { t } from '../../i18n';
import type { InstallerFetch } from './api';
import { InstallerScreen } from './InstallerScreen';

const waitUi = { timeout: 5000 };
const pair = vi.fn();

vi.mock('../../app/services', async (orig) => ({
  ...(await orig<typeof services>()),
  useServices: () => ({ pair }),
}));

const RESULT = {
  steps: [],
  pairingCode: { code: 'PAIR-1234', storeId: 's', expiresAt: '2026-12-17T10:00:00.000Z' },
  adminToken: 'tok',
  configPath: 'c.json',
  restartRequired: false,
};

/** Skips the wizard: every setup call succeeds; apply returns the result. */
const fetchFn: InstallerFetch = async (url) => {
  const path = new URL(url).pathname;
  const json =
    path === '/setup/status'
      ? { configured: false, version: '1', setupTokenRequired: true }
      : path === '/setup/precheck'
        ? { ok: true, items: [] }
        : path === '/setup/plan'
          ? {
              mode: 'recommended',
              storeId: 's',
              port: 3000,
              database: 'kilo',
              ownerRole: 'o',
              appRole: 'a',
              ownerPassword: 'x'.repeat(24),
              appPassword: 'y'.repeat(24),
              singleAccount: false,
              items: [],
            }
          : RESULT;
  return { status: 200, json: async () => json, headers: { get: () => null } };
};

const click = async (name: string) => {
  const b = await screen.findByRole('button', { name }, waitUi);
  await waitFor(() => expect(b).toBeEnabled(), waitUi);
  fireEvent.click(b);
};

async function toDone(url?: string) {
  render(<InstallerScreen fetch={fetchFn} />);
  if (url)
    fireEvent.change(screen.getByLabelText(t('installer.welcome.url')), { target: { value: url } });
  fireEvent.change(screen.getByLabelText(t('installer.welcome.token')), {
    target: { value: 'tk' },
  });
  await click(t('installer.next'));
  await screen.findByText(t('installer.db.title'), undefined, waitUi);
  fireEvent.change(screen.getByLabelText(t('installer.db.password')), { target: { value: 'pw' } });
  await click(t('installer.next'));
  await screen.findByText(t('installer.checks.title'), { selector: 'b' }, waitUi);
  await click(t('installer.next'));
  await screen.findByText(t('installer.accounts.title'), undefined, waitUi);
  await click(t('installer.next'));
  await click(t('installer.summary.install'));
  await click(t('installer.next'));
  await screen.findByLabelText(t('installer.done.pairingCode'), undefined, waitUi);
}

beforeEach(() => pair.mockReset());

describe('installer: pairing failure reasons', () => {
  it.each(['insecure', 'unreachable', 'invalid', 'locked', 'badUrl'] as const)(
    'says why when pairing fails: %s',
    async (reason) => {
      pair.mockResolvedValue({ ok: false, reason });
      await toDone();
      await click(t('installer.done.pairNow'));
      expect(
        await screen.findByText(t(`settings.sync.pair.error.${reason}`), undefined, waitUi),
      ).toBeInTheDocument();
    },
  );

  it('shows the LAN http notice on the address step only for a plain http LAN host', async () => {
    render(<InstallerScreen fetch={fetchFn} />);
    const field = screen.getByLabelText(t('installer.welcome.url'));
    expect(screen.queryByText(t('lanHttp.title'))).not.toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'http://10.154.229.27:3000' } });
    expect(screen.getByText(t('lanHttp.title'))).toBeInTheDocument();
    expect(screen.getByText(t('lanHttp.body'))).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'https://10.154.229.27:3000' } });
    expect(screen.queryByText(t('lanHttp.title'))).not.toBeInTheDocument();
  });
});
