import { Numpad } from '@kilo/design-system';
import { useEffect, useId } from 'react';
import { t } from '../../i18n';

export const PIN_MIN = 6;
export const PIN_MAX = 8;

/** New and changed PINs: 6 to 8 digits. Existing shorter PINs still sign in. */
export function isNewPinValid(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_MIN},${PIN_MAX}}$`).test(pin);
}

/**
 * PIN entry on the masked design-system Numpad. The display takes focus on mount so a physical
 * keyboard works straight away; Enter calls `onSubmit`.
 */
export function PinPad({
  value,
  onChange,
  onSubmit,
  label,
}: {
  value: string;
  onChange: (pin: string) => void;
  onSubmit?: () => void;
  label?: string;
}) {
  const id = useId();
  useEffect(() => {
    document.getElementById(id)?.querySelector('output')?.focus();
  }, [id]);
  return (
    <Numpad
      id={id}
      mask
      allowDecimal={false}
      maxLength={PIN_MAX}
      label={label ?? t('auth.pin.label')}
      maskedCountLabel={(count) => t('auth.pin.maskedCount', { count })}
      deleteLabel={t('auth.pin.delete')}
      value={value}
      onChange={onChange}
      onSubmit={onSubmit}
    />
  );
}
