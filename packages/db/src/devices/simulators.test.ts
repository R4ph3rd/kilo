import { describe, expect, it } from 'vitest';
import { bps, grams, micros, type ScaleReading, type TicketDocument } from '@kilo/core';
import { MemoryTicketPrinter, SimulatedDrawer, SimulatedScale } from './simulators.js';

describe('SimulatedScale (invariant 4)', () => {
  it('delivers exactly the grams set, over random values', () => {
    const scale = new SimulatedScale(() => '2026-01-01T00:00:00.000Z');
    const seen: ScaleReading[] = [];
    scale.subscribe((r) => seen.push(r));
    scale.settle();
    for (let i = 0; i < 2000; i++) {
      const g = Math.floor(Math.random() * 50_000);
      scale.setWeight(grams(g));
      expect(seen[seen.length - 1]!.grams).toBe(g);
    }
  });

  it('never rounds, including awkward values', () => {
    const scale = new SimulatedScale();
    let last = -1;
    scale.subscribe((r) => (last = r.grams));
    for (const g of [0, 1, 4, 5, 6, 99, 101, 1234, 49_999]) {
      scale.setWeight(grams(g));
      expect(last).toBe(g);
    }
  });

  it('tracks stability and unsubscribes', () => {
    const scale = new SimulatedScale();
    const seen: boolean[] = [];
    const off = scale.subscribe((r) => seen.push(r.stable));
    scale.setWeight(grams(10));
    scale.settle();
    scale.unsettle();
    off();
    scale.settle();
    expect(seen).toEqual([false, true, false]);
  });

  it('emits nothing when disconnected', () => {
    const scale = new SimulatedScale();
    let n = 0;
    scale.subscribe(() => n++);
    scale.setStatus('disconnected');
    scale.setWeight(grams(5));
    expect(n).toBe(0);
    expect(scale.status).toBe('disconnected');
  });
});

describe('SimulatedDrawer', () => {
  it('records opens and reports unavailable', async () => {
    const d = new SimulatedDrawer();
    expect(await d.open('sale')).toBe('opened');
    d.available = false;
    expect(await d.open('manual')).toBe('unavailable');
    expect(d.opens).toEqual(['sale']);
  });
});

describe('MemoryTicketPrinter', () => {
  const doc: TicketDocument = {
    ticketNumber: 'T-1',
    issuedAt: '2026-01-01T00:00:00.000Z',
    header: { name: 'Vrac', addressLines: ['1 rue X'] },
    lines: [
      {
        label: 'Riz',
        grams: grams(500),
        unitPrice: micros(4_000_000),
        total: micros(2_000_000),
        vatBps: bps(550),
      },
    ],
    vat: [{ vatBps: bps(550), base: micros(1_895_735), vat: micros(104_265) }],
    totalExclVat: micros(1_895_735),
    totalInclVat: micros(2_000_000),
    payments: [{ method: 'cash', amount: micros(2_000_000) }],
    changeGiven: micros(0),
  };
  it('records documents', async () => {
    const p = new MemoryTicketPrinter();
    expect(await p.print(doc)).toBe('printed');
    p.available = false;
    expect(await p.print(doc)).toBe('unavailable');
    expect(p.printed).toEqual([doc]);
  });
});
