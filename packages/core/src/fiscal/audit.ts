// FISCAL: pure audit of the event log of one store (chains, numbering, closures, signatures).
// No I/O: the caller loads the events. Shared by the local database and the server.
import { computeEventHash, canonicalJson, GENESIS_HASH } from '../events/hash.js';
import { isKiloEventType, type KiloEvent } from '../events/types.js';
import { verifyRecord, WebCryptoVerifier, type Verifier } from '../devices/signer.js';
import { computeZ, type ClosingSale, type ZTotals } from '../pos/closing.js';
import { canonicalClosure, canonicalRefund, canonicalTicket } from './canonical.js';
import {
  addToGrandTotals,
  EMPTY_GRAND_TOTALS,
  monthsMissing,
  sumClosureTotals,
  type ClosureTotals,
  type GrandTotals,
} from './totals.js';

export type AuditCheck =
  | 'hash'
  | 'sequence'
  | 'chain'
  | 'ticket_numbering'
  | 'ticket_chain'
  | 'z_totals'
  | 'period_totals'
  | 'grand_totals'
  | 'signature'
  | 'jet'
  | 'corrections'
  | 'event_type';

export type AuditSeverity = 'blocking' | 'warning';

export interface AuditItem {
  check: AuditCheck;
  severity: AuditSeverity;
  deviceId?: string;
  eventId?: string;
  message: string;
}

export interface AuditResult {
  /** True when no item is blocking (warnings do not fail the audit). */
  ok: boolean;
  items: AuditItem[];
}

export interface AuditOptions {
  /** Builds the verifier of a registered public key. Default: WebCrypto ECDSA P-256. */
  makeVerifier?: (jwk: Record<string, unknown>) => Promise<Verifier>;
}

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const parisDayOf = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : fmt.format(d);
};

/** Event type names that would edit or delete history. None exists; one appearing is blocking. */
const DESTRUCTIVE_TYPE =
  /(^|[._])(delete|deleted|remove|removed|purge|purged|erase|erased|edit|edited|overwrite|overwritten|rewrite|truncate|void|voided)([._]|$)/i;

/**
 * `customer.erased` (M9, RGPD) matches the pattern by name but edits no history: it records that
 * the personal data of an opaque customer id, held OUTSIDE the event log (D1), was blanked. Its
 * payload is closed to that id. It is the only exemption.
 */
const PERSONAL_DATA_ERASURE: KiloEvent['type'] = 'customer.erased';

const safeJson = (v: unknown): string => {
  try {
    return canonicalJson(v);
  } catch {
    return `<${typeof v}>`;
  }
};

type Of<T extends KiloEvent['type']> = Extract<KiloEvent, { type: T }>;

/**
 * Audit the events of one store. Order of `events` is the log order (per device it must be the
 * seq order: a different order is reported as a reorder). Never throws on bad data.
 *
 * FISCAL choices (see the K-PLT-037 report):
 * - a ticket, refund or closure without signature is blocking (D-F4: no legacy exception), and so
 *   is a device with such records and no registered key;
 * - a missing seq is blocking (an event deleted, or not yet synced: the message says both);
 * - a key counts for a record only when registered earlier in the same device chain.
 */
export async function auditEvents(
  events: readonly KiloEvent[],
  options: AuditOptions = {},
): Promise<AuditResult> {
  const items: AuditItem[] = [];
  const add = (
    check: AuditCheck,
    severity: AuditSeverity,
    message: string,
    where: { deviceId?: string; eventId?: string } = {},
  ): void => {
    items.push({
      check,
      severity,
      ...(where.deviceId !== undefined ? { deviceId: where.deviceId } : {}),
      ...(where.eventId !== undefined ? { eventId: where.eventId } : {}),
      message,
    });
  };
  const block = (check: AuditCheck, message: string, e: KiloEvent): void =>
    add(check, 'blocking', message, { deviceId: e.deviceId, eventId: e.id });

  // ---- group per device, log order
  const byDevice = new Map<string, KiloEvent[]>();
  for (const e of events) {
    let l = byDevice.get(e.deviceId);
    if (!l) byDevice.set(e.deviceId, (l = []));
    l.push(e);
  }

  // ---- 1. hash chain and sequence, per device
  for (const list of byDevice.values()) {
    let prev: KiloEvent | undefined;
    for (const e of list) {
      let computed: string | null;
      try {
        computed = await computeEventHash(e);
      } catch {
        computed = null;
      }
      if (computed !== e.hash)
        block('hash', `event seq ${e.seq}: content does not match its hash (altered)`, e);
      if (DESTRUCTIVE_TYPE.test(String(e.type)) && e.type !== PERSONAL_DATA_ERASURE)
        block('event_type', `event type "${e.type}" would edit or delete history`, e);
      else if (!isKiloEventType(e.type))
        block('event_type', `unknown event type "${String(e.type)}"`, e);

      if (!prev) {
        if (e.seq === 1) {
          if (e.prevHash !== GENESIS_HASH)
            block('chain', 'first event does not link to genesis', e);
        } else {
          block('sequence', `missing seq 1..${e.seq - 1} (event deleted, or not synced yet)`, e);
        }
        prev = e;
        continue;
      }
      if (e.seq === prev.seq) {
        block('sequence', `duplicate seq ${e.seq}`, e);
      } else if (e.seq < prev.seq) {
        block('sequence', `seq ${e.seq} comes after seq ${prev.seq} (reordered)`, e);
      } else {
        if (e.seq > prev.seq + 1)
          block(
            'sequence',
            `missing seq ${prev.seq + 1}..${e.seq - 1} (event deleted, or not synced yet)`,
            e,
          );
        else if (e.prevHash !== prev.hash)
          block('chain', `prevHash does not match the hash of seq ${prev.seq}`, e);
        prev = e;
      }
    }
  }

  // ---- seq-sorted, de-duplicated view for the semantic checks
  const ordered = new Map<string, KiloEvent[]>();
  for (const [deviceId, list] of byDevice) {
    const seen = new Set<number>();
    const sorted = [...list]
      .map((e, i) => ({ e, i }))
      .sort((a, b) => a.e.seq - b.e.seq || a.i - b.i)
      .map((x) => x.e)
      .filter((e) => (seen.has(e.seq) ? false : (seen.add(e.seq), true)));
    ordered.set(deviceId, sorted);
  }

  // ---- keys: registered in the device's own chain, by seq
  const keys = new Map<string, { seq: number; jwk: Record<string, unknown> }[]>();
  for (const [deviceId, list] of ordered) {
    for (const e of list) {
      if (e.type !== 'device.key_registered') continue;
      if (e.payload.deviceId !== deviceId) {
        block(
          'signature',
          `key of device ${e.payload.deviceId} registered by device ${deviceId}: ignored`,
          e,
        );
        continue;
      }
      let l = keys.get(deviceId);
      if (!l) keys.set(deviceId, (l = []));
      l.push({ seq: e.seq, jwk: e.payload.publicKeyJwk });
    }
  }
  const makeVerifier =
    options.makeVerifier ??
    ((jwk: Record<string, unknown>): Promise<Verifier> =>
      WebCryptoVerifier.fromJwk(jwk as JsonWebKey));
  const verifiers = new Map<string, Promise<Verifier | null>>();
  const verifierOf = (jwk: Record<string, unknown>): Promise<Verifier | null> => {
    const k = safeJson(jwk);
    let v = verifiers.get(k);
    if (!v) verifiers.set(k, (v = makeVerifier(jwk).catch(() => null)));
    return v;
  };

  /** Signature of a record, verified against the keys registered earlier in the device chain. */
  async function checkSignature(
    e: KiloEvent,
    what: string,
    canonical: () => string,
    prevSignature: string,
    signature: string | undefined,
  ): Promise<boolean> {
    const own = (keys.get(e.deviceId) ?? []).filter((k) => k.seq < e.seq).reverse();
    if (!signature) {
      // D-F4: no legacy exception. Every ticket, refund and closure must be signed.
      block(
        'signature',
        own.length > 0
          ? `${what}: unsigned although the device key is registered`
          : `${what}: unsigned and no key is registered for the device`,
        e,
      );
      return false;
    }
    if (own.length === 0) {
      block('signature', `${what}: signed but no key is registered for the device`, e);
      return false;
    }
    let text: string;
    try {
      text = canonical();
    } catch {
      block('signature', `${what}: content cannot be canonicalised`, e);
      return false;
    }
    for (const k of own) {
      const verifier = await verifierOf(k.jwk);
      if (!verifier) continue;
      try {
        if (await verifyRecord(verifier, text, prevSignature, signature)) return true;
      } catch {
        // try the next key
      }
    }
    block('signature', `${what}: signature does not verify with the registered key`, e);
    return false;
  }

  // ---- index of tickets (for refunds and days)
  interface Ticket {
    e: Of<'sale.completed'>;
    day: string;
    deviceId: string;
  }
  interface Refund {
    e: Of<'sale.refunded'>;
    day: string;
    deviceId: string;
  }
  const sales = new Map<string, Ticket>();
  for (const list of ordered.values())
    for (const e of list) {
      if (e.type !== 'sale.completed') continue;
      const s = e.payload.sale;
      if (sales.has(s.id)) continue;
      sales.set(s.id, {
        e,
        day: s.businessDay ?? parisDayOf(s.at),
        deviceId: s.deviceId ?? e.deviceId,
      });
    }
  const dayKey = (deviceId: string, day: string): string => `${deviceId}|${day}`;
  const ticketsByDay = new Map<string, Ticket[]>();
  const refundsByDay = new Map<string, Refund[]>();
  const abandonedByDay = new Map<string, number>();

  // ---- 2 and 3. per device: ticket numbering, ticket and refund signature chain
  for (const list of ordered.values()) {
    let lastNumber = 0;
    let net = 0n;
    let lastSignature = '';
    const seenSales = new Set<string>();
    const seenRefunds = new Set<string>();
    for (const e of list) {
      if (e.type === 'sale.completed') {
        const s = e.payload.sale;
        if (seenSales.has(s.id)) {
          block('ticket_numbering', `ticket ${s.id} recorded twice`, e);
          continue;
        }
        seenSales.add(s.id);
        const t = sales.get(s.id) as Ticket;
        const k = dayKey(t.deviceId, t.day);
        let l = ticketsByDay.get(k);
        if (!l) ticketsByDay.set(k, (l = []));
        l.push(t);
        if (s.ticketNumber !== undefined) {
          if (s.ticketNumber !== lastNumber + 1)
            block(
              'ticket_numbering',
              `ticket number ${s.ticketNumber} after ${lastNumber} (expected ${lastNumber + 1})`,
              e,
            );
          lastNumber = Math.max(lastNumber, s.ticketNumber);
        }
        net += BigInt(s.totalMicros);
        if (s.grandTotalMicros !== undefined && BigInt(s.grandTotalMicros) !== net)
          block(
            'grand_totals',
            `ticket grand total ${s.grandTotalMicros} but the running total is ${net}`,
            e,
          );
        if (s.signature && (s.prevSignature ?? '') !== lastSignature)
          block('ticket_chain', 'ticket does not link to the previous signature', e);
        await checkSignature(
          e,
          `ticket ${s.id}`,
          () => canonicalTicket(s),
          s.prevSignature ?? '',
          s.signature,
        );
        if (s.signature) lastSignature = s.signature;
      } else if (e.type === 'sale.refunded') {
        const p = e.payload;
        if (seenRefunds.has(p.refundId)) {
          block('corrections', `refund ${p.refundId} recorded twice`, e);
          continue;
        }
        seenRefunds.add(p.refundId);
        const r: Refund = {
          e,
          day: p.businessDay ?? parisDayOf(e.at),
          deviceId: p.deviceId ?? e.deviceId,
        };
        const k = dayKey(r.deviceId, r.day);
        let l = refundsByDay.get(k);
        if (!l) refundsByDay.set(k, (l = []));
        l.push(r);
        net -= BigInt(p.totalMicros);
        if (p.grandTotalMicros !== undefined && BigInt(p.grandTotalMicros) !== net)
          block(
            'grand_totals',
            `refund grand total ${p.grandTotalMicros} but the running total is ${net}`,
            e,
          );
        if (p.signature && (p.prevSignature ?? '') !== lastSignature)
          block('ticket_chain', 'refund does not link to the previous signature', e);
        await checkSignature(
          e,
          `refund ${p.refundId}`,
          () => canonicalRefund(p),
          p.prevSignature ?? '',
          p.signature,
        );
        if (p.signature) lastSignature = p.signature;
      } else if (e.type === 'sale.abandoned') {
        const k = dayKey(e.payload.deviceId || e.deviceId, e.payload.businessDay);
        abandonedByDay.set(k, (abandonedByDay.get(k) ?? 0) + 1);
      }
    }
  }

  // ---- 7. refunds point to an existing sale; corrections point to an existing event
  const ids = new Set<string>();
  for (const e of events) ids.add(e.id);
  const refundedBySale = new Map<string, bigint>();
  for (const list of ordered.values())
    for (const e of list) {
      if (e.type === 'sale.refunded') {
        const p = e.payload;
        const sale = sales.get(p.saleId);
        if (!sale) {
          block('corrections', `refund ${p.refundId} points to unknown sale ${p.saleId}`, e);
          continue;
        }
        const lines = new Set(sale.e.payload.sale.lines.map((l) => l.id));
        for (const l of p.lines)
          if (!lines.has(l.saleLineId))
            block('corrections', `refund ${p.refundId}: unknown sale line ${l.saleLineId}`, e);
        const total = (refundedBySale.get(p.saleId) ?? 0n) + BigInt(p.totalMicros);
        refundedBySale.set(p.saleId, total);
        if (total > BigInt(sale.e.payload.sale.totalMicros))
          block('corrections', `refunds of sale ${p.saleId} exceed the sale total`, e);
      } else if (e.type === 'correction.recorded') {
        if (!ids.has(e.payload.correctsEventId))
          block('corrections', `correction of unknown event ${e.payload.correctsEventId}`, e);
      }
    }

  // ---- 4 and 5. closures
  interface Closure {
    e: Of<'day.closed'> | Of<'month.closed'> | Of<'year.closed'>;
    kind: 'day' | 'month' | 'year';
    period: string;
  }
  const closuresOf = new Map<string, Closure[]>();
  for (const [deviceId, list] of ordered) {
    const out: Closure[] = [];
    for (const e of list) {
      if (e.type === 'day.closed') out.push({ e, kind: 'day', period: e.payload.day });
      else if (e.type === 'month.closed') out.push({ e, kind: 'month', period: e.payload.month });
      else if (e.type === 'year.closed') out.push({ e, kind: 'year', period: e.payload.year });
    }
    closuresOf.set(deviceId, out);
  }

  const totalsKey = (t: Pick<ClosureTotals, 'salesCount'> & Partial<ClosureTotals>): string =>
    safeJson({
      salesCount: t.salesCount,
      refundsCount: t.refundsCount,
      abandonedCount: t.abandonedCount,
      salesTotalMicros: t.salesTotalMicros,
      refundsTotalMicros: t.refundsTotalMicros,
      netTotalMicros: t.netTotalMicros,
      byMethod: t.byMethod,
      byVat: t.byVat,
    });

  for (const [deviceId, closures] of closuresOf) {
    const list = ordered.get(deviceId) ?? [];
    const bySeq = new Map(list.map((e) => [e.seq, e] as const));
    let lastSignature = '';
    let grand: GrandTotals = EMPTY_GRAND_TOTALS;
    const days = new Map<string, { c: Closure; z?: ZTotals; grand?: GrandTotals }>();
    const months = new Map<string, { c: Closure; totals?: ClosureTotals; grand?: GrandTotals }>();
    const years = new Set<string>();

    for (const c of closures) {
      const e = c.e;
      const p = e.payload as {
        deviceId?: string;
        signature?: string;
        prevSignature?: string;
        headHash: string;
      };
      const label = `${c.kind} ${c.period}`;
      if (p.deviceId !== undefined && p.deviceId !== deviceId)
        block('signature', `${label}: payload device ${p.deviceId} differs from its chain`, e);

      // signature and link
      if (p.signature && (p.prevSignature ?? '') !== lastSignature)
        block('signature', `${label}: does not link to the previous closure signature`, e);
      await checkSignature(
        e,
        label,
        () => canonicalClosure(c.kind, e.payload),
        p.prevSignature ?? '',
        p.signature,
      );
      if (p.signature) lastSignature = p.signature;

      // head hash: the event just before the closure in the device chain
      const before = bySeq.get(e.seq - 1);
      if (before && before.hash !== p.headHash)
        add(
          'chain',
          p.signature ? 'blocking' : 'warning',
          `${label}: headHash does not match the event before the closure`,
          { deviceId, eventId: e.id },
        );

      // JET entry written with the closure
      const next = bySeq.get(e.seq + 1);
      const jet =
        next?.type === 'tech.event' &&
        next.payload.kind === 'closure' &&
        next.payload.detail === label;
      if (!jet)
        add(
          'jet',
          p.signature ? 'blocking' : 'warning',
          `${label}: no technical journal entry follows the closure`,
          { deviceId, eventId: e.id },
        );

      if (e.type === 'day.closed') {
        const p2 = e.payload;
        if (days.has(p2.day)) {
          block('z_totals', `second Z for day ${p2.day}`, e);
          continue;
        }
        const k = dayKey(deviceId, p2.day);
        const tickets = ticketsByDay.get(k) ?? [];
        const refunds = refundsByDay.get(k) ?? [];
        if (p2.z) {
          const expected = computeZ({
            sales: tickets.map(({ e: te }): ClosingSale => {
              const s = te.payload.sale;
              return {
                totalMicros: s.totalMicros,
                payments: s.payments,
                ...(s.changeMicros !== undefined ? { changeMicros: s.changeMicros } : {}),
                ...(s.vat ? { vat: s.vat } : {}),
                ...(s.cancelledLines ? { cancelledLines: s.cancelledLines } : {}),
              };
            }),
            refunds: refunds.map(({ e: re }) => ({
              totalMicros: re.payload.totalMicros,
              ...(re.payload.method ? { method: re.payload.method } : {}),
              ...(re.payload.vat ? { vat: re.payload.vat } : {}),
            })),
            openingFloatMicros: p2.z.openingFloatMicros,
            abandonedCount: abandonedByDay.get(k) ?? 0,
          });
          const stated = p2.z as unknown as Record<string, unknown>;
          const exp = expected as unknown as Record<string, unknown>;
          const diff = Object.keys(exp).filter((f) => safeJson(stated[f]) !== safeJson(exp[f]));
          if (diff.length > 0)
            block(
              'z_totals',
              `Z ${p2.day} does not match its tickets and refunds (${diff.join(', ')})`,
              e,
            );
          if (p2.salesCount !== p2.z.salesCount || p2.totalMicros !== p2.z.salesTotalMicros)
            block('z_totals', `Z ${p2.day}: header totals differ from the Z totals`, e);
          if (
            p2.cashGapMicros !== undefined &&
            p2.countedCashMicros !== undefined &&
            p2.countedCashMicros - p2.z.cashExpectedMicros !== p2.cashGapMicros
          )
            block('z_totals', `Z ${p2.day}: cash gap is not counted minus expected`, e);
          try {
            const expectedGrand = addToGrandTotals(grand, p2.z);
            if (p2.grand && safeJson(p2.grand) !== safeJson(expectedGrand))
              block('grand_totals', `Z ${p2.day}: grand totals do not carry forward`, e);
            grand = expectedGrand;
          } catch {
            block('grand_totals', `Z ${p2.day}: negative totals`, e);
          }
          days.set(p2.day, { c, z: p2.z, ...(p2.grand ? { grand: p2.grand } : {}) });
        } else {
          // before M2: only the header totals
          const total = tickets.reduce((a, t) => a + BigInt(t.e.payload.sale.totalMicros), 0n);
          if (p2.salesCount !== tickets.length || BigInt(p2.totalMicros) !== total)
            block('z_totals', `Z ${p2.day} does not match its tickets`, e);
          if (p2.grand) grand = p2.grand;
          days.set(p2.day, { c, ...(p2.grand ? { grand: p2.grand } : {}) });
        }
      } else if (e.type === 'month.closed') {
        const p2 = e.payload;
        if (months.has(p2.month)) {
          block('period_totals', `second closure of month ${p2.month}`, e);
          continue;
        }
        const inMonth = [...days.entries()].filter(([d]) => d.startsWith(p2.month));
        const complete = inMonth.every(([, d]) => d.z);
        // a Z of the month recorded after the month closure
        for (const l of list) {
          if (l.type === 'day.closed' && l.payload.day.startsWith(p2.month) && l.seq > e.seq)
            block('period_totals', `Z ${l.payload.day} recorded after closure of ${p2.month}`, l);
        }
        let totals: ClosureTotals | undefined;
        if (complete) {
          const sum = sumClosureTotals(inMonth.map(([, d]) => d.z as ZTotals));
          totals = sum;
          if (p2.salesCount !== sum.salesCount || p2.totalMicros !== sum.salesTotalMicros)
            block(
              'period_totals',
              `month ${p2.month}: header totals differ from the sum of its Z`,
              e,
            );
          if (p2.totals && totalsKey(p2.totals) !== totalsKey(sum))
            block('period_totals', `month ${p2.month}: totals differ from the sum of its Z`, e);
          // grand totals after the last Z of the month, or carried from the last earlier Z
          const candidates = inMonth.length
            ? inMonth
            : [...days.entries()].filter(([d]) => d.slice(0, 7) < p2.month);
          const last = candidates.reduce<{ seq: number; grand?: GrandTotals } | null>(
            (acc, [, d]) =>
              !acc || d.c.e.seq > acc.seq
                ? { seq: d.c.e.seq, ...(d.grand ? { grand: d.grand } : {}) }
                : acc,
            null,
          );
          if (p2.grand && last?.grand && safeJson(p2.grand) !== safeJson(last.grand))
            block('grand_totals', `month ${p2.month}: grand totals differ from the last Z`, e);
        } else {
          add(
            'period_totals',
            'warning',
            `month ${p2.month}: contains a Z without totals, not checked`,
            {
              deviceId,
              eventId: e.id,
            },
          );
        }
        const monthTotals = p2.totals ?? totals;
        months.set(p2.month, {
          c,
          ...(monthTotals ? { totals: monthTotals } : {}),
          ...(p2.grand ? { grand: p2.grand } : {}),
        });
      } else {
        const p2 = e.payload;
        if (years.has(p2.year)) {
          block('period_totals', `second closure of year ${p2.year}`, e);
          continue;
        }
        years.add(p2.year);
        const inYear = [...months.entries()]
          .filter(([m]) => m.startsWith(p2.year))
          .sort(([a], [b]) => (a < b ? -1 : 1));
        const missing = monthsMissing(
          p2.year,
          inYear.map(([m]) => m),
        );
        if (missing.length > 0)
          block('period_totals', `year ${p2.year} closed without months ${missing.join(', ')}`, e);
        if (inYear.every(([, m]) => m.totals)) {
          const sum = sumClosureTotals(inYear.map(([, m]) => m.totals as ClosureTotals));
          if (p2.salesCount !== sum.salesCount || p2.totalMicros !== sum.salesTotalMicros)
            block(
              'period_totals',
              `year ${p2.year}: header totals differ from the sum of its months`,
              e,
            );
          if (p2.totals && totalsKey(p2.totals) !== totalsKey(sum))
            block('period_totals', `year ${p2.year}: totals differ from the sum of its months`, e);
        }
        const lastMonth = inYear[inYear.length - 1]?.[1];
        if (p2.grand && lastMonth?.grand && safeJson(p2.grand) !== safeJson(lastMonth.grand))
          block('grand_totals', `year ${p2.year}: grand totals differ from the last month`, e);
      }
    }
  }

  // ---- JET: entries must not go back in time within a device chain
  for (const [deviceId, list] of ordered) {
    let last = '';
    for (const e of list) {
      if (e.type !== 'tech.event') continue;
      if (last && e.at < last)
        add('jet', 'warning', 'journal entry dated before the previous one (clock moved back)', {
          deviceId,
          eventId: e.id,
        });
      last = e.at > last ? e.at : last;
    }
  }

  return { ok: !items.some((i) => i.severity === 'blocking'), items };
}
