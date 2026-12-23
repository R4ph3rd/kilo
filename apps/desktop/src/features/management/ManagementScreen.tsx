import { SegmentedControl, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { parseSubRoute } from '../../app/router';
import { DynamicSettings } from '../settings/DynamicSettings';
import { StorefrontScreen } from '../storefront/StorefrontScreen';
import { BagTares } from './BagTares';
import { DiscountPresets } from './DiscountPresets';

type Section = 'rules' | 'storefront';

/** « Gestion » (manager): store rules that shape the till, and the online store, apart from the technical Réglages. */
export function ManagementScreen() {
  const [section, setSection] = useState<Section>(() =>
    parseSubRoute(window.location.hash) === 'storefront' ? 'storefront' : 'rules',
  );
  return (
    <Stack gap={6}>
      <SegmentedControl
        label={t('management.sections')}
        value={section}
        options={[
          { value: 'rules', label: t('management.section.rules') },
          { value: 'storefront', label: t('management.section.storefront') },
        ]}
        onChange={(v) => setSection(v as Section)}
      />
      {section === 'rules' ? (
        <>
          <DynamicSettings />
          <DiscountPresets />
          <BagTares />
        </>
      ) : (
        <StorefrontScreen />
      )}
    </Stack>
  );
}
