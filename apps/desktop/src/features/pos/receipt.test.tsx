import { render, within } from '@testing-library/react';
import type { Sale } from '@kilo/core';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PrintProvider, usePrint } from '../../app/print';
import { t } from '../../i18n';
import { frDateTime } from '../../lib/format';
import { buildTicketDocument } from './model';
import { missingMentions, storeProfile, type ReceiptDocument } from './receipt';
import { TicketPrintView } from './TicketPrintView';

const FULL = storeProfile({
  'store.name': 'Vrac du Marché',
  'store.address': '12 rue des Halles; 75001 Paris',
  'store.siret': '123 456 789 00012',
  'store.vatNumber': 'FR12123456789',
  'store.receiptFooter': 'Merci de votre visite',
});

const sale = (over: Record<string, unknown> = {}): Sale =>
  ({
    id: 's1',
    at: '2026-07-01T10:05:00.000Z',
    ticketNumber: 7,
    totalMicros: 12_000_000,
    changeMicros: 0,
    payments: [
      { method: 'card', amountMicros: 5_000_000 },
      { method: 'card', amountMicros: 7_000_000 },
    ],
    lines: [
      {
        id: 'l1',
        productId: 'p1',
        unit: 'kg',
        quantity: 1000,
        unitPriceMicros: 5_000_000,
        vatBps: 550,
        totalMicros: 5_000_000,
      },
      {
        id: 'l2',
        productId: 'p2',
        unit: 'piece',
        quantity: 1000,
        unitPriceMicros: 7_000_000,
        vatBps: 2000,
        totalMicros: 7_000_000,
      },
    ],
    vat: [
      { vatBps: 550, baseHtMicros: 4_739_336, vatMicros: 260_664, ttcMicros: 5_000_000 },
      { vatBps: 2000, baseHtMicros: 5_833_333, vatMicros: 1_166_667, ttcMicros: 7_000_000 },
    ],
    ...over,
  }) as unknown as Sale;

const names = new Map([
  ['p1', 'Lentilles'],
  ['p2', 'Savon'],
]);
const label = (m: string) => (m === 'card' ? 'Carte' : m);

function Show({ doc }: { doc: ReceiptDocument }) {
  const { printTicket } = usePrint();
  useEffect(() => printTicket(doc), [doc, printTicket]);
  return <TicketPrintView />;
}
function renderDoc(doc: ReceiptDocument) {
  document.querySelectorAll('[data-test-host]').forEach((n) => n.remove());
  // The view clears the ticket once printed; capture the markup through a spy on print.
  let html = '';
  window.print = vi.fn(() => {
    html = document.querySelector('[data-testid="ticket-print"]')?.outerHTML ?? '';
  });
  render(
    <PrintProvider>
      <Show doc={doc} />
    </PrintProvider>,
  );
  const host = document.createElement('div');
  host.setAttribute('data-test-host', '');
  host.innerHTML = html;
  document.body.appendChild(host);
  return within(host);
}

describe('buildTicketDocument', () => {
  it('carries the legal mentions, the date and the VAT rows computed by core', () => {
    const d = buildTicketDocument(sale(), names, FULL, label);
    expect(d.header).toEqual({
      name: 'Vrac du Marché',
      addressLines: ['12 rue des Halles', '75001 Paris'],
      siret: '123 456 789 00012',
      vatNumber: 'FR12123456789',
    });
    expect(d.footer).toBe('Merci de votre visite');
    expect(d.issuedAt).toBe('2026-07-01T10:05:00.000Z');
    expect(d.vat).toEqual([
      { vatBps: 550, base: 4_739_336, vat: 260_664, ttc: 5_000_000 },
      { vatBps: 2000, base: 5_833_333, vat: 1_166_667, ttc: 7_000_000 },
    ]);
    expect(d.ticketNumber).toBe('7');
  });
  it('still builds with missing mentions', () => {
    const p = storeProfile({ 'store.name': 'Épicerie du Marché' });
    const d = buildTicketDocument(sale(), names, p, label);
    expect(d.header).toEqual({ name: 'Épicerie du Marché', addressLines: [] });
    expect(d.footer).toBeUndefined();
    expect(missingMentions(storeProfile({}))).toEqual(['name', 'address', 'siret', 'vatNumber']);
    expect(missingMentions(FULL)).toEqual([]);
  });
});

describe('price-embedded label on a kg product', () => {
  it('prints the label amount and no weight', () => {
    const s = sale({
      lines: [
        {
          id: 'l1',
          productId: 'p1',
          unit: 'kg',
          kind: 'label_price',
          quantity: 298,
          quantityDerived: true,
          unitPriceMicros: 4_000_000,
          vatBps: 550,
          totalMicros: 1_190_000,
        },
        {
          id: 'l2',
          productId: 'p1',
          unit: 'kg',
          kind: 'label_price',
          quantity: 0,
          stockFlag: 'no_price_snapshot',
          unitPriceMicros: 0,
          vatBps: 550,
          totalMicros: 1_000_000,
        },
      ],
    });
    const d = buildTicketDocument(s, names, FULL, label);
    for (const l of d.lines) expect(l.grams).toBeUndefined();
    expect(d.lines.map((l) => l.unitPrice)).toEqual([1_190_000, 1_000_000]);
  });
});

describe('frDateTime (Europe/Paris)', () => {
  it('shows winter time (UTC+1) and summer time (UTC+2) around the DST change', () => {
    expect(frDateTime('2026-03-28T23:30:00.000Z')).toBe('29/03/2026 00:30');
    expect(frDateTime('2026-03-29T00:59:00.000Z')).toBe('29/03/2026 01:59');
    // 01:00Z is 03:00 CEST: 02:xx never exists on that day.
    expect(frDateTime('2026-03-29T01:00:00.000Z')).toBe('29/03/2026 03:00');
    expect(frDateTime('2026-10-25T00:30:00.000Z')).toBe('25/10/2026 02:30');
    expect(frDateTime('2026-10-25T01:30:00.000Z')).toBe('25/10/2026 02:30');
    expect(frDateTime('2026-10-25T02:30:00.000Z')).toBe('25/10/2026 03:30');
  });
});

describe('TicketPrintView', () => {
  it('prints mentions, date, VAT per rate, and two card payments without key clash', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const doc = buildTicketDocument(sale(), names, FULL, label);
    const v = renderDoc(doc);
    expect(v.getByText('Vrac du Marché')).toBeInTheDocument();
    expect(v.getByText('12 rue des Halles')).toBeInTheDocument();
    expect(v.getByText(t('pos.print.siret', { siret: '123 456 789 00012' }))).toBeInTheDocument();
    expect(v.getByText(t('pos.print.vatNumber', { vat: 'FR12123456789' }))).toBeInTheDocument();
    expect(v.getByText(t('pos.print.date', { date: '01/07/2026 12:05' }))).toBeInTheDocument();
    expect(v.getByText('5,5 %')).toBeInTheDocument();
    expect(v.getByText('20 %')).toBeInTheDocument();
    expect(v.getAllByText(/^Carte : /)).toHaveLength(2);
    expect(v.getByText('Merci de votre visite')).toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
  it('prints without mentions', () => {
    const v = renderDoc(buildTicketDocument(sale(), names, storeProfile({}), label));
    expect(v.queryByText(/SIRET/)).toBeNull();
    expect(v.getByText('5,5 %')).toBeInTheDocument();
  });
});

describe('TicketPrintView: fiscal fields of the document', () => {
  it('prints duplicate, mentions, signature and footer from the document', () => {
    const doc: ReceiptDocument = {
      ...buildTicketDocument(sale(), new Map(), FULL, (m) => m),
      duplicate: { copyNumber: 2 },
      legalMentions: ['Prix TTC, TVA incluse'],
      fiscal: { fingerprint: 'abcdef0123456789', softwareVersion: '1.2.3' },
    };
    const view = renderDoc(doc);
    expect(view.getByTestId('ticket-duplicate')).toHaveTextContent(
      t('pos.print.duplicate', { copy: 2 }),
    );
    expect(view.getByText('Prix TTC, TVA incluse')).toBeInTheDocument();
    expect(view.getByText(/Signature : ABCDEF01 · Kilo version 1\.2\.3/)).toBeInTheDocument();
  });
});
