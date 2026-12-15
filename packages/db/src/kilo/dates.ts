const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const cache = new Map<string, string>();

/** Calendar day (YYYY-MM-DD) of an ISO timestamp in Europe/Paris. Date-only input is returned as is. */
export function parisDay(iso: string): string {
  if (iso.length === 10) return iso;
  const key = iso.slice(0, 13);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const d = new Date(iso);
  const day = Number.isNaN(d.getTime()) ? iso.slice(0, 10) : fmt.format(d);
  if (cache.size > 50_000) cache.clear();
  cache.set(key, day);
  return day;
}

/** Whole days from `from` to `to` (YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/** YYYY-MM-DD plus `n` days. */
export function addDays(day: string, n: number): string {
  const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** ISO 8601 week of a calendar day (YYYY-MM-DD), as `YYYY-Www` (weeks start on Monday). */
export function isoWeek(day: string): string {
  const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  const d = new Date(t);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow + 3); // the Thursday of this week
  const year = d.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = 1 + Math.floor((d.getTime() - jan1) / 86_400_000 / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}
