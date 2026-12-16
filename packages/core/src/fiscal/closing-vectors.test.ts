import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { closePeriod, grandTotalsAfterEachZ, lateZAllowed } from '../index.js';

interface Case {
  id: string;
  kind: 'grand_totals' | 'month_closure' | 'year_closure' | 'late_z';
  inputs: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  expected: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}
const cases = JSON.parse(
  readFileSync(
    new URL('../../../../analytics/fixtures/closing_vectors.json', import.meta.url),
    'utf8',
  ),
) as Case[];

describe('closing golden vectors', () => {
  it('has the 22 reference cases', () => {
    expect(cases).toHaveLength(22);
  });
  it.each(cases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    switch (c.kind) {
      case 'grand_totals':
        expect(grandTotalsAfterEachZ(c.inputs.priorGrandTotals, c.inputs.days)).toEqual(c.expected);
        break;
      case 'month_closure':
      case 'year_closure':
        expect(closePeriod(c.inputs)).toEqual(c.expected);
        break;
      case 'late_z':
        expect(lateZAllowed(c.inputs.closedPeriods, c.inputs.z.businessDate)).toEqual(c.expected);
        break;
    }
  });
});
