import { Button, Inline, Numpad, Panel, Select, Stack, eur } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { inputToMicros } from '../../lib/format';
import { fmtBps } from './model';

const RATES = [550, 1000, 2000];

export function FreeAmountPanel({
  categories,
  onAdd,
}: {
  categories: string[];
  onAdd: (categoryId: string, amountMicros: number, vatBps: number) => void;
}) {
  const [category, setCategory] = useState('');
  const [rate, setRate] = useState('550');
  const [amount, setAmount] = useState('');
  const cat = category || categories[0] || '';
  const micros = inputToMicros(amount);
  return (
    <Panel title={t('pos.free.title')} raised data-testid="free-panel">
      <Stack gap={4}>
        <Inline gap={4} align="end">
          <Select
            label={t('pos.free.category')}
            options={categories}
            value={cat}
            onChange={(e) => setCategory(e.target.value)}
          />
          <Select
            label={t('pos.free.vat')}
            options={RATES.map((r) => ({ value: String(r), label: fmtBps(r) }))}
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </Inline>
        <Numpad label={t('pos.free.amount')} value={amount} onChange={setAmount} />
        <Button
          variant="pay"
          size="lg"
          disabled={cat === '' || micros <= 0}
          onClick={() => {
            onAdd(cat, micros, Number(rate));
            setAmount('');
          }}
        >
          {t('pos.free.add', { amount: eur(micros) })}
        </Button>
      </Stack>
    </Panel>
  );
}
