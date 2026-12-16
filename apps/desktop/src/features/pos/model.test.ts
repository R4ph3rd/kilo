import { describe, expect, it } from 'vitest';
import {
  addLine,
  cancelLine,
  emptyDraft,
  fmtBps,
  layoutKind,
  pinnedOf,
  previewDraft,
  resolveScan,
  stableOrder,
  type PosData,
} from './model';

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

const data = (settings: PosData['settings']): PosData => ({
  items: [],
  grid: null,
  snapshotPrice: {},
  codes: {},
  containers: [],
  categories: [],
  settings,
});

describe('synced settings', () => {
  it('reads pinned ids and layout from the settings map, with safe defaults', () => {
    expect(pinnedOf(data({}))).toEqual([]);
    expect(pinnedOf(data({ 'pos.pinned': '["b","a"]' }))).toEqual(['b', 'a']);
    expect(pinnedOf(data({ 'pos.pinned': 'garbage' }))).toEqual([]);
    expect(layoutKind(data({}))).toBe('price');
    expect(layoutKind(data({ 'pos.weighedLayout': '2IIIIIWWWWWWC' }))).toBe('weight');
    expect(layoutKind(data({ 'pos.weighedLayout': 'bad' }))).toBe('price');
  });

  it('resolves a weighed label through the item code lookup', async () => {
    const label = withCheck('212345000450');
    const found = await resolveScan(label, data({}), async (c) => (c === '12345' ? 'p1' : null));
    expect(found).toMatchObject({ kind: 'label_price', productId: 'p1', amountMicros: 4_500_000 });
    expect(await resolveScan(label, data({}), async () => null)).toEqual({ kind: 'unknown' });
  });
});

function withCheck(d12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(d12[i]) * (i % 2 === 0 ? 1 : 3);
  return d12 + String((10 - (sum % 10)) % 10);
}

describe('previewDraft stock-check marker', () => {
  const item = (price: number | null) =>
    ({
      product: { id: 'p1', name: 'Riz', saleUnit: 'kg', vatBps: 550, defaultOrigin: 'FR' },
      price: price === null ? null : { unitPriceMicros: price },
    }) as never;
  const draft = {
    lines: [{ kind: 'label_price', productId: 'p1', amountMicros: 2_000_000 }],
  } as never;
  const data = (price: number | null) =>
    ({ items: [item(price)], snapshotPrice: {}, containers: [] }) as never;

  it('flags a label-price line on a kg product without a price', () => {
    expect(previewDraft(draft, data(null)).lines[0]!.stockCheck).toBe(true);
  });
  it('does not flag it when a price estimates the stock draw', () => {
    expect(previewDraft(draft, data(8_000_000)).lines[0]!.stockCheck).toBe(false);
  });
});
