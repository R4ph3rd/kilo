import { describe, expect, it } from 'vitest';
import { stepTimes } from './checkout';

describe('stepTimes', () => {
  it('formats every step in Paris time, with the date on another day', () => {
    expect(
      stepTimes({
        placed: '2026-03-10T08:00:00.000Z',
        accepted: '2026-03-10T09:15:00.000Z',
        ready: '2026-03-10T23:30:00.000Z',
        collected: '2026-07-01T08:05:00.000Z',
      }),
    ).toEqual({
      placed: '09:00',
      accepted: '10:15',
      ready: '11/03 00:30',
      collected: '01/07 10:05',
    });
  });
});
