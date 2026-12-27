// Minimal reader of pnpm-lock.yaml (lockfile 9), enough to ship exactly the locked versions of one
// workspace project (server package, K-PLT-149). No YAML dependency: the generated file is regular.
// It throws on anything it does not understand rather than guessing.

const unquote = (s) => s.replace(/^'(.*)'$/, '$1');

/** Top level section `name:` as a list of `{ key, text }` blocks (two-space indented keys). */
function blocks(lock, name) {
  const start = lock.indexOf(`\n${name}:\n`);
  if (start < 0) throw new Error(`pnpm-lock.yaml: no "${name}" section`);
  const rest = lock.slice(start + name.length + 3);
  const end = rest.search(/^\S/m);
  return (end < 0 ? rest : rest.slice(0, end))
    .split(/^(?= {2}\S)/m)
    .filter((text) => text.trim() !== '')
    .map((text) => {
      const m = /^ {2}(.+?):(?: \{\})?\n/.exec(`${text.trimEnd()}\n`);
      if (!m) throw new Error(`pnpm-lock.yaml: unreadable entry in "${name}": ${text}`);
      return { key: unquote(m[1]), text: `${text.trimEnd()}\n` };
    });
}

const normalize = (lock) => lock.replace(/\r\n/g, '\n');

/** `dependencies` and `optionalDependencies` of an importer: `[name, version]` pairs. */
function importerDependencies(text) {
  const found = [];
  let wanted = false;
  let name;
  for (const line of text.split('\n')) {
    let m;
    if ((m = /^ {4}(\S+):/.exec(line))) {
      wanted = m[1] === 'dependencies' || m[1] === 'optionalDependencies';
    } else if (wanted && (m = /^ {6}(\S+):$/.exec(line))) name = unquote(m[1]);
    else if (wanted && (m = /^ {8}version: (.+)$/.exec(line))) found.push([name, unquote(m[1])]);
  }
  return found;
}

/** `name@version` key of a dependency; an aliased version already carries its own name. */
const snapshotKey = (name, version) =>
  /^(@[^/]+\/)?[^@(]+@/.test(version) ? version : `${name}@${version}`;

/**
 * What `importer` (e.g. `apps/server`) needs in production: the workspace projects it links to
 * (itself included) and the locked `name@version` of every registry package.
 */
export function productionClosure(lockText, importer) {
  const lock = normalize(lockText);
  const importers = new Map(blocks(lock, 'importers').map((b) => [b.key, b.text]));
  const snapshots = new Map(blocks(lock, 'snapshots').map((b) => [b.key, b.text]));
  const projects = new Set();
  const seen = new Set();
  const packages = new Set();

  const visitSnapshot = (key) => {
    if (seen.has(key)) return;
    seen.add(key);
    const text = snapshots.get(key);
    if (text === undefined) throw new Error(`pnpm-lock.yaml: no snapshot for ${key}`);
    packages.add(key.replace(/\(.*$/, ''));
    let wanted = false;
    for (const line of text.split('\n')) {
      let m;
      if ((m = /^ {4}(\S+):/.exec(line))) {
        wanted = m[1] === 'dependencies' || m[1] === 'optionalDependencies';
      } else if (wanted && (m = /^ {6}(\S+): (.+)$/.exec(line))) {
        visitSnapshot(snapshotKey(unquote(m[1]), unquote(m[2])));
      }
    }
  };

  const visitProject = (path) => {
    if (projects.has(path)) return;
    const text = importers.get(path);
    if (text === undefined) throw new Error(`pnpm-lock.yaml: no importer ${path}`);
    projects.add(path);
    for (const [name, version] of importerDependencies(text)) {
      if (version.startsWith('link:')) {
        const parts = path.split('/');
        for (const part of version.slice('link:'.length).split('/')) {
          if (part === '..') parts.pop();
          else if (part !== '.') parts.push(part);
        }
        visitProject(parts.join('/'));
      } else visitSnapshot(snapshotKey(name, version));
    }
  };

  visitProject(importer);
  return { projects: [...projects], packages };
}

/**
 * The lockfile with only the `projects` importers (without devDependencies) and an empty root:
 * `pnpm install --frozen-lockfile` on it installs their production tree and nothing else.
 */
export function productionLockfile(lockText, projects) {
  const lock = normalize(lockText);
  const kept = blocks(lock, 'importers')
    .filter((b) => projects.includes(b.key))
    .map((b) => b.text.replace(/^ {4}devDependencies:\n(?: {6}.*\n)*/m, ''));
  const head = lock.slice(0, lock.indexOf('\nimporters:\n'));
  const tail = lock.slice(lock.indexOf('\npackages:\n'));
  return `${head}\nimporters:\n\n  .: {}\n\n${kept.join('\n')}${tail}`;
}
