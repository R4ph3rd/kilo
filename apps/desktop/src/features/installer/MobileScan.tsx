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
import { useCallback, useEffect, useRef, useState } from 'react';
import { LanHttpNotice } from '../../app/LanHttpNotice';
import { useServices, type PairFailure } from '../../app/services';
import { t } from '../../i18n';
import { lockoutMinutes } from '../../lib/lockout';
import { serverUrlProblem } from './api';

/** True inside the Capacitor shell of the mobile app (same detection as app/storybook.ts). */
export function isMobileApp(): boolean {
  return Boolean((window as unknown as Record<string, unknown>)['Capacitor']);
}

type Failure = PairFailure | 'payload' | 'camera';

interface DetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (opts: { formats: string[] }) => DetectorLike;

/** Camera scan through the browser `BarcodeDetector` API when present (no dependency). */
export function cameraScanAvailable(): boolean {
  const w = window as unknown as { BarcodeDetector?: DetectorCtor };
  return typeof w.BarcodeDetector === 'function' && Boolean(navigator.mediaDevices?.getUserMedia);
}

/**
 * First-run step of the mobile app: scan the setup QR shown in Réglages (or paste its text), check
 * it, exchange the one-time code on /pair. The device token is stored by `pair` like any pairing.
 */
export function MobileScan() {
  const { pair } = useServices();
  const [text, setText] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [waitSeconds, setWaitSeconds] = useState<number | undefined>();
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [url, setUrl] = useState('');
  const [media, setMedia] = useState<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const hasCamera = cameraScanAvailable();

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
      if (!outcome.ok) {
        setWaitSeconds(outcome.waitSeconds);
        setFailure(outcome.reason);
      } else setText('');
    },
    [pair],
  );

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setMedia(null);
    setScanning(false);
  }, []);
  useEffect(() => stop, [stop]);

  useEffect(() => {
    if (!scanning) return;
    let live = true;
    const Detector = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
    const run = async () => {
      try {
        const got = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!live) return got.getTracks().forEach((track) => track.stop());
        stream.current = got;
        setMedia(got);
        // CameraPreview attaches the stream to its own <video>; wait for it to exist.
        await new Promise((r) => setTimeout(r, 0));
        video.current =
          document.querySelector<HTMLVideoElement>('[data-testid="mobile-scan"] video') ?? null;
        const detector = new Detector({ formats: ['qr_code'] });
        while (live) {
          video.current ??=
            document.querySelector<HTMLVideoElement>('[data-testid="mobile-scan"] video') ?? null;
          const found = video.current ? await detector.detect(video.current).catch(() => []) : [];
          const value = found[0]?.rawValue;
          if (value) {
            stop();
            await submit(value);
            return;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        if (live) {
          stop();
          setFailure('camera');
        }
      }
    };
    void run();
    return () => {
      live = false;
    };
  }, [scanning, stop, submit]);

  return (
    <Panel raised title={t('installer.mobile.title')} data-testid="mobile-scan">
      <Stack gap={4}>
        {failure && (
          <Banner
            tone="danger"
            title={t(`installer.mobile.error.${failure}`, {
              minutes: lockoutMinutes(waitSeconds),
            })}
          />
        )}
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
              stream={media}
              state={media ? 'active' : 'idle'}
              label={t('installer.mobile.camera')}
            />
            <Inline justify="start">
              <Button variant="secondary" onClick={stop}>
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
