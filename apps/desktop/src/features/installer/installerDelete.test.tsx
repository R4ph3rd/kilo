import type { SetupDeleteResult } from '@kilo/core';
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
const ARCHIVED: SetupDeleteResult = {
  database: { name: 'kilo', deleted: true },
  roles: [
    { name: 'kilo_owner', deleted: true },
    { name: 'kilo_app', deleted: true },
  ],
  config: { path: '/x/kilo-server.json', deleted: false },
};

function mock(prechecks: unknown[], archive: { status: number; json?: unknown }) {
  const calls: string[] = [];
  const bodies: Record<string, unknown> = {};
  let p = 0;
  const fn: InstallerFetch = async (url, init) => {
    const path = new URL(url).pathname;
    calls.push(path);
    if (init?.body) bodies[path] = JSON.parse(String(init.body));
    const reply =
      path === '/setup/status'
        ? { status: 200, json: { configured: false, version: '1', setupTokenRequired: true } }
        : path === '/setup/precheck'
          ? { status: 200, json: prechecks[Math.min(p++, prechecks.length - 1)] }
          : path === '/setup/delete-existing'
            ? archive
            : { status: 404 };
    return {
      status: reply.status,
      json: async () => reply.json ?? {},
      headers: { get: () => null },
    };
  };
  return { fn, calls, bodies };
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

describe('installer: Repartir de zéro (K-PLT-126)', () => {
  it('hides the action when nothing exists yet', async () => {
    const { fn } = mock([FRESH], { status: 200, json: ARCHIVED });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    await screen.findByText(t('installer.checks.rerun'), undefined, waitUi);
    expect(screen.queryByRole('button', { name: t('installer.archive.button') })).toBeNull();
  });

  it('lists the targets and the warning, enables delete only after typing SUPPRIMER, sends the confirmation', async () => {
    const { fn, calls, bodies } = mock([EXISTING, FRESH], { status: 200, json: ARCHIVED });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    await click(t('installer.archive.button'));
    expect(await screen.findByText(t('installer.archive.explain'))).toBeInTheDocument();
    expect(screen.getByText(t('installer.archive.warning'))).toBeInTheDocument();
    expect(screen.getByText(t('installer.archive.recommend'))).toBeInTheDocument();
    expect(screen.getByText(t('installer.archive.provisional'))).toBeInTheDocument();
    expect(
      screen.getByText(t('installer.archive.target.database', { name: 'kilo' })),
    ).toBeInTheDocument();
    expect(screen.getByText(t('installer.archive.target.config'))).toBeInTheDocument();
    const del = screen.getByRole('button', { name: t('installer.archive.confirm') });
    expect(del).toBeDisabled();
    const field = screen.getByLabelText(t('installer.archive.typeLabel', { word: 'SUPPRIMER' }));
    fireEvent.change(field, { target: { value: 'supprimer' } });
    expect(del).toBeDisabled();
    fireEvent.click(del);
    expect(calls).not.toContain('/setup/delete-existing');
    fireEvent.change(field, { target: { value: 'SUPPRIMER' } });
    await click(t('installer.archive.confirm'));
    expect(
      await screen.findByText(
        t('installer.archive.done', {
          list: `${t('installer.archive.done.database')}, ${t('installer.archive.done.roles', { n: 2 })}`,
        }),
        undefined,
        waitUi,
      ),
    ).toBeInTheDocument();
    expect(bodies['/setup/delete-existing']).toMatchObject({ confirm: 'SUPPRIMER' });
    expect(calls.filter((c) => c === '/setup/precheck')).toHaveLength(2);
    await waitFor(
      () =>
        expect(screen.queryByRole('button', { name: t('installer.archive.button') })).toBeNull(),
      waitUi,
    );
  });

  it('cancelling the confirmation deletes nothing', async () => {
    const { fn, calls } = mock([EXISTING], { status: 200, json: ARCHIVED });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    await click(t('installer.archive.button'));
    await click(t('installer.archive.cancel'));
    expect(calls).not.toContain('/setup/delete-existing');
  });

  it('shows an error banner when the deletion fails', async () => {
    const { fn } = mock([EXISTING], { status: 500, json: { error: 'apply_failed' } });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    await click(t('installer.archive.button'));
    fireEvent.change(
      screen.getByLabelText(t('installer.archive.typeLabel', { word: 'SUPPRIMER' })),
      {
        target: { value: 'SUPPRIMER' },
      },
    );
    await click(t('installer.archive.confirm'));
    expect(
      await screen.findByText(t('installer.error.applyFailed'), undefined, waitUi),
    ).toBeInTheDocument();
  });
});
