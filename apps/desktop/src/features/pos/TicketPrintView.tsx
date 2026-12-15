import { DataTable, Stack, eur } from '@kilo/design-system';
import { useEffect } from 'react';
import { usePrint } from '../../app/print';
import { t } from '../../i18n';
import { fmtQty } from '../../lib/format';

/** The paper ticket: only the frozen snapshot of the validated sale. */
export function TicketPrintView() {
  const { ticket, ticketPrinted } = usePrint();
  useEffect(() => {
    if (!ticket) return;
    window.print();
    ticketPrinted();
  }, [ticket, ticketPrinted]);
  if (!ticket) return null;
  return (
    <Stack gap={3} data-testid="ticket-print">
      <h1 className="display-lg">{ticket.header.name}</h1>
      <small className="caption">{t('pos.print.number', { number: ticket.ticketNumber })}</small>
      <DataTable
        columns={[
          { key: 'label', label: t('pos.print.col.label') },
          { key: 'qty', label: t('pos.print.col.qty'), num: true },
          { key: 'total', label: t('pos.print.col.total'), num: true },
        ]}
        rows={ticket.lines.map((l) => ({
          label: l.label,
          qty: l.grams !== undefined ? fmtQty(l.grams, 'kg') : fmtQty(l.milliUnits ?? 0, 'piece'),
          total: eur(l.total),
        }))}
      />
      <b className="heading">{t('pos.print.total', { total: eur(ticket.totalInclVat) })}</b>
      {ticket.payments.map((p) => (
        <small className="caption" key={p.method}>
          {ticket.changeGiven > 0
            ? t('pos.print.received', { method: p.method, amount: eur(p.amount) })
            : t('pos.print.paid', { method: p.method, amount: eur(p.amount) })}
        </small>
      ))}
      {ticket.changeGiven > 0 && (
        <small className="caption">
          {t('pos.print.change', { change: eur(ticket.changeGiven) })}
        </small>
      )}
    </Stack>
  );
}
