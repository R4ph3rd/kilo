import { describe, expect, it } from 'vitest';
import { bpsToInput, draftToPreset, parsePercentBps } from './presetForm';

describe('preset form parsing', () => {
  it('reads percent as basis points without floats', () => {
    expect(parsePercentBps('10')).toBe(1000);
    expect(parsePercentBps('12,5')).toBe(1250);
    expect(parsePercentBps('100')).toBe(10000);
    expect(parsePercentBps('-5')).toBeNull();
    expect(parsePercentBps('abc')).toBeNull();
    expect(bpsToInput(1000)).toBe('10');
    expect(bpsToInput(1250)).toBe('12,5');
    expect(bpsToInput(1205)).toBe('12,05');
  });

  it('converts euros to micro-euros and refuses bad values', () => {
    expect(draftToPreset({ label: 'Panier', mode: 'amount', value: '2,50' }, 'p')).toEqual({
      ok: true,
      preset: { id: 'p', label: 'Panier', mode: 'amount', value: 2_500_000 },
    });
    const bad = (label: string, mode: 'percent' | 'amount', value: string) =>
      draftToPreset({ label, mode, value }, 'p');
    expect(bad('', 'percent', '10')).toEqual({ ok: false, error: 'label' });
    expect(bad('X', 'percent', '0')).toEqual({ ok: false, error: 'percent' });
    expect(bad('X', 'percent', '101')).toEqual({ ok: false, error: 'percent' });
    expect(bad('X', 'amount', '-1')).toEqual({ ok: false, error: 'amount' });
    expect(bad('X', 'amount', '0')).toEqual({ ok: false, error: 'amount' });
    expect(bad('X', 'amount', '1,001')).toEqual({ ok: false, error: 'amount' });
  });
});
