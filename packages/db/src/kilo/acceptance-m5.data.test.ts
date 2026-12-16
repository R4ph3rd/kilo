import { describe, expect, it } from 'vitest';
import { loadPilotRegister, soldLinesByLot } from './acceptance-m5.support.js';

describe('M5 acceptance, data level', () => {
  it.each([['pilot_greengrocer.json'], ['pilot_bulk.json']] as const)(
    'AC2 lot recall lists every sale line of the busiest lot of %s in under 30 s',
    async (file) => {
      const { kilo, store } = await loadPilotRegister(file);
      const events = await store.all();
      const expected = soldLinesByLot(events);
      let lotId = '';
      let most = -1;
      for (const [id, lines] of expected)
        if (lines.size > most || (lines.size === most && id < lotId)) {
          most = lines.size;
          lotId = id;
        }
      expect(most).toBeGreaterThan(5);

      const t0 = performance.now();
      const trace = await kilo.queries.traceLot(lotId);
      const ms = performance.now() - t0;
      console.log(`[K-PLT-061] AC2 ${file}: recall of ${most} sale lines in ${ms.toFixed(1)} ms`);
      expect(ms).toBeLessThan(30_000);

      expect(trace).not.toBeNull();
      const got = new Map<string, number>();
      for (const s of trace!.sales) {
        const key = `${s.saleId}|${s.lineId}`;
        got.set(key, (got.get(key) ?? 0) + s.quantity);
      }
      expect(got).toEqual(expected.get(lotId));
      expect(trace!.totals.sold).toBe(
        [...expected.get(lotId)!.values()].reduce((a, b) => a + b, 0),
      );
    },
    120_000,
  );
});
