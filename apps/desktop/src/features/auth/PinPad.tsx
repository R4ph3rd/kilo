import { Numpad } from '@kilo/design-system';
import { t } from '../../i18n';

const MASK = '•';
export const PIN_MAX = 8;

/**
 * PIN entry on the design-system Numpad with the digits masked. The Numpad is fed bullets and the
 * digit just pressed is read from the end of what it reports. No PIN is stored outside the caller.
 */
export function PinPad({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (pin: string) => void;
  label?: string;
}) {
  return (
    <Numpad
      label={label ?? t('auth.pin.label')}
      unit=""
      decimals={0}
      maxIntegerDigits={PIN_MAX}
      value={MASK.repeat(value.length)}
      onChange={(next) => {
        if (next.length < value.length) onChange(value.slice(0, next.length));
        else if (/^\d$/.test(next.slice(-1)) && value.length < PIN_MAX) {
          onChange(value + next.slice(-1));
        }
      }}
    />
  );
}
