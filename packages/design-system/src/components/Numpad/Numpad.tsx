import { useId, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { groupAt, onlyDigits, spelled } from '../../internal/digits';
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
  /**
   * Code entry (join code): that many digits, shown in two groups with a dash per missing digit, no
   * unit, no comma, pasting accepted. Overrides `unit`, `decimals`, `allowDecimal`, `maxLength`,
   * `maxIntegerDigits` and `mask`.
   */
  codeLength?: number;
  /** Spoken content of a code display (already translated). Default French. */
  codeValueLabel?: (digits: string, length: number) => string;
  /** What is wrong and what to do (« Code incorrect. Vérifiez la caisse principale. »). */
  error?: string;
  /** Keys and physical keyboard ignored, for example while the code is checked. */
  disabled?: boolean;
}

const DEFAULT_CODE_VALUE_LABEL = (digits: string, length: number): string =>
  `${digits ? `${spelled(digits)}, ` : ''}${digits.length} ${digits.length > 1 ? 'chiffres' : 'chiffre'} sur ${length}`;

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
  codeLength,
  codeValueLabel = DEFAULT_CODE_VALUE_LABEL,
  error,
  disabled,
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
  const code = codeLength !== undefined;
  const decimal = allowDecimal && !code;
  const limit = codeLength ?? maxLength;
  const errorId = useId();
  const press = (k: string) => {
    if (disabled) return;
    if (k === 'del') return set(cur.slice(0, -1));
    if (k === ',' && (!decimal || cur.includes(','))) return;
    if (limit !== undefined && cur.length >= limit) return;
    if (cur.includes(',') && (cur.split(',')[1] ?? '').length >= decimals) return;
    if (!code && !cur.includes(',') && k !== ',' && cur.length >= maxIntegerDigits) return;
    set(k === ',' && !cur ? '0,' : cur + k);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = (e.target as HTMLElement).tagName === 'BUTTON';
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
    else if ((e.key === ',' || e.key === '.') && decimal) press(',');
    else if (e.key === 'Enter' && onSubmit && !onButton && !disabled) onSubmit(cur);
    else return;
    e.preventDefault();
  };
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (!code || disabled) return;
    const pasted = onlyDigits(e.clipboardData.getData('text')).slice(0, codeLength);
    if (!pasted) return;
    e.preventDefault();
    set(pasted);
  };
  const outLabel = code
    ? `${label}, ${codeValueLabel(cur, codeLength)}`
    : mask
      ? `${label}, ${maskedCountLabel(cur.length)}`
      : label;
  const slots = code ? cur.padEnd(codeLength, '–').slice(0, codeLength) : '';
  const cut = groupAt(slots.length);
  return (
    <div
      className={cx('kl-pad', error && 'is-error', className)}
      id={id}
      data-testid={testId}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
    >
      <output
        className="kl-pad__out"
        aria-label={outLabel}
        aria-describedby={error ? errorId : undefined}
        tabIndex={0}
      >
        <small>{label}</small>
        {code ? (
          <b className="kl-pad__code">
            <span>{slots.slice(0, cut)}</span>
            <span>{slots.slice(cut)}</span>
          </b>
        ) : (
          <b>{mask ? '•'.repeat(cur.length) || '\u00a0' : `${cur || '0'} ${unit}`}</b>
        )}
      </output>
      {error && (
        <p className="kl-pad__error" id={errorId} role="alert">
          <Icon name="alert" size={16} />
          {error}
        </p>
      )}
      <div className="kl-pad__keys">
        {KEYS.map((k) =>
          k === ',' && !decimal ? (
            <span key={k} aria-hidden="true" />
          ) : (
            <button
              type="button"
              key={k}
              onClick={() => press(k)}
              disabled={disabled}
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
