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
import { LOW_STOCK_PREFIX, POS_WEIGHED_LAYOUT_KEY, decodeLowStock, lowStockKey } from '@kilo/core';
import { KiloError } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { fmtQty, inputToMicros, parseMilli, parseWhole, unitLabel } from '../../lib/format';
import { layoutKind, patternOf, readPos, type LabelLayout } from './model';

const TOAST_MS = 4000;

/** Manager only, until the price engine of M3: a manual price writes a frozen snapshot. */
export function PricesScreen() {
  const { kilo } = useServices();
  const data = useKiloQuery(readPos);
  const [product, setProduct] = useState('');
  const [price, setPrice] = useState('');
  const [code, setCode] = useState('');
  const [low, setLow] = useState('');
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
      const min = e instanceof KiloError ? e.data?.minimumMicros : undefined;
      setError(
        e instanceof KiloError && e.code === 'below_floor' && min !== undefined
          ? t('pricing.floor', {
              min: eur(min),
              unit: selected.product.saleUnit === 'kg' ? t('pos.unit.kg') : t('pos.unit.piece'),
            })
          : errorMessage(e),
      );
    }
  };
  const tare = parseMilli(cTare);
  const myCode = selected.product.itemCode ?? '';
  const isKg = selected.product.saleUnit === 'kg';
  // Thresholds are grams (kg products) or milli-units (pieces), as the stock projection reads them.
  const lowNow = decodeLowStock(data.settings[`${LOW_STOCK_PREFIX}${selected.product.id}`]);
  const lowParsed = isKg ? parseMilli(low) : parseWhole(low);
  const lowValue = lowParsed === null ? null : isKg ? lowParsed : lowParsed * 1000;
  const layout = layoutKind(data);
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
              setLow('');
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
            value={layout}
            onChange={(v) =>
              void run(
                () => kilo.setSetting(POS_WEIGHED_LAYOUT_KEY, patternOf(v as LabelLayout)),
                t('pos.labels.layoutSaved'),
              )
            }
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
              onClick={() =>
                void run(
                  () => kilo.assignItemCode(selected.product.id, code || myCode),
                  t('pos.labels.saved'),
                )
              }
            >
              {t('pos.labels.save')}
            </Button>
          </Inline>
          <Inline align="end" gap={4}>
            <TextField
              label={t('pos.lowStock.label', {
                name: selected.product.name,
                unit: unitLabel(isKg ? 'kg' : 'piece'),
              })}
              inputMode="decimal"
              value={low}
              placeholder={lowNow > 0 ? fmtQty(lowNow, isKg ? 'kg' : 'piece') : ''}
              onChange={(e) => setLow(e.target.value)}
            />
            <Button
              variant="secondary"
              disabled={lowValue === null}
              onClick={() =>
                void run(async () => {
                  await kilo.setSetting(lowStockKey(selected.product.id), lowValue as number);
                  setLow('');
                }, t('pos.lowStock.saved'))
              }
            >
              {t('pos.lowStock.save')}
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
