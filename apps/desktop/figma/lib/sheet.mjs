/* global console, process */
// `node figma/lib/sheet.mjs <flow> [run]`: one contact sheet of a flow's screenshots, to review.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { OUT } from './run.mjs';

const [flow, name = 'run1', out = join(OUT, `sheet-${flow}`)] = process.argv.slice(2);
const dir = join(OUT, name);
const files = readdirSync(dir).filter((f) => f.startsWith(`${flow}.`) && f.endsWith('.png'));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1600, height: 100 } });
for (let i = 0, n = 1; i < files.length; i += 16, n++) {
  const cells = files
    .slice(i, i + 16)
    .map(
      (f) =>
        `<figure><img src="data:image/png;base64,${readFileSync(join(dir, f)).toString('base64')}"><figcaption>${f.replace('.png', '')}</figcaption></figure>`,
    );
  await page.setContent(
    `<style>body{margin:0;display:grid;grid-template-columns:repeat(4,400px);background:#c0c;font:12px sans-serif}figure{margin:0;border:2px solid #c0c;background:#fff}img{width:396px;height:250px;object-fit:contain;display:block}</style>${cells.join('')}`,
  );
  await page.screenshot({ path: `${out}-${n}.png`, fullPage: true });
  console.log(`${out}-${n}.png`);
}
await browser.close();
