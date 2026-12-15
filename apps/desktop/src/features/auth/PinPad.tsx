import { Numpad } from '@kilo/design-system';
import { useEffect, useId } from 'react';
import { t } from '../../i18n';

/** Longest PIN the db accepts; the rule itself is `isValidNewPinFormat` in @kilo/db. */
export const PIN_MAX = 8;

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
