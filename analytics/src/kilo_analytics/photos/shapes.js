// K-ANA-012 simple produce illustrations: one SVG per key, drawn on a 600x600 canvas, light from the top left.
// Runs inside Chromium (window.KS). No external asset. Every drawing is later centred and scaled so that its
// longest side is 480 px (80 % of the square) by render.mjs, so the whole set shares one framing.
(function () {
const KS = (window.KS = {});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hsl = (c, a = 1, dl = 0, dh = 0, ds = 0) => `hsla(${(c[0] + dh + 360) % 360},${clamp(c[1] + ds, 0, 100)}%,${clamp(c[2] + dl, 2, 98)}%,${a})`;
const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const f1 = (n) => Math.round(n * 10) / 10;
const rad = (d) => (d * Math.PI) / 180;

const BROWN = [28, 45, 28], GREEN = [112, 48, 34], LEAF = [108, 50, 38];

class Svg {
  constructor(key) { this.d = []; this.b = []; this.n = 0; this.R = mulberry(hash(key)); }
  id(p) { return p + ++this.n; }
  // volume overlay: white glow top left, darker rim bottom right. Same light direction everywhere.
  shade(strength = 1) {
    const id = this.id('sh');
    this.d.push(`<radialGradient id="${id}" cx=".36" cy=".3" r=".82" fx=".34" fy=".26"><stop offset="0" stop-color="#fff" stop-opacity="${0.34 * strength}"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${0.3 * strength}"/></radialGradient>`);
    return `url(#${id})`;
  }
  lin(stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1, user = false) {
    const id = this.id('ln');
    this.d.push(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${user ? ' gradientUnits="userSpaceOnUse"' : ''}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`);
    return `url(#${id})`;
  }
  rg(stops, cx = 0.5, cy = 0.5, r = 0.5, fx, fy) {
    const id = this.id('rg');
    this.d.push(`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" fx="${fx ?? cx}" fy="${fy ?? cy}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`);
    return `url(#${id})`;
  }
  clip(d) { const id = this.id('cp'); this.d.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return id; }
  add(s) { this.b.push(s); }
  // filled shape with volume; extra = svg drawn inside the silhouette (clipped), over the base fill and under the shading
  solid(d, fill, extra = '', o = {}) {
    const cid = extra ? this.clip(d) : null;
    this.add(`<path d="${d}" fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 4}" stroke-linejoin="round"` : ''}/>`);
    if (extra) this.add(`<g clip-path="url(#${cid})">${extra}</g>`);
    if (o.shade !== 0) this.add(`<path d="${d}" fill="${this.shade(o.shade ?? 1)}"/>`);
  }
  glow(cx, cy, rx, ry, col, a = 0.5, rot = 0) {
    const id = this.id('gl');
    this.d.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${col}" stop-opacity="${a}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`);
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})" fill="url(#${id})"/>`;
  }
  hl(cx, cy, rx, ry, rot = -35, a = 0.55) { this.add(this.glow(cx, cy, rx, ry, '#fff', a, rot)); }
  svg() { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600"><defs>${this.d.join('')}</defs><g id="subject">${this.b.join('')}</g></svg>`; }
}

// ---- small parts ------------------------------------------------------------------------------------------------
// pointed leaf from (x,y), length len, half width wid, rotation ang (deg, 0 = pointing right)
function leafPath(len, wid, bulge = 0.42) {
  return `M0 0 C${f1(len * 0.15)} ${f1(-wid * 0.9)} ${f1(len * bulge * 1.6)} ${f1(-wid * 1.1)} ${f1(len)} 0 C${f1(len * bulge * 1.6)} ${f1(wid * 1.1)} ${f1(len * 0.15)} ${f1(wid * 0.9)} 0 0Z`;
}
function leaf(s, x, y, len, wid, ang, col = LEAF, o = {}) {
  const g = s.lin([[0, hsl(col, 1, 9)], [1, hsl(col, 1, -9)]], 0, 0, 0, 1);
  const vein = o.vein === false ? '' : `<path d="M${f1(len * 0.04)} 0 L${f1(len * 0.9)} 0" stroke="${hsl(col, 0.55, 22)}" stroke-width="${Math.max(2, wid * 0.09)}" stroke-linecap="round" fill="none"/>`;
  s.add(`<g transform="translate(${x} ${y}) rotate(${ang})"><path d="${o.d || leafPath(len, wid, o.bulge)}" fill="${g}"/>${vein}</g>`);
}
// serrated leaf outline
function serrated(len, wid, teeth, amp, round = 0.5) {
  const pts = [], N = teeth * 2, m = 40;
  const prof = (t) => wid * Math.pow(Math.sin(Math.PI * Math.pow(t, round)), 0.9);
  for (let i = 0; i <= m; i++) { const t = i / m; pts.push([len * t, -(prof(t) + (i % 2 ? amp : 0) * Math.sin(Math.PI * t))]); }
  for (let i = m; i >= 0; i--) { const t = i / m; pts.push([len * t, prof(t) + (i % 2 ? amp : 0) * Math.sin(Math.PI * t)]); }
  void N;
  return 'M' + pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join('L') + 'Z';
}
function stem(s, d, w = 12, col = BROWN) { s.add(`<path d="${d}" fill="none" stroke="${hsl(col)}" stroke-width="${w}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${hsl(col, 0.5, 22)}" stroke-width="${w * 0.3}" stroke-linecap="round" transform="translate(-${w * 0.18} 0)"/>`); }
function calyx(s, x, y, n, len, wid, col = [100, 45, 36], spread = 150) {
  for (let i = 0; i < n; i++) leaf(s, x, y, len, wid, -90 - spread / 2 + (spread * i) / (n - 1) + (i % 2 ? 6 : -6), col, { vein: false });
  s.add(`<circle cx="${x}" cy="${y}" r="${wid * 0.55}" fill="${hsl(col, 1, -10)}"/>`);
}
function dots(s, d, n, col, a, r0, r1, bbox) {
  const R = s.R; let out = '';
  for (let i = 0; i < n; i++) { const x = bbox[0] + R() * (bbox[2] - bbox[0]), y = bbox[1] + R() * (bbox[3] - bbox[1]); out += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r0 + R() * (r1 - r0))}" fill="${col}" opacity="${a}"/>`; }
  return out;
}

// ---- drawings by family -------------------------------------------------------------------------------------------
const APPLE = 'M300 172 C335 122 470 114 498 250 C520 365 445 500 362 505 C335 508 322 494 300 494 C278 494 265 508 238 505 C155 500 80 365 102 250 C130 114 265 122 300 172Z';
function apple(s, p) {
  const ex = s.glow(430, 430, 170, 120, hsl(p.alt, 1), 0.55, -20) + s.glow(190, 260, 120, 90, hsl(p.alt2 || p.col, 1, 8), 0.5);
  s.solid(APPLE, hsl(p.col), ex);
  s.add(s.glow(300, 178, 70, 30, '#000', 0.35));
  s.hl(200, 235, 55, 95, -25, 0.5);
  stem(s, 'M300 178 C298 150 306 120 322 96', 13);
  leaf(s, 316, 128, 120, 36, -32, LEAF);
}
const PEAR = 'M300 118 C340 118 356 170 366 216 C382 262 452 300 456 392 C460 472 392 522 300 522 C208 522 140 472 144 392 C148 300 218 262 234 216 C244 170 260 118 300 118Z';
function pear(s, p) {
  s.add('<g transform="rotate(8 300 320)">');
  s.solid(PEAR, hsl(p.col), s.glow(400, 440, 140, 110, hsl(p.alt), 0.5, -20) + dots(s, '', 60, hsl(BROWN, 1, 5), 0.35, 1.5, 3, [170, 300, 430, 500]));
  s.hl(215, 380, 38, 90, -10, 0.5);
  stem(s, 'M300 122 C298 90 304 66 318 44', 12);
  leaf(s, 312, 90, 105, 30, -28, LEAF);
  s.add('</g>');
}
const STONE = 'M300 138 C380 104 500 170 500 300 C500 420 410 505 300 505 C190 505 100 420 100 300 C100 170 220 104 300 138Z';
function stone(s, p) {
  let ex = s.glow(420, 340, 170, 190, hsl(p.blush), p.blushA ?? 0.65, 0) + s.glow(190, 250, 110, 100, hsl(p.col, 1, 10), 0.5);
  if (p.bloom) ex += s.glow(230, 230, 190, 150, '#cfd8f2', 0.34);
  if (p.speck) ex += dots(s, '', 90, hsl(p.blush, 1, -6), 0.3, 2, 4, [110, 150, 490, 480]);
  s.solid(STONE, hsl(p.col), ex);
  s.add(`<path d="M300 140 C340 230 345 380 300 503" fill="none" stroke="${hsl(p.col, 0.45, -24)}" stroke-width="7" stroke-linecap="round"/><path d="M312 150 C352 240 355 380 312 495" fill="none" stroke="${hsl(p.col, 0.35, 14)}" stroke-width="4" stroke-linecap="round"/>`);
  s.hl(195, 235, 52, 88, -28, 0.45);
  stem(s, 'M300 140 C300 118 306 100 318 84', 11);
  leaf(s, 312, 112, 110, 32, -34, LEAF);
}
function citrus(s, p) {
  const rx = p.rx || 205, ry = p.ry || 200, cx = 300, cy = 310;
  const d = `M${cx - rx} ${cy} A${rx} ${ry} 0 1 1 ${cx + rx} ${cy} A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`;
  const tex = dots(s, '', 150, hsl(p.col, 1, -14), 0.3, 1.6, 3, [cx - rx, cy - ry, cx + rx, cy + ry]) + dots(s, '', 70, hsl(p.col, 1, 14), 0.3, 1.5, 2.6, [cx - rx, cy - ry, cx + rx, cy + ry]);
  s.solid(d, hsl(p.col), s.glow(cx + rx * 0.4, cy + ry * 0.45, rx * 0.8, ry * 0.7, hsl(p.col, 1, -12), 0.5) + tex);
  s.hl(cx - rx * 0.42, cy - ry * 0.4, rx * 0.2, ry * 0.34, -40, 0.5);
  s.add(`<ellipse cx="${cx}" cy="${cy - ry + 8}" rx="19" ry="11" fill="${hsl(BROWN, 1, 4)}"/>`);
  if (p.calyx) calyx(s, cx, cy - ry + 10, 5, 50, 14, LEAF, 140);
  leaf(s, cx + 6, cy - ry + 4, 130, 38, -30, LEAF);
}
function lemon(s, p) {
  const d = 'M60 300 C60 290 82 284 104 278 C128 192 215 122 300 122 C385 122 472 192 496 278 C518 284 540 290 540 300 C540 310 518 316 496 322 C472 408 385 478 300 478 C215 478 128 408 104 322 C82 316 60 310 60 300Z';
  s.add(`<g transform="rotate(${p.rot ?? -22} 300 300)${p.sx ? ` translate(300 300) scale(${p.sx} 1) translate(-300 -300)` : ''}">`);
  const tex = dots(s, '', 160, hsl(p.col, 1, -14), 0.28, 1.6, 3, [100, 130, 500, 470]) + dots(s, '', 80, hsl(p.col, 1, 14), 0.3, 1.5, 2.6, [100, 130, 500, 470]);
  s.solid(d, hsl(p.col), s.glow(380, 400, 200, 100, hsl(p.col, 1, -12), 0.5) + tex);
  s.hl(220, 200, 90, 40, -15, 0.5);
  s.add('</g>');
  leaf(s, 150, 240, 120, 36, -150, LEAF);
}
function banana(s) {
  const body = 'M118 150 C100 360 300 540 520 430 C540 424 548 408 538 396 C520 394 505 398 488 402 C340 430 235 330 205 160 C200 140 130 130 118 150Z';
  const one = (dx, dy, k) => {
    s.add(`<g transform="translate(${dx} ${dy})">`);
    s.solid(body, s.lin([[0, hsl([52, 90, 66])], [0.55, hsl([49, 88, 56])], [1, hsl([44, 86, 44])]], 0, 0, 0.7, 1), `<path d="M165 150 C180 330 300 450 500 420" fill="none" stroke="${hsl([48, 70, 40], 0.35)}" stroke-width="5"/><path d="M130 190 C140 350 290 505 500 425" fill="none" stroke="${hsl([55, 95, 82], 0.45)}" stroke-width="14" stroke-linecap="round"/>`, { shade: 0.8 });
    s.add(`<path d="M520 430 C540 424 548 408 538 396 C528 396 518 398 510 402Z" fill="${hsl([28, 40, 22])}"/><path d="M118 150 C122 118 150 96 170 96 C196 96 206 128 205 160 C190 140 130 130 118 150Z" fill="${hsl([86, 30, 38])}"/>`);
    s.add('</g>');
  };
  one(70, -60); one(25, -30); one(-20, 5);
}
function strawberry(s) {
  const d = 'M300 530 C250 510 120 392 105 282 C95 200 160 160 230 175 C265 182 285 170 300 178 C315 170 335 182 370 175 C440 160 505 200 495 282 C480 392 350 510 300 530Z';
  let seeds = '';
  const rows = 11;
  for (let r = 0; r < rows; r++) {
    const y = 235 + r * 24, hw = y < 300 ? 150 : 150 * Math.max(0, (525 - y) / 225), n = Math.max(1, Math.floor(hw / 26));
    for (let i = -n; i <= n; i++) { const x = 300 + (i + (r % 2 ? 0.5 : 0)) * 50 * (hw / 150 / Math.max(n / 5.5, 0.01) > 0 ? 1 : 1) * Math.min(1, hw / 150 + 0.0); if (Math.abs(x - 300) < hw) seeds += `<ellipse cx="${f1(x)}" cy="${y}" rx="4.5" ry="7" fill="${hsl([48, 80, 72])}"/><ellipse cx="${f1(x - 1.5)}" cy="${y + 2}" rx="5" ry="7.5" fill="${hsl([352, 70, 24], 0.45)}" transform="translate(1.5 -1)"/>`; }
  }
  s.solid(d, hsl([354, 78, 47]), s.glow(420, 400, 150, 130, hsl([350, 80, 30]), 0.55) + seeds);
  s.hl(190, 255, 40, 70, -20, 0.45);
  calyx(s, 300, 188, 7, 90, 24, [112, 48, 36], 170);
  stem(s, 'M300 190 C298 160 304 140 312 120', 12, [100, 40, 30]);
}
function cherries(s) {
  const cs = [[190, 410], [330, 445], [445, 360]], top = [330, 105];
  const R = 92;
  cs.forEach(([x, y]) => s.add(`<path d="M${x} ${y - R + 14} C${x + 10} ${y - 190} ${top[0] - 40} ${top[1] + 120} ${top[0]} ${top[1]}" fill="none" stroke="${hsl([88, 38, 34])}" stroke-width="9" stroke-linecap="round"/>`));
  leaf(s, top[0], top[1] + 2, 150, 42, -20, LEAF);
  cs.forEach(([x, y]) => {
    const d = `M${x - R} ${y} A${R} ${R * 0.96} 0 1 1 ${x + R} ${y} A${R} ${R * 0.96} 0 1 1 ${x - R} ${y}Z`;
    s.solid(d, hsl([350, 78, 33]), s.glow(x + R * 0.4, y + R * 0.5, R, R * 0.7, hsl([350, 80, 18]), 0.5) + s.glow(x, y - R * 0.88, 28, 14, '#000', 0.4));
    s.hl(x - R * 0.38, y - R * 0.38, R * 0.2, R * 0.34, -40, 0.6);
  });
}
function grapes(s, p) {
  const rows = [4, 5, 5, 4, 4, 3, 2, 1], R = 36, pts = [];
  rows.forEach((n, ri) => { for (let i = 0; i < n; i++) pts.push([300 + (i - (n - 1) / 2) * 70 + (s.R() - 0.5) * 6, 200 + ri * 56 + (s.R() - 0.5) * 6]); });
  stem(s, 'M300 210 C300 160 292 130 280 100', 14);
  leaf(s, 292, 140, 190, 56, -50, LEAF);
  for (let i = pts.length - 1; i >= 0; i--) {
    const [x, y] = pts[i], d = `M${x - R} ${y} A${R} ${R} 0 1 1 ${x + R} ${y} A${R} ${R} 0 1 1 ${x - R} ${y}Z`;
    s.solid(d, hsl(p.col, 1, (s.R() - 0.5) * 6), s.glow(x + 14, y + 16, R, R * 0.7, hsl(p.col, 1, -14), 0.5));
    s.hl(x - R * 0.35, y - R * 0.38, R * 0.22, R * 0.3, -40, 0.65);
  }
}
function melon(s) {
  const cx = 300, cy = 320, r = 215, d = `M${cx - r} ${cy} A${r} ${r} 0 1 1 ${cx + r} ${cy} A${r} ${r} 0 1 1 ${cx - r} ${cy}Z`;
  let net = '';
  for (const k of [60, 125, 180]) net += `<ellipse cx="300" cy="${cy}" rx="${k}" ry="${r}" fill="none" stroke="${hsl([95, 30, 52], 0.45)}" stroke-width="7"/>`;
  const R = s.R; for (let i = 0; i < 60; i++) { const x = 100 + R() * 400, y = 110 + R() * 420; net += `<path d="M${f1(x)} ${f1(y)} q${f1(R() * 50 - 25)} ${f1(R() * 50 - 25)} ${f1(R() * 70 - 35)} ${f1(R() * 70 - 35)}" fill="none" stroke="${hsl([40, 40, 82], 0.5)}" stroke-width="3.5" stroke-linecap="round"/>`; }
  s.solid(d, hsl([46, 60, 62]), s.glow(430, 440, 170, 140, hsl([38, 55, 44]), 0.5) + net);
  s.hl(205, 230, 50, 85, -30, 0.45);
  s.add(`<ellipse cx="300" cy="${cy - r + 4}" rx="22" ry="12" fill="${hsl(BROWN, 1, 6)}"/>`);
  stem(s, `M300 ${cy - r + 4} C300 ${cy - r - 20} 306 ${cy - r - 34} 316 ${cy - r - 46}`, 14);
}
function watermelon(s) {
  const ax = 300, ay = 505, a = 40, sec = (r) => { const t = rad(a), x1 = ax - r * Math.sin(t), x2 = ax + r * Math.sin(t), y = ay - r * Math.cos(t); return `M${ax} ${ay} L${f1(x1)} ${f1(y)} A${r} ${r} 0 0 1 ${f1(x2)} ${f1(y)}Z`; };
  s.solid(sec(470), hsl([128, 45, 28]), '', { shade: 0.7 });
  s.add(`<path d="${sec(448)}" fill="${hsl([100, 40, 88])}"/>`);
  const fl = sec(425);
  let seeds = '';
  [[225, 245, 20], [300, 215, 0], [372, 245, -20], [255, 330, 15], [345, 330, -15], [300, 300, 0], [300, 390, 0], [262, 420, 10], [338, 420, -10], [215, 330, 25], [385, 330, -25]].forEach(([x, y, r]) => { seeds += `<ellipse cx="${x}" cy="${y + 60}" rx="9" ry="16" fill="#241a18" transform="rotate(${r} ${x} ${y + 60})"/><ellipse cx="${x - 3}" cy="${y + 54}" rx="2.5" ry="6" fill="#fff" opacity=".25"/>`; });
  s.solid(fl, s.rg([[0, hsl([352, 78, 46])], [0.6, hsl([354, 80, 56])], [1, hsl([356, 82, 63])]], 0.5, 1, 0.95, 0.5, 1), seeds, { shade: 0.55 });
}
function fig(s) {
  const d = 'M300 112 C330 112 340 142 345 172 C400 232 490 300 480 402 C470 482 400 522 300 522 C200 522 130 482 120 402 C110 300 200 232 255 172 C260 142 270 112 300 112Z';
  let st = ''; for (const x of [-90, -40, 10, 60, 110]) st += `<path d="M${300 + x} 190 C${300 + x * 2.2} 300 ${300 + x * 2.3} 420 ${300 + x * 1.2} 520" fill="none" stroke="${hsl([300, 25, 46], 0.35)}" stroke-width="10"/>`;
  s.solid(d, s.lin([[0, hsl([100, 30, 40])], [0.28, hsl([310, 32, 32])], [1, hsl([285, 38, 22])]]), st + s.glow(420, 440, 140, 100, '#12060f', 0.4));
  s.hl(215, 355, 34, 80, 10, 0.4);
  s.add(`<ellipse cx="300" cy="506" rx="18" ry="9" fill="${hsl([300, 30, 14])}"/>`);
  stem(s, 'M300 118 C300 96 306 84 312 70', 14, [90, 28, 32]);
}
function pineapple(s) {
  // crown behind
  [[-60, 70, 22], [-35, 85, 24], [-12, 100, 26], [12, 100, 26], [35, 85, 24], [60, 70, 22], [-85, 55, 20], [85, 55, 20]].forEach(([a, len, w], i) => leaf(s, 300, 230, len * 2.4, w, -90 + a * 0.9, i % 2 ? [112, 42, 30] : [100, 48, 38], { vein: false, bulge: 0.35 }));
  const d = 'M300 212 C400 212 458 300 456 392 C454 480 390 540 300 540 C210 540 146 480 144 392 C142 300 200 212 300 212Z';
  let lat = '';
  for (let k = -9; k <= 9; k++) lat += `<path d="M${300 + k * 36 - 260} 150 L${300 + k * 36 + 260} 650" stroke="${hsl([30, 70, 24], 0.55)}" stroke-width="3.5"/><path d="M${300 + k * 36 + 260} 150 L${300 + k * 36 - 260} 650" stroke="${hsl([30, 70, 24], 0.55)}" stroke-width="3.5"/>`;
  let dt = ''; for (let r = 0; r < 9; r++) for (let c = -4; c <= 4; c++) dt += `<circle cx="${300 + c * 50 + (r % 2 ? 0 : 25)}" cy="${255 + r * 38}" r="4" fill="${hsl([28, 70, 30])}" opacity=".6"/>`;
  s.solid(d, s.lin([[0, hsl([44, 90, 58])], [1, hsl([36, 88, 44])]]), lat + dt);
  s.hl(210, 340, 36, 90, -5, 0.4);
}
function halfFruit(s, p) {
  const d = 'M300 92 C362 92 394 172 402 232 C412 284 470 336 470 414 C470 494 400 534 300 534 C200 534 130 494 130 414 C130 336 188 284 198 232 C206 172 238 92 300 92Z';
  s.add(`<g transform="translate(300 320) rotate(${p.rot || 0}) scale(${p.sx || 1} ${p.sy || 1}) translate(-300 -320)">`);
  s.solid(d, hsl(p.skin), '', { shade: 0.9 });
  const inner = `translate(300 330) scale(.9) translate(-300 -330)`;
  s.add(`<g transform="${inner}"><path d="${d}" fill="${s.rg([[0, hsl(p.flesh0)], [0.55, hsl(p.flesh1)], [1, hsl(p.flesh2)]], 0.5, 0.72, 0.62)}"/></g>`);
  if (p.pit) {
    s.add(`<circle cx="300" cy="400" r="80" fill="${s.rg([[0, hsl([26, 60, 44])], [1, hsl([20, 62, 24])]], 0.38, 0.3, 0.8)}"/>`);
    s.hl(272, 372, 22, 30, -30, 0.6);
  } else {
    s.add(`<path d="M300 170 C340 230 395 300 395 400 C395 470 350 500 300 500 C250 500 205 470 205 400 C205 300 260 230 300 170Z" fill="${hsl(p.cavity)}" opacity=".8"/>`);
    const R = s.R; for (let i = 0; i < 38; i++) { const a = R() * 6.28, rr = Math.sqrt(R()) * 80, x = 300 + Math.cos(a) * rr * 0.95, y = 405 + Math.sin(a) * rr * 1.0; s.add(`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="9" ry="12" fill="#1c1210" transform="rotate(${f1(R() * 180)} ${f1(x)} ${f1(y)})"/><ellipse cx="${f1(x - 3)}" cy="${f1(y - 4)}" rx="2.4" ry="3.6" fill="#fff" opacity=".35"/>`); }
  }
  s.add('</g>');
}
function kiwi(s) {
  const fuzz = (cx, cy, rx, ry) => { let o = ''; const R = s.R; for (let i = 0; i < 160; i++) { const a = R() * 6.28, rr = Math.sqrt(R()); const x = cx + Math.cos(a) * rr * rx, y = cy + Math.sin(a) * rr * ry; o += `<path d="M${f1(x)} ${f1(y)} l${f1(R() * 8 - 4)} ${f1(R() * 8 - 4)}" stroke="${hsl([26, 40, R() > 0.5 ? 24 : 44])}" stroke-width="2.5" stroke-linecap="round" opacity=".6"/>`; } return o; };
  const whole = `M120 330 A180 150 0 1 1 480 330 A180 150 0 1 1 120 330Z`;
  s.add('<g transform="translate(-95 -70) rotate(-18 300 330)">');
  s.solid(whole.replace(/ /g, ' '), hsl([30, 42, 36]), fuzz(300, 330, 180, 150) + s.glow(380, 410, 200, 100, '#2a1608', 0.35));
  s.add('</g>');
  const cx = 335, cy = 355, r = 185;
  s.add(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${hsl([30, 42, 34])}"/>`);
  s.add(`<circle cx="${cx}" cy="${cy}" r="${r - 14}" fill="${s.rg([[0, hsl([78, 62, 66])], [0.45, hsl([92, 58, 50])], [1, hsl([100, 55, 38])]], 0.5, 0.5, 0.5)}"/>`);
  let rays = ''; for (let i = 0; i < 44; i++) { const a = (i / 44) * 6.28; rays += `<path d="M${f1(cx + Math.cos(a) * 52)} ${f1(cy + Math.sin(a) * 60)} L${f1(cx + Math.cos(a) * 150)} ${f1(cy + Math.sin(a) * 150)}" stroke="${hsl([70, 70, 74], 0.35)}" stroke-width="3"/>`; }
  s.add(rays);
  s.add(`<ellipse cx="${cx}" cy="${cy}" rx="48" ry="58" fill="${hsl([66, 40, 92])}"/>`);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28, x = cx + Math.cos(a) * 80, y = cy + Math.sin(a) * 88; s.add(`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="4.2" ry="7" fill="#1d1a14" transform="rotate(${f1((a * 180) / Math.PI + 90)} ${f1(x)} ${f1(y)})"/>`); }
  s.add(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${s.shade(0.7)}"/>`);
}
function pomegranate(s) {
  const cx = 300, cy = 330, r = 205, d = `M${cx - r} ${cy} A${r} ${r * 0.96} 0 1 1 ${cx + r} ${cy} A${r} ${r * 0.96} 0 1 1 ${cx - r} ${cy}Z`;
  s.solid(d, hsl([354, 72, 40]), s.glow(430, 440, 160, 120, hsl([350, 70, 22]), 0.55) + s.glow(210, 270, 120, 110, hsl([8, 80, 56]), 0.5) + s.glow(430, 250, 60, 90, hsl([30, 60, 50]), 0.25));
  s.hl(205, 240, 46, 80, -30, 0.45);
  s.add(`<path d="M232 148 L246 100 L272 134 L300 90 L328 134 L354 100 L368 148 C340 160 260 160 232 148Z" fill="${s.lin([[0, hsl([354, 55, 38])], [1, hsl([350, 60, 24])]])}"/>`);
}
function tomatoDraw(s, x, y, r, col) {
  const d = `M${x - r} ${y} C${x - r} ${y - r * 0.8} ${x - r * 0.45} ${y - r * 0.9} ${x} ${y - r * 0.78} C${x + r * 0.45} ${y - r * 0.9} ${x + r} ${y - r * 0.8} ${x + r} ${y} C${x + r} ${y + r * 0.7} ${x + r * 0.5} ${y + r * 0.92} ${x} ${y + r * 0.92} C${x - r * 0.5} ${y + r * 0.92} ${x - r} ${y + r * 0.7} ${x - r} ${y}Z`;
  s.solid(d, hsl(col), s.glow(x + r * 0.4, y + r * 0.4, r, r * 0.7, hsl(col, 1, -14), 0.5));
  s.hl(x - r * 0.4, y - r * 0.38, r * 0.2, r * 0.32, -35, 0.55);
  calyx(s, x, y - r * 0.74, 6, r * 0.5, r * 0.15, [112, 48, 34], 180);
}
function tomatoCherry(s) {
  const t = [[185, 360, 95], [330, 410, 98], [400, 250, 90]];
  const hub = [300, 110];
  s.add(`<path d="M120 210 C200 120 300 100 ${hub[0]} ${hub[1]} C400 120 480 90 520 70" fill="none" stroke="${hsl([100, 40, 34])}" stroke-width="12" stroke-linecap="round"/>`);
  t.forEach(([x, y, r]) => s.add(`<path d="M${x} ${y - r * 0.8} C${x} ${y - r * 1.2} ${x + (x > 300 ? -30 : 30)} ${hub[1] + 60} ${hub[0] + (x - 300) * 0.2} ${hub[1]}" fill="none" stroke="${hsl([100, 40, 34])}" stroke-width="8" stroke-linecap="round"/>`));
  leaf(s, 480, 90, 90, 26, -10, LEAF);
  t.forEach(([x, y, r]) => tomatoDraw(s, x, y, r, [4, 78, 46]));
}
function tomatoVine(s) {
  s.add(`<path d="M100 160 C200 90 330 80 520 130" fill="none" stroke="${hsl([100, 40, 34])}" stroke-width="13" stroke-linecap="round"/>`);
  const t = [[170, 330, 98], [320, 380, 108], [455, 300, 92], [250, 180, 80]];
  t.forEach(([x, y, r], i) => s.add(`<path d="M${x} ${y - r * 0.8} C${x} ${y - r * 1.4} ${[130, 250, 470, 250][i]} 140 ${[150, 250, 470, 250][i]} ${[165, 100, 125, 100][i] + 10}" fill="none" stroke="${hsl([100, 40, 34])}" stroke-width="8" stroke-linecap="round"/>`));
  t.slice(3).concat(t.slice(0, 3)).forEach(([x, y, r]) => tomatoDraw(s, x, y, r, [4, 80, 47]));
  leaf(s, 110, 160, 90, 26, -150, LEAF);
}
function rootVeg(s, p) {
  const bulb = (dx, dy, k, rot) => {
    s.add(`<g transform="translate(${dx} ${dy}) rotate(${rot} 300 380) translate(300 380) scale(${k}) translate(-300 -380)">`);
    const rx = p.rx, ry = p.ry, cy = 380;
    // leaves
    for (const [a, len] of p.leaves) leaf(s, 300, cy - ry * 0.7, len, p.lw || 40, -90 + a, p.leaf, { vein: true });
    for (const [a, len] of p.leaves) s.add(`<path d="M300 ${cy - ry * 0.7} L${f1(300 + Math.cos(rad(-90 + a)) * len * 0.4)} ${f1(cy - ry * 0.7 + Math.sin(rad(-90 + a)) * len * 0.4)}" stroke="${hsl(p.stemCol || p.leaf)}" stroke-width="10" stroke-linecap="round"/>`);
    // tail
    s.add(`<path d="M${300 - p.tw} ${cy + ry * 0.8} C${300 - p.tw * 0.4} ${cy + ry * 1.1} ${300 - 2} ${cy + ry * 1.2} ${300 + 8} ${cy + ry * 1.3 + p.tl} C${300 + 6} ${cy + ry * 1.1} ${300 + p.tw * 0.6} ${cy + ry} ${300 + p.tw} ${cy + ry * 0.8}Z" fill="${hsl(p.tail)}"/>`);
    const d = `M${300 - rx} ${cy} C${300 - rx} ${cy - ry * 1.05} ${300 + rx} ${cy - ry * 1.05} ${300 + rx} ${cy} C${300 + rx} ${cy + ry * 0.75} ${300 + rx * 0.4} ${cy + ry} 300 ${cy + ry} C${300 - rx * 0.4} ${cy + ry} ${300 - rx} ${cy + ry * 0.75} ${300 - rx} ${cy}Z`;
    s.solid(d, s.lin([[0, hsl(p.top)], [p.split - 0.12, hsl(p.top)], [p.split + 0.12, hsl(p.bot)], [1, hsl(p.bot)]]), '');
    s.hl(300 - rx * 0.45, cy - ry * 0.45, rx * 0.18, ry * 0.3, -35, 0.5);
    s.add(`<ellipse cx="300" cy="${cy - ry * 0.78}" rx="${rx * 0.22}" ry="9" fill="${hsl(p.stemCol || p.leaf, 1, -8)}"/>`);
    s.add('</g>');
  };
  (p.group || [[0, 0, 1, 0]]).forEach((g) => bulb(...g));
}
function potato(s) {
  const one = (dx, dy, k, rot, col) => {
    const d = 'M115 330 C95 240 190 190 285 198 C385 204 478 240 488 335 C496 425 414 485 300 485 C186 485 132 430 115 330Z';
    s.add(`<g transform="translate(${dx} ${dy}) rotate(${rot} 300 340) translate(300 340) scale(${k}) translate(-300 -340)">`);
    let eyes = ''; const R = s.R; for (let i = 0; i < 6; i++) { const x = 170 + R() * 260, y = 235 + R() * 210; eyes += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="8" ry="5" fill="${hsl(col, 1, -26)}" opacity=".7"/><path d="M${f1(x - 12)} ${f1(y - 6)} q12 -8 24 0" stroke="${hsl(col, 1, -20)}" stroke-width="3" fill="none" opacity=".6"/>`; }
    s.solid(d, hsl(col), eyes + dots(s, '', 90, hsl(col, 1, -16), 0.3, 1.5, 3.5, [120, 200, 480, 480]) + s.glow(400, 430, 170, 90, hsl(col, 1, -16), 0.5));
    s.hl(200, 260, 70, 34, -10, 0.38);
    s.add('</g>');
  };
  one(-45, -60, 0.88, -6, [34, 50, 60]);
  one(70, 75, 0.76, 14, [30, 46, 54]);
}
function onion(s) {
  const d = 'M300 92 C306 142 330 178 380 218 C455 278 470 362 430 432 C395 492 345 516 300 516 C255 516 205 492 170 432 C130 362 145 278 220 218 C270 178 294 142 300 92Z';
  let st = ''; for (const x of [-100, -62, -24, 24, 62, 100]) st += `<path d="M300 110 C${300 + x * 1.8} 240 ${300 + x * 2.0} 420 ${300 + x * 0.6} 514" fill="none" stroke="${hsl([30, 60, 28], 0.35)}" stroke-width="5"/>`;
  for (const x of [-80, -42, 0, 42, 80]) st += `<path d="M300 110 C${300 + x * 1.7} 240 ${300 + x * 1.9} 420 ${300 + x * 0.5} 514" fill="none" stroke="${hsl([40, 85, 66], 0.3)}" stroke-width="7" transform="translate(9 0)"/>`;
  s.solid(d, s.lin([[0, hsl([36, 70, 56])], [1, hsl([26, 68, 40])]]), st + s.glow(420, 440, 140, 90, hsl([20, 60, 24]), 0.4));
  s.hl(215, 330, 34, 80, 8, 0.4);
  for (let i = -4; i <= 4; i++) s.add(`<path d="M${300 + i * 6} 514 q${i * 2} 20 ${i * 5} 34" stroke="${hsl([40, 20, 82])}" stroke-width="3" fill="none" stroke-linecap="round"/>`);
  s.add(`<path d="M300 92 C292 76 298 62 306 52 C312 66 310 80 300 92Z" fill="${hsl([36, 50, 40])}"/>`);
}
function cucumber(s, p) {
  s.add(`<g transform="rotate(${p.rot} 300 300)">`);
  const d = p.taper
    ? 'M70 300 C70 252 120 244 190 246 L440 232 C480 230 530 252 534 300 C530 348 480 370 440 368 L190 354 C120 356 70 348 70 300Z'
    : 'M60 300 C60 235 110 232 170 232 L430 232 C490 232 540 240 540 300 C540 360 490 368 430 368 L170 368 C110 368 60 365 60 300Z';
  let st = '';
  for (let i = 0; i < 4; i++) st += `<path d="M70 ${262 + i * 16} L530 ${262 + i * 16}" stroke="${hsl(p.col, 0.4, 20)}" stroke-width="6" opacity=".5"/>`;
  st += dots(s, '', p.spots, hsl(p.col, 1, 22), 0.5, 2, 5, [80, 240, 520, 360]);
  s.solid(d, s.lin([[0, hsl(p.col, 1, 8)], [1, hsl(p.col, 1, -8)]]), st);
  s.add(`<path d="M120 252 C200 244 360 244 470 250" stroke="#fff" stroke-opacity=".28" stroke-width="12" stroke-linecap="round" fill="none"/>`);
  s.add(`<ellipse cx="${p.taper ? 534 : 540}" cy="300" rx="14" ry="${p.taper ? 38 : 56}" fill="${hsl([88, 35, 30])}"/>`);
  s.add('</g>');
}
function aubergine(s) {
  const d = 'M300 160 C335 168 345 215 360 262 C375 312 450 362 450 440 C450 512 390 548 320 548 C240 548 150 508 150 432 C150 362 235 322 245 258 C252 210 265 168 300 160Z';
  s.add('<g transform="rotate(-14 300 340)">');
  s.solid(d, s.lin([[0, hsl([288, 48, 28])], [1, hsl([282, 48, 16])]]), s.glow(400, 470, 120, 90, '#0a0310', 0.45));
  s.add(`<path d="M214 330 C190 400 190 470 232 520" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="16" stroke-linecap="round"/>`);
  for (let i = 0; i < 6; i++) leaf(s, 300, 176, 100, 28, -90 + (i - 2.5) * 40 + 90, [100, 42, 32], { vein: false });
  s.add(`<path d="M255 168 C275 150 325 150 345 168 C335 190 265 190 255 168Z" fill="${hsl([100, 42, 34])}"/>`);
  stem(s, 'M300 168 C300 130 296 112 306 92', 18, [95, 35, 30]);
  s.add('</g>');
}
function pepper(s) {
  const d = 'M300 168 C230 132 118 160 108 280 C98 392 148 500 230 522 C270 532 290 502 300 502 C310 502 330 532 370 522 C452 500 502 392 492 280 C482 160 370 132 300 168Z';
  s.solid(d, hsl([2, 76, 44]), s.glow(430, 430, 150, 120, hsl([356, 74, 26]), 0.5) + `<path d="M222 150 C190 280 200 430 240 520" stroke="${hsl([356, 60, 26], 0.4)}" stroke-width="8" fill="none"/><path d="M378 150 C410 280 400 430 360 520" stroke="${hsl([356, 60, 26], 0.4)}" stroke-width="8" fill="none"/>`);
  s.hl(180, 260, 40, 90, -10, 0.5);
  s.add(`<path d="M250 168 C270 150 330 150 350 168 C340 196 260 196 250 168Z" fill="${hsl([108, 45, 30])}"/>`);
  s.add(`<path d="M284 170 C282 140 286 112 306 92 C322 84 336 100 322 112 C312 126 318 150 320 170Z" fill="${s.lin([[0, hsl([100, 45, 40])], [1, hsl([100, 45, 24])]], 0, 0, 1, 0)}"/>`);
}
function leek(s) {
  s.add('<g transform="rotate(18 300 330)">');
  [[-46, 270, 30], [46, 270, 30], [-26, 300, 34], [26, 300, 34], [0, 320, 36]].forEach(([a, len, w], i) => leaf(s, 300, 300, len, w, -90 + a, i < 2 ? [122, 40, 26] : [116, 44, 32], { bulge: 0.45, vein: true }));
  const g = s.lin([[0, hsl([112, 42, 34])], [0.12, hsl([100, 42, 46])], [0.3, hsl([86, 40, 72])], [0.42, hsl([75, 35, 90])], [1, hsl([60, 22, 95])]], 0, 230, 0, 530, true);
  s.solid('M252 270 C252 250 348 250 348 270 L350 440 C352 480 348 506 330 520 L270 520 C252 506 248 480 250 440Z', g, `<path d="M300 262 L300 520" stroke="${hsl([80, 25, 70], 0.35)}" stroke-width="4"/><path d="M276 270 L274 515 M324 270 L326 515" stroke="${hsl([80, 25, 70], 0.28)}" stroke-width="4"/>`, { shade: 0.7 });
  for (let i = -6; i <= 6; i++) s.add(`<path d="M${300 + i * 8} 520 q${i * 1.5} 22 ${i * 3.4} 48" stroke="${hsl([45, 25, 88])}" stroke-width="3" fill="none" stroke-linecap="round"/>`);
  s.hl(276, 440, 10, 90, 0, 0.5);
  s.add('</g>');
}
function celery(s) {
  const base = (i) => 300 + i * 38;
  for (const i of [-2, 2, -1, 1, 0]) {
    const x0 = 300 + i * 24, x1 = 300 + i * 78, w = 46 - Math.abs(i) * 4;
    const d = `M${x0 - w / 2} 520 C${x0 - w * 0.6} 400 ${x1 - w * 0.5} 300 ${x1 - w * 0.36} 190 L${x1 + w * 0.36} 190 C${x1 + w * 0.5} 300 ${x0 + w * 0.6} 400 ${x0 + w / 2} 520Z`;
    s.solid(d, hsl([84, 42, 66 + (Math.abs(i) ? -4 : 3)]), `<path d="M${x0} 520 L${x1} 190" stroke="${hsl([80, 40, 50], 0.4)}" stroke-width="3"/><path d="M${x0 - 10} 520 L${x1 - 9} 190" stroke="${hsl([80, 40, 50], 0.3)}" stroke-width="3"/>`, { shade: 0.6 });
    for (const [a, l] of [[-40, 70], [0, 82], [40, 70]]) leaf(s, x1, 196, l, 24, -90 + a + i * 8, [112, 44, 32], { vein: true });
    void base;
  }
  s.solid('M222 510 C250 540 350 540 378 510 L370 470 L230 470Z', hsl([80, 30, 86]), '', { shade: 0.6 });
}
function fennel(s) {
  [[-70, 90], [0, 60], [70, 90]].forEach(([a, h]) => {
    const x = 300 + a * 1.4; s.add(`<path d="M${300 + a * 0.9} 260 C${300 + a * 1.2} 190 ${x} 130 ${300 + a * 2} 60" fill="none" stroke="${hsl([92, 30, 70])}" stroke-width="16" stroke-linecap="round"/>`);
    for (let i = 0; i < 16; i++) { const an = -90 + (i - 7.5) * 14, len = 60 + (i % 3) * 14; s.add(`<path d="M${300 + a * 2} ${60 + h * 0.2 - 20} l${f1(Math.cos(rad(an)) * len)} ${f1(Math.sin(rad(an)) * len + 6)}" stroke="${hsl([108, 40, 38], 0.85)}" stroke-width="3.2" stroke-linecap="round"/>`); }
    void h;
  });
  const d = 'M150 330 C150 250 220 232 300 232 C380 232 450 250 450 330 C460 420 400 520 300 530 C200 520 140 420 150 330Z';
  let ls = ''; for (const x of [-100, -50, 0, 50, 100]) ls += `<path d="M${300 + x * 0.3} 236 C${300 + x * 1.6} 330 ${300 + x * 1.5} 440 ${300 + x * 0.4} 528" fill="none" stroke="${hsl([90, 24, 62], 0.55)}" stroke-width="5"/>`;
  s.solid(d, s.lin([[0, hsl([88, 28, 90])], [1, hsl([92, 30, 76])]]), ls, { shade: 0.8 });
  s.hl(215, 330, 40, 80, 0, 0.45);
}
function florets(s, cx, cy, rad0, n, col, rmin, rmax, jitterL = 6) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = s.R() * 6.28, rr = Math.sqrt(s.R()) * rad0; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.88, rmin + s.R() * (rmax - rmin)]); }
  pts.sort((a, b) => a[1] - b[1]);
  pts.forEach(([x, y, r]) => {
    const d = `M${f1(x - r)} ${f1(y)} A${f1(r)} ${f1(r)} 0 1 1 ${f1(x + r)} ${f1(y)} A${f1(r)} ${f1(r)} 0 1 1 ${f1(x - r)} ${f1(y)}Z`;
    s.solid(d, hsl(col, 1, (s.R() - 0.5) * jitterL), s.glow(x + r * 0.3, y + r * 0.35, r, r * 0.7, hsl(col, 1, -16), 0.5));
    s.hl(x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.2, -30, 0.35);
  });
}
function cauliflower(s) {
  leaf(s, 300, 430, 280, 90, -150, [100, 42, 36], { bulge: 0.4 });
  leaf(s, 300, 430, 280, 90, -30, [104, 42, 34], { bulge: 0.4 });
  florets(s, 300, 280, 175, 70, [46, 36, 90], 36, 52, 4);
  leaf(s, 300, 520, 270, 80, -128, [102, 46, 40], { bulge: 0.4 });
  leaf(s, 300, 520, 270, 80, -52, [106, 46, 36], { bulge: 0.4 });
}
function broccoli(s) {
  const trunk = 'M262 500 C268 440 262 400 235 340 L268 330 C290 380 292 420 300 440 C306 410 312 370 335 330 L368 340 C340 400 332 440 338 500Z';
  s.solid(trunk, hsl([92, 34, 62]), '', { shade: 0.8 });
  s.solid('M268 330 C290 280 300 270 300 270 C300 270 310 280 335 330Z', hsl([92, 34, 60]), '', { shade: 0.6 });
  florets(s, 168, 250, 70, 26, [112, 42, 30], 28, 40);
  florets(s, 432, 250, 70, 26, [112, 42, 30], 28, 40);
  florets(s, 300, 170, 120, 46, [114, 44, 32], 30, 46);
  florets(s, 300, 260, 110, 30, [110, 44, 34], 30, 42);
}
function squash(s) {
  const lobe = (cx, rx, ry, col, cy = 335) => s.solid(`M${cx - rx} ${cy} A${rx} ${ry} 0 1 1 ${cx + rx} ${cy} A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`, hsl(col), '', { shade: 0.9 });
  stem(s, 'M300 190 C298 140 308 110 336 90', 40, [34, 40, 30]);
  lobe(150, 110, 160, [26, 82, 44]); lobe(450, 110, 160, [26, 82, 44]);
  lobe(215, 120, 178, [26, 84, 48]); lobe(385, 120, 178, [26, 84, 48]);
  lobe(300, 118, 185, [27, 86, 52]);
  s.add(`<ellipse cx="300" cy="178" rx="40" ry="14" fill="${hsl([34, 40, 28])}"/>`);
  s.hl(255, 270, 28, 80, -10, 0.4);
}
function beans(s) {
  const paths = [['M110 200 C220 150 380 160 500 330', 0], ['M100 260 C220 220 360 250 510 430', 1], ['M120 330 C250 280 380 330 480 505', 0], ['M140 130 C280 110 400 180 510 245', 1], ['M110 400 C230 360 340 430 420 520', 0]];
  paths.forEach(([d, k], i) => {
    const c = [[104, 52, 40], [100, 50, 36], [108, 52, 44]][i % 3];
    s.add(`<path d="${d}" fill="none" stroke="${hsl(c, 1, -10)}" stroke-width="30" stroke-linecap="round" transform="translate(0 4)"/><path d="${d}" fill="none" stroke="${hsl(c)}" stroke-width="26" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${hsl(c, 0.6, 18)}" stroke-width="7" stroke-linecap="round" transform="translate(-3 -6)"/>`);
    const m = d.match(/M(\d+) (\d+)/); s.add(`<circle cx="${m[1]}" cy="${m[2]}" r="9" fill="${hsl([90, 30, 30])}"/>`);
    void k;
  });
}
function spinach(s, p) {
  [[-30, 0.92], [30, 0.92], [0, 1.06]].forEach(([a, k]) => {
    const rot = a, stemLen = 130 * k;
    s.add(`<g transform="rotate(${rot} 300 540)">`);
    s.add(`<path d="M300 540 L300 ${540 - stemLen}" stroke="${hsl([92, 35, 56])}" stroke-width="12" stroke-linecap="round"/>`);
    const d = p.rocket
      ? `M300 ${540 - stemLen + 10} C340 ${540 - stemLen - 20} 345 ${540 - stemLen - 40} 322 ${540 - stemLen - 55} C358 ${540 - stemLen - 75} 350 ${540 - stemLen - 105} 325 ${540 - stemLen - 115} C352 ${540 - stemLen - 140} 335 ${540 - stemLen - 175} 300 ${540 - stemLen - 215} C265 ${540 - stemLen - 175} 248 ${540 - stemLen - 140} 275 ${540 - stemLen - 115} C250 ${540 - stemLen - 105} 242 ${540 - stemLen - 75} 278 ${540 - stemLen - 55} C255 ${540 - stemLen - 40} 260 ${540 - stemLen - 20} 300 ${540 - stemLen + 10}Z`
      : `M300 ${540 - stemLen + 10} C190 ${540 - stemLen - 20} 200 ${540 - stemLen - 190} 300 ${540 - stemLen - 250 * k} C400 ${540 - stemLen - 190} 410 ${540 - stemLen - 20} 300 ${540 - stemLen + 10}Z`;
    s.solid(d, s.lin([[0, hsl(p.col, 1, 8)], [1, hsl(p.col, 1, -8)]], 0, 0, 1, 1), `<path d="M300 ${540 - stemLen + 10} L300 ${540 - stemLen - 230 * k}" stroke="${hsl(p.col, 0.6, 22)}" stroke-width="5"/>`, { shade: 0.5 });
    s.add('</g>');
  });
}
function lettuce(s) {
  const petal = 'M0 0 C-80 -30 -112 -140 -70 -196 C-52 -220 -34 -202 -20 -214 C-6 -222 6 -222 20 -214 C34 -202 52 -220 70 -196 C112 -140 80 -30 0 0Z';
  const ring = (n, k, col, off, ro) => { for (let i = 0; i < n; i++) { const a = (360 / n) * i + off; const c = [col[0], col[1], col[2] + (i % 2 ? 3 : -3)]; s.add(`<g transform="translate(300 320) rotate(${a}) translate(0 ${-ro}) scale(${k})"><path d="${petal}" fill="${s.lin([[0, hsl(c, 1, 22)], [0.5, hsl(c, 1, 4)], [1, hsl(c, 1, -6)]], 0, 1, 0, 0)}" stroke="${hsl(c, 0.5, -22)}" stroke-width="2.5" stroke-linejoin="round"/><path d="M0 -10 L0 -180 M0 -70 L-34 -118 M0 -70 L34 -118 M0 -120 L-26 -160 M0 -120 L26 -160" stroke="${hsl(c, 0.55, 30)}" stroke-width="3.5" stroke-linecap="round" fill="none"/><path d="M-60 -130 q-10 -30 6 -58 M60 -130 q10 -30 -6 -58" stroke="${hsl(c, 0.4, 22)}" stroke-width="3" fill="none" stroke-linecap="round"/></g>`); } };
  ring(7, 1.2, [112, 46, 34], 0, 60);
  ring(7, 1.02, [104, 50, 44], 25, 38);
  ring(6, 0.8, [94, 54, 56], 8, 14);
  ring(5, 0.52, [84, 58, 68], 32, 0);
  s.add(`<circle cx="300" cy="320" r="150" fill="${s.shade(0.5)}"/>`);
}
function cracks(s, col) {
  let o = ''; const R = s.R;
  for (let i = 0; i < 30; i++) {
    const a = rad(-170 + R() * 160), rr = 40 + R() * 150, x = 300 + Math.cos(a) * rr * 1.3, y = 330 + Math.sin(a) * rr * 0.95 - 20, l = 18 + R() * 30, b = R() * 6.28;
    o += `<path d="M${f1(x)} ${f1(y)} l${f1(Math.cos(b) * l)} ${f1(Math.sin(b) * l * 0.5)} l${f1(R() * 14 - 7)} ${f1(R() * 14 - 4)}" stroke="${hsl(col, 0.85)}" stroke-width="${f1(2.5 + R() * 2)}" stroke-linecap="round" fill="none"/>`;
  }
  return o + `<path d="M120 300 C300 345 300 345 480 300" stroke="${hsl(col, 0.6)}" stroke-width="10" fill="none"/>`;
}
function mushroom(s, p) {
  const one = (dx, dy, k, rot) => {
    s.add(`<g transform="translate(${dx} ${dy}) rotate(${rot} 300 330) translate(300 330) scale(${k}) translate(-300 -330)">`);
    s.solid('M235 330 C250 400 240 470 222 520 L378 520 C360 470 350 400 365 330Z', s.lin([[0, hsl([36, 24, 88])], [1, hsl([34, 22, 76])]], 0, 0, 1, 0), '', { shade: 0.6 });
    s.add(`<path d="M120 300 C150 316 450 316 480 300 C470 340 400 360 300 360 C200 360 130 340 120 300Z" fill="${hsl([20, 20, 62])}"/>`);
    s.solid('M110 300 C105 180 195 110 300 110 C405 110 495 180 490 300 C440 332 160 332 110 300Z', p.cap, s.glow(420, 280, 120, 80, hsl([28, 24, 66]), 0.5) + (p.flecks ? cracks(s, p.fleck) : ''), { shade: 0.9 });
    s.hl(200, 190, 50, 28, -30, 0.5);
    s.add('</g>');
  };
  (p.group || [[0, 0, 1, 0]]).forEach((g) => one(...g));
}
function sprig(s, p) {
  const leaves = p.leaves;
  s.add(`<path d="M300 560 C298 470 305 380 296 290 C290 220 300 180 310 120" fill="none" stroke="${hsl([92, 34, 50])}" stroke-width="10" stroke-linecap="round"/>`);
  leaves.forEach(([x, y, len, wid, ang]) => {
    const d = p.serr ? serrated(len, wid, 11, 6) : (p.round ? undefined : undefined);
    leaf(s, x, y, len, wid, ang, p.col, { d, vein: true, bulge: p.bulge });
  });
}
function chives(s) {
  const g = s.lin([[0, hsl([88, 34, 88])], [0.5, hsl([100, 40, 50])], [1, hsl([112, 55, 34])]], 0, 545, 0, 250, true);
  const R = s.R;
  for (let i = 0; i < 17; i++) {
    const t = (i - 8) / 8, x1 = 300 + t * 190 + (R() - 0.5) * 20, cut = i % 4 === 0;
    s.add(`<path d="M${300 + t * 22} 540 C${300 + t * 40} 440 ${300 + t * 120} 350 ${f1(x1)} ${cut ? 140 + R() * 40 : 90 + R() * 70}" fill="none" stroke="${g}" stroke-width="${11 + (i % 3) * 1.5}" stroke-linecap="${cut ? 'butt' : 'round'}"/>`);
  }
  s.add(`<rect x="262" y="448" width="76" height="26" rx="8" fill="${hsl([30, 40, 62])}" opacity="0"/>`);
}
function herbs(s, p) {
  // p.kind: parsley | coriander. Five stems, each ending in a cluster of three lobed leaflets.
  const par = p.kind === 'parsley';
  [[-170, 330], [-85, 250], [0, 215], [85, 250], [170, 330]].forEach(([dx, ty], i) => {
    const tx = 300 + dx * 1.15;
    s.add(`<path d="M300 570 C300 500 ${300 + dx * 0.5} 430 ${tx} ${ty + 40}" fill="none" stroke="${hsl([96, 38, 52])}" stroke-width="10" stroke-linecap="round"/>`);
    const lobes = par ? [[-48, 112, 44], [0, 124, 46], [48, 112, 44]] : [[-55, 100, 52], [0, 116, 56], [55, 100, 52]];
    lobes.forEach(([a, len, wid]) => {
      const d = serrated(len, wid, par ? 6 : 3, par ? 12 : 16, par ? 0.55 : 0.75);
      leaf(s, tx, ty + 44, len, wid, -90 + a + dx * 0.12, i % 2 ? [p.col[0], p.col[1], p.col[2] + 5] : p.col, { d, vein: true });
    });
  });
}

// ---- catalogue: key -> drawing ---------------------------------------------------------------------------------------
const ROUT = { // optional extra rotation (deg) of the whole subject
  banane: 0,
};
const D = {
  'pomme-rouge': (s) => apple(s, { col: [354, 70, 42], alt: [44, 80, 54], alt2: [4, 75, 50] }),
  'pomme-jaune': (s) => apple(s, { col: [54, 72, 56], alt: [86, 52, 48], alt2: [44, 80, 62] }),
  'poire': (s) => pear(s, { col: [72, 52, 54], alt: [48, 66, 54] }),
  'abricot': (s) => stone(s, { col: [32, 88, 58], blush: [8, 80, 52], blushA: 0.5, speck: true }),
  'peche': (s) => stone(s, { col: [36, 90, 66], blush: [352, 74, 52], blushA: 0.75 }),
  'prune': (s) => stone(s, { col: [272, 40, 28], blush: [262, 40, 18], blushA: 0.5, bloom: true }),
  'cerise': (s) => cherries(s),
  'figue': (s) => fig(s),
  'fraise': (s) => strawberry(s),
  'kiwi': (s) => kiwi(s),
  'melon': (s) => melon(s),
  'pasteque': (s) => watermelon(s),
  'raisin-blanc': (s) => grapes(s, { col: [78, 56, 62] }),
  'raisin-noir': (s) => grapes(s, { col: [268, 38, 24] }),
  'ananas': (s) => pineapple(s),
  'avocat': (s) => halfFruit(s, { skin: [100, 40, 14], flesh0: [74, 62, 70], flesh1: [86, 56, 56], flesh2: [100, 48, 40], pit: true }),
  'banane': (s) => banana(s),
  'grenade': (s) => pomegranate(s),
  'papaye': (s) => halfFruit(s, { skin: [70, 55, 46], flesh0: [26, 92, 64], flesh1: [22, 90, 58], flesh2: [16, 86, 50], cavity: [14, 80, 44], rot: 18, sy: 1.05 }),
  'citron': (s) => lemon(s, { col: [53, 92, 58] }),
  'citron-vert': (s) => lemon(s, { col: [88, 62, 42], sx: 0.82, rot: -18 }),
  'clementine': (s) => citrus(s, { col: [27, 94, 56], rx: 215, ry: 190, calyx: true }),
  'orange': (s) => citrus(s, { col: [30, 96, 52] }),
  'pamplemousse': (s) => citrus(s, { col: [42, 88, 64], rx: 215, ry: 210 }),
  'tomate-cerise': (s) => tomatoCherry(s),
  'tomate-grappe': (s) => tomatoVine(s),
  'radis': (s) => rootVeg(s, { rx: 78, ry: 70, top: [348, 76, 46], bot: [350, 30, 94], split: 0.62, tail: [20, 15, 92], tw: 14, tl: 40, leaf: [112, 48, 34], leaves: [[-28, 150], [0, 170], [28, 150]], lw: 30, group: [[-130, 20, 0.92, -14], [0, 0, 1, 0], [130, 20, 0.92, 14]] }),
  'navet': (s) => rootVeg(s, { rx: 128, ry: 110, top: [318, 38, 62], bot: [52, 20, 94], split: 0.38, tail: [48, 16, 88], tw: 18, tl: 40, leaf: [112, 46, 34], leaves: [[-24, 150], [0, 168], [24, 150]], lw: 34, stemCol: [112, 30, 54] }),
  'betterave': (s) => rootVeg(s, { rx: 125, ry: 112, top: [340, 70, 26], bot: [338, 68, 22], split: 0.5, tail: [338, 55, 24], tw: 12, tl: 60, leaf: [118, 40, 28], leaves: [[-26, 150], [0, 172], [26, 150]], lw: 34, stemCol: [350, 66, 42] }),
  'pomme-de-terre': (s) => potato(s),
  'oignon': (s) => onion(s),
  'carotte': (s) => carrot(s),
  'concombre': (s) => cucumber(s, { col: [118, 52, 30], rot: -22, spots: 70 }),
  'courgette': (s) => cucumber(s, { col: [104, 46, 30], rot: -22, spots: 90, taper: true }),
  'aubergine': (s) => aubergine(s),
  'poivron': (s) => pepper(s),
  'poireau': (s) => leek(s),
  'celeri': (s) => celery(s),
  'fenouil': (s) => fennel(s),
  'chou-fleur': (s) => cauliflower(s),
  'brocoli': (s) => broccoli(s),
  'courge': (s) => squash(s),
  'haricots-verts': (s) => beans(s),
  'epinards': (s) => spinach(s, { col: [124, 46, 26] }),
  'roquette': (s) => spinach(s, { col: [108, 50, 32], rocket: true }),
  'salade': (s) => lettuce(s),
  'champignon': (s) => mushroom(s, { cap: s.lin([[0, hsl([34, 24, 90])], [1, hsl([30, 22, 78])]], 0, 0, 0, 1), group: [[-70, 30, 0.86, -8], [90, 60, 0.62, 10]] }),
  'shiitake': (s) => mushroom(s, { cap: hsl([26, 52, 30]), flecks: true, fleck: [30, 40, 78], group: [[0, 20, 1, 0]] }),
  'basilic': (s) => sprig(s, { col: [112, 52, 34], leaves: [[300, 460, 150, 44, -150], [300, 460, 150, 44, -30], [301, 360, 140, 40, -145], [301, 360, 140, 40, -35], [304, 270, 120, 36, -138], [304, 270, 120, 36, -42], [310, 190, 130, 40, -110], [310, 190, 130, 40, -75]], bulge: 0.34 }),
  'menthe': (s) => sprig(s, { col: [108, 46, 40], serr: true, leaves: [[300, 460, 150, 42, -150], [300, 460, 150, 42, -30], [301, 365, 140, 38, -145], [301, 365, 140, 38, -35], [304, 275, 120, 34, -138], [304, 275, 120, 34, -42], [310, 190, 130, 36, -105], [310, 190, 130, 36, -78]] }),
  'persil': (s) => herbs(s, { kind: 'parsley', col: [116, 54, 28] }),
  'coriandre': (s) => herbs(s, { kind: 'coriander', col: [106, 46, 40] }),
  'ciboulette': (s) => chives(s),
};
function carrot(s) {
  s.add('<g transform="rotate(38 300 330)">');
  [[-40, 0, 130], [0, -4, 160], [40, 0, 130]].forEach(([a, , len]) => {
    s.add(`<path d="M300 200 C${300 + a * 0.3} 150 ${300 + a * 1.2} 100 ${300 + a * 2.2} ${200 - len}" fill="none" stroke="${hsl([108, 40, 38])}" stroke-width="9" stroke-linecap="round"/>`);
    for (let i = 0; i < 6; i++) { const t = 0.35 + i * 0.12, x = 300 + a * 2.2 * t, y = 200 - len * t; leaf(s, x, y, 50, 12, -90 + a * 0.6 - 55, [108, 50, 36], { vein: false }); leaf(s, x, y, 50, 12, -90 + a * 0.6 + 55 - 180 + 180, [108, 50, 36], { vein: false }); }
    leaf(s, 300 + a * 2.2, 200 - len, 54, 13, -90 + a * 0.5, [108, 50, 40], { vein: false });
  });
  const d = 'M232 215 C225 330 270 470 300 548 C330 470 375 330 368 215 C366 180 335 172 300 172 C265 172 234 180 232 215Z';
  let rings = ''; [250, 300, 345, 395, 440].forEach((y, i) => { rings += `<path d="M${i % 2 ? 232 : 360} ${y} q${i % 2 ? 26 : -26} 8 ${i % 2 ? 34 : -34} 0" stroke="${hsl([22, 80, 34], 0.55)}" stroke-width="4" fill="none" stroke-linecap="round"/>`; });
  s.solid(d, s.lin([[0, hsl([28, 94, 56])], [1, hsl([22, 90, 44])]], 0, 0, 1, 0), rings + s.glow(350, 420, 60, 140, hsl([20, 80, 30]), 0.4));
  s.hl(272, 300, 12, 70, 4, 0.45);
  s.add('</g>');
}

KS.keys = () => Object.keys(D);
KS.svg = (key) => { const s = new Svg(key); D[key](s); return s.svg(); };
void ROUT; void hash;
})();
