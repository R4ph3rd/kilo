// From the scenario files to the Figma structure: pages, sections, columns and rows, frame names and
// prototype links. Pure: no browser. Contract: docs/plans/figma-screens/plan.md.
/* global console */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const VIEWPORTS = {
  Till: { width: 1280, height: 800 },
  Tablet: { width: 1024, height: 768 },
  Mobile: { width: 390, height: 844 },
  Desktop: { width: 1440, height: 900 },
  Window: { width: 960, height: 640 },
};

/** The apps with screens, and the number their first page gets. */
export const APPS = { desktop: 10, store: 30, 'server-launcher': 40 };

const two = (n) => String(n).padStart(2, '0');

export const scenarioFile = (appsDir, dir) => join(appsDir, dir, 'figma/scenarios.mjs');

/** Imports the scenario files that exist; an app without one is skipped with a warning. */
export async function loadApps(appsDir, { dirs = Object.keys(APPS), warn = console.warn } = {}) {
  const out = [];
  for (const dir of dirs) {
    const file = scenarioFile(appsDir, dir);
    if (!existsSync(file)) {
      warn(`Écrans : ${file} absent, application « ${dir} » ignorée.`);
      continue;
    }
    const module = await import(pathToFileURL(file).href);
    out.push({ dir, app: module.app, start: module.start, flows: module.flows });
  }
  return out;
}

/** A preset name, or `{ name, width, height }` with a preset name: the size of the scenario wins. */
export function viewportOf(value, where) {
  const given = value && typeof value === 'object' ? value : { name: value };
  const name = Object.keys(VIEWPORTS).find(
    (v) => v.toLowerCase() === String(given.name).toLowerCase(),
  );
  if (!name) {
    throw new Error(
      `${where} : fenêtre inconnue « ${JSON.stringify(value)} » (${Object.keys(VIEWPORTS).join(', ')})`,
    );
  }
  const { width, height } = given.width && given.height ? given : VIEWPORTS[name];
  return { name, width, height };
}

function check(entry) {
  const { dir, app, start, flows } = entry;
  const fail = (message) => {
    throw new Error(`apps/${dir}/figma/scenarios.mjs : ${message}`);
  };
  if (!app || !app.id || !app.title) fail('export `app` { id, title, order } attendu');
  if (typeof start !== 'function') fail('export `start` attendu');
  if (!Array.isArray(flows)) fail('export `flows` attendu');
  const flowIds = new Set();
  for (const flow of flows) {
    if (!flow.id || !flow.title || !Array.isArray(flow.steps)) fail('flux sans id, title ou steps');
    if (flowIds.has(flow.id)) fail(`flux en double : ${flow.id}`);
    flowIds.add(flow.id);
    const ids = new Set();
    for (const step of flow.steps) {
      const where = `${flow.id}/${step.id}`;
      if (!step.id || !step.title || !step.state) fail(`${where} : id, title et state attendus`);
      if (ids.has(step.id)) fail(`étape en double : ${where}`);
      ids.add(step.id);
      if (typeof step.go !== 'function') fail(`${where} : go attendu`);
      if (!Array.isArray(step.viewports) || !step.viewports.length)
        fail(`${where} : viewports attendu`);
    }
  }
}

/**
 * Columns of a flow: consecutive steps with the same title are states of one screen (state rows).
 * `column` replaces the title in that comparison, for neighbouring screens that share a title;
 * `variantOf` moves a step under the one it names. Sub-flows are the explicit `section` names.
 */
function arrange(flow) {
  const columns = [];
  const byId = new Map();
  flow.steps.forEach((step, i) => {
    const named = byId.get(step.variantOf);
    const previous = columns.at(-1);
    let column = named;
    const key = (s) => s.column || s.title;
    if (!column && previous && key(flow.steps[previous.members.at(-1)]) === key(step))
      column = previous;
    if (!column) {
      column = { section: step.section || flow.title, members: [] };
      columns.push(column);
    }
    column.members.push(i);
    byId.set(step.id, column);
  });
  return columns;
}

/**
 * @returns {{pages, runs, links}}
 *   pages: {key, title, app, sections: {title, frames}[]}[] in Figma order;
 *   runs: one browser run per step and viewport, with the frames it draws;
 *   links: {from, to} between frame keys, `from` also naming the run whose click locates it.
 */
export function planScreens(apps) {
  apps.forEach(check);
  const pages = [];
  const runs = [];
  const links = [];
  const byStep = new Map();
  // `next.stepId`: a step of the same flow, `flowId/stepId`, or an id unique in the app.
  const stepKeys = new Map();
  for (const { app, flows } of apps) {
    for (const flow of flows) {
      for (const step of flow.steps) {
        const key = `${app.id}/${flow.id}/${step.id}`;
        stepKeys.set(key, key);
        const global = `${app.id}/*/${step.id}`;
        stepKeys.set(global, stepKeys.has(global) ? null : key);
      }
    }
  }
  const targetOf = (app, flow, stepId) =>
    stepKeys.get(`${app}/${flow}/${stepId}`) ||
    stepKeys.get(`${app}/${stepId}`) ||
    stepKeys.get(`${app}/*/${stepId}`);
  let end = 0;
  const ordered = apps
    .map((a, i) => ({ ...a, rank: a.app.order === undefined ? i : a.app.order }))
    .sort((a, b) => a.rank - b.rank);
  for (const [rank, entry] of ordered.entries()) {
    let number = Math.max(APPS[entry.dir] || 10 * (rank + 1), end + 1);
    const flows = entry.flows
      .slice()
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .filter((f) => f.steps.length);
    for (const flow of flows) {
      // A flow order from the app's first page number on is the page number itself.
      if (flow.order >= (APPS[entry.dir] || Infinity) && flow.order > end) number = flow.order;
      const alone = entry.dir === 'server-launcher' && flows.length === 1;
      const page = {
        key: `${entry.app.id}/${flow.id}`,
        title: alone
          ? `${two(number)} ${entry.app.title}`
          : `${two(number)} ${entry.app.title} — ${flow.title}`,
        app: entry.app.title,
        flow: flow.title,
        sections: [],
      };
      const sections = new Map();
      for (const column of arrange(flow)) {
        if (!sections.has(column.section)) sections.set(column.section, []);
        sections.get(column.section).push(column.members);
      }
      for (const [title, columns] of sections) {
        const frames = [];
        columns.forEach((members, col) => {
          const rows = members.map((i) => [i, 'light']);
          for (const i of members) if (flow.steps[i].dark) rows.push([i, 'dark']);
          rows.forEach(([i, theme], row) => {
            const step = flow.steps[i];
            const where = `${page.key}/${step.id}`;
            const windows = step.viewports.map((v) => viewportOf(v, where));
            windows.forEach((window, slot) => {
              const viewport = window.name;
              const suffix =
                (windows.length > 1 ? ` · ${viewport}` : '') +
                (theme === 'dark' ? ' · Sombre' : '');
              const frame = {
                key: `${where}/${viewport}/${theme}`,
                name: `${two(number)}.${two(i + 1)} ${step.title} — ${step.state}${suffix}`,
                col,
                row,
                slot,
                viewport,
                theme,
              };
              frames.push(frame);
              let run = byStep.get(`${where}/${viewport}`);
              if (!run) {
                run = {
                  id: `${where}/${viewport}`,
                  entry,
                  flow,
                  step,
                  viewport,
                  window,
                  frames: [],
                };
                byStep.set(run.id, run);
                runs.push(run);
              }
              run.frames.push(frame);
            });
          });
        });
        page.sections.push({ title, frames });
      }
      pages.push(page);
      end = number;
      number += 1;
    }
  }
  // Prototype links: same viewport and theme when the target has them, else its first ones.
  for (const run of runs) {
    if (!run.step.next) continue;
    const to = targetOf(run.entry.app.id, run.flow.id, run.step.next.stepId);
    const dest = byStep.get(`${to}/${run.viewport}`) || runs.find((r) => r.id.startsWith(`${to}/`));
    if (!dest) {
      throw new Error(`${run.id} : next.stepId inconnu « ${run.step.next.stepId} »`);
    }
    for (const from of run.frames) {
      const target = dest.frames.find((f) => f.theme === from.theme) || dest.frames[0];
      links.push({ run: run.id, from: from.key, to: target.key });
    }
  }
  return { pages, runs, links };
}
