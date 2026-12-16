// Client of the server archive endpoints (contract fixed in the K-PLT-040 brief). Device auth,
// same token as the sync. Never throws: offline, a refusal or a 404 are results, not errors.

export interface ArchiveInfo {
  /** YYYY-MM */
  month: string;
  /** The register (device) whose chain the archive holds. */
  deviceId: string;
  eventCount: number;
  createdAt: string;
  manifestSignature: string;
}

/** Fetch with a text body (the archive is NDJSON, so `json()` alone is not enough). */
export type ArchiveFetch = (
  url: string,
  init: { method: string; headers: Record<string, string> },
) => Promise<{ status: number; json(): Promise<unknown>; text(): Promise<string> }>;

export type ArchiveList = { ok: true; archives: ArchiveInfo[] } | { ok: false; reason: Failure };
export type ArchiveDownload =
  { ok: true; filename: string; text: string } | { ok: false; reason: Failure };
export type Failure = 'offline' | 'missing' | 'refused';

export interface ArchiveClient {
  list(): Promise<ArchiveList>;
  download(month: string, deviceId: string): Promise<ArchiveDownload>;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function isInfo(v: unknown): v is ArchiveInfo {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o['month'] === 'string' &&
    typeof o['deviceId'] === 'string' &&
    typeof o['eventCount'] === 'number' &&
    typeof o['createdAt'] === 'string' &&
    typeof o['manifestSignature'] === 'string'
  );
}

export function createArchiveClient(opts: {
  url: string;
  token: string;
  storeId: string;
  fetch?: ArchiveFetch;
}): ArchiveClient {
  const fetchFn: ArchiveFetch = opts.fetch ?? ((url, init) => globalThis.fetch(url, init));
  const base = `${opts.url.replace(/\/+$/, '')}/v1/stores/${encodeURIComponent(opts.storeId)}`;
  const headers = { authorization: `Bearer ${opts.token}` };
  const failure = (status: number): Failure =>
    status === 404 ? 'missing' : status >= 500 ? 'offline' : 'refused';
  return {
    async list() {
      try {
        const res = await fetchFn(`${base}/archives`, { method: 'GET', headers });
        if (res.status !== 200) return { ok: false, reason: failure(res.status) };
        const body = (await res.json()) as { archives?: unknown };
        const archives = Array.isArray(body.archives) ? body.archives.filter(isInfo) : [];
        return { ok: true, archives };
      } catch {
        return { ok: false, reason: 'offline' };
      }
    },
    async download(month, deviceId) {
      if (!MONTH.test(month) || deviceId === '') return { ok: false, reason: 'missing' };
      try {
        const res = await fetchFn(`${base}/archives/${month}/${encodeURIComponent(deviceId)}`, {
          method: 'GET',
          headers,
        });
        if (res.status !== 200) return { ok: false, reason: failure(res.status) };
        return {
          ok: true,
          filename: `kilo-${opts.storeId}-${month}-${deviceId}.jsonl`,
          text: await res.text(),
        };
      } catch {
        return { ok: false, reason: 'offline' };
      }
    },
  };
}
