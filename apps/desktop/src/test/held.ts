import { act, fireEvent } from '@testing-library/react';
import type { MemoryEventStore } from '@kilo/db';
import { vi } from 'vitest';

/** Holds every write of the store until `release`, or makes it fail with `fail`. */
export function holdWrites(store: MemoryEventStore) {
  let release!: () => void;
  let fail!: () => void;
  const gate = new Promise<void>((resolve, reject) => {
    release = resolve;
    fail = () => reject(new Error('write failed'));
  });
  const append = store.append.bind(store);
  const appendMany = store.appendMany.bind(store);
  const one = vi.spyOn(store, 'append').mockImplementation(async (event) => {
    await gate;
    return append(event);
  });
  const many = vi.spyOn(store, 'appendMany').mockImplementation(async (events) => {
    await gate;
    return appendMany(events);
  });
  const settle = (end: () => void) =>
    act(async () => {
      end();
      // Lets every queued command finish.
      await new Promise((r) => setTimeout(r, 50));
    });
  return {
    release: () => settle(release),
    fail: () =>
      settle(() => {
        one.mockRestore();
        many.mockRestore();
        fail();
      }),
  };
}

/** Two taps before the screen had a chance to redraw. */
export function twoTaps(element: Element): void {
  act(() => {
    fireEvent.click(element);
    fireEvent.click(element);
  });
}
