import type { Order, OrderContact } from '@kilo/core';
import { Banner, Button, Dialog, OrderDetail, Stack, Text, TextField } from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { Provisional } from '../Provisional';
import { resetCustomerPassword, type ApiFailure } from './api';
import { detailLines, slotLabel, telHref } from './model';

type Reset = null | { step: 'confirm' } | { step: 'shown'; password: string };

/** The order dialog: lines, contact from the server, and the manager's password reset. */
export function OrderDetailDialog({
  order,
  contact,
  failure,
  onUnavailable,
  onClose,
}: {
  order: Order;
  contact: OrderContact | undefined;
  failure: ApiFailure | null;
  onUnavailable: (lineIndex: number) => void;
  onClose: () => void;
}) {
  const { session, syncSettings, now } = useServices();
  const [reset, setReset] = useState<Reset>(null);
  const [error, setError] = useState<string | null>(null);
  const notice = contact
    ? contact.erased
      ? t('orders.contact.erased')
      : undefined
    : failure === 'forbidden'
      ? t('orders.contact.forbidden')
      : t('orders.contact.offline');
  const canReset =
    session.user?.role === 'manager' && !!contact?.customerId && contact.erased === false;
  const runReset = async () => {
    setError(null);
    const r = await resetCustomerPassword(syncSettings, contact!.customerId!);
    if (r.ok) setReset({ step: 'shown', password: r.value.temporaryPassword });
    else {
      setReset(null);
      setError(t(`orders.reset.err.${r.reason}`));
    }
  };

  if (reset?.step === 'confirm')
    return (
      <Dialog
        title={t('orders.reset.title')}
        confirmLabel={t('orders.reset.confirm')}
        onCancel={() => setReset(null)}
        onConfirm={() => void runReset()}
      >
        <Stack gap={3}>
          <Text>{t('orders.reset.body', { number: order.number })}</Text>
          <Provisional id="m95" compact />
        </Stack>
      </Dialog>
    );
  if (reset?.step === 'shown')
    return (
      <Dialog title={t('orders.reset.doneTitle')} info onCancel={() => setReset(null)}>
        <Stack gap={3}>
          <Text>{t('orders.reset.once')}</Text>
          <TextField
            label={t('orders.reset.password')}
            value={reset.password}
            readOnly
            data-testid="temporary-password"
          />
        </Stack>
      </Dialog>
    );
  return (
    <Dialog title={t('orders.detail.title', { number: order.number })} info onCancel={onClose}>
      <Stack gap={4}>
        <OrderDetail
          status={order.status}
          slot={slotLabel(order.slot.start, now())}
          lines={detailLines(order)}
          total={order.availableTotalMicros}
          {...(contact && !contact.erased
            ? {
                contact: {
                  ...(contact.displayName ? { name: contact.displayName } : {}),
                  ...(contact.phone
                    ? { phone: contact.phone, phoneHref: telHref(contact.phone) }
                    : {}),
                },
              }
            : {})}
          {...(notice ? { contactNotice: notice } : {})}
          {...(order.status === 'accepted'
            ? {
                onToggleUnavailable: (lineId: string, unavailable: boolean) => {
                  // Append-only: a line marked unavailable stays so.
                  if (unavailable) onUnavailable(Number(lineId));
                },
              }
            : {})}
          data-testid="order-detail"
        />
        {order.status === 'accepted' && (
          <Text variant="caption" muted>
            {t('orders.detail.unavailableHint')}
          </Text>
        )}
        {error && <Banner tone="danger" title={error} />}
        {canReset && (
          <Button variant="ghost" icon="lock" onClick={() => setReset({ step: 'confirm' })}>
            {t('orders.reset.open')}
          </Button>
        )}
      </Stack>
    </Dialog>
  );
}
