import { useEffect, useRef } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export type CameraPreviewState = 'idle' | 'active' | 'error';

export interface CameraPreviewProps extends CommonProps {
  /** Live camera stream attached to the video element. */
  stream?: MediaStream | null;
  /** Accessible name already translated (also the idle placeholder text). */
  label: string;
  /** Default: `active` when a stream is given, otherwise `idle`. */
  state?: CameraPreviewState;
  /** Error text already translated, shown in the `error` state. */
  errorText?: string;
}

/** Live camera preview (barcode and QR scan), full container width, fixed aspect ratio. */
export function CameraPreview({
  stream = null,
  label,
  state,
  errorText,
  className,
  id,
  'data-testid': testId,
}: CameraPreviewProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const current: CameraPreviewState = state ?? (stream ? 'active' : 'idle');
  const showVideo = current === 'active';
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = showVideo ? stream : null;
  }, [stream, showVideo]);
  return (
    <div
      className={cx('kl-camera', `kl-camera--${current}`, className)}
      id={id}
      data-testid={testId}
      data-state={current}
      role="group"
      aria-label={label}
    >
      {showVideo ? (
        <video
          ref={ref}
          className="kl-camera__video"
          autoPlay
          playsInline
          muted
          aria-label={label}
        />
      ) : (
        <div className="kl-camera__ph" role={current === 'error' ? 'alert' : undefined}>
          <Icon name={current === 'error' ? 'alert' : 'scan'} size={32} />
          <span>{current === 'error' ? (errorText ?? label) : label}</span>
        </div>
      )}
    </div>
  );
}
