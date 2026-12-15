/**
 * Money helpers. Every money value in the design system is an integer number of
 * micro-euros (1 EUR = 1 000 000). Only integer arithmetic is used: no float
 * rounding, no float multiplication, no locale formatting of a float.
 */

export const MICROS_PER_EUR = 1_000_000;
export const MICROS_PER_CENT = 10_000;
const CENTS_PER_EUR = 100;
const HALF_CENT = 5_000;
/** Maximum integer digits accepted by `parseCents` and the Numpad. */
export const MAX_INPUT_INTEGER_DIGITS = 9;
const NBSP = ' ';

/** Throws unless `n` is a safe integer: money never crosses the boundary as a float. */
export function assertMicros(n: number, what = 'amount'): number {
  if (!Number.isSafeInteger(n)) {
    throw new TypeError(`${what} must be an integer number of micro-euros, got ${String(n)}`);
  }
  return n;
}

/** Micro-euros to whole cents, half rounded away from zero. Integer arithmetic only. */
export function microsToCents(micros: number): number {
  assertMicros(micros);
  const abs = micros < 0 ? -micros : micros;
  const rest = abs % MICROS_PER_CENT;
  const cents = (abs - rest) / MICROS_PER_CENT + (rest >= HALF_CENT ? 1 : 0);
  return micros < 0 ? -cents : cents;
}

/** Whole cents to micro-euros. */
export function centsToMicros(cents: number): number {
  assertMicros(cents, 'cents');
  return cents * MICROS_PER_CENT;
}

/**
 * Parse a Numpad string (French comma, up to 2 decimals) into whole cents.
 * Digits only, no float parsing. Empty, invalid or over-long input (more than 9 integer
 * digits) gives 0.
 */
export function parseCents(input: string): number {
  const m = /^(\d*)(?:[,.](\d*))?$/.exec(input.trim());
  if (!m) return 0;
  // Bounded input: at most MAX_INPUT_INTEGER_DIGITS integer digits and 2 decimals, so the
  // result is always a safe integer. Longer input is invalid and gives 0.
  if ((m[1] ?? '').length > MAX_INPUT_INTEGER_DIGITS) return 0;
  const euros = Number(m[1] || '0');
  const frac = Number(((m[2] ?? '') + '00').slice(0, 2));
  return euros * CENTS_PER_EUR + frac;
}

/**
 * Bound a programmatic Numpad string the way the keypad does: only digits and one decimal
 * comma (a dot is read as a comma), at most 9 integer digits and 2 decimals. Anything that is
 * not a number gives an empty string. What this returns is what `parseCents` reads, so a
 * displayed entry and the amount derived from it never disagree.
 */
export function clampInput(input: string): string {
  const m = /^(\d*)(?:[,.](\d*))?$/.exec(input.trim());
  if (!m) return '';
  const int = (m[1] ?? '').slice(0, MAX_INPUT_INTEGER_DIGITS);
  if (m[2] === undefined) return int;
  return `${int},${m[2].slice(0, 2)}`;
}

/** Whole cents to a Numpad string such as `19,27` or `20,00`. */
export function centsToInput(cents: number): string {
  assertMicros(cents, 'cents');
  const abs = cents < 0 ? -cents : cents;
  const rest = abs % CENTS_PER_EUR;
  const euros = (abs - rest) / CENTS_PER_EUR;
  return `${euros},${String(rest).padStart(2, '0')}`;
}

/**
 * Format integer micro-euros as French euros: `1 234,50 €`, non-breaking spaces.
 * Rounded to the cent, half away from zero, with integer arithmetic.
 */
export const eur = (micros: number): string => {
  const cents = microsToCents(micros);
  const abs = cents < 0 ? -cents : cents;
  const rest = abs % CENTS_PER_EUR;
  const euros = String((abs - rest) / CENTS_PER_EUR).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${cents < 0 ? '-' : ''}${euros},${String(rest).padStart(2, '0')}${NBSP}€`;
};

const MICRO_DIGITS = 6;
const MIN_DECIMALS = 2;

/**
 * Sub-cent display for unit prices and costs: up to `maxDecimals` decimals (2 to 6, default 4),
 * trailing zeros trimmed but never fewer than 2. `3 456 700` gives `3,4567 €`, `2 500 000`
 * gives `2,50 €`. Rounded half away from zero at `maxDecimals`, integer arithmetic only.
 * For totals and tickets keep using `eur()`.
 */
export const eurPrecise = (micros: number, maxDecimals = 4): string => {
  assertMicros(micros);
  assertMicros(maxDecimals, 'maxDecimals');
  const places = Math.min(MICRO_DIGITS, Math.max(MIN_DECIMALS, maxDecimals));
  const unit = 10 ** (MICRO_DIGITS - places);
  const abs = micros < 0 ? -micros : micros;
  const rest = abs % unit;
  const rounded = abs - rest + (rest * 2 >= unit ? unit : 0);
  const fracMicros = rounded % MICROS_PER_EUR;
  const euros = String((rounded - fracMicros) / MICROS_PER_EUR).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    NBSP,
  );
  let frac = String(fracMicros).padStart(MICRO_DIGITS, '0').slice(0, places);
  while (frac.length > MIN_DECIMALS && frac.endsWith('0')) frac = frac.slice(0, -1);
  const negative = micros < 0 && rounded > 0;
  return `${negative ? '-' : ''}${euros},${frac}${NBSP}€`;
};
