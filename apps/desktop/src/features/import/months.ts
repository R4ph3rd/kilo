/** `YYYY-MM` to `MM/AAAA`. */
export const frMonth = (month: string): string => `${month.slice(5, 7)}/${month.slice(0, 4)}`;
