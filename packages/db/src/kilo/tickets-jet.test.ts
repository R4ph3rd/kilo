// FISCAL: signed tickets and refunds, duplicates, receipt data, technical events journal.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SimulatedSigner,
  signatureFingerprint,
  verifyRefundSignature,
  verifyTicketSignature,
  type DraftLine,
  type Sale,
} from '@kilo/core';
import { createKilo } from './commands.js';
import { KILO_SOFTWARE_VERSION } from './version.js';
import { catalogueEvents, makePos } from './test-util.js';

const signer = new SimulatedSigner('register-1');
const cash = (n: number) => [{ method: 'cash' as const, amountMicros: n }];
const unit = (q: number): DraftLine => ({ kind: 'unit', productId: 'pk', quantityMilli: q });

async function setup(
  opts: { signer?: SimulatedSigner | null; role?: 'manager' | 'cashier' | 'receiver' } = {},
) {
  const sg = opts.signer === null ? undefined : (opts.signer ?? signer);
  const p = makePos({
    role: opts.role ?? 'manager',
    start: '2026-03-10T09:00:00.000Z',
    ...(sg ? { signer: sg } : {}),
  });
  await p.store.appendMany(
    catalogueEvents({
      products: [{ id: 'pk', kind: 'packaged', unit: 'piece', vatBps: 550 }],
      lots: [
        {
          id: 'l1',
          productId: 'pk',
          expiry: '2027-01-01',
          receivedAt: '2026-03-01T08:00:00Z',
          qty: 1_000_000,
        },
      ],
      prices: [
        { id: 'snap', productId: 'pk', unitPriceMicros: 2_500_000, from: '2026-03-01T00:00:00Z' },
      ],
    }),
  );
  return p;
}

const payloadOf = <T>(e: { payload: unknown }) => e.payload as T;

describe('signed tickets and refunds', () => {
  it('signs each ticket with its grand total, chained to the previous ticket', async () => {
    const { kilo } = await setup();
    const a = await kilo.completeSale({ lines: [unit(2000)], payments: cash(5_000_000) });
    const b = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    expect(a.sale.grandTotalMicros).toBe(5_000_000);
    expect(b.sale.grandTotalMicros).toBe(7_500_000);
    expect(a.sale.prevSignature).toBe('');
    expect(b.sale.prevSignature).toBe(a.sale.signature);
    expect(await verifyTicketSignature(signer, a.sale)).toBe(true);
    expect(await verifyTicketSignature(signer, b.sale)).toBe(true);
    // the stored event carries the same signed ticket
    const stored = payloadOf<{ sale: Sale }>(a.events[0]!).sale;
    expect(await verifyTicketSignature(signer, stored)).toBe(true);
  });

  it('signs a refund in the same chain, with the net grand total after it', async () => {
    const { kilo } = await setup();
    const a = await kilo.completeSale({ lines: [unit(2000)], payments: cash(5_000_000) });
    const r = await kilo.refund(
      a.sale.id,
      [{ saleLineId: a.sale.lines[0]!.id, quantity: 1000 }],
      'cash',
    );
    const p = payloadOf<{
      grandTotalMicros: number;
      signature: string;
      prevSignature: string;
      totalMicros: number;
    }>(r.event);
    expect(p.totalMicros).toBe(2_500_000);
    expect(p.grandTotalMicros).toBe(2_500_000);
    expect(p.prevSignature).toBe(a.sale.signature);
    expect(await verifyRefundSignature(signer, p)).toBe(true);
    const c = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    expect(c.sale.prevSignature).toBe(p.signature);
    expect(c.sale.grandTotalMicros).toBe(5_000_000);
  });

  it('fails verification when a ticket, a refund or the chain link is tampered with', async () => {
    const { kilo } = await setup();
    const a = await kilo.completeSale({ lines: [unit(2000)], payments: cash(5_000_000) });
    expect(await verifyTicketSignature(signer, { ...a.sale, totalMicros: 1 as never })).toBe(false);
    expect(await verifyTicketSignature(signer, { ...a.sale, grandTotalMicros: 1 as never })).toBe(
      false,
    );
    expect(await verifyTicketSignature(signer, { ...a.sale, prevSignature: 'x' })).toBe(false);
    expect(await verifyTicketSignature(new SimulatedSigner('other'), a.sale)).toBe(false);
    const r = await kilo.refund(
      a.sale.id,
      [{ saleLineId: a.sale.lines[0]!.id, quantity: 1000 }],
      'cash',
    );
    const p = payloadOf<{ totalMicros: number; signature: string; prevSignature: string }>(r.event);
    expect(await verifyRefundSignature(signer, { ...p, totalMicros: 1 } as typeof p)).toBe(false);
  });

  it('keeps tickets unsigned without a signer', async () => {
    const { kilo } = await setup({ signer: null });
    const a = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    expect(a.sale.signature).toBeUndefined();
    expect(a.sale.grandTotalMicros).toBeUndefined();
    expect(await verifyTicketSignature(signer, a.sale)).toBe(false);
    const rd = await kilo.receiptData(a.sale.id);
    expect(rd).toMatchObject({ signed: false, fingerprint: null });
  });
});

describe('receipt data and duplicates', () => {
  it('gives the fingerprint of the signature and the software version', async () => {
    const { kilo } = await setup();
    const a = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    const rd = await kilo.receiptData(a.sale.id);
    expect(rd?.fingerprint).toMatch(/^[0-9A-F]{8}$/);
    expect(rd?.fingerprint).toBe(await signatureFingerprint(a.sale.signature!));
    expect(rd?.softwareVersion).toBe(KILO_SOFTWARE_VERSION);
    expect(rd?.grandTotalMicros).toBe(2_500_000);
    expect(await kilo.receiptData('nope')).toBeNull();
  });

  it('the root manifest version equals the software version (R2-F4)', () => {
    const root = JSON.parse(
      readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'),
    );
    expect(KILO_SOFTWARE_VERSION).toBe(root.version);
  });

  it('journals a key replacement with both fingerprints, and a first key without entry', async () => {
    const a = new SimulatedSigner('register-1');
    const b = new SimulatedSigner('register-2');
    const p1 = makePos({ start: '2026-03-10T09:00:00.000Z', signer: a });
    await p1.kilo.reportError('x', 'first command registers the key');
    expect(await p1.kilo.techJournal({ kind: 'settings_changed' })).toHaveLength(0);
    const p2 = makePos({ start: '2026-03-10T09:00:00.000Z', signer: b, store: p1.store });
    await p2.kilo.reportError('x', 'second command, new key');
    const entries = await p2.kilo.techJournal({ kind: 'settings_changed' });
    expect(entries).toHaveLength(1);
    const fp = (s: SimulatedSigner) =>
      signatureFingerprint(
        JSON.stringify({
          crv: s.publicKeyJwk.crv,
          kty: s.publicKeyJwk.kty,
          x: s.publicKeyJwk.x,
          y: s.publicKeyJwk.y,
        }),
      );
    expect(JSON.stringify(entries[0])).toContain(
      `device key replaced ${await fp(a)} -> ${await fp(b)}`,
    );
    // the same key again adds nothing
    await p2.kilo.reportError('x', 'again');
    expect(await p2.kilo.techJournal({ kind: 'settings_changed' })).toHaveLength(1);
  });

  it('default version equals the package version', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    expect(KILO_SOFTWARE_VERSION).toBe(pkg.version);
  });

  it('numbers duplicates 1, 2 and lists them; a cashier may print them', async () => {
    const { kilo, store, ctl } = await setup({ role: 'cashier' });
    const a = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    expect(await kilo.duplicateReceipt(a.sale.id)).toBe(1);
    ctl.now = '2026-03-10T10:00:00.000Z';
    expect(await kilo.duplicateReceipt(a.sale.id)).toBe(2);
    const copies = await kilo.receiptCopies(a.sale.id);
    expect(copies.map((c) => c.copyNumber)).toEqual([1, 2]);
    expect((await kilo.receiptData(a.sale.id))?.copies).toBe(2);
    const dup = (await store.all()).filter((e) => e.type === 'ticket.duplicated');
    expect(dup.map((e) => e.payload)).toEqual([
      { saleId: a.sale.id, copyNumber: 1 },
      { saleId: a.sale.id, copyNumber: 2 },
    ]);
    await expect(kilo.duplicateReceipt('missing')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('refuses a duplicate to a role that cannot sell', async () => {
    const m = await setup();
    const a = await m.kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    const r = makePos({ role: 'receiver', store: m.store });
    await expect(r.kilo.duplicateReceipt(a.sale.id)).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('technical events journal', () => {
  const kinds = async (kilo: Awaited<ReturnType<typeof setup>>['kilo']) =>
    (await kilo.techJournal()).map((e) => `${e.kind}:${e.detail ?? ''}`);

  it('records register.replaced before sign-in, once per replaced id, never for itself', async () => {
    const p = await setup();
    const anon = createKilo({
      store: p.store,
      clock: () => p.ctl.now,
      actor: 'nobody',
      deviceId: 'D',
      signer,
    });
    expect(await anon.recordRegisterReplaced('OLD-1', 'panne')).toBe(true);
    expect(await anon.recordRegisterReplaced('OLD-1')).toBe(false);
    expect(await anon.recordRegisterReplaced('OLD-2')).toBe(true);
    await expect(anon.recordRegisterReplaced('')).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(anon.recordRegisterReplaced('  ')).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(anon.recordRegisterReplaced('D')).rejects.toMatchObject({
      code: 'invalid_input',
    });
    const j = await p.kilo.techJournal({ kind: 'register.replaced' });
    expect(j.map((e) => e.replacedDeviceId)).toEqual(['OLD-1', 'OLD-2']);
    expect(j[0]!.reason).toBe('panne');
    expect((await p.kilo.auditChain()).ok).toBe(true);
  });

  it('records the software version once per start and again when it changes', async () => {
    const p = await setup();
    await p.kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    expect(await p.kilo.techJournal({ kind: 'software_version' })).toHaveLength(0);
    expect(await p.kilo.recordStart()).toBe(true);
    expect(await p.kilo.recordStart()).toBe(false);
    expect(await p.kilo.techJournal({ kind: 'software_version' })).toHaveLength(1);
    // same version after a restart: nothing new
    const again = createKilo({
      store: p.store,
      clock: () => p.ctl.now,
      actor: 'u1',
      role: 'manager',
      deviceId: 'D',
      signer,
    });
    expect(await again.recordStart()).toBe(false);
    expect(await again.techJournal({ kind: 'software_version' })).toHaveLength(1);
    // a new version is recorded once
    const upgraded = createKilo({
      store: p.store,
      clock: () => p.ctl.now,
      actor: 'u1',
      role: 'manager',
      deviceId: 'D',
      signer,
      softwareVersion: '9.9.9',
    });
    expect(await upgraded.recordStart()).toBe(true);
    expect(await upgraded.recordStart()).toBe(false);
    const v = await upgraded.techJournal({ kind: 'software_version' });
    expect(v.map((e) => e.detail)).toEqual([KILO_SOFTWARE_VERSION, '9.9.9']);
  });

  it('records settings changes, one per settings.changed, and none for a no-op write', async () => {
    const { kilo } = await setup();
    await kilo.setSetting('store.name', 'Chez Kilo');
    await kilo.setSetting('store.name', 'Chez Kilo');
    await kilo.setSetting('store.name', 'Chez Kilo 2');
    await kilo.saveApproachRate('s1', 100).catch(() => undefined);
    const j = await kilo.techJournal({ kind: 'settings_changed' });
    expect(j.map((e) => e.detail)).toEqual(['store.name', 'store.name']);
  });

  it('records a Z and a month closure once each', async () => {
    const { kilo, ctl } = await setup();
    await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    await kilo.closeDay(0, 0);
    ctl.now = '2026-04-01T08:00:00.000Z';
    await kilo.closeMonth('2026-03');
    const j = await kilo.techJournal({ kind: 'closure' });
    expect(j.map((e) => e.detail)).toEqual(['day 2026-03-10', 'month 2026-03']);
  });

  it('records sign-in, sign-out, failed PIN, archive, exports and errors', async () => {
    const { kilo } = await setup();
    await kilo.recordStart();
    await kilo.recordSignIn('u1');
    await kilo.recordFailedPin('u1');
    await kilo.recordFailedPin(null);
    await kilo.recordSignOut('u1');
    await kilo.recordArchive('archive 2026-03');
    const csv = await kilo.exportRegisterCsv();
    expect(csv).toContain('Date de réception');
    await kilo.recordExport('journal technique');
    await kilo.reportError('printer', 'paper out');
    expect(await kinds(kilo)).toEqual([
      `software_version:${KILO_SOFTWARE_VERSION}`,
      'sign_in:u1',
      'pin_failed:u1',
      'pin_failed:unknown',
      'sign_out:u1',
      'archive:archive 2026-03',
      'export:registre CSV',
      'export:journal technique',
      'error:printer: paper out',
    ]);
  });

  it('refuses exports and archives to a cashier, and bad input', async () => {
    const { kilo } = await setup({ role: 'cashier' });
    await expect(kilo.exportRegisterCsv()).rejects.toMatchObject({ code: 'forbidden' });
    await expect(kilo.recordArchive('x')).rejects.toMatchObject({ code: 'forbidden' });
    await expect(kilo.recordSignIn('')).rejects.toMatchObject({ code: 'invalid_input' });
    await kilo.reportError('x', 'y'); // anyone may report an error
  });

  it('filters by kind and by period, and stays chained and intact', async () => {
    const { kilo, store, ctl } = await setup();
    await kilo.recordSignIn('u1');
    ctl.now = '2026-03-12T09:00:00.000Z';
    await kilo.recordSignOut('u1');
    expect((await kilo.techJournal({ kind: 'sign_out' })).length).toBe(1);
    // events are stamped by the store clock (1 January 2026 in this setup)
    expect((await kilo.techJournal({ from: '2026-01-01', to: '2026-01-01' })).length).toBe(2);
    expect(await kilo.techJournal({ from: '2026-01-02' })).toEqual([]);
    expect(await kilo.techJournal({ to: '2025-12-31' })).toEqual([]);
    expect((await kilo.techJournal({ from: '2026-01-01T00:00:00.000Z' })).length).toBe(2);
    const events = await store.all();
    expect(events.filter((e) => e.type === 'tech.event').length).toBeGreaterThan(0);
    expect((await store.verify()).ok).toBe(true);
  });
});
