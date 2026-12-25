import { useId, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Checkbox } from '../Checkbox/Checkbox';
import { Icon } from '../Icon/Icon';

export interface ConsentFieldProps extends CommonProps {
  /** The sentence the customer agrees to. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Link to the privacy notice (an `<a>` or the app's router link). */
  link?: ReactNode;
  /** Note under the box, for example a compact `ProvisionalNotice` « Décision provisoire ». */
  hint?: ReactNode;
  error?: string;
  disabled?: boolean;
}

/** Required consent checkbox with a privacy link slot, a hint slot and an error. */
export function ConsentField({
  label,
  checked,
  onChange,
  link,
  hint,
  error,
  disabled,
  className,
  id,
  'data-testid': testId,
}: ConsentFieldProps) {
  const errorId = useId();
  return (
    <div className={cx('kl-consent', error && 'is-error', className)} id={id} data-testid={testId}>
      <Checkbox
        label={label}
        checked={checked}
        disabled={disabled}
        aria-required="true"
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      {error && (
        <p id={errorId} className="kl-consent__error">
          <Icon name="alert" size={16} />
          {error}
        </p>
      )}
      {link && <div className="kl-consent__link">{link}</div>}
      {hint}
    </div>
  );
}
