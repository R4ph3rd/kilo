import type { AiImageJob, AiImageRequest, AiImageRequestResult, AiImagesStatus } from '@kilo/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServices } from '../../app/services';
import { createAiImagesApi, type AiFailure, type AiImagesApi, type AiResult } from './aiImagesApi';
import { serverBase } from './serverLinks';

/** Poll delays: while the server is working, and otherwise (also recovers from an outage). */
export const AI_POLL_BUSY_MS = 2_000;
export const AI_POLL_IDLE_MS = 15_000;

const jobKey = (j: { target: string; id: string }) => `${j.target}|${j.id}`;
const isActive = (j: AiImageJob) => j.state === 'queued' || j.state === 'running';

export interface AiImages {
  /** Null while unpaired. */
  api: AiImagesApi | null;
  /** Last answer of the server, kept while it is unreachable. */
  status: AiImagesStatus | undefined;
  /** Why the server could not be asked, or null. */
  problem: AiFailure | null;
  /** A generation can be requested now. */
  ready: boolean;
  refresh: () => Promise<void>;
  generate: (request: AiImageRequest) => Promise<AiResult<AiImageRequestResult>>;
}

/**
 * The AI image status of the store, read from the server and polled. Nothing outside the screens
 * that mount it waits for it (invariant 2): the till never calls it.
 */
export function useAiImages(): AiImages {
  const { syncSettings, syncNow } = useServices();
  const base = serverBase(syncSettings);
  const { token, storeId } = syncSettings;
  const api = useMemo(
    () => (base === null ? null : createAiImagesApi({ base, token, storeId })),
    [base, token, storeId],
  );
  const [status, setStatus] = useState<AiImagesStatus>();
  const [problem, setProblem] = useState<AiFailure | null>(null);
  /** Bumped after a request so that polling switches to the busy rate at once. */
  const [kick, setKick] = useState(0);
  /** Jobs that were queued or running: when one ends, its image is pulled right away. */
  const working = useRef(new Set<string>());

  const load = useCallback(async (): Promise<boolean> => {
    if (!api) return false;
    const r = await api.status();
    if (!r.ok) {
      setProblem(r.error);
      return false;
    }
    setProblem(null);
    setStatus(r.value);
    let finished = false;
    for (const job of r.value.jobs) {
      if (isActive(job)) working.current.add(jobKey(job));
      else if (working.current.delete(jobKey(job)) && job.state === 'done') finished = true;
    }
    if (finished) void syncNow();
    return r.value.jobs.some(isActive);
  }, [api, syncNow]);

  useEffect(() => {
    if (!api) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      clearTimeout(timer);
      const busy = await load();
      if (!alive) return;
      clearTimeout(timer);
      timer = setTimeout(() => void tick(), busy ? AI_POLL_BUSY_MS : AI_POLL_IDLE_MS);
    };
    const wake = () => void tick();
    void tick();
    window.addEventListener('online', wake);
    window.addEventListener('offline', wake);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', wake);
    };
  }, [api, load, kick]);

  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  const generate = useCallback(
    async (request: AiImageRequest): Promise<AiResult<AiImageRequestResult>> => {
      if (!api) return { ok: false, error: 'unpaired' };
      // The server must know what was just published or changed here.
      await syncNow();
      const r = await api.generate(request);
      if (r.ok) {
        if ('target' in request) working.current.add(jobKey(request));
        setKick((n) => n + 1);
      } else if (r.error === 'unreachable') setProblem(r.error);
      return r;
    },
    [api, syncNow],
  );

  return {
    api,
    status,
    problem: api ? problem : 'unpaired',
    ready:
      !!api && !problem && !!status && status.settings.enabled === true && status.keySaved === true,
    refresh,
    generate,
  };
}
