import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export type ScanState = 'idle' | 'matched' | 'unknown';

export interface ScanFieldLabels {
  idleTitle: string;
  idleHint: string;
  matchedTitle: string;
  unknownTitle: string;
  unknownHint: string;
  inputLabel: string;
  placeholder: string;
}

const DEFAULT_LABELS: ScanFieldLabels = {
  idleTitle: 'Scannez le code du colis',
  idleHint: 'EAN-13, GS1-128, DataMatrix, QR ou code fournisseur',
  matchedTitle: 'Produit reconnu',
  unknownTitle: 'Code inconnu',
  unknownHint: 'Associez-le à un produit ou créez une fiche.',
  inputLabel: 'Code scanné',
  placeholder: 'Saisie manuelle',
};

export interface ScanFieldProps extends CommonProps {
  /** Focus the input on mount and after each scan so a HID scanner always lands in it. Default true. */
  autoFocus?: boolean;
  /** Ref to the input element. */
  inputRef?: Ref<HTMLInputElement>;
  /** Partial override of every visible string (already translated). */
  labels?: Partial<ScanFieldLabels>;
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
  autoFocus = true,
  inputRef,
  labels,
  className,
  id,
  'data-testid': testId,
}: ScanFieldProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const own = useRef<HTMLInputElement>(null);
  useImperativeHandle(inputRef, () => own.current as HTMLInputElement);
  useEffect(() => {
    if (autoFocus) own.current?.focus();
  }, [autoFocus]);
  const m: Record<ScanState, [string, string | undefined]> = {
    idle: [l.idleTitle, l.idleHint],
    matched: [l.matchedTitle, message],
    unknown: [l.unknownTitle, message || l.unknownHint],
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
        ref={own}
        aria-label={l.inputLabel}
        defaultValue={code}
        placeholder={l.placeholder}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          const input = e.currentTarget;
          onScan?.(input.value);
          input.value = '';
          if (autoFocus) input.focus();
        }}
      />
    </div>
  );
}
