import { Banner, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { publishCameraScan } from '../receiving/cameraScanBus';
import { ReceivingScreen } from '../receiving/ReceivingScreen';
import { CameraScanner } from './CameraScanner';

/**
 * Réception on the phone: the existing receiving flow (open or resume a delivery, lines, lot and
 * DLC/DDM, validation) in one column, fed by the camera as well as by a HID scanner.
 */
export function ReceptionTab() {
  const [noDelivery, setNoDelivery] = useState(false);
  return (
    <Stack gap={4} data-testid="mobile-reception">
      <CameraScanner
        continuous
        idleHint={t('mobile.reception.hint')}
        onCode={(raw) => setNoDelivery(!publishCameraScan(raw))}
      />
      {noDelivery && <Banner tone="info" title={t('mobile.reception.noDelivery')} />}
      <ReceivingScreen />
    </Stack>
  );
}
