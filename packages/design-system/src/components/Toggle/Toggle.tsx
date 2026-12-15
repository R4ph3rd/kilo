import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface ToggleProps extends CommonProps {
  label: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (v: boolean) => void;
  disabled?: boolean;
}

export function Toggle({
  label,
  checked,
  defaultChecked = false,
  onChange,
  disabled,
  className,
  id,
  'data-testid': testId,
}: ToggleProps) {
  const [v, setV] = useState(defaultChecked);
  const on = checked ?? v;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      className={cx('kl-toggle', className)}
      id={id}
      data-testid={testId}
      onClick={() => {
        setV(!on);
        onChange?.(!on);
      }}
    >
      <span className="kl-toggle__track">
        <span />
      </span>
      {label}
    </button>
  );
}
