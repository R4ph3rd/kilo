import { describe, expect, it } from 'vitest';
import { archiveCounts, parisMonthOf, selectArchiveEvents } from './archive.js';
import type { KiloEvent } from '../events/types.js';

const ev = (deviceId: string, seq: number, at: string, type = 'settings.changed'): KiloEvent =>
  ({ id: `${deviceId}${seq}`, deviceId, seq, at, type, payload: {} }) as unknown as KiloEvent;

describe('archive helpers', () => {
  it('reads the month in Europe/Paris', () => {
    expect(parisMonthOf('2026-03-31T22:30:00.000Z')).toBe('2026-04');
    expect(parisMonthOf('2026-03-31T21:30:00.000Z')).toBe('2026-03');
    expect(parisMonthOf('garbage')).toBe('');
  });

  it('selects the cumulative contiguous prefix per device, closing device up to its closure', () => {
    const by = new Map<string, KiloEvent[]>([
      [
        'B',
        [
          ev('B', 1, '2026-02-01T10:00:00.000Z'),
          ev('B', 2, '2026-03-05T10:00:00.000Z'),
          ev('B', 3, '2026-04-05T10:00:00.000Z'),
        ],
      ],
      [
        'A',
        [
          ev('A', 1, '2026-03-01T10:00:00.000Z'),
          ev('A', 2, '2026-04-01T10:00:00.000Z'),
          ev('A', 3, '2026-04-02T10:00:00.000Z'),
        ],
      ],
      ['C', [ev('C', 2, '2026-03-01T10:00:00.000Z')]], // gap at seq 1: nothing usable
    ]);
    const out = selectArchiveEvents(by, '2026-03', { deviceId: 'A', seq: 2 });
    expect(out.map((e) => e.id)).toEqual(['A1', 'A2', 'B1', 'B2']);
  });

  it('counts by type, sorted', () => {
    expect(
      archiveCounts([ev('A', 1, 'x', 'b'), ev('A', 2, 'x', 'a'), ev('A', 3, 'x', 'b')]),
    ).toEqual({ a: 1, b: 2 });
  });
});
