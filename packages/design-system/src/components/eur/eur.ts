/**
 * Format an amount as French euros: 1 234,50 EUR style, with non-breaking spaces.
 * Display only; money is stored as integer micro-euros elsewhere.
 */
export const eur = (n: number): string =>
  Number(n)
    .toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .replace(/\u202f/g, '\u00a0') + '\u00a0€';
