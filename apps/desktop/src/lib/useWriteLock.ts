import { useCallback, useRef, useState } from 'react';

export interface WriteLock {
  /** Keys being written, to disable what would write them again. */
  locked: ReadonlySet<string>;
  /** The same, up to date between two renders: what a second tap and a scan read. */
  ref: { readonly current: ReadonlySet<string> };
  /**
   * Runs `work` unless the same key is already being written: the second tap of a double tap does
   * nothing. `schedule` puts the job in a queue instead of starting it at once. `work` shows its
   * own errors.
   */
  run: (
    key: string,
    work: () => Promise<unknown>,
    schedule?: (job: () => Promise<void>) => void,
  ) => void;
}

export function useWriteLock(): WriteLock {
  const ref = useRef(new Set<string>());
  const [locked, setLocked] = useState<ReadonlySet<string>>(new Set());
  const run = useCallback<WriteLock['run']>((key, work, schedule) => {
    if (ref.current.has(key)) return;
    ref.current.add(key);
    setLocked(new Set(ref.current));
    const job = async () => {
      try {
        await work();
      } finally {
        ref.current.delete(key);
        setLocked(new Set(ref.current));
      }
    };
    if (schedule) schedule(job);
    else void job();
  }, []);
  return { locked, ref, run };
}
