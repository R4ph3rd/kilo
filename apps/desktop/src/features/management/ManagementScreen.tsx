import { Stack } from '@kilo/design-system';
import { DynamicSettings } from '../settings/DynamicSettings';
import { DiscountPresets } from './DiscountPresets';

/** « Gestion » (manager): store rules that shape the till, apart from the technical Réglages. */
export function ManagementScreen() {
  return (
    <Stack gap={6}>
      <DynamicSettings />
      <DiscountPresets />
    </Stack>
  );
}
