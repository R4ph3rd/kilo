// @vitest-environment node
/* global process */
// The scenario runner on the fixture app, in a real Chromium; skipped where there is none.
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { afterAll, describe, expect, it } from 'vitest';
import { buildScreens } from '../lib/screens/build.mjs';
import { captureScreens } from '../lib/screens/capture.mjs';
import { loadApps, planScreens } from '../lib/screens/plan.mjs';
import { data, tokens } from './screensFixture.mjs';

const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
const browser = await chromium.launch(executablePath ? { executablePath } : {}).catch(() => null);
afterAll(() => browser && browser.close());

describe.skipIf(!browser)('scenario runner', () => {
  it('captures the fixture app and matches its components', async () => {
    const apps = await loadApps(join(import.meta.dirname, 'fixtures/apps'), { warn: () => {} });
    const plan = planScreens(apps);
    const { shots, failures } = await captureScreens(browser, plan.runs, {
      executablePath,
      log: () => {},
    });
    expect(failures).toEqual([]);
    const screens = buildScreens(plan, shots, data, tokens);
    expect(screens.index).toMatchObject([{ title: '10 Caisse — Vente', frames: 5 }]);
    const { nodes } = screens.chunks[0];
    const instances = nodes.filter((n) => n.t === 'C');
    expect(new Set(instances.map((n) => n.of))).toEqual(new Set(['Button']));
    // The fixture's banner draws an icon no component has: it stays a frame, with its reason.
    expect(screens.ecarts.map((e) => e.value)).toContainEqual(expect.stringMatching(/^Banner : /));
    expect(instances.some((n) => (n.o || []).some((o) => o.t === 'Encaisser'))).toBe(true);
    expect(nodes.some((n) => n.n === 'div')).toBe(false);
    const [first] = screens.chunks[0].pages[0].sections[0].frames;
    expect(first.link.path.length).toBeGreaterThan(0);
  }, 60000);
});
