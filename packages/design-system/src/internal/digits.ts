/** Digits only: « 482 913 » and « 482-913 » both give `482913`. */
export const onlyDigits = (s: string): string => s.replace(/\D/g, '');

/** Where a code of `length` digits is cut to be read in two groups (6 digits: 3 + 3). */
export const groupAt = (length: number): number => Math.ceil(length / 2);

/** « 4 8 2 » so a screen reader says each digit, not « quatre cent quatre-vingt-deux ». */
export const spelled = (digits: string): string => digits.split('').join(' ');
