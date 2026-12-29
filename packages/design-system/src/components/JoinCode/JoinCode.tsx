import { useId, useRef, useState, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { groupAt, onlyDigits, spelled } from '../../internal/digits';
import { ActionFeedback } from '../ActionFeedback/ActionFeedback';
import { Button } from '../Button/Button';
import { copyText, selectContents } from '../PromptBlock/copyText';

export interface JoinCodeLabels {
  copy: string;
  copied: string;
  failed: string;
  expired: string;
}

const DEFAULT_LABELS: JoinCodeLabels = {
  copy: 'Copier le code',
  copied: 'Code copié',
  failed: 'Copie impossible : le code est sélectionné, copiez-le.',
  expired: 'Code expiré',
};

export interface JoinCodeProps extends CommonProps {
  /** Name of the code, for example « Code à taper sur le nouvel appareil ». */
  label: string;
  /** The digits (6 expected). Spaces and dashes are ignored; shown in two groups. */
  code: string;
  /** One line under the code, for example « Valable une seule fois ». */
  hint?: string;
  /** Expiry countdown written by the app, for example « Expire dans 9:32 ». Not announced on each tick. */
  countdown?: ReactNode;
  /** The code no longer works: digits struck out, « Code expiré » announced, no copy. */
  expired?: boolean;
  /** Action beside « Copier », typically a « Nouveau code » `Button variant="secondary"`. */
  action?: ReactNode;
  /** Called after a successful copy. */
  onCopy?: () => void;
  labels?: Partial<JoinCodeLabels>;
}

/**
 * The code a new device types to join the store, readable across the counter. The two groups are
 * spaced by CSS, so selecting or copying gives the digits with no space.
 */
export function JoinCode({
  label,
  code,
  hint,
  countdown,
  expired,
  action,
  onCopy,
  labels,
  className,
  id,
  'data-testid': testId,
}: JoinCodeProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const digits = onlyDigits(code);
  const cut = groupAt(digits.length);
  const root = useRef<HTMLElement>(null);
  const shown = useRef<HTMLSpanElement>(null);
  const labelId = useId();
  const [result, setResult] = useState<{ ok: boolean; n: number; code: string } | null>(null);
  // A message about a previous code is stale once the code changes.
  const current = result && result.code === digits && !expired ? result : null;

  const copy = async () => {
    const ok = await copyText(digits, root.current);
    if (!ok) selectContents(shown.current);
    setResult((r) => ({ ok, n: (r?.n ?? 0) + 1, code: digits }));
    if (ok) onCopy?.();
  };

  return (
    <section
      ref={root}
      className={cx('kl-code', expired && 'is-expired', className)}
      id={id}
      data-testid={testId}
      aria-labelledby={labelId}
    >
      <p className="kl-code__label" id={labelId}>
        {label}
      </p>
      <p className="kl-code__value">
        <span ref={shown} className="kl-code__digits" aria-hidden="true">
          <span>{digits.slice(0, cut)}</span>
          <span>{digits.slice(cut)}</span>
        </span>
        <span className="kl-sr">
          {spelled(digits.slice(0, cut))}, {spelled(digits.slice(cut))}
        </span>
      </p>
      {hint && <p className="kl-code__hint">{hint}</p>}
      <p className="kl-code__expired" role="status">
        {expired ? l.expired : ''}
      </p>
      {countdown && !expired && <p className="kl-code__countdown">{countdown}</p>}
      <div className="kl-code__actions">
        {!expired && (
          <Button variant="secondary" icon="copy" onClick={copy} aria-describedby={labelId}>
            {l.copy}
          </Button>
        )}
        {action}
      </div>
      <ActionFeedback
        message={current ? (current.ok ? l.copied : l.failed) : undefined}
        tone={current && !current.ok ? 'error' : 'success'}
        triggerKey={current?.n}
      />
    </section>
  );
}
