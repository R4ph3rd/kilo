import { ProgressBar, SegmentedControl, Stack } from '@kilo/design-system';
import { lazy, Suspense, useState } from 'react';
import { t } from '../../i18n';
import { parseSubRoute } from '../../app/router';
import { IssueSummary } from '../issues/IssueSummary';
import { DynamicSettings } from '../settings/DynamicSettings';
import { StorefrontScreen } from '../storefront/StorefrontScreen';
import { BagTares } from './BagTares';
import { DiscountPresets } from './DiscountPresets';
import { OrderSettingsPanel } from './OrderSettingsPanel';

// Loaded on demand: the import screens and the file reader stay out of the first paint.
const ImportHub = lazy(() => import('../import/ImportHub'));

type Section = 'rules' | 'storefront' | 'orders' | 'import';

const sectionOf = (sub: string | null): Section =>
  sub === 'storefront' || sub === 'orders' || sub === 'import' ? sub : 'rules';

/** « Gestion » (manager): store rules that shape the till, and the online store, apart from the technical Réglages. */
export function ManagementScreen() {
  const [section, setSection] = useState<Section>(() =>
    sectionOf(parseSubRoute(window.location.hash)),
  );
  return (
    <Stack gap={6}>
      {/* The import screens list the opening stock cases themselves. */}
      {section !== 'import' && <IssueSummary onOpenImport={() => setSection('import')} />}
      <SegmentedControl
        label={t('management.sections')}
        value={section}
        options={[
          { value: 'rules', label: t('management.section.rules') },
          { value: 'storefront', label: t('management.section.storefront') },
          { value: 'orders', label: t('management.section.orders') },
          { value: 'import', label: t('management.section.import') },
        ]}
        onChange={(v) => setSection(v as Section)}
      />
      {section === 'rules' && (
        <>
          <DynamicSettings />
          <DiscountPresets />
          <BagTares />
        </>
      )}
      {section === 'storefront' && <StorefrontScreen />}
      {section === 'orders' && <OrderSettingsPanel />}
      {section === 'import' && (
        <Suspense fallback={<ProgressBar label={t('import.busy.screen')} />}>
          <ImportHub />
        </Suspense>
      )}
    </Stack>
  );
}
