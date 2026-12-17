import type { InputHTMLAttributes } from 'react';
import { TextField } from '../TextField/TextField';

export interface DateTimeFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> {
  label: string;
  /** Local date and time, `YYYY-MM-DDTHH:mm`. Empty string: nothing chosen. */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Same format as `value`. */
  min?: string;
  max?: string;
}

/** Date and time in one field (native picker), same chrome as `TextField`. The value is a local string, no time zone. */
export function DateTimeField({ value, onChange, ...p }: DateTimeFieldProps) {
  return (
    <TextField
      {...p}
      type="datetime-local"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
