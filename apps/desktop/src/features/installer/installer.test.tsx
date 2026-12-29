import { SETUP_MESSAGE_KEYS, type SetupApplyResult, type SetupPlan } from '@kilo/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { makeStore } from '../../test/helpers';
import type { InstallerFetch } from './api';
import { InstallerScreen } from './InstallerScreen';

const waitUi = { timeout: 5000 };
const TOKEN = 'setup-token-123';
const ADMIN_PW = 'p@ss/word:1';

const PLAN: SetupPlan = {
  mode: 'recommended',
  storeId: 'store-1',
  port: 3000,
  database: 'kilo',
  ownerRole: 'kilo_owner',
  appRole: 'kilo_app',
  ownerPassword: 'owner-secret-pw-0123456789',
  appPassword: 'app-secret-pw-0123456789',
  singleAccount: false,
  items: [{ id: 'plan', level: 'ok', messageKey: 'setup.plan.recommended.ok', details: {} }],
};
const OK_CHECKS = {
  ok: true,
  items: [
    {
      id: 'connection',
      level: 'ok',
      messageKey: 'setup.check.connection.ok',
      details: { host: 'localhost' },
    },
    {
      id: 'version',
      level: 'ok',
      messageKey: 'setup.check.version.ok',
      details: { major: 16, minimum: 14 },
    },
    {
      id: 'port',
      level: 'ok',
      messageKey: 'setup.check.port.ok',
      details: { port: 3000, current: true },
    },
  ],
};
const RESULT: SetupApplyResult = {
  steps: [
    { id: 'createOwnerRole', status: 'done' },
    { id: 'migrate', status: 'done' },
    { id: 'writeConfig', status: 'skipped' },
  ],
  restartRequired: false,
  adminToken: 'admin-token-ABC',
  pairingCode: { code: 'PAIR-1234', storeId: 'store-1', expiresAt: '2026-12-17T10:00:00.000Z' },
  configPath: '/srv/kilo-server.json',
};

type Reply = { status: number; json?: unknown; retryAfter?: string };
type Routes = Partial<Record<string, Reply | (() => Reply)>>;

function mockFetch(routes: Routes) {
  const calls: { url: string; init?: Parameters<InstallerFetch>[1] }[] = [];
  const fn: InstallerFetch = async (url, init) => {
    calls.push({ url, init });
    const path = new URL(url).pathname;
    const r = routes[path];
    const reply = typeof r === 'function' ? r() : (r ?? { status: 404 });
    return {
      status: reply.status,
      json: async () => reply.json ?? {},
      headers: { get: (n: string) => (n === 'retry-after' ? (reply.retryAfter ?? null) : null) },
    };
  };
  return { fn, calls };
}
const HAPPY: Routes = {
  '/setup/status': {
    status: 200,
    json: { configured: false, version: '1', setupTokenRequired: true },
  },
  '/setup/precheck': { status: 200, json: OK_CHECKS },
  '/setup/plan': { status: 200, json: PLAN },
  '/setup/apply': { status: 200, json: RESULT },
};

const btn = (name: string) => screen.getByRole('button', { name });
const click = async (name: string) => {
  const b = await screen.findByRole('button', { name }, waitUi);
  await waitFor(() => expect(b).toBeEnabled(), waitUi);
  fireEvent.click(b);
};
function enterToken(token = TOKEN) {
  fireEvent.change(screen.getByLabelText(t('installer.welcome.token')), {
    target: { value: token },
  });
}
async function toDatabase() {
  enterToken();
  await click(t('installer.next'));
  await screen.findByText(t('installer.db.title'), undefined, waitUi);
}
async function toChecks() {
  await toDatabase();
  fireEvent.change(screen.getByLabelText(t('installer.db.password')), {
    target: { value: ADMIN_PW },
  });
  await click(t('installer.next'));
  await screen.findByText(t('installer.checks.title'), { selector: 'b' }, waitUi);
}
async function toAccounts() {
  await toChecks();
  await click(t('installer.next'));
  await screen.findByText(t('installer.accounts.title'), undefined, waitUi);
}

beforeEach(() => localStorage.clear());

describe('guided server installer', () => {
  it('walks the recommended path from welcome to done, with pre-filled values', async () => {
    const { fn, calls } = mockFetch(HAPPY);
    render(<InstallerScreen fetch={fn} />);
    expect(screen.getByLabelText(t('installer.welcome.url'))).toHaveValue('http://localhost:3000');
    await toDatabase();
    expect(screen.getByLabelText(t('installer.db.host'))).toHaveValue('localhost');
    expect(screen.getByLabelText(t('installer.db.port'))).toHaveValue('5432');
    expect(screen.getByLabelText(t('installer.db.user'))).toHaveValue('postgres');
    fireEvent.change(screen.getByLabelText(t('installer.db.password')), {
      target: { value: ADMIN_PW },
    });
    await click(t('installer.next'));
    // Checks: translated, one row per item.
    expect(
      await screen.findByText('Connexion à PostgreSQL réussie (localhost)', undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.getByText('Le port 3000 est libre')).toBeInTheDocument();
    await click(t('installer.next'));
    // Accounts: recommended pre-selected, passwords masked, reveal works.
    await screen.findByText(t('installer.accounts.ownerWhy'), undefined, waitUi);
    expect(
      screen.getByRole('button', { name: t('installer.accounts.recommended') }),
    ).toHaveAttribute('aria-pressed', 'true');
    const owner = await screen.findByLabelText(
      t('installer.accounts.ownerPassword'),
      undefined,
      waitUi,
    );
    expect(owner).toHaveAttribute('type', 'password');
    expect(owner).toHaveValue(PLAN.ownerPassword);
    fireEvent.click(
      screen.getByRole('button', {
        name: new RegExp(`^${t('installer.accounts.reveal')}.*kilo_owner`),
      }),
    );
    expect(owner).toHaveAttribute('type', 'text');
    expect(
      screen.getByRole('note', { name: t('installer.provisional.title') }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: new RegExp(`^${t('installer.accounts.copy')}.*kilo_app`),
      }),
    ).toBeInTheDocument();
    await click(t('installer.next'));
    // Summary then install.
    await screen.findByText(t('installer.summary.title'), { selector: 'b' }, waitUi);
    await click(t('installer.summary.install'));
    expect(
      await screen.findByText('Création du compte propriétaire', undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.getByText('Écriture du fichier de configuration')).toBeInTheDocument();
    await click(t('installer.next'));
    // Done: secrets shown, notice, next steps, no restart message.
    expect(
      await screen.findByText(t('installer.done.noteNow'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(t('installer.done.adminToken'))).toHaveValue('admin-token-ABC');
    expect(screen.getByLabelText(t('installer.done.pairingCode'))).toHaveValue('PAIR-1234');
    expect(screen.queryByText(t('installer.done.restart'))).not.toBeInTheDocument();
    expect(screen.getByText(t('installer.provisional.done'))).toBeInTheDocument();
    expect(screen.getByText(/docs\/pilot\/runbook\.md/)).toBeInTheDocument();
    expect(btn(t('installer.done.pairNow'))).toBeEnabled();

    // Token header on every call, admin password only in precheck/plan/apply bodies, never stored.
    for (const c of calls) expect(c.init?.headers?.['x-kilo-setup-token']).toBe(TOKEN);
    const apply = calls.find((c) => c.url.endsWith('/setup/apply'))!;
    expect(JSON.parse(apply.init!.body!).adminUrl).toBe(
      `postgres://postgres:${encodeURIComponent(ADMIN_PW)}@localhost:5432/postgres`,
    );
    expect(JSON.stringify({ ...localStorage })).not.toContain('p@ss');
  });

  it('blocks Next on a failing check, with translated message and fix hint, until re-run is clean', async () => {
    let failing = true;
    const { fn } = mockFetch({
      ...HAPPY,
      '/setup/precheck': () =>
        failing
          ? {
              status: 200,
              json: {
                ok: false,
                items: [
                  {
                    id: 'connection',
                    level: 'fail',
                    messageKey: 'setup.check.connection.fail',
                    details: {},
                  },
                ],
              },
            }
          : { status: 200, json: OK_CHECKS },
    });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    expect(
      await screen.findByText(t('installer.msg.setup.check.connection.fail'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.getByText(t('installer.hint.setup.check.connection.fail'))).toBeInTheDocument();
    expect(btn(t('installer.next'))).toBeDisabled();
    failing = false;
    fireEvent.click(btn(t('installer.checks.rerun')));
    await waitFor(() => expect(btn(t('installer.next'))).toBeEnabled(), waitUi);
  });

  it('asks to confirm warnings before continuing', async () => {
    const { fn } = mockFetch({
      ...HAPPY,
      '/setup/precheck': {
        status: 200,
        json: {
          ok: true,
          items: [
            {
              id: 'databaseExists',
              level: 'warn',
              messageKey: 'setup.check.databaseExists.warn',
              details: { name: 'kilo', exists: true },
            },
          ],
        },
      },
    });
    render(<InstallerScreen fetch={fn} />);
    await toChecks();
    expect(
      await screen.findByText('La base kilo existe déjà, elle sera réutilisée', undefined, waitUi),
    ).toBeInTheDocument();
    expect(btn(t('installer.next'))).toBeDisabled();
    fireEvent.click(screen.getByLabelText(t('installer.checks.warnConfirm')));
    await waitFor(() => expect(btn(t('installer.next'))).toBeEnabled());
  });

  it('custom mode without owner URL shows the single account warning and sends no migrationUrl', async () => {
    const single: SetupPlan = {
      mode: 'custom',
      storeId: 'store-1',
      port: 3000,
      appUrl: 'postgres://u:p@h/db',
      singleAccount: true,
      items: [
        { id: 'plan', level: 'warn', messageKey: 'setup.plan.singleAccount.warn', details: {} },
      ],
    };
    const { fn, calls } = mockFetch({ ...HAPPY, '/setup/plan': { status: 200, json: single } });
    render(<InstallerScreen fetch={fn} />);
    await toAccounts();
    fireEvent.click(btn(t('installer.accounts.custom')));
    expect(screen.getByText(t('installer.accounts.singleWarn'))).toBeInTheDocument();
    expect(btn(t('installer.next'))).toBeDisabled();
    fireEvent.change(screen.getByLabelText(t('installer.accounts.appUrl')), {
      target: { value: 'postgres://u:p@h/db' },
    });
    await click(t('installer.next'));
    expect(
      await screen.findByText(t('installer.msg.setup.plan.singleAccount.warn'), undefined, waitUi),
    ).toBeInTheDocument();
    const planCalls = calls.filter((c) => c.url.endsWith('/setup/plan'));
    const body = JSON.parse(planCalls[planCalls.length - 1]!.init!.body!);
    expect(body).toEqual({ mode: 'custom', appUrl: 'postgres://u:p@h/db' });
  });

  it('shows the failed step and retries safely', async () => {
    let n = 0;
    const { fn } = mockFetch({
      ...HAPPY,
      '/setup/apply': () =>
        ++n === 1
          ? {
              status: 500,
              json: {
                error: 'apply_failed',
                messageKey: 'setup.apply.step.failed',
                failedStep: 'migrate',
                steps: [
                  { id: 'createOwnerRole', status: 'done' },
                  { id: 'migrate', status: 'failed' },
                ],
              },
            }
          : { status: 200, json: RESULT },
    });
    render(<InstallerScreen fetch={fn} />);
    await toAccounts();
    await click(t('installer.next'));
    await click(t('installer.summary.install'));
    expect(
      await screen.findByText(
        t('installer.install.failedStep', { step: 'Création des tables' }),
        undefined,
        waitUi,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Création du compte propriétaire')).toBeInTheDocument();
    await click(t('installer.install.retry'));
    await click(t('installer.next'));
    expect(
      await screen.findByLabelText(t('installer.done.pairingCode'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(n).toBe(2);
  });

  it('tells to restart the server when restartRequired', async () => {
    const { fn } = mockFetch({
      ...HAPPY,
      '/setup/apply': { status: 200, json: { ...RESULT, restartRequired: true, adminToken: null } },
    });
    render(<InstallerScreen fetch={fn} />);
    await toAccounts();
    await click(t('installer.next'));
    await click(t('installer.summary.install'));
    await click(t('installer.next'));
    expect(
      await screen.findByText(t('installer.done.restart'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.getByText(t('installer.done.adminTokenEnv'))).toBeInTheDocument();
  });

  it('explains 401 (wrong token), 403 (already installed) and 429 (wait)', async () => {
    const reply: { r: Reply } = { r: { status: 401, json: { error: 'unauthorized' } } };
    const { fn } = mockFetch({ '/setup/status': () => reply.r });
    render(<InstallerScreen fetch={fn} />);
    enterToken('wrong');
    await click(t('installer.next'));
    expect(
      await screen.findByText(t('installer.error.unauthorized'), undefined, waitUi),
    ).toBeInTheDocument();
    reply.r = { status: 403, json: { error: 'forbidden' } };
    fireEvent.click(btn(t('installer.next')));
    expect(
      await screen.findByText(t('installer.error.forbidden'), undefined, waitUi),
    ).toBeInTheDocument();
    reply.r = { status: 429, json: { error: 'too_many_attempts' }, retryAfter: '120' };
    fireEvent.click(btn(t('installer.next')));
    expect(
      await screen.findByText(
        'Trop de tentatives. Patientez 2 min avant de réessayer.',
        undefined,
        waitUi,
      ),
    ).toBeInTheDocument();
    reply.r = { status: 429, json: { error: 'too_many_attempts' } };
    fireEvent.click(btn(t('installer.next')));
    expect(
      await screen.findByText(
        'Trop de tentatives. Patientez 15 min avant de réessayer.',
        undefined,
        waitUi,
      ),
    ).toBeInTheDocument();
  });

  it('refuses an already installed server and an unreachable one', async () => {
    const reply: { r: Reply | Error } = {
      r: { status: 200, json: { configured: true, version: '1', setupTokenRequired: false } },
    };
    const fn: InstallerFetch = async () => {
      const r = reply.r;
      if (r instanceof Error) throw r;
      return { status: r.status, json: async () => r.json };
    };
    render(<InstallerScreen fetch={fn} />);
    enterToken();
    await click(t('installer.next'));
    expect(
      await screen.findByText(t('installer.welcome.configured'), undefined, waitUi),
    ).toBeInTheDocument();
    reply.r = new Error('down');
    fireEvent.click(btn(t('installer.next')));
    expect(
      await screen.findByText(t('installer.error.network'), undefined, waitUi),
    ).toBeInTheDocument();
  });

  it('has a French message for every contract key', () => {
    for (const key of SETUP_MESSAGE_KEYS)
      expect(t(`installer.msg.${key}`)).not.toBe(`installer.msg.${key}`);
  });

  it('is reachable from the first-run screen without pairing', async () => {
    window.location.hash = '#/sale';
    const spy = vi.fn();
    render(<App store={makeStore()} requireIdentityChoice fetch={spy as never} />);
    fireEvent.click(await screen.findByRole('button', { name: t('installer.open') }, waitUi));
    expect(
      await screen.findByText(t('installer.welcome.title'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(t('installer.welcome.url'))).toHaveValue('http://localhost:3000');
    fireEvent.click(btn(t('installer.back')));
    expect(
      await screen.findByText(t('auth.firstRun.title'), undefined, waitUi),
    ).toBeInTheDocument();
  });
});
