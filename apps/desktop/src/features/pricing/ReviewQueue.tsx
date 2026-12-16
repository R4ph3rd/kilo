import {
  Banner,
  EmptyState,
  Grid,
  Panel,
  PriceReviewCard,
  Stack,
  TextField,
  Toast,
  eur,
} from '@kilo/design-system';
import { KiloError } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { costChangeText, type PricingData } from './model';

const TOAST_MS = 4000;

export function ReviewQueue({ data }: { data: PricingData }) {
  const { kilo } = useServices();
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Floor refusals returned by the engine, per proposal (minimum in micro-euros). */
  const [refused, setRefused] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!kilo) return null;
  if (data.pending.length === 0)
    return (
      <Stack gap={4}>
        {toast && <Toast>{toast}</Toast>}
        {error && <Banner tone="danger" title={error} />}
        <EmptyState icon="tag" title={t('empty.prices.title')}>
          {t('empty.prices.body')}
        </EmptyState>
      </Stack>
    );

  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      setError(null);
      setToast(done);
    } catch (e) {
      if (e instanceof KiloError && e.code === 'below_floor' && e.data?.minimumMicros) {
        setRefused((r) => ({ ...r, [id]: e.data!.minimumMicros! }));
        return;
      }
      setError(errorMessage(e));
    }
  };

  return (
    <Stack gap={4}>
      {toast && <Toast>{toast}</Toast>}
      {error && <Banner tone="danger" title={error} />}
      <TextField
        label={t('pricing.queue.reason')}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <Panel title={t('pricing.queue.title', { count: data.pending.length })}>
        <Grid min="size-ticket-w" gap={4}>
          {data.pending.map((p) => {
            const product = data.products.find((x) => x.id === p.productId);
            const unit = product?.saleUnit === 'kg' ? t('pos.unit.kg') : t('pos.unit.piece');
            const min = refused[p.proposalId] ?? p.floorMinimumMicros ?? undefined;
            return (
              <PriceReviewCard
                key={p.proposalId}
                data-testid={`review-${p.productName}`}
                product={p.productName}
                cause={t(`pricing.cause.${p.origin}`)}
                costChange={costChangeText(p.previousCostMicros, p.costMicros) || t('pricing.new')}
                {...(p.previousPriceTtcMicros ? { oldPrice: p.previousPriceTtcMicros } : {})}
                newPrice={p.proposedPriceTtcMicros}
                unit={unit}
                minPrice={min}
                refused={refused[p.proposalId] !== undefined}
                labels={{
                  cost: t('pricing.queue.cost'),
                  current: t('pricing.queue.current'),
                  proposed: t('pricing.queue.proposed'),
                  accept: t('pricing.queue.accept'),
                  adjust: t('pricing.queue.adjust'),
                  ignore: t('pricing.queue.ignore'),
                  newPrice: t('pricing.queue.newPrice'),
                  apply: t('pricing.queue.apply'),
                  cancel: t('common.cancel'),
                  floor: (m) => t('pricing.floor', { min: m, unit }),
                }}
                onAccept={() =>
                  void run(
                    p.proposalId,
                    () => kilo.acceptProposal(p.proposalId),
                    t('pricing.queue.accepted', {
                      name: p.productName,
                      price: eur(p.proposedPriceTtcMicros),
                    }),
                  )
                }
                onAdjust={(price) =>
                  void run(
                    p.proposalId,
                    () => kilo.adjustProposal(p.proposalId, price),
                    t('pricing.queue.accepted', { name: p.productName, price: eur(price) }),
                  )
                }
                onIgnore={() =>
                  void run(
                    p.proposalId,
                    async () => {
                      await kilo.ignoreProposal(p.proposalId, reason.trim() || null);
                      setReason('');
                    },
                    t('pricing.queue.ignored', { name: p.productName }),
                  )
                }
              />
            );
          })}
        </Grid>
      </Panel>
    </Stack>
  );
}
