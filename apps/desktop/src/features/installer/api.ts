import { assertSecureServerUrl } from '@kilo/db';
import { normalizeServerUrl } from '../../app/serverUrl';
import type {
  SetupApplyRequest,
  SetupApplyResult,
  SetupArchiveRequest,
  SetupArchiveResult,
  SetupError,
  SetupPlan,
  SetupPlanRequest,
  SetupPrecheckRequest,
  SetupPrecheckResult,
  SetupStatus,
  SetupStepId,
  SetupStepResult,
} from '@kilo/core';

/** The slice of `fetch` the installer needs (tests inject a mock). */
export type InstallerFetch = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{
  status: number;
  json: () => Promise<unknown>;
  headers?: { get: (name: string) => string | null };
}>;

export type SetupFailureKind =
  | 'network'
  | 'insecure'
  | 'badUrl'
  | 'unauthorized'
  | 'forbidden'
  | 'tooMany'
  | 'busy'
  | 'invalid'
  | 'applyFailed'
  | 'other';

/** A failed `/setup/*` call, already classified. Never carries the token or a password. */
export class SetupApiError extends Error {
  constructor(
    readonly kind: SetupFailureKind,
    readonly status: number,
    readonly body?: SetupError,
    /** 429: seconds to wait, when the server said. */
    readonly retryAfterS?: number,
  ) {
    super(kind);
  }
  get failedStep(): SetupStepId | undefined {
    return this.body?.failedStep;
  }
  get steps(): SetupStepResult[] {
    return this.body?.steps ?? [];
  }
}

const KIND_BY_STATUS: Record<number, SetupFailureKind> = {
  401: 'unauthorized',
  403: 'forbidden',
  429: 'tooMany',
  409: 'busy',
  400: 'invalid',
};

/**
 * Why an address is refused, or null when it may be used. An address that does not parse as an
 * absolute URL (`//host:3000`, `\\host:3000`, empty) is `badUrl`: it must never reach `fetch`,
 * where a webview would resolve it against its own origin (possibly plain http).
 */
export function serverUrlProblem(raw: string): 'insecure' | 'badUrl' | null {
  const trimmed = raw.trim();
  try {
    new URL(trimmed);
  } catch {
    return 'badUrl';
  }
  try {
    assertSecureServerUrl(trimmed);
    return null;
  } catch {
    return 'insecure';
  }
}

/** Typed client of `/setup/*`. The setup token lives in the closure only: never stored or logged. */
export function createSetupApi(baseUrl: string, token: string, fetchFn: InstallerFetch) {
  // Requests are built from the parsed address, never from the raw text (`http:host` is relative).
  const base = normalizeServerUrl(baseUrl) ?? baseUrl.trim().replace(/\/+$/, '');
  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    // Second guard: secrets travel in every call, so a public http address never gets a request.
    const problem = serverUrlProblem(base);
    if (problem !== null) throw new SetupApiError(problem, 0);
    let res: Awaited<ReturnType<InstallerFetch>>;
    try {
      res = await fetchFn(`${base}${path}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(token === '' ? {} : { 'x-kilo-setup-token': token }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new SetupApiError('network', 0);
    }
    if (res.status >= 200 && res.status < 300) return (await res.json()) as T;
    let parsed: SetupError | undefined;
    try {
      parsed = (await res.json()) as SetupError;
    } catch {
      parsed = undefined;
    }
    const retry = Number(res.headers?.get('retry-after') ?? '');
    const kind =
      parsed?.error === 'apply_failed'
        ? 'applyFailed'
        : (KIND_BY_STATUS[res.status] ?? (res.status >= 500 ? 'applyFailed' : 'other'));
    throw new SetupApiError(
      kind,
      res.status,
      parsed,
      Number.isFinite(retry) && retry > 0 ? retry : undefined,
    );
  }
  return {
    status: () => call<SetupStatus>('GET', '/setup/status'),
    precheck: (b: SetupPrecheckRequest) => call<SetupPrecheckResult>('POST', '/setup/precheck', b),
    plan: (b: SetupPlanRequest) => call<SetupPlan>('POST', '/setup/plan', b),
    apply: (b: SetupApplyRequest) => call<SetupApplyResult>('POST', '/setup/apply', b),
    /** « Repartir de zéro »: renames (never deletes) the existing database, accounts and config. */
    archiveExisting: (b: SetupArchiveRequest) =>
      call<SetupArchiveResult>('POST', '/setup/archive-existing', b),
  };
}
export type SetupApi = ReturnType<typeof createSetupApi>;

/** PostgreSQL URL of the administrator account. Held in memory, built only for one call. */
export function buildAdminUrl(host: string, port: string, user: string, password: string): string {
  const auth = `${encodeURIComponent(user)}:${encodeURIComponent(password)}`;
  return `postgres://${auth}@${host.trim()}:${port.trim()}/postgres`;
}
