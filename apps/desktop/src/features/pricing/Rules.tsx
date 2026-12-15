import {
  Banner,
  Button,
  DataTable,
  Grid,
  Inline,
  Panel,
  SegmentedControl,
  Select,
  Stack,
  TextField,
  Toast,
  eur,
} from '@kilo/design-system';
import { STORE_DEFAULT_RULE } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { bpsPercent, bpsText, parseBps, type PricingData } from './model';

const TOAST_MS = 4000;
type Level = 'store' | 'category' | 'product';

export function Rules({ data }: { data: PricingData }) {
  const { kilo } = useServices();
  const [level, setLevel] = useState<Level>('store');
  const [target, setTarget] = useState('');
  const [targetText, setTargetText] = useState<string | null>(null);
  const [floorText, setFloorText] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [supplier, setSupplier] = useState('');
  const [approachText, setApproachText] = useState<string | null>(null);
  const [lossProduct, setLossProduct] = useState('');
  const [lossText, setLossText] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!kilo) return null;

  const targetId =
    level === 'category'
      ? target || data.categories[0] || ''
      : level === 'product'
        ? target || data.products[0]?.id || ''
        : null;
  const existing = data.rules.find((r) => r.level === level && r.targetId === targetId);
  const storeRow = data.rules.find((r) => r.level === 'store');
  const inherited =
    level === 'product' && targetId && data.effective[targetId]
      ? data.effective[targetId]
      : {
          targetMarginBps: storeRow?.targetMarginBps ?? STORE_DEFAULT_RULE.targetMarginBps,
          floorMarginBps: storeRow?.floorMarginBps ?? STORE_DEFAULT_RULE.floorMarginBps,
          stepMicros: storeRow?.stepMicros ?? STORE_DEFAULT_RULE.stepMicros,
        };
  const baseTarget = existing?.targetMarginBps ?? inherited.targetMarginBps;
  const baseFloor = existing?.floorMarginBps ?? inherited.floorMarginBps;
  const baseStep = existing?.stepMicros ?? inherited.stepMicros;
  const tBps = parseBps(targetText ?? bpsText(baseTarget));
  const fBps = parseBps(floorText ?? bpsText(baseFloor));
  const stepValue = step ?? String(baseStep);
  const targetErr = tBps === null || tBps >= 10_000 ? t('pricing.err.rate') : undefined;
  const floorErr =
    fBps === null || fBps >= 10_000
      ? t('pricing.err.rate')
      : tBps !== null && fBps > tBps
        ? t('pricing.err.floorAboveTarget')
        : undefined;
  const canSave = !targetErr && !floorErr && (level === 'store' || !!targetId);

  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      setError(null);
      setToast(done);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const reset = () => {
    setTargetText(null);
    setFloorText(null);
    setStep(null);
  };

  const supplierId = supplier || data.suppliers[0]?.id || '';
  const approachBps = parseBps(approachText ?? bpsText(data.approach[supplierId] ?? 0));
  const lossId = lossProduct || data.products[0]?.id || '';
  const lossProd = data.products.find((p) => p.id === lossId);
  const lossBps = parseBps(lossText ?? bpsText(lossProd?.lossBps ?? 0));

  const scopeName = (r: { level: Level; targetId: string | null }) =>
    r.level === 'store'
      ? t('pricing.level.store')
      : r.level === 'category'
        ? t('pricing.rules.categoryName', { name: r.targetId ?? '' })
        : (data.products.find((p) => p.id === r.targetId)?.name ?? '');

  return (
    <Stack gap={4}>
      {toast && <Toast>{toast}</Toast>}
      {error && <Banner tone="danger" title={error} />}
      <Panel title={t('pricing.rules.title')}>
        <Stack gap={3}>
          <SegmentedControl
            label={t('pricing.rules.level')}
            value={level}
            onChange={(v) => {
              setLevel(v as Level);
              setTarget('');
              reset();
            }}
            options={[
              { value: 'store', label: t('pricing.level.store') },
              { value: 'category', label: t('pricing.level.category') },
              { value: 'product', label: t('pricing.level.product') },
            ]}
          />
          {level !== 'store' && (
            <Select
              label={t(level === 'category' ? 'pricing.level.category' : 'pricing.level.product')}
              options={
                level === 'category'
                  ? data.categories
                  : data.products.map((p) => ({ value: p.id, label: p.name }))
              }
              value={targetId ?? ''}
              onChange={(e) => {
                setTarget(e.target.value);
                reset();
              }}
            />
          )}
          <Grid min="size-ticket-w" gap={4}>
            <TextField
              label={t('pricing.rules.target')}
              suffix="%"
              inputMode="decimal"
              value={targetText ?? bpsText(baseTarget)}
              error={targetErr}
              onChange={(e) => setTargetText(e.target.value)}
            />
            <TextField
              label={t('pricing.rules.floor')}
              suffix="%"
              inputMode="decimal"
              value={floorText ?? bpsText(baseFloor)}
              error={floorErr}
              onChange={(e) => setFloorText(e.target.value)}
            />
          </Grid>
          <SegmentedControl
            label={t('pricing.rules.step')}
            value={stepValue}
            onChange={setStep}
            options={[
              { value: '50000', label: eur(50_000) },
              { value: '100000', label: eur(100_000) },
            ]}
          />
          <Inline justify="end">
            <Button
              variant="pay"
              disabled={!canSave}
              onClick={() =>
                void run(async () => {
                  await kilo.savePriceRule({
                    level,
                    targetId,
                    targetMarginBps: tBps as number,
                    floorMarginBps: fBps as number,
                    stepMicros: Number(stepValue),
                  });
                  reset();
                }, t('pricing.rules.saved'))
              }
            >
              {t('pricing.rules.save')}
            </Button>
          </Inline>
          <DataTable
            caption={t('pricing.rules.list')}
            columns={[
              { key: 'scope', label: t('pricing.rules.col.scope') },
              { key: 'target', label: t('pricing.rules.target'), num: true },
              { key: 'floor', label: t('pricing.rules.floor'), num: true },
              { key: 'step', label: t('pricing.rules.step'), num: true },
            ]}
            rows={data.rules.map((r) => ({
              scope: scopeName(r),
              target: bpsPercent(r.targetMarginBps),
              floor: bpsPercent(r.floorMarginBps),
              step: r.stepMicros ? eur(r.stepMicros) : t('pricing.rules.inherited'),
            }))}
          />
        </Stack>
      </Panel>
      <Panel title={t('pricing.approach.title')}>
        <Inline align="end" gap={4}>
          <Select
            label={t('pricing.calc.supplier')}
            options={data.suppliers.map((s) => ({ value: s.id, label: s.name }))}
            value={supplierId}
            onChange={(e) => {
              setSupplier(e.target.value);
              setApproachText(null);
            }}
          />
          <TextField
            label={t('pricing.calc.approach')}
            suffix="%"
            inputMode="decimal"
            value={approachText ?? bpsText(data.approach[supplierId] ?? 0)}
            error={approachBps === null || approachBps > 10_000 ? t('pricing.err.rate') : undefined}
            onChange={(e) => setApproachText(e.target.value)}
          />
          <Button
            variant="secondary"
            disabled={!supplierId || approachBps === null || approachBps > 10_000}
            onClick={() =>
              void run(async () => {
                await kilo.saveApproachRate(supplierId, approachBps as number);
                setApproachText(null);
              }, t('pricing.approach.saved'))
            }
          >
            {t('pricing.approach.save')}
          </Button>
        </Inline>
      </Panel>
      <Panel title={t('pricing.loss.title')}>
        <Inline align="end" gap={4}>
          <Select
            label={t('pricing.calc.product')}
            options={data.products.map((p) => ({ value: p.id, label: p.name }))}
            value={lossId}
            onChange={(e) => {
              setLossProduct(e.target.value);
              setLossText(null);
            }}
          />
          <TextField
            label={t('pricing.calc.loss')}
            suffix="%"
            inputMode="decimal"
            value={lossText ?? bpsText(lossProd?.lossBps ?? 0)}
            error={lossBps === null || lossBps >= 10_000 ? t('pricing.err.rate') : undefined}
            onChange={(e) => setLossText(e.target.value)}
          />
          <Button
            variant="secondary"
            disabled={!lossId || lossBps === null || lossBps >= 10_000}
            onClick={() =>
              void run(async () => {
                await kilo.saveProductLoss(lossId, lossBps as number);
                setLossText(null);
              }, t('pricing.loss.saved'))
            }
          >
            {t('pricing.loss.save')}
          </Button>
        </Inline>
      </Panel>
    </Stack>
  );
}
