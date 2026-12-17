import { Banner, Button, Inline, SegmentedControl, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { BannersTab } from './BannersTab';
import { OffersTab } from './OffersTab';
import { PickupTab } from './PickupTab';
import { PreviewPanel } from './PreviewPanel';
import { ProductsTab } from './ProductsTab';

export type StorefrontTab = 'products' | 'banners' | 'offers' | 'pickup' | 'preview';
const TABS = ['products', 'banners', 'offers', 'pickup'] as const;

/**
 * Gestion > « Boutique en ligne » (manager only): what the store site shows. Everything works
 * offline (edits are events that sync later); only a photo upload needs the server.
 */
export function StorefrontScreen({ initial = 'products' }: { initial?: StorefrontTab }) {
  const [tab, setTab] = useState<StorefrontTab>(initial);
  const { session, paired } = useServices();
  if (session.user?.role !== 'manager') return null;
  return (
    <Stack gap={4} data-testid="storefront">
      <Inline gap={3} justify="between">
        <SegmentedControl
          label={t('storefront.tabs')}
          value={tab === 'preview' ? '' : tab}
          options={TABS.map((v) => ({ value: v, label: t(`storefront.tab.${v}`) }))}
          onChange={(v) => setTab(v as StorefrontTab)}
        />
        <Button
          variant={tab === 'preview' ? 'primary' : 'secondary'}
          icon="eye"
          onClick={() => setTab('preview')}
        >
          {t('storefront.tab.preview')}
        </Button>
      </Inline>
      {!paired && <Banner tone="info" title={t('storefront.offline')} />}
      {tab === 'products' && <ProductsTab />}
      {tab === 'banners' && <BannersTab />}
      {tab === 'offers' && <OffersTab />}
      {tab === 'pickup' && <PickupTab />}
      {tab === 'preview' && <PreviewPanel />}
    </Stack>
  );
}
