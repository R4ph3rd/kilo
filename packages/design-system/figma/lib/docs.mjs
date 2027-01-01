// Sections and component summaries read from docs/design-system/INDEX.md.

/** The Figma page of each INDEX.md group, in French like the rest of the file. */
export const GROUP_TITLES = {
  Foundations: 'Fondamentaux',
  Actions: 'Actions',
  Forms: 'Formulaires',
  Feedback: 'Messages et états',
  Navigation: 'Navigation',
  Checkout: 'Encaissement',
  Receiving: 'Réception',
  'Stock and traceability': 'Stock et traçabilité',
  'Pricing and labels': 'Prix et étiquettes',
  Storefront: 'Boutique en ligne',
  'Checkout, account and orders': 'Commande en ligne et compte',
  'App layout primitives': 'Mise en page',
};

export function groupTitle(name) {
  if (!GROUP_TITLES[name])
    throw new Error(
      `INDEX.md : groupe « ${name} » sans titre dans GROUP_TITLES (figma/lib/docs.mjs)`,
    );
  return `Composants — ${GROUP_TITLES[name]}`;
}

/**
 * @returns {{sections: {name, components: string[]}[], summaries: Record<string,string>,
 *   notes: Record<string,string>}}
 */
export function parseIndex(md) {
  const sections = [];
  const summaries = {};
  const notes = {};
  let current = null;
  for (const line of md.split('\n')) {
    const heading = line.match(/^## (.+)$/);
    if (heading) {
      // Task IDs in a heading are for maintainers, not for the Figma page name.
      const name = heading[1].replace(/\s*\(K-[A-Z]+-\d+[^)]*\)/g, '').trim();
      current = { name, components: [] };
      sections.push(current);
      continue;
    }
    const row = line.match(/^\|\s*`([A-Za-z0-9_]+)`\s*\|/);
    if (!row || !current) continue;
    current.components.push(row[1]);
    const cells = line.replace(/^\|\s*|\s*\|\s*$/g, '').split(/ \| /);
    const clean = (cell) => cell.replace(/\\\|/g, '|').replace(/`/g, '');
    const usage = clean(cells[cells.length - 1]);
    if (cells.length >= 4) {
      const [props, states] = [clean(cells[1]), clean(cells[2])];
      notes[row[1]] = [`Props : ${props}`, `États : ${states}`, usage].join('\n');
    }
    const sentences = usage.split(/(?<=\.) (?=[A-ZÀ-Ü«])/);
    let summary = sentences[0] || '';
    if (sentences[1] && summary.length + sentences[1].length < 300) summary += ' ' + sentences[1];
    summaries[row[1]] = summary.slice(0, 400);
  }
  return { sections: sections.filter((s) => s.components.length), summaries, notes };
}

/**
 * The released versions of CHANGELOG.md, newest first: `## [x.y.z] - date - title` and its lines,
 * a wrapped line joined to the one it continues. The unreleased section is left out.
 */
export function parseJournal(md) {
  const entries = [];
  let current = null;
  for (const line of md.split('\n')) {
    if (line.startsWith('## ')) {
      const head = line.match(/^## \[(\d+\.\d+\.\d+)\](?:\s+-\s+(.+))?$/);
      current = head ? { version: head[1], title: head[2] || '', lines: [] } : null;
      if (current) entries.push(current);
      continue;
    }
    if (!current || !line.trim()) continue;
    const text = line
      .trim()
      .replace(/^#+\s+/, '')
      .replace(/\*\*|`/g, '');
    const continued = /^\s+/.test(line) && !/^[-*]\s/.test(text) && current.lines.length;
    if (continued) current.lines[current.lines.length - 1] += ` ${text}`;
    else current.lines.push(text);
  }
  return entries;
}
