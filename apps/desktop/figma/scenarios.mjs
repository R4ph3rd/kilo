// Figma scenarios of the till (plan docs/plans/figma-screens). Inventory, in French:
// docs/design-system/screens/desktop.md (written from this file by `node figma/inventory.mjs`).
// `start` builds the till itself and needs no database: every server answer is simulated.
import { setBaseURL } from './lib/env.mjs';
import { build, serve } from './lib/server.mjs';
import { FLOWS } from './flows/index.mjs';
import { link } from './flows/links.mjs';

export const app = { id: 'desktop', title: 'Caisse', order: 10 };

export async function start(ctx = {}) {
  build();
  const server = await serve();
  setBaseURL(server.baseURL);
  ctx.baseURL = server.baseURL;
  return server;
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

/** Each main step gets its own Figma column, even when its neighbour has the same title. */
const column = (step) => (step.variantOf ? step : { ...step, column: step.id });

const linked = new Map(link(FLOWS.flatMap((f) => f.steps)).map((s) => [s.id, s]));

export const flows = FLOWS.map((f, i) => ({
  ...f,
  order: i + 1,
  steps: mainFirst(f.steps.map((s) => linked.get(s.id))).map(column),
}));
