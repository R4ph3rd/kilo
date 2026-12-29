import type { BackupStatus } from '@kilo/core';
import { useEffect, useRef, useState } from 'react';
import { normalizeServerUrl } from '../../app/serverUrl';
import { useServices } from '../../app/services';

/**
 * The automatic backup of the server this manager device is paired with (K-PLT-166). Null while
 * unknown, offline, refused or when no automatic backup runs: nothing is then shown.
 */
export function useBackupStatus(): BackupStatus | null {
  const { syncSettings, paired, request } = useServices();
  const latest = useRef(request);
  useEffect(() => {
    latest.current = request;
  });
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const { url, storeId, token } = syncSettings;

  useEffect(() => {
    const base = paired ? normalizeServerUrl(url) : null;
    if (base === null) return;
    let current = true;
    void (async () => {
      try {
        const res = await latest.current(
          `${base}/v1/stores/${encodeURIComponent(storeId)}/backup-status`,
          { method: 'GET', headers: { authorization: `Bearer ${token}` } },
        );
        const body = (await res.json()) as Partial<BackupStatus> | null;
        if (current && res.status === 200 && body?.enabled && body.folder) {
          setStatus(body as BackupStatus);
        }
      } catch {
        // Offline or an older server: no backup line.
      }
    })();
    return () => {
      current = false;
    };
  }, [paired, url, storeId, token]);

  return status;
}
