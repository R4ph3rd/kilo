/** 24-hour `HH:MM`, 00:00 to 23:59. */
export const isTime = (value: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Shapes what is typed into `HH:MM`. Accepts « 930 », « 9h30 », « 09:30 ». */
export function maskTime(raw: string): string {
  const separator = /[:h.]/i.exec(raw);
  if (separator) {
    const hours = raw.slice(0, separator.index).replace(/\D/g, '').slice(0, 2);
    const minutes = raw
      .slice(separator.index + 1)
      .replace(/\D/g, '')
      .slice(0, 2);
    return `${minutes === '' && hours.length === 1 ? '0' : ''}${hours}:${minutes}`;
  }
  let digits = raw.replace(/\D/g, '');
  // An hour cannot start with 3 to 9: « 9 » is 09.
  if (/^[3-9]/.test(digits)) digits = `0${digits}`;
  digits = digits.slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

/** On leaving the field: an hour alone is a full hour, a one digit hour is padded. */
export function completeTime(value: string): string {
  const hour = /^(\d{1,2}):?$/.exec(value);
  const full = hour ? `${hour[1]!.padStart(2, '0')}:00` : value.replace(/^(\d):(\d\d)$/, '0$1:$2');
  return isTime(full) ? full : value;
}
