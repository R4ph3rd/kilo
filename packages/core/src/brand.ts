declare const brand: unique symbol;
export type Brand<T, B extends string> = T & { readonly [brand]: B };

export function assertSafeInt(n: number, what: string): void {
  if (typeof n !== 'number' || !Number.isSafeInteger(n)) {
    throw new RangeError(`${what} must be a safe integer, got ${String(n)}`);
  }
}
