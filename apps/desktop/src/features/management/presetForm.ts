import type { DiscountPreset } from '@kilo/core';
import { MAX_PRESET_LABEL } from '@kilo/core';
import { microsToInput, parsePriceMicros } from '../../lib/format';

export type PresetError = 'label' | 'percent' | 'amount';

export interface PresetDraft {
  label: string;
  mode: 'percent' | 'amount';
  /** What the manager typed: percent (« 10 », « 12,5 ») or euros (« 2,50 »). */
  value: string;
}

/** Percent typed with at most 2 decimals to basis points (« 10 » is 1000). Integer maths only. */
export function parsePercentBps(text: string): number | null {
  const m = /^(\d{1,3})(?:[,.](\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** Basis points to the typed form (1000 gives « 10 », 1250 gives « 12,5 »). */
export function bpsToInput(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = String(bps % 100)
    .padStart(2, '0')
    .replace(/0+$/, '');
  return frac === '' ? String(whole) : `${whole},${frac}`;
}

/** The preset a draft stands for, or the field in error. */
export function draftToPreset(
  draft: PresetDraft,
  id: string,
): { ok: true; preset: DiscountPreset } | { ok: false; error: PresetError } {
  const label = draft.label.trim();
  if (label === '' || label.length > MAX_PRESET_LABEL) return { ok: false, error: 'label' };
  if (draft.mode === 'percent') {
    const bps = parsePercentBps(draft.value);
    if (bps === null || bps <= 0 || bps > 10_000) return { ok: false, error: 'percent' };
    return { ok: true, preset: { id, label, mode: 'percent', value: bps } };
  }
  const price = parsePriceMicros(draft.value);
  // Whole cents only: the core refuses anything finer.
  if (!price.ok || price.micros <= 0 || price.micros % 10_000 !== 0)
    return { ok: false, error: 'amount' };
  return { ok: true, preset: { id, label, mode: 'amount', value: price.micros } };
}

export function presetToDraft(p: DiscountPreset): PresetDraft {
  return {
    label: p.label,
    mode: p.mode,
    value: p.mode === 'percent' ? bpsToInput(p.value) : microsToInput(p.value),
  };
}
