import { describe, expect, it } from 'vitest';
import { addLine, cancelLine, emptyDraft, fmtBps, stableOrder } from './model';

describe('stableOrder', () => {
  it('keeps the frozen order whatever the current order does (property)', () => {
    let seed = 42;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let run = 0; run < 200; run++) {
      const frozen = Array.from({ length: 10 }, (_, i) => `p${i}`);
      const shuffled = [...frozen].sort(() => rnd() - 0.5);
      const withNew = [...shuffled.filter(() => rnd() > 0.1), `new${run}`];
      const out = stableOrder(frozen, withNew);
      const kept = frozen.filter((id) => withNew.includes(id));
      expect(out.slice(0, kept.length)).toEqual(kept);
      expect(new Set(out)).toEqual(new Set(withNew));
    }
  });
  it('follows the current order when no ticket is open', () => {
    expect(stableOrder(null, ['b', 'a'])).toEqual(['b', 'a']);
  });
});

describe('draft', () => {
  it('merges consecutive units of the same product and snapshot', () => {
    const u = { kind: 'unit', productId: 'a', quantityMilli: 1000, snapshotId: 's' } as const;
    const d = addLine(addLine(emptyDraft(), u), u);
    expect(d.lines).toHaveLength(1);
    expect(d.lines[0]).toMatchObject({ quantityMilli: 2000 });
  });
  it('never merges weighed lines and keeps cancelled lines', () => {
    const w = { kind: 'weight', productId: 'a', grossGrams: 700 } as const;
    const d = cancelLine(addLine(addLine(emptyDraft(), w), w), 0);
    expect(d.lines).toHaveLength(2);
    expect(d.cancelledLineIndexes).toEqual([0]);
  });
  it('formats basis points', () => {
    expect(fmtBps(550)).toBe('5,5 %');
    expect(fmtBps(2000)).toBe('20 %');
  });
});
