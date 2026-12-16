import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { hashEvent, WebCryptoSigner, type KiloEvent, type UnhashedEvent } from '@kilo/core';
import {
  createKilo,
  createUser,
  MemoryEventStore,
  type SyncFetch,
  type SyncTransport,
} from '@kilo/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { MANAGER } from '../../test/helpers';
import { makeRig } from '../../test/pos';
import { endRestore } from './restoreSession';
import { summarize } from './summary';

const waitUi = { timeout: 5000 };
const URL_OK = 'https://sync.example.test';
const GRANT = { storeId: 's', deviceId: 'register-3', token: 'tk' };

const pairFetch: SyncFetch = async () => ({ status: 200, json: async () => GRANT });

/** Serves a pre-built store log, 7 events per page, like the server does. */
class LogTransport implements SyncTransport {
  pulls = 0;
  failNext = 0;
  /** Fails every pull from this call number on (1-based), 0 = never. */
  failFrom = 0;
  constructor(readonly log: KiloEvent[]) {}
  async push() {
    return { accepted: 0 } as never;
  }
  async pull(_s: string, after: number, limit: number) {
    this.pulls++;
    if (this.failFrom > 0 && this.pulls >= this.failFrom) throw new Error('server down');
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error('server down');
    }
    const events = this.log.slice(after, after + Math.min(limit, 7));
    return { events, cursor: after + events.length, more: after + events.length < this.log.length };
  }
}

/** The store of the lost register-1 (device "d" of the shared test helpers): catalogue, stock, a sale, a Z, a user. */
async function sourceLog(): Promise<KiloEvent[]> {
  const rig = await makeRig();
  await createUser(rig.store, { name: 'Gérant', role: 'manager', pin: '482915', actor: 'system' });
  const kilo = createKilo({
    store: rig.store,
    clock: () => '2026-01-05T09:00:00.000Z',
    actor: 'seed',
    role: 'manager',
    signer: await WebCryptoSigner.generate(),
  });
  await kilo.completeSale({
    lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 1000 }],
    payments: [{ method: 'cash', amountMicros: 2_500_000 }],
  });
  await kilo.closeDay(0, 0);
  return rig.store.all();
}

/** Changes one event and re-hashes the device chain from it, so only the audit can notice. */
async function tamper(log: KiloEvent[], type: KiloEvent['type'], edit: (e: KiloEvent) => void) {
  const out = structuredClone(log);
  const i = out.findIndex((e) => e.type === type);
  edit(out[i]!);
  let prev = out[i]!.prevHash;
  for (let k = i; k < out.length; k++) {
    if (out[k]!.deviceId !== out[i]!.deviceId) continue;
    out[k]!.prevHash = prev;
    const { hash: _h, prevHash: _p, ...rest } = out[k]!;
    void _h;
    void _p;
    out[k]!.hash = await hashEvent(prev, rest as UnhashedEvent);
    prev = out[k]!.hash;
  }
  return out;
}

function renderRestore(transport: SyncTransport) {
  const store = new MemoryEventStore({ storeId: 's', deviceId: 'register-3' });
  render(<App store={store} requireIdentityChoice fetch={pairFetch} transport={transport} />);
  return store;
}

async function pairForRestore() {
  fireEvent.click(await screen.findByRole('button', { name: t('restore.entry.action') }, waitUi));
  fireEvent.change(await screen.findByLabelText(t('settings.sync.url')), {
    target: { value: URL_OK },
  });
  fireEvent.change(screen.getByLabelText(t('settings.sync.pair.code')), {
    target: { value: 'ABCDEFGH' },
  });
  fireEvent.click(screen.getByRole('button', { name: t('settings.sync.pair.submit') }));
}

let log: KiloEvent[];
beforeEach(async () => {
  localStorage.clear();
  window.location.hash = '#/';
  log = await sourceLog();
});
afterEach(() => {
  endRestore();
  localStorage.clear();
});

describe('summarize', () => {
  it('counts what the log holds and lists the other registers', () => {
    const s = summarize(log, 'register-3');
    expect(s.products).toBe(3);
    expect(s.lots).toBeGreaterThan(0);
    expect(s.tickets).toBe(1);
    expect(s.users).toBe(1);
    expect(s.lastClosure).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(s.others.map((r) => r.deviceId)).toEqual(['d']);
    expect(summarize(log, 'd').others).toEqual([]);
  });
});

describe('restore a blank workstation', () => {
  it('is offered next to normal pairing and explains when to use it', async () => {
    renderRestore(new LogTransport(log));
    expect(
      await screen.findByLabelText(t('settings.sync.pair.code'), undefined, waitUi),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('restore.entry.action') }));
    expect(await screen.findByText(t('restore.form.when'))).toBeInTheDocument();
    expect(screen.getByText(t('restore.provisional.title'))).toBeInTheDocument();
    expect(screen.getByText(t('restore.provisional.tag'))).toBeInTheDocument();
    expect(screen.getByText(t('restore.provisional.body'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('settings.sync.url'))).toBeInTheDocument();
  });

  it('pulls the store, shows progress, the summary and a clean audit, then signs in', async () => {
    const transport = new LogTransport(log);
    const store = renderRestore(transport);
    await pairForRestore();
    const summary = await screen.findByTestId('restore-summary', undefined, waitUi);
    expect(transport.pulls).toBeGreaterThan(1); // several pages
    const count = (label: string) =>
      within(summary).getByText(label).parentElement?.textContent ?? '';
    expect(count(t('restore.summary.products'))).toContain('3');
    expect(count(t('restore.summary.tickets'))).toContain('1');
    expect(within(summary).getByText(/Dernière clôture : \d\d\/\d\d\/\d{4}/)).toBeInTheDocument();
    expect(summary.textContent).toContain(t('restore.summary.events', { count: log.length }));
    expect(
      within(summary).getByText(t('compliance.audit.ok', { warnings: 0 })),
    ).toBeInTheDocument();
    expect(screen.queryByText(t('restore.check.blockedBody'))).toBeNull();
    expect((await store.all()).length).toBeGreaterThanOrEqual(log.length);

    fireEvent.click(screen.getByRole('button', { name: t('restore.done.continue') }));
    // The pulled user is offered at sign-in (not the manager bootstrap).
    expect(await screen.findByText('Gérant', undefined, waitUi)).toBeInTheDocument();
    expect(screen.queryByLabelText(t('auth.bootstrap.name'))).toBeNull();
  });

  it('explains a server that cannot be reached, keeps what was pulled, and retries', async () => {
    const transport = new LogTransport(log);
    transport.failNext = 1;
    renderRestore(transport);
    await pairForRestore();
    expect(
      await screen.findByText(t('restore.pull.failed'), undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('restore-summary')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('restore.retry') }));
    expect(await screen.findByTestId('restore-summary', undefined, waitUi)).toBeInTheDocument();
  });

  it('blocks on a tampered log with a blocking audit item and offers a retry, deleting nothing', async () => {
    const bad = await tamper(log, 'day.closed', (e) => {
      if (e.type === 'day.closed') e.payload.salesCount += 5;
    });
    const store = renderRestore(new LogTransport(bad));
    await pairForRestore();
    const summary = await screen.findByTestId('restore-summary', undefined, waitUi);
    expect(within(summary).getByText(t('restore.check.blockedBody'))).toBeInTheDocument();
    expect(within(summary).getByText(/anomalie\(s\) bloquante\(s\)/)).toBeInTheDocument();
    expect(within(summary).getAllByText(t('compliance.status.fail')).length).toBeGreaterThan(0);
    expect(within(summary).getByRole('button', { name: t('restore.retry') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('restore.done.continue') })).toBeNull();
    expect((await store.all()).length).toBeGreaterThanOrEqual(bad.length);
  });

  it('reports events refused at import (hash mismatch) as blocking', async () => {
    const bad = structuredClone(log);
    const i = bad.findIndex((e) => e.type === 'product.created');
    (bad[i] as { actor: string }).actor = 'forged';
    renderRestore(new LogTransport(bad));
    await pairForRestore();
    expect(
      await screen.findByText(/événement\(s\) refusé\(s\) à la réception/, undefined, waitUi),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('restore.done.continue') })).toBeNull();
  });

  it('journals the choice « ce poste remplace la caisse … » as a tech.event', async () => {
    const store = renderRestore(new LogTransport(log));
    await pairForRestore();
    await screen.findByTestId('restore-summary', undefined, waitUi);
    const select = screen.getByLabelText(t('restore.replace.label'));
    const save = screen.getByRole('button', { name: t('restore.replace.save') });
    expect(save).toBeDisabled();
    fireEvent.change(select, { target: { value: 'd' } });
    fireEvent.click(save);
    expect(
      await screen.findByText(t('restore.replace.done', { device: 'd' }), undefined, waitUi),
    ).toBeInTheDocument();
    await waitFor(async () => {
      const own = (await store.all()).filter((e) => e.deviceId === 'register-3');
      expect(
        own.some(
          (e) =>
            e.type === 'tech.event' &&
            e.payload.kind === 'register.replaced' &&
            e.payload.replacedDeviceId === 'd',
        ),
      ).toBe(true);
    });
  });

  it('shows the number of events received so far when the pull stops midway', async () => {
    const transport = new LogTransport(log);
    transport.failFrom = 2; // the first page (7 events) is imported, the second fails
    renderRestore(transport);
    await pairForRestore();
    expect(
      await screen.findByText(t('restore.pull.failedBody', { count: 7 }), undefined, waitUi),
    ).toBeInTheDocument();
  });

  it('keeps the restore open after a reload while the audit is blocking', async () => {
    const bad = await tamper(log, 'day.closed', (e) => {
      if (e.type === 'day.closed') e.payload.salesCount += 5;
    });
    const first = render(
      <App
        store={new MemoryEventStore({ storeId: 's', deviceId: 'register-3' })}
        requireIdentityChoice
        fetch={pairFetch}
        transport={new LogTransport(bad)}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: t('restore.entry.action') }, waitUi));
    expect(localStorage.getItem('kilo.restore')).toBe('1');
    fireEvent.change(await screen.findByLabelText(t('settings.sync.url')), {
      target: { value: URL_OK },
    });
    fireEvent.change(screen.getByLabelText(t('settings.sync.pair.code')), {
      target: { value: 'ABCDEFGH' },
    });
    fireEvent.click(screen.getByRole('button', { name: t('settings.sync.pair.submit') }));
    const summary = await screen.findByTestId('restore-summary', undefined, waitUi);
    expect(within(summary).getByText(t('restore.check.blockedBody'))).toBeInTheDocument();

    // Reload: everything unmounts, the persisted pairing and restore flag remain.
    first.unmount();
    render(
      <App
        store={new MemoryEventStore({ storeId: 's', deviceId: 'register-3' })}
        fetch={pairFetch}
        transport={new LogTransport(bad)}
      />,
    );
    const again = await screen.findByTestId('restore-summary', undefined, waitUi);
    expect(within(again).getByText(t('restore.check.blockedBody'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('restore.done.continue') })).toBeNull();
    expect(localStorage.getItem('kilo.restore')).toBe('1');
  });

  it('clears the restore flag only on a clean finish', async () => {
    renderRestore(new LogTransport(log));
    await pairForRestore();
    await screen.findByTestId('restore-summary', undefined, waitUi);
    expect(localStorage.getItem('kilo.restore')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: t('restore.done.continue') }));
    await screen.findByText('Gérant', undefined, waitUi);
    expect(localStorage.getItem('kilo.restore')).toBeNull();
  });

  it('shows « register.replaced » in the technical journal with its French label and the register', async () => {
    const rig = await makeRig();
    const kilo = createKilo({
      store: rig.store,
      clock: () => '2026-03-01T09:00:00.000Z',
      actor: 'system',
      deviceId: rig.store.deviceId,
    });
    await kilo.recordRegisterReplaced('OLD-1');
    window.location.hash = '#/compliance';
    render(
      <App
        store={rig.store}
        initialUser={MANAGER}
        device={rig.store.deviceId}
        devices={{ scale: rig.scale, drawer: rig.drawer, printer: rig.printer }}
        drafts={rig.drafts}
      />,
    );
    const journal = await screen.findByTestId('tech-journal', undefined, waitUi);
    expect(
      await within(journal).findByText(
        t('compliance.jet.kind.register.replaced'),
        { selector: 'td' },
        waitUi,
      ),
    ).toBeInTheDocument();
    expect(
      within(journal).getByText(t('compliance.jet.replaced', { device: 'OLD-1' })),
    ).toBeInTheDocument();
  });
});
