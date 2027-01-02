// How check.mjs recognises on the page each app component a step says it shows.
const has = (selector) => async (page) => (await page.locator(selector).count()) > 0;

export const markers = {
  App: has('[data-testid="state-badge"]'),
  CopyRow: has('[data-testid$="-value"]'),
  SetupToken: has('[data-testid="token-field"]'),
};
