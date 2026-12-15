// Money is integer micro-euros (1e-6 EUR). All arithmetic goes through BigInt
// so intermediate products never lose precision. No floating point is used.
import { assertSafeInt, type Brand } from './brand.js';
import { BPS_DENOMINATOR, type Bps } from './quantity.js';

export type Micros = Brand<number, 'Micros'>;
export type Rounding = 'up' | 'down' | 'halfEven';

const MICROS_PER_EUR = 1_000_000n;

export function micros(n: number): Micros {
  assertSafeInt(n, 'Micros');
  return n as Micros;
}

/** Parse "38.00", "6,30", "-0.5". At most 6 decimals; no exponent, no grouping. */
export function microsFromDecimal(input: string): Micros {
  const m = /^(-)?(\d+)(?:[.,](\d{1,6}))?$/.exec(input.trim());
  if (!m) throw new RangeError(`Invalid decimal amount: "${input}"`);
  const [, sign, int = '0', frac = ''] = m;
  const abs = BigInt(int) * MICROS_PER_EUR + BigInt(frac.padEnd(6, '0'));
  return fromBigInt(sign ? -abs : abs);
}

export function fromBigInt(n: bigint): Micros {
  if (n > BigInt(Number.MAX_SAFE_INTEGER) || n < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError('Micros overflow: result is not a safe integer');
  }
  return Number(n) as Micros;
}

/** Integer division of n by d (d != 0) with explicit rounding. 'up' = toward +infinity, 'down' = toward -infinity. */
export function divRound(n: bigint, d: bigint, mode: Rounding): bigint {
  if (d === 0n) throw new RangeError('Division by zero');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  let q = n / d; // truncates toward zero
  const r = n % d;
  if (r === 0n) return q;
  const floor = r < 0n ? q - 1n : q;
  switch (mode) {
    case 'down':
      return floor;
    case 'up':
      return floor + 1n;
    case 'halfEven': {
      const rem = n - floor * d; // 0 < rem < d
      const twice = rem * 2n;
      if (twice < d) return floor;
      if (twice > d) return floor + 1n;
      q = floor;
      return q % 2n === 0n ? q : q + 1n;
    }
  }
}

export function add(a: Micros, b: Micros): Micros {
  return fromBigInt(BigInt(a) + BigInt(b));
}

export function sub(a: Micros, b: Micros): Micros {
  return fromBigInt(BigInt(a) - BigInt(b));
}

/** a * num / den, rounded once at the end. */
export function mulRatio(a: Micros, num: number, den: number, rounding: Rounding): Micros {
  assertSafeInt(num, 'numerator');
  assertSafeInt(den, 'denominator');
  return fromBigInt(divRound(BigInt(a) * BigInt(num), BigInt(den), rounding));
}

/** a / divisor with explicit rounding. */
export function divide(a: Micros, divisor: number, rounding: Rounding): Micros {
  assertSafeInt(divisor, 'divisor');
  return fromBigInt(divRound(BigInt(a), BigInt(divisor), rounding));
}

/** Apply a basis-point rate: a * rate / 10000. */
export function applyBps(a: Micros, rate: Bps, rounding: Rounding): Micros {
  return mulRatio(a, rate, BPS_DENOMINATOR, rounding);
}

/** Smallest multiple of stepMicros that is >= micros (store rounding step, invariant 5). */
export function roundUpToStep(value: Micros, stepMicros: Micros): Micros {
  if (stepMicros <= 0) throw new RangeError('Step must be positive');
  const step = BigInt(stepMicros);
  return fromBigInt(divRound(BigInt(value), step, 'up') * step);
}
