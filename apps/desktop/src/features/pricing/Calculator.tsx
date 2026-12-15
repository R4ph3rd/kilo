import {
  Banner,
  Button,
  Grid,
  Inline,
  Panel,
  PriceBreakdown,
  Select,
  Stack,
  TextField,
  Toast,
  eur,
  eurPrecise,
} from '@kilo/design-system';
import { bps, computePrice, floorPriceTtc, micros } from '@kilo/core';
import { KiloError } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { parsePriceMicros, parseWhole, parseMilli } from '../../lib/format';
import { bpsPercent, bpsText, parseBps, ppmPercent, type PricingData } from './model';

const TOAST_MS = 4000;

export function Calculator({ data }: { data: PricingData }) {
  const { kilo } = useServices();
  const [productId, setProductId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [parcel, setParcel] = useState('');
  const [qty, setQty] = useState('');
  const [lossText, setLossText] = useState<string | null>(null);
  const [approachText, setApproachText] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const product = data.products.find((p) => p.id === (productId || data.products[0]?.id));
  if (!product) return null;
  const rule = data.effective[product.id];
  const isKg = product.saleUnit === 'kg';
  const unit = isKg ? t('pos.unit.kg') : t('pos.unit.piece');
  const supplier = supplierId || data.supplierOf[product.id] || data.suppliers[0]?.id || '';
  const lossBps = lossText !== null ? parseBps(lossText) : (product.lossBps ?? 0);
  const approachBps =
    approachText !== null ? parseBps(approachText) : (data.approach[supplier] ?? 0);

  const price = parsePriceMicros(parcel);
  const netQty = isKg ? parseMilli(qty) : ((n) => (n === null ? null : n * 1000))(parseWhole(qty));
  const ready = price.ok && netQty !== null && lossBps !== null && approachBps !== null && !!rule;
  const result =
    ready && lossBps < 10_000
      ? computePrice({
          parcelPriceHt: micros(price.micros),
          approachBps: bps(approachBps),
          netQty,
          lossBps: bps(lossBps),
          targetMarginBps: bps(rule.targetMarginBps),
          vatBps: product.vatBps,
          stepMicros: micros(rule.stepMicros),
        })
      : null;
  const value = result?.ok ? result.value : null;
  const floor =
    value && rule
      ? floorPriceTtc({
          parcelPriceHt: value.cost,
          approachBps: bps(0),
          netQty: 1000,
          lossBps: bps(0),
          vatBps: product.vatBps,
          stepMicros: micros(rule.stepMicros),
          floorMarginBps: bps(rule.floorMarginBps),
        })
      : null;
  const floorPrice = floor?.ok ? floor.value : undefined;

  const validate = async () => {
    if (!kilo || !value) return;
    try {
      // The engine floor-checks against this parcel cost (loss and approach included).
      await kilo.setManualPrice(product.id, value.roundedTtc, { costMicros: value.cost });
      setError(null);
      setToast(t('pricing.calc.saved', { name: product.name, price: eur(value.roundedTtc) }));
      setParcel('');
      setQty('');
    } catch (e) {
      const min = e instanceof KiloError ? e.data?.minimumMicros : undefined;
      setError(
        e instanceof KiloError && e.code === 'below_floor' && min !== undefined
          ? t('pricing.floor', { min: eur(min), unit })
          : errorMessage(e),
      );
    }
  };

  return (
    <Stack gap={4}>
      {toast && <Toast>{toast}</Toast>}
      {error && <Banner tone="danger" title={error} />}
      <Panel title={t('pricing.calc.title')}>
        <Stack gap={3}>
          <Grid min="size-ticket-w" gap={4}>
            <Select
              label={t('pricing.calc.product')}
              options={data.products.map((p) => ({ value: p.id, label: p.name }))}
              value={product.id}
              onChange={(e) => {
                setProductId(e.target.value);
                setSupplierId('');
                setLossText(null);
                setApproachText(null);
              }}
            />
            <TextField
              label={t('pricing.calc.parcel')}
              suffix="€"
              inputMode="decimal"
              value={parcel}
              onChange={(e) => setParcel(e.target.value)}
            />
            <TextField
              label={t('pricing.calc.qty', { unit: isKg ? t('pos.unit.kg') : t('pricing.pieces') })}
              suffix={isKg ? 'kg' : t('pricing.pieces')}
              inputMode="decimal"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </Grid>
          <Grid min="size-ticket-w" gap={4}>
            <TextField
              label={t('pricing.calc.loss')}
              suffix="%"
              inputMode="decimal"
              value={lossText ?? bpsText(product.lossBps ?? 0)}
              error={lossBps === null || lossBps >= 10_000 ? t('pricing.err.rate') : undefined}
              onChange={(e) => setLossText(e.target.value)}
            />
            <Select
              label={t('pricing.calc.supplier')}
              options={data.suppliers.map((s) => ({ value: s.id, label: s.name }))}
              value={supplier}
              onChange={(e) => {
                setSupplierId(e.target.value);
                setApproachText(null);
              }}
            />
            <TextField
              label={t('pricing.calc.approach')}
              suffix="%"
              inputMode="decimal"
              value={approachText ?? bpsText(data.approach[supplier] ?? 0)}
              error={approachBps === null ? t('pricing.err.rate') : undefined}
              onChange={(e) => setApproachText(e.target.value)}
            />
          </Grid>
          {rule && (
            <Banner
              tone="info"
              title={t('pricing.calc.rule', {
                target: bpsPercent(rule.targetMarginBps),
                floor: bpsPercent(rule.floorMarginBps),
                step: eur(rule.stepMicros),
                level: t(`pricing.level.${rule.source.target}`),
              })}
            />
          )}
        </Stack>
      </Panel>
      {value && rule ? (
        <Stack gap={3}>
          <PriceBreakdown
            data-testid="price-breakdown"
            unit={unit}
            rows={[
              [t('pricing.calc.cost'), `${eurPrecise(value.cost)}/${unit}`],
              [t('pricing.calc.computedTtc'), `${eurPrecise(value.computedTtc)}/${unit}`],
            ]}
            rounded={value.roundedTtc}
            realMargin={ppmPercent(value.realMarginPpm)}
            targetMargin={bpsPercent(rule.targetMarginBps)}
            floorPrice={floorPrice}
          />
          <Inline justify="end">
            <Button variant="pay" icon="check" onClick={() => void validate()}>
              {t('pricing.calc.validate', { price: eur(value.roundedTtc) })}
            </Button>
          </Inline>
        </Stack>
      ) : (
        <Banner tone="info" title={t('pricing.calc.hint')} />
      )}
    </Stack>
  );
}
