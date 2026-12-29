import { parseSetupPayload } from '@kilo/core';
import {
  Banner,
  Button,
  CameraPreview,
  Inline,
  Panel,
  Stack,
  TextField,
} from '@kilo/design-system';
import { useCallback, useState } from 'react';
import { LanHttpNotice } from '../../app/LanHttpNotice';
import { useServices, type PairFailure } from '../../app/services';
import { t } from '../../i18n';
import { cameraAvailable, useCameraScan } from '../../lib/useCameraScan';
import { serverUrlProblem } from './api';

/** True inside the Capacitor shell of the mobile app (same detection as app/storybook.ts). */
export function isMobileApp(): boolean {
  return Boolean((window as unknown as Record<string, unknown>)['Capacitor']);
}

type Failure = PairFailure | 'payload' | 'camera';

/** Pairing reads the setup QR only: a product barcode in view is not an error. */
const QR_ONLY: ['QRCode'] = ['QRCode'];

/**
 * First-run step of the mobile app: scan the setup QR shown in Réglages (or paste its text), check
 * it, exchange the one-time code on /pair. The device token is stored by `pair` like any pairing.
 */
export function MobileScan() {
  const { pair } = useServices();
  const [text, setText] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [url, setUrl] = useState('');
  const hasCamera = cameraAvailable();

  const submit = useCallback(
    async (raw: string) => {
      setFailure(null);
      let payload;
      try {
        payload = parseSetupPayload(raw);
      } catch {
        // parseSetupPayload also refuses a non-https, non-LAN address: tell which one it was.
        const m = /[?&]url=([^&]*)/.exec(raw);
        const problem = m ? serverUrlProblem(decodeURIComponent(m[1] ?? '')) : null;
        setFailure(problem ?? 'payload');
        return;
      }
      const problem = serverUrlProblem(payload.url);
      if (problem !== null) return setFailure(problem);
      setUrl(payload.url);
      setBusy(true);
      const outcome = await pair(payload.url, payload.code, payload.storeId);
      setBusy(false);
      if (!outcome.ok) setFailure(outcome.reason);
      else setText('');
    },
    [pair],
  );

  const camera = useCameraScan({
    active: scanning,
    formats: QR_ONLY,
    getVideo: () => document.querySelector<HTMLVideoElement>('[data-testid="mobile-scan"] video'),
    onCode: (value) => {
      setScanning(false);
      void submit(value);
    },
    onFailure: () => {
      setScanning(false);
      setFailure('camera');
    },
  });
  return (
    <Panel raised title={t('installer.mobile.title')} data-testid="mobile-scan">
      <Stack gap={4}>
        {failure && <Banner tone="danger" title={t(`installer.mobile.error.${failure}`)} />}
        {hasCamera && !scanning && (
          <Inline justify="start">
            <Button
              variant="primary"
              icon="qr"
              disabled={busy}
              onClick={() => {
                setFailure(null);
                setScanning(true);
              }}
            >
              {t('installer.mobile.scan')}
            </Button>
          </Inline>
        )}
        {scanning && (
          <Stack gap={3}>
            <small className="caption">{t('installer.mobile.scanning')}</small>
            <CameraPreview
              stream={camera.stream}
              state={camera.stream ? 'active' : 'idle'}
              label={t('installer.mobile.camera')}
            />
            <Inline justify="start">
              <Button variant="secondary" onClick={() => setScanning(false)}>
                {t('installer.mobile.stop')}
              </Button>
            </Inline>
          </Stack>
        )}
        <TextField
          label={t('installer.mobile.paste')}
          hint={t('installer.mobile.pasteHint')}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && text.trim() !== '' && !busy) void submit(text);
          }}
        />
        <LanHttpNotice url={url} />
        <Inline justify="end">
          <Button
            variant={hasCamera ? 'secondary' : 'primary'}
            icon="check"
            disabled={busy || text.trim() === ''}
            onClick={() => void submit(text)}
          >
            {busy ? t('installer.mobile.busy') : t('installer.mobile.submit')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
