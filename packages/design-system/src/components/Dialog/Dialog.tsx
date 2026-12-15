import { useId, type ReactNode } from 'react';
import type { CommonProps } from '../../internal/cx';
import { cx } from '../../internal/cx';
import { Button } from '../Button/Button';

export interface DialogProps extends CommonProps {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Render without the scrim (for documentation or embedding). */
  inline?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

export function Dialog({
  title,
  children,
  confirmLabel,
  cancelLabel = 'Annuler',
  danger,
  onConfirm,
  onCancel,
  inline,
  className,
  id,
  'data-testid': testId,
}: DialogProps) {
  const titleId = useId();
  const box = (
    <div
      className={cx('kl-dialog', className)}
      id={id}
      data-testid={testId}
      role="dialog"
      aria-modal={!inline}
      aria-labelledby={titleId}
    >
      <h2 id={titleId} className="title">
        {title}
      </h2>
      <div className="kl-dialog__body">{children}</div>
      <div className="kl-dialog__actions">
        <Button variant="secondary" size="lg" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} size="lg" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
  return inline ? box : <div className="kl-scrim">{box}</div>;
}
