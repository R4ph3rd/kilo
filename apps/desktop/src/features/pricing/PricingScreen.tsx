import { EmptyState, SegmentedControl, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { parseSubRoute } from '../../app/router';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { PricesScreen } from '../pos/PricesScreen';
import { Calculator } from './Calculator';
import { History } from './History';
import { readPricing } from './model';
import { ReviewQueue } from './ReviewQueue';
import { Rules } from './Rules';

type Tab = 'calc' | 'queue' | 'rules' | 'history' | 'manual';

/** Prix section (manager only, gated by the route): calculator, review queue, rules, history. */
export function PricingScreen() {
  const { kilo } = useServices();
  const data = useKiloQuery(readPricing);
  const [tab, setTab] = useState<Tab>(() =>
    parseSubRoute(window.location.hash) === 'review' ? 'queue' : 'manual',
  );
  if (!kilo || !data) return null;
  const count = data.pending.length;
  const empty = data.products.length === 0;
  return (
    <Stack gap={4}>
      <SegmentedControl
        label={t('pricing.tabs')}
        value={tab}
        onChange={(v) => setTab(v as Tab)}
        options={[
          { value: 'manual', label: t('pricing.tab.manual') },
          { value: 'calc', label: t('pricing.tab.calc') },
          {
            value: 'queue',
            label: count > 0 ? t('pricing.tab.queueCount', { count }) : t('pricing.tab.queue'),
          },
          { value: 'rules', label: t('pricing.tab.rules') },
          { value: 'history', label: t('pricing.tab.history') },
        ]}
      />
      {tab === 'manual' ? (
        <PricesScreen />
      ) : empty ? (
        <EmptyState icon="tag" title={t('pos.prices.empty.title')}>
          {t('pos.prices.empty.body')}
        </EmptyState>
      ) : tab === 'calc' ? (
        <Calculator data={data} />
      ) : tab === 'queue' ? (
        <ReviewQueue data={data} />
      ) : tab === 'rules' ? (
        <Rules data={data} />
      ) : (
        <History data={data} />
      )}
    </Stack>
  );
}
