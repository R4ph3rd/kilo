import { Banner, Button, CameraPreview, Inline, Stack, TextField } from '@kilo/design-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { cameraScanAvailable } from '../installer/MobileScan';

interface DetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (opts: { formats: string[] }) => DetectorLike;

/** QR codes of orders and the barcodes of products (GTIN, GS1-128, DataMatrix). */
export const SCAN_FORMATS = [
  'qr_code',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'data_matrix',
];

/** Same code seen again within this delay is one scan. */
const REPEAT_MS = 2000;

/**
 * Camera scan (BarcodeDetector, no dependency) with a manual entry fallback. The app owns the
 * stream: tracks are stopped on stop and on unmount. `continuous` keeps scanning after a code
 * (receiving); otherwise the camera stops at the first code (product choice).
 */
export function CameraScanner({
  onCode,
  continuous = false,
  idleHint,
}: {
  onCode: (raw: string) => void;
  continuous?: boolean;
  idleHint?: string;
}) {
  const [scanning, setScanning] = useState(false);
  const [media, setMedia] = useState<MediaStream | null>(null);
  const [failed, setFailed] = useState(false);
  const [manual, setManual] = useState('');
  const stream = useRef<MediaStream | null>(null);
  const cb = useRef(onCode);
  useEffect(() => {
    cb.current = onCode;
  });
  const hasCamera = cameraScanAvailable();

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
        await new Promise((r) => setTimeout(r, 0));
        const detector = new Detector({ formats: SCAN_FORMATS });
        let lastCode = '';
        let lastAt = 0;
        while (live) {
          const video = document.querySelector<HTMLVideoElement>(
            '[data-testid="camera-scanner"] video',
          );
          const found = video ? await detector.detect(video).catch(() => []) : [];
          const value = found[0]?.rawValue;
          const now = Date.now();
          if (value && !(value === lastCode && now - lastAt < REPEAT_MS)) {
            lastCode = value;
            lastAt = now;
            if (!continuous) {
              stop();
              cb.current(value);
              return;
            }
            cb.current(value);
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        if (live) {
          stop();
          setFailed(true);
        }
      }
    };
    void run();
    return () => {
      live = false;
    };
  }, [scanning, continuous, stop]);

  const submit = () => {
    const raw = manual.trim();
    if (raw === '') return;
    setManual('');
    cb.current(raw);
  };

  return (
    <Stack gap={3} data-testid="camera-scanner">
      {failed && <Banner tone="danger" title={t('mobile.scan.cameraError')} />}
      {hasCamera && !scanning && (
        <Button
          variant="primary"
          size="lg"
          icon="scan"
          block
          onClick={() => {
            setFailed(false);
            setScanning(true);
          }}
        >
          {t('mobile.scan.start')}
        </Button>
      )}
      {scanning && (
        <Stack gap={3}>
          <CameraPreview
            stream={media}
            state={media ? 'active' : 'idle'}
            label={t('mobile.scan.camera')}
          />
          <Button variant="secondary" size="lg" block onClick={stop}>
            {t('mobile.scan.stop')}
          </Button>
        </Stack>
      )}
      {!scanning && idleHint && <small className="caption">{idleHint}</small>}
      <Inline align="end" gap={3} wrap={false}>
        <TextField
          label={t('mobile.scan.manual')}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          inputMode="text"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
        />
        <Button variant="secondary" icon="check" disabled={manual.trim() === ''} onClick={submit}>
          {t('mobile.scan.submit')}
        </Button>
      </Inline>
    </Stack>
  );
}
