// K-ANA-011 driver: node render.mjs <specs.json> <outDir> <seed> [key,key,...] [sheetPath]
// Renders each spec with the procedural engine in the pre-installed Chromium and writes WebP files.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const [specsPath, outDir, seedArg, keysArg, sheetPath] = process.argv.slice(2);
const specs = JSON.parse(readFileSync(specsPath, 'utf8'));
const seed = parseInt(seedArg || '11', 10);
const only = keysArg && keysArg !== '-' ? new Set(keysArg.split(',')) : null;
const MAX = parseInt(process.env.PHOTO_MAX_BYTES || "40000", 10); // bytes: <= 60 KB each, <= 6 MB in total
mkdirSync(join(outDir, 'thumbs'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.setContent('<html><body style="margin:0"></body></html>');
for (const f of ['core.js', 'produce.js', 'bulk.js', 'pack.js']) await page.addScriptTag({ content: readFileSync(join(here, f), 'utf8') });
const results = [];
for (const spec of specs) {
  if (only && !only.has(spec.key)) continue;
  const r = await page.evaluate(async ({ spec, seed, MAX }) => {
    const cv = window.KP.render(spec, seed);
    let q = 0.86, url;
    for (; q > 0.3; q -= 0.04) { url = cv.toDataURL('image/webp', q); if ((url.length - 23) * 0.75 <= MAX) break; }
    const th = document.createElement('canvas'); th.width = 400; th.height = 300; const tc = th.getContext('2d'); tc.imageSmoothingQuality = 'high'; tc.drawImage(cv, 0, 0, 400, 300);
    return { full: url, thumb: th.toDataURL('image/webp', 0.8), q };
  }, { spec, seed, MAX });
  const b64 = (u) => Buffer.from(u.split(',')[1], 'base64');
  writeFileSync(join(outDir, spec.key + '.webp'), b64(r.full));
  writeFileSync(join(outDir, 'thumbs', spec.key + '.webp'), b64(r.thumb));
  results.push({ key: spec.key, q: r.q, bytes: b64(r.full).length });
  console.log(spec.key, b64(r.full).length, r.q.toFixed(2));
}
if (sheetPath) {
  const cols = parseInt(process.env.SHEET_COLS || '8', 10), cw = 240, ch = 180 + 16;
  const rows = Math.ceil(results.length / cols);
  const html = `<body style="margin:0;background:#222;font:11px sans-serif;color:#ddd"><div style="display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:4px">` +
    results.map((r) => `<div style="width:${cw}px;height:${ch}px"><img src="data:image/webp;base64,${readFileSync(join(outDir, 'thumbs', r.key + '.webp')).toString('base64')}" width="${cw}" height="180">${r.key}</div>`).join('') + '</div></body>';
  const p2 = await browser.newPage({ viewport: { width: cols * (cw + 4), height: rows * (ch + 4) } });
  await p2.setContent(html); mkdirSync(dirname(sheetPath), { recursive: true });
  await p2.screenshot({ path: sheetPath, fullPage: true });
}
await browser.close();
writeFileSync(join(outDir, '.render-report.json'), JSON.stringify(results));
