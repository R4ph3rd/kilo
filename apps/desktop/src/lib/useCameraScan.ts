import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReaderOptions } from 'zxing-wasm/reader';
import { grabFrame } from './cameraFrame';
import { createScanGate } from './scanGate';

export type CameraFailure = 'denied' | 'missing' | 'busy' | 'failed';

const FRAME_GAP_MS = 150;

export const cameraAvailable = (): boolean => Boolean(navigator.mediaDevices?.getUserMedia);

function failureOf(e: unknown): CameraFailure {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'failed';
}

export interface CameraScanOptions {
  /** The camera runs only while true. */
  active: boolean;
  /** Keep the picture but take no new code (a decision is awaited). */
  paused?: boolean;
  formats?: ReaderOptions['formats'];
  /** The video element showing the stream (CameraPreview owns it). */
  getVideo: () => HTMLVideoElement | null;
  /** Called once per code, see `createScanGate`. */
  onCode: (text: string) => void;
  /** The camera could not start or was taken away. */
  onFailure?: (failure: CameraFailure) => void;
}

/**
 * Rear camera with continuous reading. The tracks stop when `active` turns false, on unmount
 * (navigation) and while the app is in the background.
 */
export function useCameraScan(options: CameraScanOptions) {
  const { active } = options;
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const gate = useRef(createScanGate());
  const track = useRef<MediaStreamTrack | null>(null);
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const [torch, setTorch] = useState<'none' | 'off' | 'on'>('none');

  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState !== 'hidden');
    const onHide = () => setVisible(false);
    document.addEventListener('visibilitychange', onChange);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onChange);
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onChange);
    };
  }, []);

  useEffect(() => {
    if (!active || !visible) return;
    let live = true;
    let media: MediaStream | null = null;
    const stop = () => {
      live = false;
      media?.getTracks().forEach((x) => x.stop());
      media = null;
      track.current = null;
    };
    const fail = (kind: CameraFailure) => {
      stop();
      setStream(null);
      setTorch('none');
      setFailure(kind);
      latest.current.onFailure?.(kind);
    };
    const run = async () => {
      setFailure(null);
      if (!cameraAvailable()) return fail('missing');
      try {
        const got = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false,
        });
        // Closed while the permission prompt was up.
        if (!live) return got.getTracks().forEach((x) => x.stop());
        media = got;
        setStream(got);
        const first = got.getVideoTracks?.()[0] ?? got.getTracks()[0];
        track.current = first ?? null;
        first?.addEventListener?.('ended', () => live && fail('busy'));
        const capabilities = first?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorch(capabilities?.torch ? 'off' : 'none');
        const { decodeImage } = await import('./barcodeDecoder');
        while (live) {
          const video = latest.current.getVideo();
          const frame = video ? grabFrame(video) : null;
          if (frame) {
            const code = await decodeImage(frame, latest.current.formats).catch(() => null);
            const { paused, onCode } = latest.current;
            if (live && !paused && gate.current.observe(code, Date.now())) onCode(code!);
          }
          await new Promise((r) => setTimeout(r, FRAME_GAP_MS));
        }
      } catch (e) {
        if (live) fail(failureOf(e));
      }
    };
    void run();
    return () => {
      stop();
      setStream(null);
      setTorch('none');
    };
  }, [active, visible]);

  const toggleTorch = useCallback(() => {
    const next = torch !== 'on';
    void track.current
      ?.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      .then(() => setTorch(next ? 'on' : 'off'))
      .catch(() => setTorch('none'));
  }, [torch]);

  return {
    stream,
    failure,
    torchOn: torch === 'on',
    toggleTorch: torch === 'none' ? undefined : toggleTorch,
  };
}
