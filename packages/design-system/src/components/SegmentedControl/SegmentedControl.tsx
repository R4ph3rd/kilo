import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface SegmentedOption {
  value: string;
  label: string;
  icon?: IconName;
}

export interface SegmentedControlProps extends CommonProps {
  options: SegmentedOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  label: string;
  block?: boolean;
}

export function SegmentedControl({
  options,
  value,
  defaultValue,
  onChange,
  label,
  block,
  className,
  id,
  'data-testid': testId,
}: SegmentedControlProps) {
  const [v, setV] = useState(defaultValue ?? options[0]?.value);
  const cur = value ?? v;
  return (
    <div
      className={cx('kl-seg', block && 'kl-block', className)}
      id={id}
      data-testid={testId}
      role="group"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={cur === o.value}
          onClick={() => {
            setV(o.value);
            onChange?.(o.value);
          }}
        >
          {o.icon && <Icon name={o.icon} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
