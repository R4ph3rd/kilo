const PARIS_DAY = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** JJ/MM/AAAA in Europe/Paris from a UTC ISO instant. */
export function frDate(iso: string): string {
  return PARIS_DAY.format(new Date(iso));
}
