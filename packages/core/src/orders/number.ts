// Short human order numbers (« K-4821 »).
import { assertSafeInt } from '../brand.js';
import type { OrderNumber } from './types.js';

const ORDER_NUMBER = /^K-\d{4,9}$/;

export const isOrderNumber = (v: unknown): v is OrderNumber =>
  typeof v === 'string' && ORDER_NUMBER.test(v);

/** From a counter: 1 gives « K-0001 »; past 9999 the number simply grows. */
export function formatOrderNumber(counter: number): OrderNumber {
  assertSafeInt(counter, 'order counter');
  if (counter < 1 || counter > 999_999_999) throw new RangeError('Order counter out of range');
  return `K-${String(counter).padStart(4, '0')}`;
}

/**
 * Random 4-digit number. `randomInt(n)` returns an integer in [0, n) (the server passes
 * `crypto.randomInt`); `isTaken` is the collision check. Throws after `attempts` collisions.
 */
export function randomOrderNumber(
  randomInt: (max: number) => number,
  isTaken: (n: OrderNumber) => boolean,
  attempts = 50,
): OrderNumber {
  for (let i = 0; i < attempts; i++) {
    const candidate = formatOrderNumber(1000 + randomInt(9000));
    if (!isTaken(candidate)) return candidate;
  }
  throw new Error('No free order number');
}
