import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WebCryptoSigner, type AuditItem, type Signer } from '@kilo/core';
import { createKilo, KiloError } from '@kilo/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { MANAGER } from '../../test/helpers';
import { makeRig, type Rig } from '../../test/pos';
import type { ArchiveFetch } from './archives';
import { AUDIT_CHECKS, rowOf } from './AuditPanel';
import { closureError } from './ClosuresPanel';

const download = vi.hoisted(() => vi.fn());
vi.mock('../../lib/download', () => ({ downloadText: download }));

const ctl = { now: '2026-04-02T09:00:00.000Z' };
let rig: Rig;
let signer: Signer;

/** The same store seen by a seller at the controlled clock (March sales). */
const seller = () =>
  createKilo({
    store: rig.store,
    clock: () => ctl.now,
    actor: 'seed',
    deviceId: rig.store.deviceId,
    role: 'manager',
    signer,
  });

async function sellOn(day: string) {
  const before = ctl.now;
  ctl.now = `${day}T09:00:00.000Z`;
  await seller().completeSale({
    lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 1000 }],
    payments: [{ method: 'cash', amountMicros: 2_500_000 }],
  });
  ctl.now = before;
}

async function closeDayOn(day: string) {
  const before = ctl.now;
  ctl.now = `${day}T20:00:00.000Z`;
  await seller().closeDay(0, 0);
  ctl.now = before;
}

function renderCompliance(extra: Partial<React.ComponentProps<typeof App>> = {}) {
  window.location.hash = '#/compliance';
  return render(
    <App
      store={rig.store}
      clock={() => ctl.now}
      initialUser={MANAGER}
      device={rig.store.deviceId}
      devices={{ scale: rig.scale, drawer: rig.drawer, printer: rig.printer }}
      drafts={rig.drafts}
      signer={signer}
      {...extra}
    />,
  );
}

const waitUi = { timeout: 5000 };

beforeEach(async () => {
  download.mockClear();
  ctl.now = '2026-04-02T09:00:00.000Z';
  rig = await makeRig();
  signer = await WebCryptoSigner.generate();
});

describe('Conformité: audit in French', () => {
  it('maps signature items to French sentences and hides the core message', () => {
    const d = (message: string) =>
      rowOf('signature', [{ check: 'signature', severity: 'blocking', message }]).detail;
    expect(d('ticket 1: unsigned although the device key is registered')).toContain(
      t('compliance.found.signature.unsigned'),
    );
    expect(d('ticket 1: signature does not verify with the registered key')).toContain(
      t('compliance.found.signature.invalid'),
    );
    expect(d('ticket 1: signed but no key is registered for the device')).toContain(
      t('compliance.found.signature.nokey'),
    );
    for (const c of AUDIT_CHECKS) {
      const text = rowOf(c, [{ check: c, severity: 'blocking', message: 'english core text' }]);
      expect(text.detail).not.toContain('english core text');
      expect(text.detail).not.toMatch(/compliance\.found/);
    }
  });

  it('shows the core message only after « Détail technique »', async () => {
    await sellOn('2026-03-10');
    // a sale without signer once the key is registered: a blocking signature item
    ctl.now = '2026-03-10T10:00:00.000Z';
    await createKilo({
      store: rig.store,
      clock: () => ctl.now,
      actor: 'seed',
      deviceId: rig.store.deviceId,
      role: 'manager',
    }).completeSale({
      lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 1000 }],
      payments: [{ method: 'cash', amountMicros: 2_500_000 }],
    });
    renderCompliance({ signer: null });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: t('compliance.audit.run') }));
    const tech = await screen.findByTestId('audit-tech-signature', undefined, waitUi);
    expect(screen.queryByTestId('audit-technical')).toBeNull();
    await user.click(tech);
    expect(await screen.findByTestId('audit-technical')).toBeInTheDocument();
  });
});

describe('Conformité: chain audit', () => {
  it('runs the audit and lists one row per check with the manager banner', async () => {
    await sellOn('2026-03-10');
    await closeDayOn('2026-03-10');
    const user = userEvent.setup();
    renderCompliance();
    await user.click(await screen.findByRole('button', { name: t('compliance.audit.run') }));
    const list = await screen.findByTestId('audit-list', undefined, waitUi);
    expect(within(list).getAllByRole('listitem')).toHaveLength(12);
    expect(screen.getByText(/Aucune anomalie bloquante/)).toBeInTheDocument();
    expect(within(list).getAllByText(t('compliance.status.ok')).length).toBeGreaterThan(0);
    // The list is the design-system AuditList, named and explained in French.
    expect(list.tagName).toBe('UL');
    expect(list).toHaveAccessibleName(t('compliance.audit.listLabel'));
    expect(within(list).getByText(t('compliance.check.chain'))).toBeInTheDocument();
    expect(within(list).getByText(new RegExp(t('compliance.check.chain.why')))).toBeInTheDocument();
  });

  it('explains every check in French and keeps the core message as technical detail', () => {
    for (const c of AUDIT_CHECKS) {
      expect(t(`compliance.check.${c}`)).not.toBe(`compliance.check.${c}`);
      expect(t(`compliance.check.${c}.why`)).not.toBe(`compliance.check.${c}.why`);
    }
    const d = rowOf('chain', [{ check: 'chain', severity: 'blocking', message: 'prev mismatch' }]);
    expect(d.detail).toContain(t('compliance.check.chain.why'));
    expect(d.detail).toContain(t('compliance.found.chain'));
    expect(d.detail).not.toContain('prev mismatch');
    expect(d.technical).toEqual(['prev mismatch']);
  });

  it('maps blocking items to fail and warnings to a warning row', () => {
    const items: AuditItem[] = [
      { check: 'signature', severity: 'blocking', message: 'bad signature' },
      { check: 'jet', severity: 'warning', message: 'clock moved back' },
    ];
    expect(rowOf('signature', items)).toMatchObject({ status: 'fail' });
    expect(rowOf('signature', items).detail).toContain(t('compliance.found.signature.other'));
    expect(rowOf('signature', items).detail).not.toContain('bad signature');
    expect(rowOf('signature', items).technical).toEqual(['bad signature']);
    expect(rowOf('jet', items)).toMatchObject({ status: 'warning' });
    expect(rowOf('hash', items)).toMatchObject({ status: 'ok' });
  });

  it('is reserved to the manager', async () => {
    window.location.hash = '#/compliance';
    render(
      <App
        store={rig.store}
        clock={() => ctl.now}
        initialUser={{ id: 'u-cashier', name: 'Caissier', role: 'cashier' }}
        device={rig.store.deviceId}
      />,
    );
    expect(await screen.findByText(t('auth.denied.title'))).toBeInTheDocument();
  });
});

describe('Conformité: closures', () => {
  it('closes a finished month after a confirmation, then shows it in the history', async () => {
    await sellOn('2026-03-10');
    await closeDayOn('2026-03-10');
    const user = userEvent.setup();
    renderCompliance();
    const action = await screen.findByRole(
      'button',
      { name: t('compliance.close.action.month', { period: '2026-03' }) },
      waitUi,
    );
    expect(action).toBeEnabled();
    // The current month is not over: its button is disabled and the reason is written.
    expect(
      screen.getByText(t('compliance.close.notEnded', { period: '2026-04' })),
    ).toBeInTheDocument();
    await user.click(action);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(t('compliance.close.confirmBody'))).toBeInTheDocument();
    // Nothing is closed before the confirmation.
    expect((await seller().closures()).some((c) => c.kind === 'month')).toBe(false);
    await user.click(
      within(dialog).getByRole('button', {
        name: t('compliance.close.action.month', { period: '2026-03' }),
      }),
    );
    expect(
      await screen.findByText(t('compliance.close.done.month', { period: '2026-03' })),
    ).toBeInTheDocument();
    const entries = await seller().closures();
    expect(entries.find((c) => c.kind === 'month')).toMatchObject({
      period: '2026-03',
      signed: true,
    });
    const history = screen.getByTestId('closure-history');
    await waitFor(() =>
      expect(within(history).getAllByText(t('compliance.history.signed'))).toHaveLength(2),
    );
  });

  it('opens the details of a Z: totals by payment and VAT rate, tickets, period, signature', async () => {
    await sellOn('2026-03-10');
    await closeDayOn('2026-03-10');
    const user = userEvent.setup();
    renderCompliance();
    const history = await screen.findByTestId('closure-history', undefined, waitUi);
    await user.click(
      await within(history).findByRole('button', {
        name: t('compliance.z.details', { day: '10/03/2026' }),
      }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(t('compliance.z.title', { day: '10/03/2026' }))).toBeVisible();
    expect(within(dialog).getByText(t('compliance.z.tickets', { count: 1 }))).toBeVisible();
    expect(
      within(dialog).getByText(t('compliance.z.period', { period: '10/03/2026' })),
    ).toBeVisible();
    expect(within(dialog).getByText(t('pos.method.cash'))).toBeVisible();
    expect(within(dialog).getByText('5,5 %')).toBeVisible();
    expect(within(dialog).getByText(t('compliance.history.signed'))).toBeVisible();
    expect(within(dialog).getByTestId('z-signature')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: t('compliance.z.close') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens a Z from its keyboard-focusable button; the dialog only offers « Fermer »', async () => {
    await sellOn('2026-03-10');
    await closeDayOn('2026-03-10');
    const user = userEvent.setup();
    renderCompliance();
    const history = await screen.findByTestId('closure-history', undefined, waitUi);
    const row = await within(history).findByRole('button', {
      name: t('compliance.z.details', { day: '10/03/2026' }),
    });
    row.focus();
    expect(row).toHaveFocus();
    await user.keyboard('{Enter}');
    const dialog = within(await screen.findByRole('dialog'));
    // The info button plus the DS close cross, nothing else.
    expect(dialog.getAllByRole('button')).toHaveLength(2);
    expect(dialog.getByRole('button', { name: t('compliance.z.close') })).toBeVisible();
    expect(dialog.queryByRole('button', { name: t('common.ok') })).toBeNull();
  });

  it('keeps closure rows out of the tab order: only the details button is focusable', async () => {
    await sellOn('2026-03-10');
    await closeDayOn('2026-03-10');
    renderCompliance();
    const history = await screen.findByTestId('closure-history', undefined, waitUi);
    await within(history).findByRole('button', {
      name: t('compliance.z.details', { day: '10/03/2026' }),
    });
    for (const row of within(history).getAllByRole('row'))
      expect(row).not.toHaveAttribute('tabindex');
  });

  it('spaces « Clôturé en retard » from the date with a layout gap, not a space', async () => {
    await sellOn('2026-03-10');
    // Closed in April for a March day: late.
    await seller().closeDay(0, 0, '2026-03-10');
    renderCompliance();
    const history = await screen.findByTestId('closure-history', undefined, waitUi);
    const badge = await within(history).findByText(t('compliance.history.late'));
    const cell = badge.closest('td')!;
    // The date and the badge sit in an Inline (flex gap from tokens).
    expect(cell.firstElementChild?.className).toMatch(/kl-inline/);
    expect(cell.textContent).not.toMatch(/\d (?=Clôturé)/);
  });

  it('shows the missing Z in French and refuses a closure that became impossible', async () => {
    await sellOn('2026-03-10');
    await closeDayOn('2026-03-10');
    const user = userEvent.setup();
    renderCompliance();
    const action = await screen.findByRole(
      'button',
      { name: t('compliance.close.action.month', { period: '2026-03' }) },
      waitUi,
    );
    await user.click(action);
    const dialog = await screen.findByRole('dialog');
    // A sale without Z appears on another day while the dialog is open (sync from another till).
    await sellOn('2026-03-12');
    await user.click(
      within(dialog).getByRole('button', {
        name: t('compliance.close.action.month', { period: '2026-03' }),
      }),
    );
    expect(await screen.findByText(t('compliance.close.refused'))).toBeInTheDocument();
    expect(
      screen.getAllByText(t('compliance.close.missingZ', { dates: '12/03/2026' })).length,
    ).toBeGreaterThan(0);
    expect((await seller().closures()).some((c) => c.kind === 'month')).toBe(false);
  });

  it('translates every closure refusal', () => {
    expect(
      closureError(new KiloError('missing_z', 'x', undefined, { dates: ['2026-03-12'] })),
    ).toBe(t('compliance.close.missingZ', { dates: '12/03/2026' }));
    expect(
      closureError(
        new KiloError('months_not_closed', 'x', undefined, { dates: ['2026-01', '2026-02'] }),
      ),
    ).toBe(t('compliance.close.missingMonths', { months: '2026-01, 2026-02' }));
    for (const code of [
      'month_already_closed',
      'already_closed',
      'period_not_ended',
      'signer_required',
    ] as const) {
      const msg = closureError(new KiloError(code, 'english detail'));
      expect(msg).toBe(t(`error.${code}`));
      expect(msg).not.toBe(`error.${code}`);
    }
  });

  it('says so and disables the close buttons when the signing key is unavailable', async () => {
    await sellOn('2026-03-10');
    await closeDayOn('2026-03-10');
    renderCompliance({ signer: null });
    expect(await screen.findByText(t('compliance.signer.missing'))).toBeInTheDocument();
    const action = await screen.findByRole(
      'button',
      { name: t('compliance.close.action.month', { period: '2026-03' }) },
      waitUi,
    );
    expect(action).toBeDisabled();
  });
});

describe('Conformité: technical journal', () => {
  it('lists the journal and filters by kind', async () => {
    const user = userEvent.setup();
    renderCompliance();
    const journal = await screen.findByTestId('tech-journal');
    // recordStart() ran once at app start.
    expect(
      await within(journal).findByText(
        t('compliance.jet.kind.software_version', {}),
        { selector: 'td' },
        waitUi,
      ),
    ).toBeInTheDocument();
    await user.selectOptions(within(journal).getByLabelText(t('compliance.jet.kind')), 'error');
    expect(await within(journal).findByText(t('compliance.jet.none.title'))).toBeInTheDocument();
    await user.selectOptions(
      within(journal).getByLabelText(t('compliance.jet.kind')),
      'software_version',
    );
    expect(
      await within(journal).findByText(t('compliance.jet.kind.software_version'), {
        selector: 'td',
      }),
    ).toBeInTheDocument();
  });

  it('filters by date', async () => {
    const user = userEvent.setup();
    renderCompliance();
    const journal = await screen.findByTestId('tech-journal');
    await within(journal).findByText(
      t('compliance.jet.kind.software_version'),
      { selector: 'td' },
      waitUi,
    );
    await user.type(within(journal).getByLabelText(t('compliance.jet.from')), '2030-01-01');
    expect(await within(journal).findByText(t('compliance.jet.none.title'))).toBeInTheDocument();
  });
});

describe('Conformité: server archives', () => {
  const GRANT = { url: 'https://sync.example.test', token: 'tok', storeId: 's', deviceId: 'd' };
  const down = async () => ({ status: 503, json: async () => ({}) });
  const reply = (status: number, body: unknown, text = '') =>
    Promise.resolve({ status, json: async () => body, text: async () => text });

  it('is not paired: a clear notice and nothing else blocks', async () => {
    renderCompliance();
    expect(await screen.findByText(t('compliance.archives.unpaired'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('compliance.audit.run') })).toBeEnabled();
  });

  it('lists the archives and downloads one, recording the export', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    const archiveFetch = vi.fn<ArchiveFetch>((url) =>
      url.endsWith('/archives')
        ? reply(200, {
            archives: [
              {
                month: '2026-03',
                deviceId: 'dev-A',
                eventCount: 42,
                createdAt: '2026-04-01T02:00:00.000Z',
                manifestSignature: 'm',
              },
            ],
          })
        : reply(200, undefined, '{"manifest":true}\n{"id":"e1"}\n'),
    );
    const user = userEvent.setup();
    renderCompliance({ archiveFetch, fetch: down });
    const panel = await screen.findByTestId('archives-panel');
    const button = await within(panel).findByRole(
      'button',
      { name: t('compliance.archives.download', { month: '2026-03', device: 'dev-A' }) },
      waitUi,
    );
    await user.click(button);
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(
        'kilo-s-2026-03-dev-A.jsonl',
        '{"manifest":true}\n{"id":"e1"}\n',
        'application/x-ndjson',
      ),
    );
    await waitFor(async () => {
      const exports = (await rig.store.all()).filter(
        (e) =>
          e.type === 'tech.event' &&
          (e.payload as { kind: string; detail?: string }).kind === 'export' &&
          (e.payload as { detail?: string }).detail === 'archive 2026-03 dev-A',
      );
      expect(exports).toHaveLength(1);
    });
  });

  it('offline or 404: a notice, no crash, the rest of the screen keeps working', async () => {
    localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
    const archiveFetch: ArchiveFetch = () => Promise.reject(new Error('network down'));
    const user = userEvent.setup();
    renderCompliance({ archiveFetch, fetch: down });
    const panel = await screen.findByTestId('archives-panel');
    expect(
      await within(panel).findByText(t('compliance.archives.err.offline'), undefined, waitUi),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('compliance.audit.run') }));
    expect(await screen.findByTestId('audit-list', undefined, waitUi)).toBeInTheDocument();
  });
});
