import { DEFAULT_DYNAMIC_PARAMS, type DynamicParams } from '@kilo/core';

/** Text of every editable field, as typed (French comma allowed). */
export interface DynamicForm {
  pop: string;
  arr: string;
  clr: string;
  zoneSize: string;
  fresh: string;
  dry: string;
  coverDays: string;
  arrivalWindowHours: string;
}

/** Decimal string (`0.125`) to a French percentage (`12,5`). Digit shifting only, no floats. */
export function decimalToPercent(dec: string): string {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(dec);
  if (!m) return dec;
  const frac = (m[2] ?? '').padEnd(2, '0');
  const int = (m[1]! + frac.slice(0, 2)).replace(/^0+(?=\d)/, '');
  const rest = frac.slice(2).replace(/0+$/, '');
  return rest ? `${int},${rest}` : int;
}

/**
 * Typed percentage (comma or dot, up to 2 decimals) to the decimal string of the parameters
 * (`12,5` gives `0.125`). Anything else is passed through so the core validator refuses it.
 */
export function percentToDecimal(text: string): string {
  const m = /^(\d{1,3})(?:[,.](\d{1,2}))?$/.exec(text.trim());
  if (!m) return text.trim();
  const n = BigInt(m[1]! + (m[2] ?? '').padEnd(2, '0')); // hundredths of a percent
  const s = n.toString().padStart(5, '0'); // 4 decimals of the fraction
  const int = s.slice(0, -4);
  const frac = s.slice(-4).replace(/0+$/, '');
  return frac ? `${int}.${frac}` : int;
}

/** Hundredths of a percent of a typed weight, or null when it is not a valid percentage. */
function hundredths(text: string): number | null {
  const m = /^(\d{1,3})(?:[,.](\d{1,2}))?$/.exec(text.trim());
  return m ? Number(m[1]! + (m[2] ?? '').padEnd(2, '0')) : null;
}

/** True when the weights are all zero or do not add up to 100 %. Invalid input never warns. */
export function weightsWarning(f: DynamicForm): boolean {
  const parts = [f.pop, f.arr, f.clr].map(hundredths);
  if (parts.some((p) => p === null)) return false;
  const sum = (parts as number[]).reduce((a, b) => a + b, 0);
  return sum === 0 || sum !== 10_000;
}

/** A typed decimal (comma or dot) as the dotted string the parameters hold. */
const dotted = (s: string) => s.trim().replace(',', '.');

export function toForm(p: DynamicParams): DynamicForm {
  return {
    pop: decimalToPercent(p.weights.pop),
    arr: decimalToPercent(p.weights.arr),
    clr: decimalToPercent(p.weights.clr),
    zoneSize: String(p.zoneSize),
    fresh: p.clearanceDays.fresh.replace('.', ','),
    dry: p.clearanceDays.dry.replace('.', ','),
    coverDays: p.lowStock.coverDays.replace('.', ','),
    arrivalWindowHours: p.arrivalWindowHours.replace('.', ','),
  };
}

/** The saved parameters with the edited fields applied. Fixed fields keep their saved value. */
export function toParams(f: DynamicForm, base: DynamicParams): DynamicParams {
  return {
    ...base,
    weights: {
      pop: percentToDecimal(f.pop),
      arr: percentToDecimal(f.arr),
      clr: percentToDecimal(f.clr),
    },
    zoneSize: /^\d+$/.test(f.zoneSize.trim()) ? Number(f.zoneSize.trim()) : Number.NaN,
    clearanceDays: { fresh: dotted(f.fresh), dry: dotted(f.dry) },
    arrivalWindowHours: dotted(f.arrivalWindowHours),
    lowStock: { coverDays: dotted(f.coverDays) },
  };
}

export const DEFAULT_FORM: DynamicForm = toForm(DEFAULT_DYNAMIC_PARAMS);

/** Editable field a validator error belongs to. */
export type FieldKey =
  'weights' | 'zoneSize' | 'fresh' | 'dry' | 'arrivalWindowHours' | 'coverDays';

const FIELD_OF: Record<string, FieldKey> = {
  weights: 'weights',
  zoneSize: 'zoneSize',
  'clearanceDays.fresh': 'fresh',
  'clearanceDays.dry': 'dry',
  arrivalWindowHours: 'arrivalWindowHours',
  'lowStock.coverDays': 'coverDays',
};

/** Fields in error from validator problems (`field: message`), others ignored. */
export function fieldsInError(problems: string[]): Set<FieldKey> {
  const out = new Set<FieldKey>();
  for (const p of problems) {
    const key = FIELD_OF[p.split(':')[0]!.trim()];
    if (key) out.add(key);
  }
  return out;
}
