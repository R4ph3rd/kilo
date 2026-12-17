import type { SetupArchiveResult } from '@kilo/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import type { InstallerFetch } from './api';
import { InstallerScreen } from './InstallerScreen';

const waitUi = { timeout: 5000 };

const item = (id: string, level: string, key: string, details: object) => ({
  id,
  level,
  messageKey: key,
  details,
});
const BASE = [
  item('connection', 'ok', 'setup.check.connection.ok', { host: 'localhost' }),
  item('port', 'ok', 'setup.check.port.ok', { port: 3000, current: true }),
];
const FRESH = { ok: true, items: BASE };
const EXISTING = {
  ok: true,
  items: [
    ...BASE,
    item('databaseExists', 'warn', 'setup.check.databaseExists.warn', {
      name: 'kilo',
      exists: true,
    }),
  ],
};
const ARCHIVED: SetupArchiveResult = {
  stamp: '20261217_1030',
  database: { from: 'kilo', to: 'kilo_archive_20261217_1030' },
  roles: [],
  config: null,
};

function mock(prechecks: unknown[], archive: { status: number; json?: unknown }) {
  const calls: string[] = [];
  let p = 0;
  const fn: InstallerFetch = async (url) => {
    const path = new URL(url).pathname;
    calls.push(path);
    const reply =
      path === '/setup/status'
        ? { status: 200, json: { configured: false, version: '1', setupTokenRequired: true } }
        : path === '/setup/precheck'
          ? { status: 200, json: prechecks[Math.min(p++, prechecks.length - 1)] }
          : path === '/setup/archive-existing'
            ? archive
            : { status: 404 };
    return {
      status: reply.status,
      json: async () => reply.json ?? {},
      headers: { get: () => null },
    };
  };
  return { fn, calls };
}

async function click(name: string) {
  const b = await screen.findByRole('button', { name }, waitUi);
  await waitFor(() => expect(b).toBeEnabled(), waitUi);
  fireEvent.click(b);
}
async function toChecks() {
  fireEvent.change(screen.getByLabelText(t('installer.welcome.token')), {
    target: { value: 'tok' },
  });
  await click(t('installer.next'));
  await screen.findByText(t('installer.db.title'), undefined, waitUi);
  fireEvent.change(screen.getByLabelText(t('installer.db.password')), { target: { value: 'pw' } });
  await click(t('installer.next'));
  await screen.findByText(t('installer.checks.title'), { selector: 'b' }, waitUi);
}

beforeEach(() => localStorage.clear());

describe('installer: Repartir de zéro (K-PLT-123)', () => {
  it('hides the action when nothing exists yet', async () => {
    const { fn } = mock([FRESH], { status: 200, json: ARCHIVED });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    await screen.findByText(t('installer.checks.rerun'), undefined, waitUi);
    expect(screen.queryByRole('button', { name: t('installer.archive.button') })).toBeNull();
  });

  it('asks for confirmation, archives, shows feedback and re-runs the checks', async () => {
    const { fn, calls } = mock([EXISTING, FRESH], { status: 200, json: ARCHIVED });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    await click(t('installer.archive.button'));
    expect(await screen.findByText(t('installer.archive.explain'))).toBeInTheDocument();
    expect(calls).not.toContain('/setup/archive-existing');
    await click(t('installer.archive.confirm'));
    expect(
      await screen.findByText(t('installer.archive.done', { n: 1 }), undefined, waitUi),
    ).toBeInTheDocument();
    expect(calls.filter((c) => c === '/setup/precheck')).toHaveLength(2);
    await waitFor(
      () =>
        expect(screen.queryByRole('button', { name: t('installer.archive.button') })).toBeNull(),
      waitUi,
    );
  });

  it('cancelling the confirmation archives nothing', async () => {
    const { fn, calls } = mock([EXISTING], { status: 200, json: ARCHIVED });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    await click(t('installer.archive.button'));
    await click(t('installer.archive.cancel'));
    expect(calls).not.toContain('/setup/archive-existing');
  });

  it('shows an error banner when the archive fails', async () => {
    const { fn } = mock([EXISTING], { status: 500, json: { error: 'apply_failed' } });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    await click(t('installer.archive.button'));
    await click(t('installer.archive.confirm'));
    expect(
      await screen.findByText(t('installer.error.applyFailed'), undefined, waitUi),
    ).toBeInTheDocument();
  });
});
