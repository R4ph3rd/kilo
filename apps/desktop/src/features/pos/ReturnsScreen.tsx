import { computeRefund, type PaymentMethod } from '@kilo/core';
import {
  ActionFeedback,
  Banner,
  Button,
  DataTable,
  Dialog,
  EmptyState,
  Inline,
  Panel,
  RefundSelector,
  SearchField,
  Stack,
  TextField,
  eur,
  type RefundQuantities,
} from '@kilo/design-system';
import { type RefundableLine, type TicketView } from '@kilo/db';
import { useCallback, useState } from 'react';
import { usePrint } from '../../app/print';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { frDate } from '../../lib/format';
import { useScanner } from '../../lib/useScanner';
import { withReceiptExtras } from '../compliance/receiptExtras';
import { buildTicketDocument } from './model';
import { storeProfile } from './receipt';
import { TillLocked } from './TillLocked';

/** Refund units of the selector for one sale line. */
function unitsOf(l: RefundableLine): { whole: boolean; sold: number } {
  const piece = l.kind === 'unit' && l.soldQuantity % 1000 === 0;
  return piece ? { whole: false, sold: l.soldQuantity / 1000 } : { whole: true, sold: 1 };
}

/** Quantity `computeRefund` receives for `units` selector units of a line. */
function quantityOf(l: RefundableLine, units: number): number {
  return unitsOf(l).whole ? l.remainingQuantity : units * 1000;
}

/** The amount `computeRefund` will record for `units` of a line (micro-euros). */
export function refundAmountOf(l: RefundableLine, units: number): number {
  if (units <= 0) return 0;
  const r = computeRefund(
    [{ saleLineId: l.saleLineId, quantity: l.soldQuantity, paidTotalMicros: l.paidTotalMicros }],
    l.refundedQuantity > 0
      ? [
          {
            saleLineId: l.saleLineId,
            quantity: l.refundedQuantity,
            amountMicros: l.paidTotalMicros - l.remainingPaidMicros,
          },
        ]
      : [],
    [{ saleLineId: l.saleLineId, quantity: quantityOf(l, units) }],
  );
  return r.ok ? Number(r.value.totalMicros) : 0;
}

export function ReturnsScreen() {
  const { kilo, devices, reportError, tillLocked } = useServices();
  const print = usePrint();
  // Default day: the current business day (it moves on after a Z), until the user picks another.
  const [picked, setPicked] = useState<string | null>(null);
  const businessDay = useKiloQuery((k) => k.queries.currentBusinessDay(), []);
  const day = picked ?? businessDay ?? '';
  const [search, setSearch] = useState('');
  const [saleId, setSaleId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<HTMLElement | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<RefundQuantities>({});

  const tickets = useKiloQuery(async (k) => (day === '' ? [] : k.queries.salesOfDay(day)), [day]);
  const ticket = useKiloQuery(async (k) => (saleId ? k.queries.ticket(saleId) : null), [saleId]);
  const refundable = useKiloQuery(
    async (k) => (saleId ? k.queries.refundableLines(saleId) : null),
    [saleId],
  );
  const names = useKiloQuery(async (k) => {
    const s = await k.state();
    return Object.fromEntries([...s.products.values()].map((p) => [p.id, p.name]));
  });

  const onScan = useCallback((raw: string) => {
    const m = /^KILO-TICKET:(.+)$/.exec(raw);
    if (m) {
      setError(null);
      setSaleId(m[1] as string);
    } else setError(t('pos.returns.err.scan'));
  }, []);
  useScanner(onScan);

  if (!kilo) return null;
  const rows = (tickets ?? []).filter(
    (v) => search.trim() === '' || String(v.sale.ticketNumber ?? '').startsWith(search.trim()),
  );

  // FISCAL: a reprint is a duplicate. The duplicate is recorded first (numbered 1, 2, ...), then
  // the receipt prints from the frozen sale with « DUPLICATA n° k ».
  const duplicate = async () => {
    if (!ticket) return;
    try {
      // Store header as of the sale; current settings only when the sale has no history (null).
      const profile = storeProfile(
        (await kilo.queries.saleSettings(ticket.sale.id)) ?? (await kilo.queries.settings()),
      );
      const copy = await kilo.duplicateReceipt(ticket.sale.id);
      const doc = await withReceiptExtras(
        kilo,
        buildTicketDocument(ticket.sale, new Map(Object.entries(names ?? {})), profile, (m) =>
          t(`pos.method.${m}`),
        ),
        ticket.sale.id,
        copy,
      );
      if (devices.printer) {
        const r = await devices.printer.print(doc).catch(() => 'unavailable' as const);
        if (r === 'unavailable') {
          setError(t('pos.print.unavailable'));
          void reportError('print', 'duplicate printer unavailable');
        }
      } else print.printTicket(doc);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const confirm = async (method: PaymentMethod, value: RefundQuantities, restock: boolean) => {
    if (!ticket || !refundable) return;
    const lines = refundable
      .filter((l) => (value[l.saleLineId] ?? 0) > 0)
      .map((l) => {
        const u = unitsOf(l);
        const q = value[l.saleLineId] as number;
        return {
          saleLineId: l.saleLineId,
          quantity: u.whole ? l.remainingQuantity : q * 1000,
          restock,
        };
      });
    try {
      const r = await kilo.refund(ticket.sale.id, lines, method);
      if (method === 'cash') {
        void kilo.openDrawer('manual').catch(() => undefined);
        void devices.drawer.open('cash-out').catch(() => undefined);
      }
      const total = (r.event.payload as { totalMicros: number }).totalMicros;
      setNotice(t('pos.returns.done', { total: eur(total) }));
      setError(null);
      setSelected({});
      setSaleId(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  if (tillLocked) return <TillLocked />;

  return (
    <Stack gap={4}>
      <ActionFeedback
        message={notice}
        onDismiss={() => setNotice(null)}
        data-testid="returns-feedback"
      />
      {error && !(ticket && refundable) && <Banner tone="danger" title={error} />}
      <Panel title={t('pos.returns.find')}>
        <Stack gap={3}>
          <Inline align="end" gap={4}>
            <TextField
              label={t('pos.returns.day')}
              type="date"
              value={day}
              onChange={(e) => setPicked(e.target.value)}
            />
            <SearchField
              placeholder={t('pos.returns.number')}
              aria-label={t('pos.returns.number')}
              inputMode="numeric"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Inline>
          {rows.length === 0 ? (
            <EmptyState icon="return" title={t('pos.returns.none.title')}>
              {t('pos.returns.none.body')}
            </EmptyState>
          ) : (
            <DataTable
              caption={t('pos.returns.list', { day: frDate(day) })}
              columns={[
                { key: 'n', label: t('pos.returns.col.number'), num: true },
                { key: 'total', label: t('pos.returns.col.total'), num: true },
                { key: 'lines', label: t('pos.returns.col.lines'), num: true },
              ]}
              rows={rows.map((v: TicketView) => ({
                n: v.sale.ticketNumber ?? '',
                total: eur(v.sale.totalMicros),
                lines: v.sale.lines.length,
                id: v.sale.id,
              }))}
              rowLabel={(r) =>
                t('pos.returns.row', { number: String(r.n), total: String(r.total) })
              }
              onRow={(r, el) => {
                setOrigin(el);
                setError(null);
                setSaleId(String(r.id));
                setSelected({});
              }}
            />
          )}
        </Stack>
      </Panel>
      {ticket && refundable && (
        <Dialog
          info
          title={t('pos.returns.ticket', {
            number: String(ticket.sale.ticketNumber ?? ''),
            day: frDate(day),
          })}
          origin={origin}
          onCancel={() => {
            setError(null);
            setSaleId(null);
            setSelected({});
          }}
        >
          <Stack gap={4}>
            {error && <Banner tone="danger" title={error} />}
            <Inline>
              <Button variant="secondary" icon="printer" onClick={() => void duplicate()}>
                {t('pos.returns.duplicate')}
              </Button>
            </Inline>
            <RefundSelector
              ticket={String(ticket.sale.ticketNumber ?? '')}
              value={selected}
              onChange={setSelected}
              lines={refundable.map((l, i) => {
                const sl = ticket.sale.lines[i]!;
                const u = unitsOf(l);
                const unitAmount = refundAmountOf(l, 1);
                return {
                  id: l.saleLineId,
                  name: names?.[l.productId] ?? l.productId.replace(/^category:/, ''),
                  detail: eur(sl.totalMicros),
                  unitAmount,
                  sold: u.sold,
                  refunded: u.whole
                    ? l.refundedQuantity > 0
                      ? 1
                      : 0
                    : Math.floor(l.refundedQuantity / 1000),
                  weighed: u.whole,
                  ...(l.stockFlag ? { marker: t('pos.line.stockCheck') } : {}),
                };
              })}
              amountOf={(id, q) => {
                const l = refundable.find((r) => r.saleLineId === id);
                return l ? refundAmountOf(l, q) : 0;
              }}
              labels={{
                title: t('pos.refund.title'),
                total: t('pos.refund.total'),
                refundLine: t('pos.refund.line'),
                quantityOf: t('pos.refund.quantity'),
                alreadyRefunded: t('pos.refund.already'),
                selectLines: t('pos.refund.select'),
                restock: t('pos.returns.restock'),
              }}
              defaultRestock
              methods={[
                { method: 'cash', label: t('pos.returns.refund.cash'), primary: true },
                { method: 'card', label: t('pos.returns.refund.card') },
              ]}
              onRefund={(m, v, o) => void confirm(m as PaymentMethod, v, o.restock)}
            />
          </Stack>
        </Dialog>
      )}
    </Stack>
  );
}
