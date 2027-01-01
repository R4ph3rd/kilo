import { DataTable, Stack, eur } from '@kilo/design-system';
import { useEffect } from 'react';
import { PrintView, usePrint } from '../../app/print';
import { t } from '../../i18n';
import { fmtQty, frDateTime } from '../../lib/format';
import { signatureLine } from '../compliance/receiptExtras';
import { fmtBps } from './model';

/** The paper ticket: only the frozen snapshot of the validated sale. */
export function TicketPrintView() {
  const { ticket, ticketPrinted } = usePrint();
  useEffect(() => {
    if (!ticket) return;
    window.print();
    ticketPrinted();
  }, [ticket, ticketPrinted]);
  if (!ticket) return null;
  const { header } = ticket;
  return (
    <PrintView>
      <Stack gap={3} data-testid="ticket-print">
        {ticket.duplicate !== undefined && (
          <b className="heading" data-testid="ticket-duplicate">
            {t('pos.print.duplicate', { copy: ticket.duplicate.copyNumber })}
          </b>
        )}
        <h1 className="display-lg">{header.name}</h1>
        {header.addressLines.map((line, i) => (
          <small className="caption" key={i}>
            {line}
          </small>
        ))}
        {header.siret && (
          <small className="caption">{t('pos.print.siret', { siret: header.siret })}</small>
        )}
        {header.vatNumber && (
          <small className="caption">{t('pos.print.vatNumber', { vat: header.vatNumber })}</small>
        )}
        <small className="caption">{t('pos.print.number', { number: ticket.ticketNumber })}</small>
        <small className="caption">
          {t('pos.print.date', { date: frDateTime(ticket.issuedAt) })}
        </small>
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
        <DataTable
          caption={t('pos.print.vat.title')}
          columns={[
            { key: 'rate', label: t('pos.print.vat.rate') },
            { key: 'base', label: t('pos.print.vat.base'), num: true },
            { key: 'vat', label: t('pos.print.vat.amount'), num: true },
            { key: 'ttc', label: t('pos.print.vat.ttc'), num: true },
          ]}
          rows={ticket.vat.map((v) => ({
            rate: fmtBps(v.vatBps),
            base: eur(v.base),
            vat: eur(v.vat),
            ttc: eur(v.ttc ?? v.base + v.vat),
          }))}
        />
        <b className="heading">{t('pos.print.total', { total: eur(ticket.totalInclVat) })}</b>
        {ticket.payments.map((p, i) => (
          <small className="caption" key={`${p.method}-${i}`}>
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
        {ticket.legalMentions?.map((line, i) => (
          <small className="caption" key={i}>
            {line}
          </small>
        ))}
        {ticket.fiscal && <small className="caption">{signatureLine(ticket.fiscal)}</small>}
        {ticket.footer && <small className="caption">{ticket.footer}</small>}
      </Stack>
    </PrintView>
  );
}
