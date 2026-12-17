import type { OpeningHours } from '@kilo/design-system';

const WEEK = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];

/** Position of the first weekday named in `days` (« Mar-Sam » is 1), so the list starts on Lundi. */
function weekRank(days: string): number {
  const first = days
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .match(/[a-z]+/)?.[0];
  const i = first ? WEEK.findIndex((d) => first.startsWith(d)) : -1;
  return i < 0 ? WEEK.length : i;
}

const capitalise = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * The store hours are free text. The pilot server writes « Lun 14h-19h, Mar-Sam 9h30-19h30, Dim fermé »;
 * lines separated by a line break or « ; » are accepted too. Each entry is the days, then the hours (a time
 * or « fermé »). Entries are shown in week order, Lundi first; anything else keeps its place at the end.
 */
export function parseHours(text: string): OpeningHours[] {
  return text
    .split(/\n|;|,/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const m = /^(.*?)[\s:]+(\d{1,2}\s?(?:h|:)\s?\d{0,2}.*|ferm[ée].*)$/i.exec(line);
      const days = m?.[1]?.trim();
      const hours = m?.[2]?.trim();
      const entry = days && hours ? { days, hours: capitalise(hours) } : { days: line, hours: '' };
      return { entry, rank: weekRank(entry.days), index };
    })
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((e) => e.entry);
}

export function splitAddress(text: string): string[] {
  return text
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}
