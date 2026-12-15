import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { IconButton } from '../IconButton/IconButton';

export interface QuantityStepperProps extends CommonProps {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  onChange?: (n: number) => void;
  label?: string;
}

export function QuantityStepper({
  value,
  defaultValue = 1,
  min = 0,
  max = 999,
  onChange,
  label = 'Quantité',
  className,
  id,
  'data-testid': testId,
}: QuantityStepperProps) {
  const [v, setV] = useState(defaultValue);
  const cur = value ?? v;
  const set = (n: number) => {
    n = Math.min(max, Math.max(min, n));
    setV(n);
    onChange?.(n);
  };
  return (
    <div
      className={cx('kl-qty', className)}
      id={id}
      data-testid={testId}
      role="group"
      aria-label={label}
    >
      <IconButton
        icon="minus"
        label="Diminuer"
        onClick={() => set(cur - 1)}
        disabled={cur <= min}
      />
      <output>{cur}</output>
      <IconButton
        icon="plus"
        label="Augmenter"
        onClick={() => set(cur + 1)}
        disabled={cur >= max}
      />
    </div>
  );
}
