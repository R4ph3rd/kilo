// Sections and component summaries read from docs/design-system/INDEX.md.

/** @returns {{sections: {name, components: string[]}[], summaries: Record<string,string>}} */
export function parseIndex(md) {
  const sections = [];
  const summaries = {};
  let current = null;
  for (const line of md.split('\n')) {
    const heading = line.match(/^## (.+)$/);
    if (heading) {
      current = { name: heading[1].trim(), components: [] };
      sections.push(current);
      continue;
    }
    const row = line.match(/^\|\s*`([A-Za-z0-9_]+)`\s*\|/);
    if (!row || !current) continue;
    current.components.push(row[1]);
    const cells = line.replace(/^\|\s*|\s*\|\s*$/g, '').split(/ \| /);
    const notes = cells[cells.length - 1].replace(/\\\|/g, '|').replace(/`/g, '');
    const sentences = notes.split(/(?<=\.) (?=[A-ZÀ-Ü«])/);
    let summary = sentences[0] || '';
    if (sentences[1] && summary.length + sentences[1].length < 300) summary += ' ' + sentences[1];
    summaries[row[1]] = summary.slice(0, 400);
  }
  return { sections: sections.filter((s) => s.components.length), summaries };
}
