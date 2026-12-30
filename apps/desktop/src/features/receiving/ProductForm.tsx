import {
  Badge,
  Banner,
  Button,
  Checkbox,
  Grid,
  Inline,
  Panel,
  SegmentedControl,
  Select,
  Stack,
  TextField,
} from '@kilo/design-system';
import { EU_ALLERGENS_FR } from '@kilo/db';
import type { ProductKind, SaleUnit } from '@kilo/core';
import { useLayoutEffect, useState } from 'react';
import { t } from '../../i18n';
import { parsePriceMicros, parseThreshold, parseWhole } from '../../lib/format';
import { priceErrorMessage } from './priceError';

export const ALLERGENS: string[] = Object.values(EU_ALLERGENS_FR);
const VAT: { label: string; bps: number }[] = [
  { label: '5,5 %', bps: 550 },
  { label: '10 %', bps: 1000 },
  { label: '20 %', bps: 2000 },
];

export interface ProductDefaults {
  name: string;
  category: string;
  kind: ProductKind;
  saleUnit: SaleUnit;
  allergens: string[];
  origin: string;
  /** Grams (kg products) or units (piece products), as digits. */
  packSize: string;
  price: string;
}

export interface ProductValues {
  name: string;
  category: string;
  kind: ProductKind;
  saleUnit: SaleUnit;
  vatBps: number;
  allergens: string[];
  origin: string;
  /** Grams or milli-units. */
  packSizeAmount: number;
  /** Exact purchase price of one pack, micro-euros. */
  priceMicros: number;
  /** Low-stock threshold (grams or milli-units); null when left empty. */
  lowStockThreshold: number | null;
}

export interface ProductFormProps {
  /** Manager only: shows the optional « Seuil de stock bas » field. */
  showLowStock?: boolean;
  source: 'off' | 'new';
  /** Product sheet alone (Stock): no supplier reference, so no pack size nor purchase price. */
  standalone?: boolean;
  defaults: ProductDefaults;
  /** Message above the form: Open Food Facts status, offline fallback. */
  notice?: { tone: 'info' | 'warning'; title: string; body?: string };
  onSubmit: (values: ProductValues) => void;
  onCancel: () => void;
  /** The sheet is being written: nothing can be changed or sent again. */
  busy?: boolean;
  /** The typed name, and whether anything differs from what the sheet opened with. */
  onDraft?: (draft: { name: string; changed: boolean }) => void;
}

export function ProductForm({
  source,
  standalone = false,
  defaults,
  notice,
  showLowStock = false,
  onSubmit,
  onCancel,
  busy = false,
  onDraft,
}: ProductFormProps) {
  const [name, setName] = useState(defaults.name);
  const [category, setCategory] = useState(defaults.category);
  const [kind, setKind] = useState<ProductKind>(defaults.kind);
  const [saleUnit, setSaleUnit] = useState<SaleUnit>(defaults.saleUnit);
  const [vat, setVat] = useState(VAT[0]!.label);
  const [allergens, setAllergens] = useState<string[]>(defaults.allergens);
  const [none, setNone] = useState(false);
  const [origin, setOrigin] = useState(defaults.origin);
  const [packSize, setPackSize] = useState(defaults.packSize);
  const [price, setPrice] = useState(defaults.price);
  const [lowStock, setLowStock] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const typed = JSON.stringify([
    name,
    category,
    kind,
    saleUnit,
    vat,
    allergens,
    none,
    origin,
    packSize,
    price,
    lowStock,
  ]);
  const [opened] = useState(typed);
  useLayoutEffect(() => {
    onDraft?.({ name, changed: typed !== opened });
  });

  const toggle = (a: string, on: boolean) => {
    setAllergens((cur) => (on ? [...cur, a] : cur.filter((x) => x !== a)));
    if (on) setNone(false);
  };

  const submit = () => {
    if (busy) return;
    const e: Record<string, string> = {};
    if (name.trim() === '') e.name = t('receiving.product.err.name');
    if (category.trim() === '') e.category = t('receiving.product.err.category');
    const size = standalone ? 0 : parseWhole(packSize);
    if (size === null) e.packSize = t('receiving.product.err.packSize');
    const parsedPrice = standalone ? { ok: true as const, micros: 0 } : parsePriceMicros(price);
    if (!parsedPrice.ok) e.price = priceErrorMessage(parsedPrice.error);
    const threshold = showLowStock ? parseThreshold(lowStock, saleUnit) : null;
    if (threshold === undefined) e.lowStock = t('receiving.product.err.lowStock');
    if (!none && allergens.length === 0) e.allergens = t('receiving.product.err.allergens');
    setErrors(e);
    if (Object.keys(e).length > 0 || size === null || !parsedPrice.ok || threshold === undefined)
      return;
    onSubmit({
      name: name.trim(),
      category: category.trim(),
      kind,
      saleUnit,
      vatBps: VAT.find((v) => v.label === vat)?.bps ?? 550,
      allergens: none ? [] : allergens,
      origin: origin.trim(),
      packSizeAmount: saleUnit === 'kg' ? size : size * 1000,
      priceMicros: parsedPrice.micros,
      lowStockThreshold: threshold,
    });
  };

  return (
    <Panel raised data-testid="product-form">
      <Stack gap={4}>
        <Inline justify="between" align="center">
          <b className="heading">{t('receiving.product.title')}</b>
          {!standalone && (
            <Badge tone={source === 'off' ? 'lilac' : 'amber'}>
              {t(source === 'off' ? 'receiving.match.off' : 'receiving.match.new')}
            </Badge>
          )}
        </Inline>
        {notice && (
          <Banner tone={notice.tone} title={notice.title}>
            {notice.body}
          </Banner>
        )}
        <Grid min="size-ticket-w" gap={4}>
          <TextField
            disabled={busy}
            label={t('receiving.product.name')}
            value={name}
            onChange={(ev) => setName(ev.target.value)}
            error={errors.name}
          />
          <TextField
            disabled={busy}
            label={t('receiving.product.category')}
            value={category}
            onChange={(ev) => setCategory(ev.target.value)}
            error={errors.category}
          />
          <Stack gap={1}>
            <small className="caption">{t('receiving.product.kind')}</small>
            <SegmentedControl
              label={t('receiving.product.kind')}
              options={[
                { value: 'packaged', label: t('receiving.product.kind.packaged') },
                { value: 'produce', label: t('receiving.product.kind.produce') },
                { value: 'bulk', label: t('receiving.product.kind.bulk') },
              ]}
              value={kind}
              onChange={(v) => setKind(v as ProductKind)}
              disabled={busy}
            />
          </Stack>
          <Stack gap={1}>
            <small className="caption">{t('receiving.product.unit')}</small>
            <SegmentedControl
              label={t('receiving.product.unit')}
              options={[
                { value: 'kg', label: t('receiving.product.unit.kg') },
                { value: 'piece', label: t('receiving.product.unit.piece') },
              ]}
              value={saleUnit}
              onChange={(v) => setSaleUnit(v as SaleUnit)}
              disabled={busy}
            />
          </Stack>
          <Select
            disabled={busy}
            label={t('receiving.product.vat')}
            options={VAT.map((v) => v.label)}
            value={vat}
            onChange={(ev) => setVat(ev.target.value)}
          />
          <TextField
            disabled={busy}
            label={t('receiving.product.origin')}
            value={origin}
            onChange={(ev) => setOrigin(ev.target.value)}
          />
          {!standalone && (
            <TextField
              disabled={busy}
              label={t(
                saleUnit === 'kg'
                  ? 'receiving.product.packSize.kg'
                  : 'receiving.product.packSize.piece',
              )}
              inputMode="numeric"
              value={packSize}
              onChange={(ev) => setPackSize(ev.target.value)}
              error={errors.packSize}
            />
          )}
          {!standalone && (
            <TextField
              disabled={busy}
              label={t('receiving.product.price')}
              suffix={t('receiving.line.priceSuffix')}
              inputMode="decimal"
              value={price}
              onChange={(ev) => setPrice(ev.target.value)}
              error={errors.price}
            />
          )}
          {showLowStock && (
            <TextField
              disabled={busy}
              label={t('product.lowStock')}
              hint={t('product.lowStock.hint')}
              suffix={t(saleUnit === 'kg' ? 'product.lowStock.kg' : 'product.lowStock.piece')}
              inputMode="numeric"
              value={lowStock}
              onChange={(ev) => setLowStock(ev.target.value)}
              error={errors.lowStock}
            />
          )}
        </Grid>
        <Stack gap={2}>
          <b className="body-lg">{t('receiving.product.allergens')}</b>
          <Grid min="size-ticket-w" gap={2}>
            {ALLERGENS.map((a) => (
              <Checkbox
                disabled={busy}
                key={a}
                label={a}
                checked={allergens.includes(a)}
                onChange={(ev) => toggle(a, ev.target.checked)}
              />
            ))}
          </Grid>
          <Checkbox
            disabled={busy}
            label={t('receiving.product.allergens.none')}
            checked={none}
            onChange={(ev) => {
              setNone(ev.target.checked);
              if (ev.target.checked) setAllergens([]);
            }}
          />
          {errors.allergens && <Banner tone="danger" title={errors.allergens} />}
        </Stack>
        <Inline justify="end">
          <Button disabled={busy} variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button disabled={busy} variant="primary" icon="check" onClick={submit}>
            {t('receiving.product.submit')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
