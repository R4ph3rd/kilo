/** Lower case, accents removed, spaces collapsed: « Café  Moulu » and « cafe moulu » compare equal. */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Every word of the query is found in the name, accent and case insensitive. Empty query matches nothing. */
export function matchesName(name: string, query: string): boolean {
  const words = normalizeText(query).split(' ').filter(Boolean);
  if (words.length === 0) return false;
  const hay = normalizeText(name);
  return words.every((w) => hay.includes(w));
}
