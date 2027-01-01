// Figma scenarios of the till (plan docs/plans/figma-screens). Inventory, in French:
// docs/design-system/screens/desktop.md (written from this file by `node figma/inventory.mjs`).
// `start` builds the till itself and needs no database: every server answer is simulated.
import { setBaseURL } from './lib/env.mjs';
import { build, serve } from './lib/server.mjs';
import { FLOWS } from './flows/index.mjs';

export const app = { id: 'desktop', title: 'Caisse', order: 10 };

export async function start(ctx = {}) {
  build();
  const server = await serve();
  setBaseURL(server.baseURL);
  ctx.baseURL = server.baseURL;
  return server;
}

/**
 * The generator stacks consecutive steps with the same title as state rows of one screen. Here only
 * `variantOf` does that: two neighbouring main steps of one screen get titles that differ by an
 * invisible character (U+200B), so that each keeps its own column and the title reads the same.
 */
function columns(steps) {
  const all = [];
  const byId = new Map();
  return steps.map((step) => {
    let column = byId.get(step.variantOf);
    let { title } = step;
    if (!column) {
      if (all.at(-1)?.at(-1).title === title) title += '\u200b';
      column = [];
      all.push(column);
    }
    const out = { ...step, title };
    column.push(out);
    byId.set(step.id, column);
    return out;
  });
}

/** A state declared before its main step (the spinner before the result) moves right after it. */
function mainFirst(steps) {
  const out = [];
  const waiting = [];
  const put = (step) => {
    out.push(step);
    for (const w of waiting.filter((x) => x.variantOf === step.id)) {
      waiting.splice(waiting.indexOf(w), 1);
      put(w);
    }
  };
  for (const step of steps) {
    if (step.variantOf && !out.some((s) => s.id === step.variantOf)) waiting.push(step);
    else put(step);
  }
  return [...out, ...waiting];
}

export const flows = FLOWS.map((f, i) => ({
  ...f,
  order: i + 1,
  steps: columns(mainFirst(f.steps)),
}));
