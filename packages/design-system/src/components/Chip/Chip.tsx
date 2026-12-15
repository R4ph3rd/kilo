import { useState, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface ChipProps extends CommonProps {
  selected?: boolean;
  defaultSelected?: boolean;
  count?: number;
  onChange?: (s: boolean) => void;
  children: ReactNode;
}

export function Chip({
  selected,
  defaultSelected = false,
  count,
  onChange,
  children,
  className,
  id,
  'data-testid': testId,
}: ChipProps) {
  const [s, setS] = useState(defaultSelected);
  const on = selected ?? s;
  return (
    <button
      type="button"
      className={cx('kl-chip', className)}
      id={id}
      data-testid={testId}
      aria-pressed={on}
      onClick={() => {
        setS(!on);
        onChange?.(!on);
      }}
    >
      {on && <Icon name="check" size={16} />}
      {children}
      {count != null && <span className="kl-chip__n">{count}</span>}
    </button>
  );
}
