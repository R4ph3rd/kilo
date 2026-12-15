import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export type ScanState = 'idle' | 'matched' | 'unknown';

export interface ScanFieldProps extends CommonProps {
  state?: ScanState;
  code?: string;
  message?: string;
  /** Called with the typed or scanned code when Enter is pressed. */
  onScan?: (code: string) => void;
}

export function ScanField({
  state = 'idle',
  code,
  message,
  onScan,
  className,
  id,
  'data-testid': testId,
}: ScanFieldProps) {
  const m: Record<ScanState, [string, string | undefined]> = {
    idle: ['Scannez le code du colis', 'EAN-13, GS1-128, DataMatrix, QR ou code fournisseur'],
    matched: ['Produit reconnu', message],
    unknown: ['Code inconnu', message || 'Associez-le à un produit ou créez une fiche.'],
  };
  const [title, sub] = m[state];
  return (
    <div className={cx('kl-scan', 'is-' + state, className)} id={id} data-testid={testId}>
      <Icon
        name={state === 'matched' ? 'check' : state === 'unknown' ? 'alert' : 'scan'}
        size={32}
      />
      <div aria-live="polite">
        <b>{title}</b>
        <small>{sub}</small>
      </div>
      <input
        aria-label="Code scanné"
        defaultValue={code}
        placeholder="Saisie manuelle"
        onKeyDown={(e) => e.key === 'Enter' && onScan?.(e.currentTarget.value)}
      />
    </div>
  );
}
