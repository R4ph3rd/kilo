import { Banner, Button, Inline, Stack, eur } from '@kilo/design-system';
import type { RecoverableTicket } from '@kilo/db';
import { t } from '../../i18n';
import { Provisional } from '../Provisional';

/**
 * The ticket interrupted by a crash or a reload: take it back as the open ticket, or ignore the
 * notice (the abandonment stays in the journal either way).
 */
export function RecoverBanner({
  ticket,
  error,
  busy,
  onRecover,
  onDismiss,
}: {
  ticket: RecoverableTicket;
  error: string | null;
  busy: boolean;
  onRecover: () => void;
  onDismiss: () => void;
}) {
  return (
    <Stack gap={3} data-testid="recover-banner">
      <Banner
        tone="info"
        title={t('pos.open.recovered')}
        action={
          <Inline>
            <Button variant="primary" disabled={busy} onClick={onRecover}>
              {t('pos.recover.action')}
            </Button>
            <Button variant="ghost" onClick={onDismiss}>
              {t('pos.recover.dismiss')}
            </Button>
          </Inline>
        }
      >
        {ticket.orderNumber && `${t('pos.recover.order', { number: ticket.orderNumber })} `}
        {t(ticket.lineCount <= 1 ? 'pos.recover.summaryOne' : 'pos.recover.summary', {
          count: ticket.lineCount,
          total: eur(ticket.totalMicros),
        })}
      </Banner>
      {error && <Banner tone="danger" title={error} />}
      <Provisional id="m815" compact />
    </Stack>
  );
}
