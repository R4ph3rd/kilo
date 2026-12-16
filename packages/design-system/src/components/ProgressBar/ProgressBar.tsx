import { useId } from 'react';
import type { CommonProps } from '../../internal/cx';
import { cx } from '../../internal/cx';

export interface ProgressBarProps extends CommonProps {
  /** Accessible name and visible caption, already translated. */
  label: string;
  /** Current value. Omit for an indeterminate bar. */
  value?: number;
  /** Maximum value (default 100). */
  max?: number;
  /** Show the percentage next to the label (determinate only). */
  showValue?: boolean;
}

export function ProgressBar({
  label,
  value,
  max = 100,
  showValue,
  className,
  id,
  'data-testid': testId,
}: ProgressBarProps) {
  const labelId = useId();
  const determinate = value !== undefined;
  const clamped = determinate ? Math.min(Math.max(value, 0), max) : 0;
  const pct = determinate && max > 0 ? Math.round((clamped / max) * 100) : 0;
  return (
    <div
      className={cx('kl-progress', !determinate && 'kl-progress--indeterminate', className)}
      id={id}
      data-testid={testId}
    >
      <div className="kl-progress__label">
        <span id={labelId}>{label}</span>
        {determinate && showValue && <span>{pct} %</span>}
      </div>
      <div
        className="kl-progress__track"
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={determinate ? clamped : undefined}
      >
        <div className="kl-progress__fill" style={determinate ? { width: `${pct}%` } : undefined} />
      </div>
    </div>
  );
}
