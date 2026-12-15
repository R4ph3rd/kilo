import { useState, type KeyboardEvent } from 'react';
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
  /** Show one bullet per character, never the digits (PIN entry). Hides the unit. */
  mask?: boolean;
  /** Show the decimal comma key (default true). False keeps the grid balanced with an empty cell. */
  allowDecimal?: boolean;
  /** Maximum total characters, whatever the mode. */
  maxLength?: number;
  /** Called on Enter from the physical keyboard. */
  onSubmit?: (v: string) => void;
  /** Spoken count for the masked display, given the number of characters (already translated). Default French. */
  maskedCountLabel?: (n: number) => string;
  /** Accessible name of the delete key (already translated). Default `Effacer`. */
  deleteLabel?: string;
}

const DEFAULT_MASKED_COUNT_LABEL = (n: number): string =>
  n > 1 ? `${n} caractères saisis` : `${n} caractère saisi`;

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', 'del'] as const;

export function Numpad({
  value,
  defaultValue = '',
  onChange,
  unit = '€',
  label = 'Montant',
  decimals = 2,
  maxIntegerDigits = MAX_INPUT_INTEGER_DIGITS,
  mask = false,
  allowDecimal = true,
  maxLength,
  onSubmit,
  maskedCountLabel = DEFAULT_MASKED_COUNT_LABEL,
  deleteLabel = 'Effacer',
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
    if (k === ',' && (!allowDecimal || cur.includes(','))) return;
    if (maxLength !== undefined && cur.length >= maxLength) return;
    if (cur.includes(',') && (cur.split(',')[1] ?? '').length >= decimals) return;
    if (!cur.includes(',') && k !== ',' && cur.length >= maxIntegerDigits) return;
    set(k === ',' && !cur ? '0,' : cur + k);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = (e.target as HTMLElement).tagName === 'BUTTON';
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
    else if ((e.key === ',' || e.key === '.') && allowDecimal) press(',');
    else if (e.key === 'Enter' && onSubmit && !onButton) onSubmit(cur);
    else return;
    e.preventDefault();
  };
  const outLabel = mask ? `${label}, ${maskedCountLabel(cur.length)}` : label;
  return (
    <div className={cx('kl-pad', className)} id={id} data-testid={testId} onKeyDown={onKeyDown}>
      <output className="kl-pad__out" aria-label={outLabel} tabIndex={0}>
        <small>{label}</small>
        <b>{mask ? '•'.repeat(cur.length) || '\u00a0' : `${cur || '0'} ${unit}`}</b>
      </output>
      <div className="kl-pad__keys">
        {KEYS.map((k) =>
          k === ',' && !allowDecimal ? (
            <span key={k} aria-hidden="true" />
          ) : (
            <button
              type="button"
              key={k}
              onClick={() => press(k)}
              aria-label={k === 'del' ? deleteLabel : k}
            >
              {k === 'del' ? <Icon name="delete" size={24} /> : k}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
