import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { MAX_INPUT_INTEGER_DIGITS } from '../eur/eur';
import { Icon } from '../Icon/Icon';

export interface NumpadProps extends CommonProps {
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  unit?: string;
  label?: string;
  /** Maximum digits after the decimal comma. */
  decimals?: number;
  /** Maximum digits before the decimal comma (default 9). */
  maxIntegerDigits?: number;
}

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', 'del'] as const;

export function Numpad({
  value,
  defaultValue = '',
  onChange,
  unit = '€',
  label = 'Montant',
  decimals = 2,
  maxIntegerDigits = MAX_INPUT_INTEGER_DIGITS,
  className,
  id,
  'data-testid': testId,
}: NumpadProps) {
  const [v, setV] = useState(defaultValue);
  const cur = value ?? v;
  const set = (n: string) => {
    setV(n);
    onChange?.(n);
  };
  const press = (k: string) => {
    if (k === 'del') return set(cur.slice(0, -1));
    if (k === ',' && cur.includes(',')) return;
    if (cur.includes(',') && (cur.split(',')[1] ?? '').length >= decimals) return;
    if (!cur.includes(',') && k !== ',' && cur.length >= maxIntegerDigits) return;
    set(k === ',' && !cur ? '0,' : cur + k);
  };
  return (
    <div className={cx('kl-pad', className)} id={id} data-testid={testId}>
      <output className="kl-pad__out" aria-label={label}>
        <small>{label}</small>
        <b>
          {cur || '0'} {unit}
        </b>
      </output>
      <div className="kl-pad__keys">
        {KEYS.map((k) => (
          <button
            type="button"
            key={k}
            onClick={() => press(k)}
            aria-label={k === 'del' ? 'Effacer' : k}
          >
            {k === 'del' ? <Icon name="delete" size={24} /> : k}
          </button>
        ))}
      </div>
    </div>
  );
}
