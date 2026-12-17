import type { OpeningHours } from '@kilo/design-system';

/**
 * The store hours are free text (« Mar-Sam 9h-19h »). One line per entry: the days come first,
 * the hours start at the first time or « Fermé ». Anything else is shown as days with no hours.
 */
export function parseHours(text: string): OpeningHours[] {
  return text
    .split(/\n|;/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^(.*?)[\s:]+(\d{1,2}\s?(?:h|:)\s?\d{0,2}.*|ferm[ée].*)$/i.exec(line);
      const days = m?.[1]?.trim();
      const hours = m?.[2]?.trim();
      return days && hours ? { days, hours } : { days: line, hours: '' };
    });
}

export function splitAddress(text: string): string[] {
  const lines = text
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : [];
}
