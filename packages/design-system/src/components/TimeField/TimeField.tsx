import { useState, type FocusEvent, type InputHTMLAttributes } from 'react';
import { TextField } from '../TextField/TextField';
import { completeTime, isTime, maskTime } from './time';

export interface TimeFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'onChange' | 'inputMode' | 'min' | 'max'
> {
  label: string;
  /** 24-hour `HH:MM`. Empty string: nothing typed. While typing it can be partial. */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Message shown after leaving the field with something that is not a time. */
  invalidLabel?: string;
}

/**
 * Time of day in 24-hour `HH:MM`, whatever the browser locale (native `type="time"` shows AM/PM in
 * an English browser). A text input with the numeric keypad: the colon is added while typing.
 */
export function TimeField({
  value,
  onChange,
  error,
  invalidLabel = 'Heure au format HH:MM, par exemple 18:30',
  onBlur,
  onFocus,
  ...p
}: TimeFieldProps) {
  const [editing, setEditing] = useState(false);
  const invalid = !editing && value !== '' && !isTime(value);
  const message = error || (invalid ? invalidLabel : undefined);
  return (
    <TextField
      placeholder="HH:MM"
      autoComplete="off"
      {...p}
      {...(message ? { error: message } : {})}
      type="text"
      inputMode="numeric"
      value={value}
      onChange={(e) => onChange(maskTime(e.target.value))}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        setEditing(true);
        onFocus?.(e);
      }}
      onBlur={(e: FocusEvent<HTMLInputElement>) => {
        setEditing(false);
        const done = completeTime(value);
        if (done !== value) onChange(done);
        onBlur?.(e);
      }}
    />
  );
}
