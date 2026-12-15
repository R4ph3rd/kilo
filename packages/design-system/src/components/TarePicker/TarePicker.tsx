import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface TareContainer {
  id: string;
  label: string;
  tare: string;
}

export interface TarePickerProps extends CommonProps {
  containers: TareContainer[];
  value?: string;
  onChange?: (id: string) => void;
}

export function TarePicker({
  containers,
  value,
  onChange,
  className,
  id,
  'data-testid': testId,
}: TarePickerProps) {
  const [v, setV] = useState(value ?? containers[0]?.id);
  return (
    <div
      className={cx('kl-tare', className)}
      id={id}
      data-testid={testId}
      role="radiogroup"
      aria-label="Contenant"
    >
      {containers.map((c) => (
        <button
          type="button"
          role="radio"
          aria-checked={v === c.id}
          key={c.id}
          onClick={() => {
            setV(c.id);
            onChange?.(c.id);
          }}
        >
          <b>{c.label}</b>
          <small>{c.tare}</small>
        </button>
      ))}
    </div>
  );
}
