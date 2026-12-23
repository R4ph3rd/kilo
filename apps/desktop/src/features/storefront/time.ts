// Europe/Paris wall-clock fields <-> UTC ISO 8601 (banner and offer periods). Integer maths, no
// dependency; the Intl database knows summer and winter time.
const PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function fields(ms: number): { date: string; time: string; asUtc: number } {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const date = `${p['year']}-${p['month']}-${p['day']}`;
  const time = `${p['hour']}:${p['minute']}`;
  const asUtc = Date.UTC(
    Number(p['year']),
    Number(p['month']) - 1,
    Number(p['day']),
    Number(p['hour']),
    Number(p['minute']),
  );
  return { date, time, asUtc };
}

/** `YYYY-MM-DD` and `HH:MM` in Europe/Paris of a UTC ISO timestamp. */
export function parisFields(iso: string): { date: string; time: string } {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return { date: '', time: '' };
  const { date, time } = fields(ms);
  return { date, time };
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^(\d{2}):(\d{2})$/;

/** UTC ISO timestamp of a Paris wall-clock date and time, or null when either is invalid. */
export function parisToUtc(date: string, time: string): string | null {
  const d = DATE.exec(date);
  const h = TIME.exec(time);
  if (!d || !h) return null;
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(h[1]), Number(h[2]));
  if (Number.isNaN(wall) || Number(h[1]) > 23 || Number(h[2]) > 59) return null;
  // The offset at the wanted instant: the wall clock shown at `wall - offset` must be `wall`.
  let guess = wall - (fields(wall).asUtc - wall);
  guess = wall - (fields(guess).asUtc - guess);
  if (fields(guess).asUtc !== wall) return null; // a wall time that does not exist (spring gap)
  return new Date(guess).toISOString();
}
