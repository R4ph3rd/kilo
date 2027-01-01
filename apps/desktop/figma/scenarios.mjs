// Figma scenarios of the till (plan docs/plans/figma-screens). Inventory, in French:
// docs/design-system/screens/desktop.md (written from this file by `node figma/inventory.mjs`).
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

export const flows = FLOWS.map((f, i) => ({ ...f, order: i + 1 }));
