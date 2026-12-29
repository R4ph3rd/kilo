/**
 * Contract of the local automatic setup (embedded-database mode of apps/server, K-PLT-156):
 * `POST /setup/auto` and `POST /setup/local-pair`, loopback only. A local-pair secret pairs once:
 * read it again before each call. Types, validation and i18n keys only: no I/O.
 */

export const AUTO_SETUP_DATASETS = ['empty', 'trial-vrac', 'trial-primeur'] as const;
export type AutoSetupDataset = (typeof AUTO_SETUP_DATASETS)[number];

export const AUTO_SETUP_LIMITS = {
  storeName: 100,
  addressLines: 4,
  addressLine: 100,
  managerName: 60,
} as const;

/** i18n keys the UI translates (fr-FR). */
export const AUTO_SETUP_MESSAGE_KEYS = [
  'setup.auto.error.body',
  'setup.auto.error.storeName',
  'setup.auto.error.addressLines',
  'setup.auto.error.managerName',
  'setup.auto.error.managerPin',
  'setup.auto.error.dataset',
  'setup.auto.error.alreadySetUp',
  'setup.auto.error.notSetUp',
  'setup.auto.error.inProgress',
] as const;
export type AutoSetupMessageKey = (typeof AUTO_SETUP_MESSAGE_KEYS)[number];

export interface AutoSetupRequest {
  storeName: string;
  /** 1 to 4 non-empty lines, printed as is on tickets. */
  addressLines: string[];
  managerName: string;
  /** 6 to 8 digits. Never logged, never stored in clear. */
  managerPin: string;
  dataset: AutoSetupDataset;
}

export type AutoSetupField = keyof AutoSetupRequest | 'body';

export interface AutoSetupFieldError {
  field: AutoSetupField;
  messageKey: AutoSetupMessageKey;
}

/** Credentials of the calling till, the same shape as the answer of `POST /pair`. */
export interface LocalPairing {
  storeId: string;
  deviceId: string;
  token: string;
  role: 'manager';
}

/** 200 of `POST /setup/auto`. */
export interface AutoSetupResult {
  storeId: string;
  managerUserId: string;
  dataset: AutoSetupDataset;
  /**
   * Trial dataset the till must now load with its own signer (`loadPilotDataset` of @kilo/db), or
   * null for an empty store.
   */
  trialKind: 'bulk' | 'greengrocer' | null;
  pairing: LocalPairing;
}

export interface AutoSetupError {
  error:
    | 'unauthorized'
    | 'forbidden'
    | 'too_many_attempts'
    | 'invalid_body'
    | 'not_set_up'
    | 'setup_in_progress';
  messageKey?: AutoSetupMessageKey;
  fields?: AutoSetupFieldError[];
}

export const trialKindOfDataset = (d: AutoSetupDataset): AutoSetupResult['trialKind'] =>
  d === 'trial-vrac' ? 'bulk' : d === 'trial-primeur' ? 'greengrocer' : null;

export type AutoSetupValidation =
  { ok: true; value: AutoSetupRequest } | { ok: false; errors: AutoSetupFieldError[] };

// Control characters, including line breaks: every field is a single line.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

function line(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string' || CONTROL.test(v)) return undefined;
  const t = v.trim();
  return t.length >= 1 && t.length <= max ? t : undefined;
}

/** Strict validation of untrusted input. Text is trimmed, blank address lines are dropped. Pure. */
export function validateAutoSetupRequest(raw: unknown): AutoSetupValidation {
  const fail = (field: AutoSetupField): AutoSetupFieldError => ({
    field,
    messageKey: `setup.auto.error.${field}`,
  });
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: [fail('body')] };
  }
  const r = raw as Record<string, unknown>;
  const errors: AutoSetupFieldError[] = [];

  const storeName = line(r.storeName, AUTO_SETUP_LIMITS.storeName);
  if (storeName === undefined) errors.push(fail('storeName'));

  let addressLines: string[] | undefined;
  if (Array.isArray(r.addressLines) && r.addressLines.every((l) => typeof l === 'string')) {
    const kept = (r.addressLines as string[]).filter((l) => l.trim() !== '');
    const checked = kept.map((l) => line(l, AUTO_SETUP_LIMITS.addressLine));
    if (
      kept.length >= 1 &&
      kept.length <= AUTO_SETUP_LIMITS.addressLines &&
      checked.every((l) => l !== undefined)
    ) {
      addressLines = checked as string[];
    }
  }
  if (addressLines === undefined) errors.push(fail('addressLines'));

  const managerName = line(r.managerName, AUTO_SETUP_LIMITS.managerName);
  if (managerName === undefined) errors.push(fail('managerName'));

  const managerPin =
    typeof r.managerPin === 'string' && /^\d{6,8}$/.test(r.managerPin) ? r.managerPin : undefined;
  if (managerPin === undefined) errors.push(fail('managerPin'));

  const dataset = AUTO_SETUP_DATASETS.find((d) => d === r.dataset);
  if (dataset === undefined) errors.push(fail('dataset'));

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      storeName: storeName!,
      addressLines: addressLines!,
      managerName: managerName!,
      managerPin: managerPin!,
      dataset: dataset!,
    },
  };
}
