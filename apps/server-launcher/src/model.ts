import { t } from './i18n';
import type { LauncherError, LauncherStatus, ServerSnapshot } from './tauri';

export type ViewState = 'stopped' | 'starting' | 'setup' | 'running' | 'error';

export interface ServerModel {
  running: boolean;
  /** A start or stop command is in flight. */
  pending: boolean;
  status: LauncherStatus | null;
  error: LauncherError | null;
  /** The start command itself failed (string from Rust). */
  startError: string | null;
  exitCode: number | null;
  stderrTail: string[];
}

export const INITIAL_MODEL: ServerModel = {
  running: false,
  pending: false,
  status: null,
  error: null,
  startError: null,
  exitCode: null,
  stderrTail: [],
};

export function fromSnapshot(m: ServerModel, s: ServerSnapshot): ServerModel {
  return {
    ...m,
    running: s.running === true,
    status: s.running ? (s.lastStatus ?? null) : null,
    error: s.lastError ?? m.error,
    exitCode: s.exitCode ?? null,
    stderrTail: s.stderrTail ?? [],
  };
}

export function viewState(m: ServerModel): ViewState {
  if (m.startError || (m.error && !m.status)) return 'error';
  if (m.running || m.pending) {
    if (m.status) return m.status.state;
    return 'starting';
  }
  if (m.exitCode !== null && m.exitCode !== 0) return 'error';
  return 'stopped';
}

export interface ErrorView {
  title: string;
  body: string;
  /** Show the PostgreSQL prerequisite download hint next to it. */
  postgres: boolean;
  /** Offer « Réinstaller » (database or account gone): archives the config, restarts in setup mode. */
  reinstall: boolean;
}

/** PostgreSQL itself cannot be reached. */
const PG_UNREACHABLE = /^(ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EHOSTUNREACH|ECONNRESET|57P03)$/;
const PG_DB_MISSING = '3D000';
const PG_LOGIN_REFUSED = /^(28P01|28000)$/;
const PG_UNREACHABLE_WORDS = /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EHOSTUNREACH|ECONNRESET/;
const PG_DB_MISSING_WORDS = /database "[^"]*" does not exist/i;
const PG_LOGIN_WORDS = /password authentication failed|role "[^"]*" does not exist/i;

/** Plain French for the last error of the server (K-PLT-100 `error` payload or a failed start). */
export function describeError(m: ServerModel, port: number): ErrorView {
  const code = m.error?.code ?? null;
  const message = m.error?.message ?? m.startError ?? '';
  if (code === 'EADDRINUSE' || /EADDRINUSE|address already in use/i.test(message)) {
    return {
      title: t('launcher.error.portInUse', { port }),
      body: t('launcher.error.portInUseBody'),
      postgres: false,
      reinstall: false,
    };
  }
  // The code decides; the message is only a fallback when there is no code.
  if (code === PG_DB_MISSING || (!code && PG_DB_MISSING_WORDS.test(message))) {
    return {
      title: t('launcher.error.dbMissing'),
      body: t('launcher.error.dbMissingBody'),
      postgres: false,
      reinstall: true,
    };
  }
  if ((code && PG_LOGIN_REFUSED.test(code)) || (!code && PG_LOGIN_WORDS.test(message))) {
    return {
      title: t('launcher.error.pgLogin'),
      body: t('launcher.error.pgLoginBody'),
      postgres: false,
      reinstall: true,
    };
  }
  if ((code && PG_UNREACHABLE.test(code)) || (!code && PG_UNREACHABLE_WORDS.test(message))) {
    return {
      title: t('launcher.error.postgres'),
      body: t('launcher.error.postgresBody'),
      postgres: true,
      reinstall: false,
    };
  }
  if (m.startError && !m.error) {
    return {
      title: t('launcher.error.start'),
      body: t('launcher.error.startBody'),
      postgres: false,
      reinstall: false,
    };
  }
  if (!m.error && m.exitCode !== null && m.exitCode !== 0) {
    return {
      title: t('launcher.error.exited'),
      body: t('launcher.error.exitedBody'),
      postgres: false,
      reinstall: false,
    };
  }
  return {
    title: t('launcher.error.generic'),
    body: code
      ? `${t('launcher.error.genericBody')} ${t('launcher.error.code', { code })}`
      : t('launcher.error.genericBody'),
    postgres: false,
    reinstall: false,
  };
}

export function parsePort(text: string): number | null {
  if (!/^\d{1,5}$/.test(text)) return null;
  const n = Number(text);
  return n >= 1 && n <= 65535 ? n : null;
}
