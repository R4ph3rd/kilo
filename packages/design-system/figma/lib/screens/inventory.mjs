// The inventories (docs/design-system/screens/*.md) against the scenarios: every step and every
// transition they list must be a screen. Also the coverage of each flow. Pure: no browser.
import { transitionsOf } from './plan.mjs';

/** The inventory of each app directory. */
export const INVENTORIES = {
  desktop: 'desktop.md',
  store: 'store.md',
  'server-launcher': 'launcher.md',
};

const codes = (text) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

/**
 * Reads both shapes: a table (`| 30.01 | name | \`id\` | sources | \`next\` |`) and a list
 * (`**01.01 name** (\`id\`)`, `- Suite : \`click\` vers 01.02`, `- Retour : …`, then
 * `- État « x » — name (\`id\`)` with its own indented « Suite » and « Retour » lines).
 * @returns {{steps: string[], transitions: {from: string, to: string}[]}}
 */
export function parseInventory(md) {
  const steps = [];
  const numbers = new Map();
  const found = [];
  let main = null;
  let variant = null;
  for (const line of md.split('\n')) {
    const row = line.match(/^\|\s*(\d+\.\d+)\s*\|/);
    const head = line.match(/^\*\*(\d+\.\d+) .*\(`([^`]+)`\)\s*$/);
    const state = line.match(/^- État «.*?»[^(]*\(`([^`]+)`\)/);
    const link = line.match(/^(\s*)- (?:Suite|Retour) : .* vers (\S+)\s*$/);
    if (row) {
      const cells = line.split('|').map((c) => c.trim());
      const [id] = codes(cells[3] || '');
      if (!id) continue;
      steps.push(id);
      numbers.set(row[1], id);
      for (const to of codes(cells[5] || '')) found.push({ from: id, to });
    } else if (head) {
      main = head[2];
      variant = null;
      steps.push(main);
      numbers.set(head[1], main);
    } else if (state) {
      variant = state[1];
      steps.push(variant);
    } else if (link) {
      const from = link[1] ? variant : main;
      if (from) found.push({ from, to: codes(link[2])[0] || link[2] });
    }
  }
  const transitions = found.map(({ from, to }) => ({ from, to: numbers.get(to) || to }));
  return { steps, transitions };
}

/** What an inventory lists and the plan of its app does not draw, as readable lines. */
export function checkInventory(plan, dir, md) {
  const own = plan.runs.filter((run) => run.entry.dir === dir);
  const stepOf = new Map(
    plan.runs.flatMap((run) => run.frames.map((frame) => [frame.key, run.step.id])),
  );
  const drawn = new Set(own.map((run) => run.step.id));
  const linked = new Set(
    plan.links.map((link) => `${stepOf.get(link.from)}>${stepOf.get(link.to)}`),
  );
  const { steps, transitions } = parseInventory(md);
  if (!steps.length) return [`${INVENTORIES[dir]} : aucun écran lu`];
  const problems = steps
    .filter((id) => !drawn.has(id))
    .map((id) => `${INVENTORIES[dir]} : écran « ${id} » sans scénario`);
  for (const { from, to } of transitions) {
    if (drawn.has(from) && drawn.has(to) && linked.has(`${from}>${to}`)) continue;
    problems.push(`${INVENTORIES[dir]} : transition « ${from} » vers « ${to} » sans écran`);
  }
  return problems;
}

/**
 * Per flow: steps (columns), states, transitions, and the steps no transition enters or leaves,
 * which break the flow in presentation mode.
 */
export function flowCoverage(plan) {
  const stepOf = new Map(
    plan.runs.flatMap((run) => run.frames.map((frame) => [frame.key, run.step.id])),
  );
  const touched = new Set(
    plan.links.flatMap((link) => [stepOf.get(link.from), stepOf.get(link.to)]),
  );
  return plan.pages.map((page) => {
    const runs = plan.runs.filter((run) => `${run.entry.app.id}/${run.flow.id}` === page.key);
    const alone = [...new Set(runs.map((run) => run.step))].filter(
      (step) => !step.variantOf && !touched.has(step.id) && !transitionsOf(step).length,
    );
    return {
      key: page.key,
      title: page.title,
      journey: page.journey,
      ...page.coverage,
      alone: alone.map((step) => step.id),
    };
  });
}
