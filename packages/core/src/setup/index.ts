/**
 * Contract of the guided server installer (`/setup/*` API of apps/server, consumed by the
 * installer UI). Types and i18n keys only: no I/O. Passwords appear only in `SetupPlan`
 * and `SetupApplyResult` responses, never in a precheck item.
 */

export type SetupCheckLevel = 'ok' | 'warn' | 'fail';

/** i18n keys the UI translates (fr-FR). One per check outcome. */
export const SETUP_MESSAGE_KEYS = [
  'setup.check.connection.ok',
  'setup.check.connection.fail',
  'setup.check.version.ok',
  'setup.check.version.fail',
  'setup.check.createRole.ok',
  'setup.check.createRole.fail',
  'setup.check.createDatabase.ok',
  'setup.check.createDatabase.fail',
  'setup.check.databaseExists.ok',
  'setup.check.databaseExists.warn',
  'setup.check.ownerRoleExists.ok',
  'setup.check.ownerRoleExists.warn',
  'setup.check.ownerRoleExists.fail',
  'setup.check.appRoleExists.ok',
  'setup.check.appRoleExists.warn',
  'setup.check.appRoleExists.fail',
  'setup.check.port.ok',
  'setup.check.port.fail',
  'setup.plan.singleAccount.warn',
  'setup.plan.recommended.ok',
  'setup.apply.step.failed',
  'setup.apply.alreadyConfigured',
  'setup.apply.inProgress',
] as const;
export type SetupMessageKey = (typeof SETUP_MESSAGE_KEYS)[number];

export type SetupCheckId =
  | 'connection'
  | 'version'
  | 'createRole'
  | 'createDatabase'
  | 'databaseExists'
  | 'ownerRoleExists'
  | 'appRoleExists'
  | 'port';

export interface SetupCheckItem {
  id: SetupCheckId | 'plan';
  level: SetupCheckLevel;
  messageKey: SetupMessageKey;
  /** Flat, non-secret facts (version, role names, port...). */
  details: Record<string, string | number | boolean | null>;
}

/** `GET /setup/status` (no token). */
export interface SetupStatus {
  configured: boolean;
  version: string;
  setupTokenRequired: boolean;
}

/** `POST /setup/precheck` body. `adminUrl` is a PostgreSQL URL of an administrator account. */
export interface SetupPrecheckRequest {
  adminUrl: string;
  /** Defaults to the recommended names. */
  database?: string;
  ownerRole?: string;
  appRole?: string;
  /** Port the server will listen on (default: the current one). */
  port?: number;
}
export interface SetupPrecheckResult {
  ok: boolean; // no `fail`
  items: SetupCheckItem[];
}

/** `POST /setup/plan` body. */
export type SetupPlanRequest =
  | {
      mode: 'recommended';
      adminUrl: string;
      storeId?: string;
      database?: string;
      ownerRole?: string;
      appRole?: string;
      port?: number;
    }
  | {
      mode: 'custom';
      /** URL the server runs with. */
      appUrl: string;
      /** Migration (owner) URL. Absent: the single account `appUrl` does both (warn). */
      migrationUrl?: string;
      storeId?: string;
      port?: number;
    };

export interface SetupPlan {
  mode: 'recommended' | 'custom';
  storeId: string;
  port: number;
  /** Recommended mode: roles and database to create or reuse, and generated passwords. */
  database?: string;
  ownerRole?: string;
  appRole?: string;
  ownerPassword?: string;
  appPassword?: string;
  /** Custom mode: the URLs as given. */
  appUrl?: string;
  migrationUrl?: string;
  singleAccount: boolean;
  /** Plan-level notes (e.g. single account warning). */
  items: SetupCheckItem[];
}

/** `POST /setup/apply` body: the plan back, plus the admin connection (recommended mode only). */
export interface SetupApplyRequest {
  plan: SetupPlan;
  adminUrl?: string;
}

export type SetupStepId =
  | 'precheck'
  | 'createOwnerRole'
  | 'createAppRole'
  | 'createDatabase'
  | 'grants'
  | 'migrate'
  | 'verifyAppendOnly'
  | 'writeConfig'
  | 'switch'
  | 'pairingCode';

export interface SetupStepResult {
  id: SetupStepId;
  status: 'done' | 'skipped' | 'failed';
  /** Non-secret, human readable detail (English, for logs). */
  detail?: string;
}

/** 200 of `/setup/apply`. Admin token and pairing code are shown once. */
export interface SetupApplyResult {
  steps: SetupStepResult[];
  /** True when the in-memory repository held data: restart the server to use PostgreSQL. */
  restartRequired: boolean;
  /** Null when `KILO_ADMIN_TOKEN` is set in the environment (it wins). */
  adminToken: string | null;
  pairingCode: { code: string; storeId: string; expiresAt: string };
  configPath: string;
}

/** The word the user must type (and the body must carry) to delete existing data. */
export const SETUP_DELETE_CONFIRMATION = 'SUPPRIMER';

/**
 * `POST /setup/delete-existing` body (K-PLT-126, « Repartir de zéro »): the administrator
 * connection, the names the install would use, and `confirm: "SUPPRIMER"` (400 otherwise).
 * TRUE deletion: scoped exception to invariant 10 (human decision 2026-12-23), installer only.
 */
export interface SetupDeleteRequest {
  adminUrl: string;
  database?: string;
  ownerRole?: string;
  appRole?: string;
  confirm: typeof SETUP_DELETE_CONFIRMATION;
}

/** 200 of `/setup/delete-existing`: what was deleted and what was already absent (`deleted: false`). */
export interface SetupDeleteResult {
  database: { name: string; deleted: boolean };
  roles: { name: string; deleted: boolean }[];
  config: { path: string; deleted: boolean };
}

/** Non-2xx of `/setup/*`. */
export interface SetupError {
  error:
    | 'unauthorized'
    | 'forbidden'
    | 'too_many_attempts'
    | 'invalid_body'
    | 'apply_failed'
    | 'apply_in_progress';
  messageKey?: SetupMessageKey;
  reason?: string;
  steps?: SetupStepResult[];
  failedStep?: SetupStepId;
}

export const RECOMMENDED_DATABASE = 'kilo';
export const RECOMMENDED_OWNER_ROLE = 'kilo_owner';
export const RECOMMENDED_APP_ROLE = 'kilo_app';
export const MIN_POSTGRES_MAJOR = 14;
