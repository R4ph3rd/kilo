// Named discount presets of the store (« Anti-gaspi -50 % »). Pure: no I/O.
import type { DiscountSpec } from './line.js';
import type { SettingValue } from './settings.js';

/** Setting key; the value is a JSON string of `DiscountPreset[]` (the event guard is scalar only). */
export const POS_DISCOUNT_PRESETS_KEY = 'pos.discountPresets';

export interface DiscountPreset {
  id: string;
  label: string;
  mode: 'percent' | 'amount';
  /** Percent: basis points (5000 = 50 %). Amount: micro-euros, whole cents. */
  value: number;
}

export const MAX_DISCOUNT_PRESETS = 12;
export const MAX_PRESET_LABEL = 40;

export const DEFAULT_DISCOUNT_PRESETS: readonly DiscountPreset[] = [
  { id: 'anti-gaspi', label: 'Anti-gaspi', mode: 'percent', value: 5000 },
  { id: 'offre-semaine', label: 'Offre de la semaine', mode: 'percent', value: 1000 },
];

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);

/** Problems of a preset list (empty when valid). */
export function discountPresetProblems(list: unknown): string[] {
  if (!Array.isArray(list)) return ['presets must be an array'];
  const out: string[] = [];
  if (list.length > MAX_DISCOUNT_PRESETS) out.push(`at most ${MAX_DISCOUNT_PRESETS} presets`);
  const ids = new Set<string>();
  list.forEach((p: unknown, i) => {
    const o = p as Partial<DiscountPreset> | null;
    if (!o || typeof o !== 'object') return void out.push(`preset ${i}: object expected`);
    if (typeof o.id !== 'string' || o.id.trim() === '') out.push(`preset ${i}: id required`);
    else if (ids.has(o.id)) out.push(`preset ${i}: duplicate id`);
    else ids.add(o.id);
    if (typeof o.label !== 'string' || o.label.trim() === '' || o.label.length > MAX_PRESET_LABEL)
      out.push(`preset ${i}: label 1 to ${MAX_PRESET_LABEL} characters`);
    if (o.mode === 'percent') {
      if (!isInt(o.value) || o.value <= 0 || o.value > 10_000)
        out.push(`preset ${i}: percent value must be 1 to 10000 bps`);
    } else if (o.mode === 'amount') {
      if (!isInt(o.value) || o.value <= 0 || o.value % 10_000 !== 0)
        out.push(`preset ${i}: amount must be positive whole cents`);
    } else out.push(`preset ${i}: mode must be percent or amount`);
  });
  return out;
}

/** JSON string to store. Throws when the list is invalid. */
export function encodeDiscountPresets(list: readonly DiscountPreset[]): string {
  const problems = discountPresetProblems(list);
  if (problems.length > 0) throw new Error(problems.join('; '));
  return JSON.stringify(
    list.map((p) => ({ id: p.id, label: p.label.trim(), mode: p.mode, value: p.value })),
  );
}

/**
 * Presets in force: the defaults when the setting was never written or is unreadable; an explicit
 * empty list (all removed) stays empty.
 */
export function decodeDiscountPresets(value: SettingValue | undefined): DiscountPreset[] {
  if (typeof value !== 'string') return DEFAULT_DISCOUNT_PRESETS.map((p) => ({ ...p }));
  try {
    const raw: unknown = JSON.parse(value);
    if (discountPresetProblems(raw).length === 0) return raw as DiscountPreset[];
  } catch {
    /* fall through */
  }
  return DEFAULT_DISCOUNT_PRESETS.map((p) => ({ ...p }));
}

/** The discount a preset applies, carrying its label so the ticket keeps it. */
export function presetToDiscount(p: DiscountPreset): Exclude<DiscountSpec, null> {
  return p.mode === 'percent'
    ? { type: 'percent', bps: p.value, label: p.label }
    : { type: 'amount', amountMicros: p.value, label: p.label };
}
