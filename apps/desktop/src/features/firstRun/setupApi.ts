import type { AutoSetupFieldError, AutoSetupRequest, AutoSetupResult } from '@kilo/core';
import type { LocalPairing } from '@kilo/core';
import type { SyncFetch } from '@kilo/db';
import { normalizeServerUrl } from '../../app/serverUrl';
import { t } from '../../i18n';
import { lockoutMinutes, retryAfterSeconds } from '../../lib/lockout';
import { readLocalServer } from './localServer';

/** Why a local setup step failed. Never carries a secret or a raw server message. */
export type SetupFailureKind =
  'unreachable' | 'unauthorized' | 'locked' | 'inProgress' | 'alreadySetUp' | 'invalid' | 'fault';

export class SetupFailure extends Error {
  constructor(
    readonly kind: SetupFailureKind,
    readonly fields: AutoSetupFieldError[] = [],
    /** `locked`: how long the server asks to wait. */
    readonly waitSeconds?: number,
  ) {
    super(kind);
  }
}

async function post(
  secretOf: 'setupSecret' | 'localPairSecret',
  path: string,
  body: unknown,
  request: SyncFetch,
): Promise<{ url: string; status: number; json: unknown; waitSeconds: number }> {
  // Read at call time: the server renews its secrets at each start.
  const info = await readLocalServer();
  const url = info?.url ? normalizeServerUrl(info.url) : null;
  const secret = info?.[secretOf];
  if (!url || !secret) throw new SetupFailure('unreachable');
  let res: Awaited<ReturnType<SyncFetch>>;
  try {
    res = await request(`${url}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${secret}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new SetupFailure('unreachable');
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    json = undefined;
  }
  return { url, status: res.status, json, waitSeconds: retryAfterSeconds(res) };
}

function failureOf(status: number, json: unknown, waitSeconds: number): SetupFailure {
  const body = (json ?? {}) as { error?: string; fields?: AutoSetupFieldError[] };
  if (status === 401) return new SetupFailure('unauthorized');
  if (status === 429) return new SetupFailure('locked', [], waitSeconds);
  if (status === 409 && body.error === 'setup_in_progress') return new SetupFailure('inProgress');
  if (status === 403) return new SetupFailure('alreadySetUp');
  if (status === 400) return new SetupFailure('invalid', body.fields ?? []);
  return new SetupFailure('fault');
}

/** French explanation of a failed local setup step. */
export const setupFailureText = (failure: SetupFailure): string =>
  t(`firstRun.error.${failure.kind}`, { minutes: lockoutMinutes(failure.waitSeconds) });

/** Creates the store and its first manager on the local server (loopback only). */
export async function autoSetup(
  input: AutoSetupRequest,
  request: SyncFetch,
): Promise<{ url: string; result: AutoSetupResult }> {
  const { url, status, json, waitSeconds } = await post(
    'setupSecret',
    '/setup/auto',
    input,
    request,
  );
  if (status !== 200) throw failureOf(status, json, waitSeconds);
  return { url, result: json as AutoSetupResult };
}

/** Pairs this till again with the already set up local server. */
export async function localPair(request: SyncFetch): Promise<{ url: string; grant: LocalPairing }> {
  const { url, status, json, waitSeconds } = await post(
    'localPairSecret',
    '/setup/local-pair',
    undefined,
    request,
  );
  if (status !== 200) throw failureOf(status, json, waitSeconds);
  return { url, grant: json as LocalPairing };
}
