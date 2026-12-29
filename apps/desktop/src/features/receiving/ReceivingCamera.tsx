import { ScanOverlay, type ScanOverlayStatus } from '@kilo/design-system';
import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { useCameraScan } from '../../lib/useCameraScan';

const TEST_ID = 'receiving-camera';

export interface ReceivingCameraProps {
  paused: boolean;
  status: ScanOverlayStatus;
  message?: string;
  lastResult?: { title: string; detail?: string };
  count: string;
  actions?: ReactNode;
  onCode: (raw: string) => void;
  onClose: () => void;
  onManualEntry: () => void;
}

/** Camera scan of the receiving screen. Mounted only while scanning: unmounting stops the camera. */
export function ReceivingCamera({
  paused,
  status,
  message,
  lastResult,
  count,
  actions,
  onCode,
  onClose,
  onManualEntry,
}: ReceivingCameraProps) {
  const camera = useCameraScan({
    active: true,
    paused,
    onCode,
    getVideo: () => document.querySelector<HTMLVideoElement>(`[data-testid="${TEST_ID}"] video`),
  });
  return (
    <ScanOverlay
      data-testid={TEST_ID}
      stream={camera.stream}
      cameraState={camera.failure ? 'error' : camera.stream ? 'active' : 'idle'}
      cameraError={camera.failure ? t(`receiving.camera.error.${camera.failure}`) : undefined}
      status={camera.failure ? 'error' : status}
      message={camera.failure ? t(`receiving.camera.error.${camera.failure}`) : message}
      lastResult={lastResult}
      count={count}
      actions={actions}
      torchOn={camera.torchOn}
      onToggleTorch={camera.toggleTorch}
      onClose={onClose}
      onManualEntry={onManualEntry}
      labels={{
        title: t('receiving.camera.title'),
        camera: t('receiving.camera.preview'),
        close: t('receiving.camera.close'),
        torch: t('receiving.camera.torch'),
        manual: t('receiving.camera.manual'),
        lastResult: t('receiving.camera.lastResult'),
        searching: t('receiving.camera.searching'),
        searchingHint: t('receiving.camera.searchingHint'),
        recognised: t('receiving.camera.recognised'),
        unknown: t('receiving.camera.unknown'),
        error: t('receiving.camera.errorStatus'),
      }}
    />
  );
}
