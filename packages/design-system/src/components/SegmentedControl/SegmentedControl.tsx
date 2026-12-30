import { useRef, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { useSlidingPill } from '../../internal/useSlidingPill';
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
  /** No choice possible: every option is disabled (out of the Tab order), the selection stays shown. */
  disabled?: boolean;
}

export function SegmentedControl({
  options,
  value,
  defaultValue,
  onChange,
  label,
  block,
  disabled,
  className,
  id,
  'data-testid': testId,
}: SegmentedControlProps) {
  const [v, setV] = useState(defaultValue ?? options[0]?.value);
  const cur = value ?? v;
  const ref = useRef<HTMLDivElement>(null);
  useSlidingPill(ref, 'button[aria-pressed=true]', [cur, options.length]);
  return (
    <div
      ref={ref}
      className={cx('kl-seg kl-slide', block && 'kl-block', className)}
      id={id}
      data-testid={testId}
      role="group"
      aria-label={label}
      aria-disabled={disabled || undefined}
    >
      <span className="kl-slide__pill" aria-hidden="true" />
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={cur === o.value}
          disabled={disabled}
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
