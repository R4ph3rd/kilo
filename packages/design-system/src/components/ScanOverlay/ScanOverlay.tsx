import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Button } from '../Button/Button';
import { CameraPreview, type CameraPreviewState } from '../CameraPreview/CameraPreview';
import { Icon, type IconName } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';

export type ScanOverlayStatus = 'searching' | 'recognised' | 'unknown' | 'error';

export interface ScanOverlayLabels {
  title: string;
  camera: string;
  close: string;
  torch: string;
  manual: string;
  lastResult: string;
  searching: string;
  searchingHint: string;
  recognised: string;
  unknown: string;
  error: string;
}

const DEFAULT_LABELS: ScanOverlayLabels = {
  title: 'Scanner un code',
  camera: 'Aperçu de la caméra',
  close: 'Fermer le scan',
  torch: 'Lampe',
  manual: 'Saisir le code',
  lastResult: 'Dernier scan',
  searching: 'Recherche d’un code',
  searchingHint: 'Placez le code dans le cadre',
  recognised: 'Code reconnu',
  unknown: 'Code inconnu',
  error: 'Lecture impossible',
};

export interface ScanOverlayProps extends CommonProps {
  /** Live camera stream, passed to `CameraPreview`. The app owns it. */
  stream?: MediaStream | null;
  cameraState?: CameraPreviewState;
  /** Camera failure (permission denied...), already translated. */
  cameraError?: string;
  status?: ScanOverlayStatus;
  /** Detail under the status word (fact and way out for `error`), already translated. */
  message?: string;
  lastResult?: { title: string; detail?: string };
  /** Running line count of the delivery, already worded (« 3 lignes »). */
  count?: ReactNode;
  /** Buttons answering the current status (« Créer la fiche », « Associer »). */
  actions?: ReactNode;
  torchOn?: boolean;
  /** Leave undefined when the device has no torch: the button is hidden. */
  onToggleTorch?: () => void;
  onClose: () => void;
  onManualEntry: () => void;
  labels?: Partial<ScanOverlayLabels>;
  /** Render in the page flow, without modal behaviour (documentation). */
  inline?: boolean;
}

const ICON: Record<ScanOverlayStatus, IconName> = {
  searching: 'scan',
  recognised: 'check',
  unknown: 'info',
  error: 'alert',
};

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Full screen camera scan view. Presentational only: no decoding, no camera access. */
export function ScanOverlay({
  stream = null,
  cameraState,
  cameraError,
  status = 'searching',
  message,
  lastResult,
  count,
  actions,
  torchOn = false,
  onToggleTorch,
  onClose,
  onManualEntry,
  labels,
  inline,
  className,
  id,
  'data-testid': testId,
}: ScanOverlayProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const camera = cameraState ?? (stream ? 'active' : 'idle');
  const sub = message ?? (status === 'searching' ? l.searchingHint : undefined);
  useEffect(() => {
    if (inline) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [inline]);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || inline) return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };
  return (
    <div
      ref={ref}
      className={cx('kl-scanov', inline && 'kl-scanov--inline', className)}
      id={id}
      data-testid={testId}
      data-status={status}
      role="dialog"
      aria-modal={!inline}
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className="kl-scanov__head">
        <IconButton icon="x" label={l.close} onClick={onClose} />
        <h2 id={titleId}>{l.title}</h2>
        {count !== undefined && <span className="kl-scanov__count">{count}</span>}
        {onToggleTorch && (
          <IconButton
            icon={torchOn ? 'flashlight' : 'flashlight-off'}
            label={l.torch}
            aria-pressed={torchOn}
            variant={torchOn ? 'primary' : 'secondary'}
            onClick={onToggleTorch}
          />
        )}
      </div>
      <div className="kl-scanov__body">
        <div className="kl-scanov__view">
          <CameraPreview stream={stream} state={camera} label={l.camera} errorText={cameraError} />
          {camera !== 'error' && <div className="kl-scanov__reticle" aria-hidden="true" />}
        </div>
        <div className="kl-scanov__live" aria-live="polite" aria-atomic="true">
          <div className="kl-scanov__status">
            <Icon name={ICON[status]} size={32} />
            <div>
              <b>{l[status]}</b>
              {sub && <small>{sub}</small>}
            </div>
          </div>
          {lastResult && (
            <div className="kl-scanov__last">
              <Icon name="box" />
              <div>
                <small>{l.lastResult}</small>
                <b>{lastResult.title}</b>
                {lastResult.detail && <small>{lastResult.detail}</small>}
              </div>
            </div>
          )}
        </div>
        {actions && <div className="kl-scanov__actions">{actions}</div>}
      </div>
      <div className="kl-scanov__foot">
        <Button variant="secondary" size="lg" icon="keyboard" onClick={onManualEntry}>
          {l.manual}
        </Button>
      </div>
    </div>
  );
}
