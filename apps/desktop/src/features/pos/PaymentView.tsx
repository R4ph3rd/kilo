import type { DraftPayment } from '@kilo/core';
import {
  Banner,
  Button,
  Dialog,
  Inline,
  Numpad,
  PaymentPanel,
  Panel,
  SegmentedControl,
  Stack,
  Toggle,
  eur,
  type PaymentMethod,
} from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { inputToMicros } from '../../lib/format';

/**
 * Payment of the open ticket: one method for the rest, or partial payments first (split).
 * `onValidate` gets the amount received: for cash what was handed over (change = received minus
 * due, recorded on the sale), for card and cheque the amount due.
 */
export function PaymentView({
  total,
  payments,
  print,
  busy,
  onPrintChange,
  onAddPartial,
  onValidate,
  onBack,
}: {
  total: number;
  payments: DraftPayment[];
  print: boolean;
  busy: boolean;
  onPrintChange: (v: boolean) => void;
  onAddPartial: (p: DraftPayment) => void;
  onValidate: (method: PaymentMethod, receivedMicros: number) => void;
  onBack: () => void;
}) {
  const paid = payments.reduce((a, p) => a + p.amountMicros, 0);
  const rest = total - paid;
  const [split, setSplit] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [amount, setAmount] = useState('');
  const amountMicros = inputToMicros(amount);
  return (
    <Panel title={t('pos.pay.title')} raised data-testid="payment-view">
      <Stack gap={4}>
        {payments.length > 0 && (
          <Banner
            tone="info"
            title={t('pos.pay.partial', {
              paid: eur(paid),
              rest: eur(rest),
              methods: payments.map((p) => t(`pos.method.${p.method}`)).join(', '),
            })}
          />
        )}
        <PaymentPanel
          key={`${rest}`}
          total={rest}
          methods={['cash', 'card', 'cheque']}
          onValidate={(m, received) => !busy && onValidate(m, received)}
        />
        <Toggle label={t('pos.pay.print')} checked={print} onChange={onPrintChange} />
        <Inline justify="between">
          <Button variant="ghost" icon="arrow-left" onClick={onBack}>
            {t('pos.pay.back')}
          </Button>
          <Button variant="secondary" onClick={() => setSplit(true)}>
            {t('pos.pay.split')}
          </Button>
        </Inline>
      </Stack>
      {split && (
        <Dialog
          title={t('pos.pay.split.title')}
          confirmLabel={t('pos.pay.split.confirm', { amount: eur(amountMicros) })}
          confirmDisabled={amountMicros <= 0 || amountMicros >= rest}
          onCancel={() => setSplit(false)}
          onConfirm={() => {
            onAddPartial({ method, amountMicros });
            setAmount('');
            setSplit(false);
          }}
        >
          <Stack gap={3}>
            <SegmentedControl
              label={t('pos.pay.method')}
              value={method}
              onChange={(v) => setMethod(v as PaymentMethod)}
              options={(['cash', 'card', 'cheque'] as const).map((m) => ({
                value: m,
                label: t(`pos.method.${m}`),
              }))}
            />
            <Numpad label={t('pos.pay.split.amount')} value={amount} onChange={setAmount} />
            {amountMicros >= rest && amountMicros > 0 && (
              <Banner tone="warning" title={t('pos.pay.split.tooMuch', { rest: eur(rest) })} />
            )}
          </Stack>
        </Dialog>
      )}
    </Panel>
  );
}
