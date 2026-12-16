// FISCAL: ticket duplicates, receipt data and the technical events journal (JET).
import {
  auditEvents,
  signatureFingerprint,
  type AuditOptions,
  type AuditResult,
  type EventDraft,
  type Id,
  type KiloEvent,
  type TechEventKind,
  type UserRole,
} from '@kilo/core';
import type { EventStore } from '../event-store.js';
import { can, type Action } from '../users/roles.js';
import { parisDay } from './dates.js';
import { KiloError } from './errors.js';
import type { RegisterFilter } from './queries.js';
import type { KiloState, TechRecord, TicketCopyRecord } from './state.js';

export interface FiscalDeps {
  command<T>(fn: (s: KiloState) => Promise<T>): Promise<T>;
  emit(drafts: EventDraft[]): Promise<KiloEvent[]>;
  actor: string;
  role: (s: KiloState) => UserRole | null;
  softwareVersion: string;
  deviceId: string;
  store: EventStore;
  /** Verifier factory of the audit (default: WebCrypto ECDSA P-256). */
  makeVerifier?: AuditOptions['makeVerifier'];
  /** CSV of the receiving register, for `exportRegisterCsv`. */
  registerCsv(s: KiloState, filter: RegisterFilter): string;
}

/** What a receipt prints about the signature and the software. */
export interface ReceiptData {
  saleId: Id;
  ticketNumber: number | null;
  /** False for tickets written without a signer (before M4 or in tests). */
  signed: boolean;
  /** Short fingerprint of the signature (first 8 hex characters of its SHA-256, upper case). */
  fingerprint: string | null;
  signature: string | null;
  /** Perpetual net grand total after this ticket. */
  grandTotalMicros: number | null;
  softwareVersion: string;
  /** Number of duplicates already printed; the next one is `copies + 1`. */
  copies: number;
}

export interface TechJournalFilter {
  /** Inclusive. `YYYY-MM-DD` (Paris day) or a full UTC ISO timestamp. */
  from?: string;
  /** Inclusive, same formats. */
  to?: string;
  kind?: TechEventKind;
}

const DETAIL_MAX = 500;
const clip = (v: string): string => (v.length > DETAIL_MAX ? v.slice(0, DETAIL_MAX) : v);

function inRange(at: string, from?: string, to?: string): boolean {
  const key = (bound: string): string => (bound.length === 10 ? parisDay(at) : at);
  if (from !== undefined && key(from) < from) return false;
  if (to !== undefined && key(to) > to) return false;
  return true;
}

export function createFiscalCommands(deps: FiscalDeps) {
  const { command, emit, actor } = deps;

  function need(s: KiloState, action: Action): void {
    const role = deps.role(s);
    if (!role || !can(role, action))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot ${action}`);
  }

  const tech = (kind: TechEventKind, detail: string | null): EventDraft => ({
    type: 'tech.event',
    actor,
    payload: { kind, ...(detail !== null ? { detail: clip(detail) } : {}) },
  });

  function text(v: unknown, what: string): string {
    if (typeof v !== 'string' || v === '')
      throw new KiloError('invalid_input', `${what} is required`);
    return v;
  }

  return {
    /**
     * FISCAL: reprint of a ticket. Appends `ticket.duplicated { saleId, copyNumber }` with the
     * next number (1, 2, ...) and returns it; the receipt prints « DUPLICATA n° k ». Any role
     * allowed to sell.
     */
    duplicateReceipt(saleId: Id): Promise<number> {
      return command(async (s) => {
        need(s, 'sell');
        if (!s.salesById.has(saleId)) throw new KiloError('not_found', `sale ${saleId}`);
        const copyNumber = (s.ticketCopies.get(saleId)?.length ?? 0) + 1;
        await emit([{ type: 'ticket.duplicated', actor, payload: { saleId, copyNumber } }]);
        return copyNumber;
      });
    },

    /** The duplicates printed for a ticket, oldest first. */
    receiptCopies(saleId: Id): Promise<TicketCopyRecord[]> {
      return command(async (s) => [...(s.ticketCopies.get(saleId) ?? [])]);
    },

    /** Signature fingerprint, software version and duplicate count for a receipt. Null if unknown. */
    receiptData(saleId: Id): Promise<ReceiptData | null> {
      return command(async (s) => {
        const rec = s.salesById.get(saleId);
        if (!rec) return null;
        const sig = rec.sale.signature ?? null;
        return {
          saleId,
          ticketNumber: rec.sale.ticketNumber ?? null,
          signed: sig !== null,
          fingerprint: sig ? await signatureFingerprint(sig) : null,
          signature: sig,
          grandTotalMicros: rec.sale.grandTotalMicros ?? null,
          softwareVersion: deps.softwareVersion,
          copies: s.ticketCopies.get(saleId)?.length ?? 0,
        };
      });
    },

    /** The technical events journal, oldest first, optionally filtered by period and kind. */
    techJournal(filter: TechJournalFilter = {}): Promise<TechRecord[]> {
      return command(async (s) =>
        s.techEvents.filter(
          (e) =>
            (filter.kind === undefined || e.kind === filter.kind) &&
            inRange(e.at, filter.from, filter.to),
        ),
      );
    },

    /**
     * JET: call once when the app starts. Appends `tech.event software_version` when the
     * software version differs from the last one recorded by this device (or none was), so a
     * restart on the same version writes nothing. Returns true when an event was written.
     */
    recordStart(): Promise<boolean> {
      return command(async (s) => {
        if (s.softwareVersionByDevice.get(deps.deviceId) === deps.softwareVersion) return false;
        await emit([tech('software_version', deps.softwareVersion)]);
        return true;
      });
    },

    /** JET: a user signed in. No role needed (it happens before the role is known). */
    recordSignIn(userId: Id): Promise<void> {
      return command(async () => {
        await emit([tech('sign_in', text(userId, 'userId'))]);
      });
    },

    recordSignOut(userId: Id): Promise<void> {
      return command(async () => {
        await emit([tech('sign_out', text(userId, 'userId'))]);
      });
    },

    /** JET: a wrong PIN. Records the user id when known, never the PIN. */
    recordFailedPin(userId: Id | null = null): Promise<void> {
      return command(async () => {
        await emit([tech('pin_failed', userId === null ? 'unknown' : text(userId, 'userId'))]);
      });
    },

    /** JET hook for the archive task (K-PLT-038): called when an archive is created. */
    recordArchive(detail: string): Promise<void> {
      return command(async (s) => {
        need(s, 'register.export');
        await emit([tech('archive', text(detail, 'detail'))]);
      });
    },

    /** JET: an export other than the register CSV (accounting, archive download, ...). */
    recordExport(detail: string): Promise<void> {
      return command(async (s) => {
        need(s, 'register.export');
        await emit([tech('export', text(detail, 'detail'))]);
      });
    },

    /**
     * FISCAL: audit the whole local log (every device chain held locally): hash chains, ticket
     * numbering, signatures, Z, month and year totals, grand totals, JET, corrections. Manager
     * only. It appends one JET `tech.event` of kind `audit` (detail `ok`, or the number of
     * blocking items); it can be run any time, also on a log that fails the audit.
     */
    auditChain(): Promise<AuditResult> {
      return command(async (s) => {
        need(s, 'chain.audit');
        const result = await auditEvents(
          await deps.store.all(),
          deps.makeVerifier ? { makeVerifier: deps.makeVerifier } : {},
        );
        // JET entry, computed before it is appended so the audit never audits its own record.
        const blocking = result.items.filter((i) => i.severity === 'blocking').length;
        await emit([tech('audit', result.ok ? 'ok' : String(blocking))]);
        return result;
      });
    },

    /** Receiving register CSV, written to the JET (one `export` event per call). */
    exportRegisterCsv(filter: RegisterFilter = {}): Promise<string> {
      return command(async (s) => {
        need(s, 'register.export');
        const csv = deps.registerCsv(s, filter);
        await emit([tech('export', 'registre CSV')]);
        return csv;
      });
    },

    /**
     * JET: this workstation replaces the register `replacedDeviceId` (restore flow). No role
     * needed (before any sign-in). Refuses an empty id and the device's own id. Idempotent per
     * replaced id: a second call writes nothing and returns false.
     */
    recordRegisterReplaced(replacedDeviceId: string, reason?: string): Promise<boolean> {
      return command(async (s) => {
        const id = typeof replacedDeviceId === 'string' ? replacedDeviceId.trim() : '';
        if (id === '') throw new KiloError('invalid_input', 'replacedDeviceId is required');
        if (id === deps.deviceId)
          throw new KiloError('invalid_input', 'a register cannot replace itself');
        if (s.replacedDeviceIds.has(id)) return false;
        const why = typeof reason === 'string' && reason.trim() !== '' ? clip(reason.trim()) : null;
        await emit([
          {
            type: 'tech.event',
            actor,
            payload: {
              kind: 'register.replaced',
              replacedDeviceId: clip(id),
              ...(why !== null ? { reason: why } : {}),
            },
          },
        ]);
        return true;
      });
    },

    /** JET: an error reported by the app (hardware, sync, printing, ...). */
    reportError(kind: string, detail: string): Promise<void> {
      return command(async () => {
        await emit([
          tech('error', `${text(kind, 'kind')}: ${typeof detail === 'string' ? detail : ''}`),
        ]);
      });
    },
  };
}
