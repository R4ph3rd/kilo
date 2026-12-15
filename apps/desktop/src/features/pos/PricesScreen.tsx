import {
  Banner,
  Button,
  DataTable,
  EmptyState,
  Inline,
  Panel,
  SegmentedControl,
  Select,
  Stack,
  TextField,
  Toast,
  eur,
} from '@kilo/design-system';
import { useEffect, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { inputToMicros, parseMilli } from '../../lib/format';
import { readPos } from './model';
import { usePosSettings } from './settings';

const TOAST_MS = 4000;

/** Manager only, until the price engine of M3: a manual price writes a frozen snapshot. */
export function PricesScreen() {
  const { kilo } = useServices();
  const data = useKiloQuery(readPos);
  const [settings, update] = usePosSettings();
  const [product, setProduct] = useState('');
  const [price, setPrice] = useState('');
  const [code, setCode] = useState('');
  const [cCode, setCCode] = useState('');
  const [cLabel, setCLabel] = useState('');
  const [cTare, setCTare] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!kilo || !data) return null;
  if (data.items.length === 0)
    return (
      <EmptyState icon="tag" title={t('pos.prices.empty.title')}>
        {t('pos.prices.empty.body')}
      </EmptyState>
    );
  const selected = data.items.find((i) => i.product.id === (product || data.items[0]!.product.id))!;
  const micros = inputToMicros(price);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      setError(null);
      setToast(done);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const tare = parseMilli(cTare);
  const myCode =
    Object.entries(settings.itemCodes).find(([, id]) => id === selected.product.id)?.[0] ?? '';
  return (
    <Stack gap={4}>
      {toast && <Toast>{toast}</Toast>}
      {error && <Banner tone="danger" title={error} />}
      <Panel title={t('pos.prices.title')}>
        <Stack gap={3}>
          <Select
            label={t('pos.prices.product')}
            options={data.items.map((i) => ({ value: i.product.id, label: i.product.name }))}
            value={selected.product.id}
            onChange={(e) => {
              setProduct(e.target.value);
              setPrice('');
              setCode('');
            }}
          />
          <Inline align="end" gap={4}>
            <TextField
              label={t('pos.prices.price', {
                unit: selected.product.saleUnit === 'kg' ? t('pos.unit.kg') : t('pos.unit.piece'),
              })}
              suffix="€"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
            <Button
              variant="pay"
              disabled={micros <= 0}
              onClick={() =>
                void run(
                  async () => {
                    await kilo.setManualPrice(selected.product.id, micros);
                    setPrice('');
                  },
                  t('pos.prices.saved', { name: selected.product.name }),
                )
              }
            >
              {t('pos.prices.save', { amount: eur(micros) })}
            </Button>
          </Inline>
          <DataTable
            caption={t('pos.prices.list')}
            columns={[
              { key: 'name', label: t('pos.prices.col.name') },
              { key: 'price', label: t('pos.prices.col.price'), num: true },
            ]}
            rows={data.items.map((i) => ({
              name: i.product.name,
              price: i.price ? eur(i.price.priceTtcMicros) : t('pos.prices.none'),
              id: i.product.id,
            }))}
            onRow={(r) => setProduct(String(r.id))}
          />
        </Stack>
      </Panel>
      <Panel title={t('pos.labels.title')}>
        <Stack gap={3}>
          <SegmentedControl
            label={t('pos.labels.layout')}
            value={settings.layout}
            onChange={(v) => update({ layout: v === 'weight' ? 'weight' : 'price' })}
            options={[
              { value: 'price', label: t('pos.labels.layout.price') },
              { value: 'weight', label: t('pos.labels.layout.weight') },
            ]}
          />
          <Inline align="end" gap={4}>
            <TextField
              label={t('pos.labels.itemCode', { name: selected.product.name })}
              inputMode="numeric"
              maxLength={5}
              value={code || myCode}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
            <Button
              variant="secondary"
              disabled={!/^\d{5}$/.test(code || myCode)}
              onClick={() => {
                const next = Object.fromEntries(
                  Object.entries(settings.itemCodes).filter(([, id]) => id !== selected.product.id),
                );
                next[code || myCode] = selected.product.id;
                update({ itemCodes: next });
                setToast(t('pos.labels.saved'));
              }}
            >
              {t('pos.labels.save')}
            </Button>
          </Inline>
        </Stack>
      </Panel>
      <Panel title={t('pos.containers.title')}>
        <Inline align="end" gap={4}>
          <TextField
            label={t('pos.containers.code')}
            value={cCode}
            onChange={(e) => setCCode(e.target.value)}
          />
          <TextField
            label={t('pos.containers.label')}
            value={cLabel}
            onChange={(e) => setCLabel(e.target.value)}
          />
          <TextField
            label={t('pos.containers.tare')}
            suffix="kg"
            inputMode="decimal"
            value={cTare}
            onChange={(e) => setCTare(e.target.value)}
          />
          <Button
            variant="secondary"
            disabled={cCode.trim() === '' || tare === null}
            onClick={() =>
              void run(async () => {
                await kilo.createContainer({
                  code: cCode.trim(),
                  label: cLabel,
                  tareGrams: tare as number,
                });
                setCCode('');
                setCLabel('');
                setCTare('');
              }, t('pos.containers.saved'))
            }
          >
            {t('pos.containers.save')}
          </Button>
        </Inline>
      </Panel>
    </Stack>
  );
}
