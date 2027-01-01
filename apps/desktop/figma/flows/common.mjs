// Step factory shared by the flow files.
import { scrollTop, settle } from '../lib/env.mjs';

export const VIEWPORTS = {
  caisse: { name: 'Caisse', width: 1280, height: 800 },
  tablette: { name: 'Tablette', width: 1024, height: 768 },
  mobile: { name: 'Mobile', width: 390, height: 844 },
};
export const CAISSE = [VIEWPORTS.caisse];
export const BOTH = [VIEWPORTS.caisse, VIEWPORTS.tablette];
export const MOBILE = [VIEWPORTS.mobile];

/**
 * A flow. `add(id, title, state, go, opts)` appends a step. Options: `section` (sub-flow, kept
 * for the following steps), `viewports`, `dark`, `variantOf` (id of the main step this one is a
 * state variation of), `next` ({ stepId, click }), `source`, `reveal` (selector scrolled into view).
 */
export function flow(id, title, source, build) {
  const steps = [];
  let section = title;
  const add = (stepId, screen, state, go, opts = {}) => {
    section = opts.section ?? section;
    const { reveal, ...rest } = opts;
    steps.push({
      viewports: CAISSE,
      source,
      ...rest,
      id: `${id}.${stepId}`,
      title: screen,
      state,
      section,
      ...(rest.next ? { next: { ...rest.next, stepId: `${id}.${rest.next.stepId}` } } : {}),
      ...(rest.variantOf ? { variantOf: `${id}.${rest.variantOf}` } : {}),
      go: async (page, ctx) => {
        await go(page, ctx);
        await settle(page);
        await scrollTop(page);
        if (reveal) {
          await page.locator(reveal).first().scrollIntoViewIfNeeded();
          await settle(page);
        }
      },
    });
  };
  build(add);
  return { id, title, steps };
}

/** Runs the preparation of `base`, then the extra actions. */
export const then =
  (base, ...actions) =>
  async (page, ctx) => {
    await base(page, ctx);
    for (const a of actions) await a(page, ctx);
  };

export const btn = (name) => `role=button[name="${name}"]`;
export const btnRe = (re) => `role=button[name=/${re}/]`;
