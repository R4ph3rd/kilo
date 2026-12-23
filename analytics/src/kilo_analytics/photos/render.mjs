// K-ANA-012 driver: node render.mjs <outDir> <key,key,...|-> [sheetPath]
// Draws each key with shapes.js in the pre-installed Chromium, centres it (longest side 480 px of 600, measured on
// the real pixels) and writes a 600x600 WebP with a transparent background plus a 200x200 thumb.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const [outDir, keysArg, sheetPath] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 600, height: 600 } });
await page.setContent('<html><body style="margin:0;background:transparent"><div id="host" style="width:600px;height:600px"></div></body></html>');
await page.addScriptTag({ content: readFileSync(join(here, 'shapes.js'), 'utf8') });
const allKeys = await page.evaluate(() => window.KS.keys());
const keys = keysArg && keysArg !== '-' ? keysArg.split(',') : allKeys;
mkdirSync(join(outDir, 'thumbs'), { recursive: true });
const FIT = 480;

// pixel bounds of an svg string (alpha > 8), measured on a 600x600 canvas
async function bounds(svg) {
  return page.evaluate(async (svg) => {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement('canvas'); c.width = 600; c.height = 600; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 600, 600); const d = x.getImageData(0, 0, 600, 600).data;
    let x0 = 600, y0 = 600, x1 = -1, y1 = -1;
    for (let y = 0; y < 600; y++) for (let xx = 0; xx < 600; xx++) if (d[(y * 600 + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return [x0, y0, x1 + 1, y1 + 1];
  }, svg);
}
// the drawings live on a canvas larger than the visible area (viewBox -300..900) so nothing is cut before measuring
const wide = (svg) => svg.replace('viewBox="0 0 600 600" width="600" height="600"', 'viewBox="-600 -600 1800 1800" width="600" height="600"');
async function fitted(key) {
  const raw = await page.evaluate((k) => window.KS.svg(k), key);
  const b = await bounds(wide(raw)); // coarse pass on the wide canvas (1 px = 3 drawing units)
  const [x0, y0, x1, y1] = [-600 + b[0] * 3, -600 + b[1] * 3, -600 + b[2] * 3, -600 + b[3] * 3];
  const k = FIT / Math.max(x1 - x0, y1 - y0), tx = 300 - ((x0 + x1) / 2) * k, ty = 300 - ((y0 + y1) / 2) * k;
  const pass1 = raw.replace('<g id="subject">', `<g id="subject" transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${k.toFixed(4)})">`);
  const b2 = await bounds(pass1); // fine pass at 1 px = 1 unit: correct scale and centre
  const cx = (b2[0] + b2[2]) / 2, cy = (b2[1] + b2[3]) / 2, k2 = FIT / Math.max(b2[2] - b2[0], b2[3] - b2[1]);
  return raw.replace('<g id="subject">', `<g id="subject" transform="translate(300 300) scale(${k2.toFixed(4)}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)}) translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${k.toFixed(4)})">`);
}
// WebP with alpha (lossy colour, lossless alpha) from the svg, as small as needed to fit MAX bytes
async function webp(svg, size, max) {
  return page.evaluate(async ({ svg, size, max }) => {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('width="600" height="600"', `width="${size}" height="${size}"`)); await img.decode();
    const c = document.createElement('canvas'); c.width = size; c.height = size; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, size, size);
    const d = x.getImageData(0, 0, size, size).data, corner = [0, size - 1, (size - 1) * size, size * size - 1].map((i) => d[i * 4 + 3]);
    let q = 0.92, url; for (; q > 0.4; q -= 0.02) { url = c.toDataURL('image/webp', q); if ((url.length - 23) * 0.75 <= max) break; }
    return { url, q, corner };
  }, { svg, size, max });
}
const results = [];
for (const key of keys) {
  const svg = await fitted(key);
  const full = await webp(svg, 600, 52000), thumb = await webp(svg, 200, 12000);
  if (full.corner.some((a) => a !== 0) || thumb.corner.some((a) => a !== 0)) throw new Error(key + ': corner not transparent');
  const b64 = (u) => Buffer.from(u.split(',')[1], 'base64');
  const fb = b64(full.url);
  writeFileSync(join(outDir, key + '.webp'), fb);
  writeFileSync(join(outDir, 'thumbs', key + '.webp'), b64(thumb.url));
  results.push({ key, bytes: fb.length });
  console.log(key, fb.length, full.q.toFixed(2));
}
if (sheetPath) {
  const cols = parseInt(process.env.SHEET_COLS || '9', 10), cw = 200;
  const cell = (r, bg) => `<div style="width:${cw}px;background:${bg};position:relative"><img src="data:image/webp;base64,${readFileSync(join(outDir, 'thumbs', r.key + '.webp')).toString('base64')}" width="${cw}" height="${cw}" style="display:block"><span style="position:absolute;left:3px;bottom:2px;font:11px sans-serif;color:#222;background:#fffc;padding:0 3px">${r.key}</span></div>`;
  const chk = 'conic-gradient(#d8d8d8 25%,#fff 0 50%,#d8d8d8 0 75%,#fff 0) 0 0/20px 20px';
  const grid = (bg) => `<div style="display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:3px;margin-bottom:10px">${results.map((r) => cell(r, bg)).join('')}</div>`;
  const rows = Math.ceil(results.length / cols);
  const html = `<body style="margin:0;background:#888">${grid(chk)}${grid('#e6f0dc')}</body>`;
  const p2 = await browser.newPage({ viewport: { width: cols * (cw + 3), height: 2 * rows * (cw + 3) + 30 } });
  await p2.setContent(html); mkdirSync(dirname(sheetPath), { recursive: true });
  await p2.screenshot({ path: sheetPath, fullPage: true });
}
await browser.close();
