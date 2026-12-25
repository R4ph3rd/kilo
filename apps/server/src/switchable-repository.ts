import type { ServerEventRepository } from './repository.js';

/** Methods that make the in-memory repository hold something worth keeping. */
const DIRTYING = new Set([
  'addAll',
  'saveToken',
  'savePairingCode',
  'createCustomer',
  'saveSession',
  'saveOrderContact',
]);

export interface SwitchableRepository extends ServerEventRepository {
  /** True once events, devices or pairing codes were written to the current repository. */
  readonly dirty: boolean;
  readonly current: ServerEventRepository;
  switchTo(next: ServerEventRepository): void;
}

/**
 * Delegates every call to the current repository, so the running app can move from the in-memory
 * repository to PostgreSQL without being rebuilt. A Proxy keeps it valid when the interface grows.
 */
export function switchableRepository(initial: ServerEventRepository): SwitchableRepository {
  let current = initial;
  let dirty = false;
  const own: Record<string | symbol, unknown> = {
    switchTo: (next: ServerEventRepository) => {
      current = next;
      dirty = false;
    },
  };
  return new Proxy({} as SwitchableRepository, {
    get(_t, prop) {
      if (prop in own) return own[prop];
      if (prop === 'dirty') return dirty;
      if (prop === 'current') return current;
      const v = (current as unknown as Record<string | symbol, unknown>)[prop];
      if (typeof v !== 'function') return v;
      return (...args: unknown[]) => {
        if (typeof prop === 'string' && DIRTYING.has(prop)) dirty = true;
        return (v as (...a: unknown[]) => unknown).apply(current, args);
      };
    },
    getPrototypeOf: () => Object.getPrototypeOf(current) as object | null,
  });
}
