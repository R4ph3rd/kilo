import {
  ActionFeedback,
  Banner,
  Button,
  DataTable,
  EmptyState,
  Inline,
  Panel,
  SearchField,
  SegmentedControl,
  Stack,
  TextField,
  eur,
} from '@kilo/design-system';
import { LOW_STOCK_PREFIX, POS_WEIGHED_LAYOUT_KEY, decodeLowStock, lowStockKey } from '@kilo/core';
import { KiloError } from '@kilo/db';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import {
  fmtQty,
  inputToMicros,
  microsToInput,
  parseMilli,
  parseWhole,
  unitLabel,
} from '../../lib/format';
import { layoutKind, patternOf, readPos, type LabelLayout } from './model';

/** Manager only, until the price engine of M3: a manual price writes a frozen snapshot. */
export function PricesScreen() {
  const { kilo } = useServices();
  const data = useKiloQuery(readPos);
  const [product, setProduct] = useState('');
  const [search, setSearch] = useState('');
  /** Product whose price is being edited in the table, and its draft text. */
  const [editing, setEditing] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [code, setCode] = useState('');
  const [low, setLow] = useState('');
  const [cCode, setCCode] = useState('');
  const [cLabel, setCLabel] = useState('');
  const [cTare, setCTare] = useState('');
  /** Confirmation of the last action, shown next to the control that triggered it (R-N1). */
  const [done, setDone] = useState<{ area: string; message: string; n: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const feedback = (area: string) => (
    <ActionFeedback
      message={done?.area === area ? done.message : undefined}
      triggerKey={done?.n ?? 0}
      onDismiss={() => setDone(null)}
    />
  );
  if (!kilo || !data) return null;
  if (data.items.length === 0)
    return (
      <EmptyState icon="tag" title={t('pos.prices.empty.title')}>
        {t('pos.prices.empty.body')}
      </EmptyState>
    );
  const selected = data.items.find((i) => i.product.id === (product || data.items[0]!.product.id))!;
  const unitOf = (i: (typeof data.items)[number]) =>
    i.product.saleUnit === 'kg' ? t('pos.unit.kg') : t('pos.unit.piece');
  const run = async (fn: () => Promise<unknown>, message: string, area: string) => {
    try {
      await fn();
      setError(null);
      setDone((d) => ({ area, message, n: (d?.n ?? 0) + 1 }));
      return true;
    } catch (e) {
      const min = e instanceof KiloError ? e.data?.minimumMicros : undefined;
      setError(
        e instanceof KiloError && e.code === 'below_floor' && min !== undefined
          ? t('pricing.floor', {
              min: eur(min),
              unit: unitOf(editing ? data.items.find((i) => i.product.id === editing)! : selected),
            })
          : errorMessage(e),
      );
      return false;
    }
  };
  const startEdit = (id: string, current: number | undefined) => {
    setProduct(id);
    setEditing(id);
    setPrice(current ? microsToInput(current) : '');
    setError(null);
  };
  const savePrice = async (i: (typeof data.items)[number]) => {
    const micros = inputToMicros(price);
    if (micros <= 0) return;
    const ok = await run(
      () => kilo.setManualPrice(i.product.id, micros),
      t('pos.prices.saved', { name: i.product.name }),
      `price:${i.product.id}`,
    );
    if (ok) setEditing(null);
  };
  const needle = search.trim().toLocaleLowerCase('fr-FR');
  const shown = data.items.filter(
    (i) => needle === '' || i.product.name.toLocaleLowerCase('fr-FR').includes(needle),
  );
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
      {error && <Banner tone="danger" title={error} />}
      <Panel title={t('pos.prices.title')}>
        <Stack gap={3}>
          <SearchField
            fullWidth
            aria-label={t('pos.prices.search')}
            placeholder={t('pos.prices.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <small className="caption">{t('pos.prices.hint')}</small>
          {shown.length === 0 && <small className="caption">{t('pos.prices.noMatch')}</small>}
          <DataTable
            caption={t('pos.prices.list')}
            columns={[
              { key: 'name', label: t('pos.prices.col.name') },
              { key: 'price', label: t('pos.prices.col.price'), num: true },
            ]}
            rows={shown.map((i) => ({
              name: i.product.name,
              price:
                editing === i.product.id ? (
                  <Inline gap={2} align="end" justify="end">
                    <TextField
                      label={t('pos.prices.price', { unit: unitOf(i) }) + ' · ' + i.product.name}
                      suffix="€"
                      inputMode="decimal"
                      autoFocus
                      onFocus={(e) => e.target.select()}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void savePrice(i);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditing(null);
                        }
                      }}
                    />
                    <Button
                      variant="pay"
                      disabled={inputToMicros(price) <= 0}
                      onClick={() => void savePrice(i)}
                    >
                      {t('pos.prices.save', { amount: eur(inputToMicros(price)) })}
                    </Button>
                    <Button variant="ghost" onClick={() => setEditing(null)}>
                      {t('common.cancel')}
                    </Button>
                  </Inline>
                ) : (
                  <Stack gap={1}>
                    <Button
                      variant="ghost"
                      aria-label={t('pos.prices.edit', {
                        name: i.product.name,
                        price: i.price ? eur(i.price.priceTtcMicros) : t('pos.prices.none'),
                      })}
                      onClick={(e) => {
                        e.stopPropagation();
                        startEdit(i.product.id, i.price?.priceTtcMicros);
                      }}
                    >
                      {i.price ? eur(i.price.priceTtcMicros) : t('pos.prices.none')}
                    </Button>
                    {feedback(`price:${i.product.id}`)}
                  </Stack>
                ),
              id: i.product.id,
            }))}
            onRow={(r) => setProduct(String(r.id))}
            rowLabel={(r) => t('pos.prices.row', { name: String(r.name) })}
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
                'layout',
              )
            }
            options={[
              { value: 'price', label: t('pos.labels.layout.price') },
              { value: 'weight', label: t('pos.labels.layout.weight') },
            ]}
          />
          {feedback('layout')}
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
                  'code',
                )
              }
            >
              {t('pos.labels.save')}
            </Button>
          </Inline>
          {feedback('code')}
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
                void run(
                  async () => {
                    await kilo.setSetting(lowStockKey(selected.product.id), lowValue as number);
                    setLow('');
                  },
                  t('pos.lowStock.saved'),
                  'low',
                )
              }
            >
              {t('pos.lowStock.save')}
            </Button>
          </Inline>
          {feedback('low')}
        </Stack>
      </Panel>
      <Panel title={t('pos.containers.title')}>
        <Stack gap={3}>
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
                void run(
                  async () => {
                    await kilo.createContainer({
                      code: cCode.trim(),
                      label: cLabel,
                      tareGrams: tare as number,
                    });
                    setCCode('');
                    setCLabel('');
                    setCTare('');
                  },
                  t('pos.containers.saved'),
                  'container',
                )
              }
            >
              {t('pos.containers.save')}
            </Button>
          </Inline>
          {feedback('container')}
        </Stack>
      </Panel>
    </Stack>
  );
}
