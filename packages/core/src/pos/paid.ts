import { CENT } from './result.js';

export interface PaidInputLine {
  /** TTC after the line discount. */
  totalMicros: number;
  vatBps: number;
}
export interface PaidVatRow {
  vatBps: number;
  /** TTC of the rate after the ticket discount (as stored in `Sale.vat`). */
  ttcMicros: number;
}

/**
 * Amount actually paid per active line, after line and ticket discounts (feeds computeRefund).
 * The ticket discount share of each VAT rate (rate total minus its stored TTC) is spread over
 * that rate's lines pro rata to their net totals, floored to the cent. Leftover cents go to
 * the largest line, ties to the last. Sum of results equals the stored sale total.
 */
export function paidLineTotals(
  lines: readonly PaidInputLine[],
  vat: readonly PaidVatRow[],
): number[] {
  const out = lines.map((l) => BigInt(l.totalMicros));
  const rates = new Set(lines.map((l) => l.vatBps));
  for (const rate of rates) {
    const idx: number[] = [];
    let sum = 0n;
    lines.forEach((l, i) => {
      if (l.vatBps === rate) {
        idx.push(i);
        sum += BigInt(l.totalMicros);
      }
    });
    const row = vat.find((v) => v.vatBps === rate);
    const share = row ? sum - BigInt(row.ttcMicros) : 0n;
    if (share <= 0n || sum === 0n) continue;
    const cents = share / CENT;
    let given = 0n;
    let largest = idx[0] as number;
    for (const i of idx) {
      const t = BigInt(lines[i]!.totalMicros);
      const s = (cents * t) / sum;
      out[i] = t - s * CENT;
      given += s;
      if (t >= BigInt(lines[largest]!.totalMicros)) largest = i;
    }
    out[largest] = (out[largest] as bigint) - (cents - given) * CENT;
  }
  return out.map((n) => Number(n));
}

/** Unit in which a sale line is refunded: milli-units, net grams, or 1 for free and label price. */
export function refundUnits(line: { kind?: string; quantity: number }): number {
  return line.kind === 'free' || line.kind === 'label_price' ? 1 : line.quantity;
}
