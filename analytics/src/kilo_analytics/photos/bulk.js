// Bulk goods: heaps of individually drawn particles in a glass jar, a kraft bag or a ceramic bowl.
(function () {
const G = window.KP, TAU = Math.PI * 2;
const PT = (G.particles = {});
function shaded(c, col, rx, ry, path, o = {}) {
  const g = c.createLinearGradient(-rx * 0.7, -ry * 0.9, rx * 0.7, ry * 0.9); g.addColorStop(0, G.hsl(col, 0, 0, o.hl ?? 13)); g.addColorStop(0.5, G.hsl(col)); g.addColorStop(1, G.hsl(col, -2, 4, -15));
  path(); c.fillStyle = g; c.fill(); c.lineWidth = 0.7; c.strokeStyle = G.hsl(col, 0, 0, -26, o.edge ?? 0.32); c.stroke();
  if (o.gloss) { c.fillStyle = `rgba(255,250,235,${o.gloss})`; c.beginPath(); c.ellipse(-rx * 0.3, -ry * 0.35, rx * 0.28, ry * 0.16, -0.5, 0, TAU); c.fill(); }
}
const el = (rx, ry) => (c) => () => { c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); };
PT.lens = (c, s, col, o) => { shaded(c, col, s, s, () => { c.beginPath(); c.ellipse(0, 0, s, s * 0.88, 0, 0, TAU); }, { gloss: o.gloss ?? 0.18 }); if (o.mark) { c.fillStyle = G.hsl(col, 0, 0, -30, 0.35); c.beginPath(); c.arc(s * 0.2, 0, s * 0.18, 0, TAU); c.fill(); } };
PT.round = (c, s, col, o) => { shaded(c, col, s, s, () => { c.beginPath(); c.arc(0, 0, s, 0, TAU); }, { gloss: o.gloss ?? 0.22 }); if (o.beak) { c.fillStyle = G.hsl(col, 0, 0, -3); c.beginPath(); c.moveTo(s * 0.7, -s * 0.5); c.lineTo(s * 1.35, -s * 0.9); c.lineTo(s * 0.9, -s * 0.1); c.fill(); } if (o.wrinkle) { c.strokeStyle = G.hsl(col, 0, 0, -22, 0.4); c.lineWidth = 0.6; c.beginPath(); c.moveTo(-s * 0.5, -s * 0.2); c.quadraticCurveTo(0, s * 0.1, s * 0.4, -s * 0.3); c.stroke(); } };
PT.bean = (c, s, col, o) => { shaded(c, col, s * 1.5, s, () => { c.beginPath(); c.moveTo(-s * 1.4, 0); c.bezierCurveTo(-s * 1.2, -s * 1.2, s * 1.2, -s * 1.1, s * 1.4, -s * 0.1); c.bezierCurveTo(s * 1.4, s * 0.9, -s * 0.4, s * 1.1, -s * 1.4, 0); }, { gloss: o.gloss ?? 0.3 }); c.fillStyle = G.hsl(o.eye || [col[0], 10, 85], 0, 0, 0, 0.9); if (o.eye !== null) { c.beginPath(); c.ellipse(0, s * 0.45, s * 0.38, s * 0.1, 0, 0, TAU); c.fill(); } };
PT.grain = (c, s, col, o) => { const L = s * (o.len || 3), W = s * (o.wid || 0.8); shaded(c, col, L, W, () => { c.beginPath(); c.ellipse(0, 0, L, W, 0, 0, TAU); }, { gloss: o.gloss ?? 0.2, hl: 10 }); if (o.groove) { c.strokeStyle = G.hsl(col, 0, 0, -22, 0.5); c.lineWidth = 0.6; c.beginPath(); c.moveTo(-L * 0.8, 0); c.lineTo(L * 0.8, 0); c.stroke(); } };
PT.tri = (c, s, col, o) => { shaded(c, col, s, s, () => { c.beginPath(); c.moveTo(-s * 0.9, s * 0.7); c.lineTo(0, -s * 1.1); c.lineTo(s * 0.9, s * 0.7); c.closePath(); }, { gloss: 0.12 }); };
PT.flake = (c, s, col, o) => { const pts = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; pts.push([Math.cos(a) * s * G.rr(0.8, 1.3) * 1.2, Math.sin(a) * s * G.rr(0.6, 1.0)]); } shaded(c, col, s * 1.3, s, () => G.smooth(c, pts), { hl: 8 }); c.strokeStyle = G.hsl(col, 0, 0, -18, 0.35); c.lineWidth = 0.6; c.beginPath(); c.moveTo(-s * 0.7, G.rr(-s * 0.3, s * 0.3)); c.lineTo(s * 0.7, G.rr(-s * 0.3, s * 0.3)); c.stroke(); };
PT.almond = (c, s, col, o) => { shaded(c, col, s * 1.4, s, () => { c.beginPath(); c.moveTo(-s * 1.4, 0); c.bezierCurveTo(-s * 0.8, -s * 1.15, s * 0.9, -s * 1.1, s * 1.5, 0); c.bezierCurveTo(s * 0.9, s * 1.05, -s * 0.8, s * 1.1, -s * 1.4, 0); }, { gloss: 0.2 }); c.strokeStyle = G.hsl(col, 0, 0, -20, 0.35); c.lineWidth = 0.7; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(-s * 1.0, i * s * 0.25); c.quadraticCurveTo(0, i * s * 0.3 - s * 0.1, s * 1.1, i * s * 0.2); c.stroke(); } };
PT.walnut = (c, s, col, o) => { shaded(c, col, s * 1.3, s * 1.1, () => G.smooth(c, G.blob(s * 1.3, s * 1.1, 0.12, 12)), { gloss: 0.15 }); c.strokeStyle = G.hsl(col, 0, 0, -28, 0.6); c.lineWidth = 1; c.beginPath(); c.moveTo(0, -s * 1.0); c.bezierCurveTo(s * 0.3, -s * 0.3, -s * 0.3, s * 0.3, 0, s * 1.0); c.stroke(); for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(G.rr(-s * 0.6, s * 0.6), G.rr(-s * 0.5, s * 0.5), s * 0.35, 0.5, 2.6); c.stroke(); } };
PT.cashew = (c, s, col) => { shaded(c, col, s * 1.4, s, () => { c.beginPath(); c.moveTo(-s * 1.3, -s * 0.5); c.bezierCurveTo(-s * 1.0, -s * 1.3, s * 1.4, -s * 1.1, s * 1.3, s * 0.2); c.bezierCurveTo(s * 1.2, s * 0.9, s * 0.3, s * 0.8, s * 0.5, s * 0.1); c.bezierCurveTo(s * 0.2, -s * 0.3, -s * 0.7, 0.3 * s, -s * 1.3, -s * 0.5); }, { gloss: 0.25 }); };
PT.peanut = (c, s, col) => { shaded(c, col, s * 1.5, s, () => { c.beginPath(); c.ellipse(-s * 0.7, 0, s * 0.85, s * 0.8, 0, 0, TAU); c.ellipse(s * 0.7, 0, s * 0.85, s * 0.8, 0, 0, TAU); }, { gloss: 0.1 }); c.strokeStyle = G.hsl(col, 0, 0, -18, 0.4); c.lineWidth = 0.6; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-s * 0.7 + i * s * 0.7, 0, s * 0.5, 2, 4.2); c.stroke(); } };
PT.pistachio = (c, s, col) => { shaded(c, col, s * 1.3, s * 0.9, () => { c.beginPath(); c.ellipse(0, 0, s * 1.3, s * 0.9, 0, 0, TAU); }, { gloss: 0.2 }); c.fillStyle = 'rgba(120,150,60,0.9)'; c.beginPath(); c.ellipse(s * 0.3, 0, s * 0.7, s * 0.4, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(80,60,30,0.6)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-s * 1.2, 0); c.lineTo(s * 1.2, 0); c.stroke(); };
PT.date = (c, s, col) => { shaded(c, col, s * 1.6, s, () => { c.beginPath(); c.ellipse(0, 0, s * 1.6, s * 0.95, 0, 0, TAU); }, { gloss: 0.5 }); c.strokeStyle = G.hsl(col, 0, 0, -16, 0.5); c.lineWidth = 0.7; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(G.rr(-s, s), -s * 0.6); c.lineTo(G.rr(-s, s) + 3, s * 0.6); c.stroke(); } };
PT.raisin = (c, s, col) => { shaded(c, col, s * 1.2, s, () => G.smooth(c, G.blob(s * 1.2, s, 0.1, 10)), { gloss: 0.3 }); c.strokeStyle = G.hsl(col, 0, 0, -16, 0.5); c.lineWidth = 0.6; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(G.rr(-s, s), G.rr(-s * 0.5, s * 0.5)); c.quadraticCurveTo(G.rr(-s, s), G.rr(-s, s), G.rr(-s, s), G.rr(-s * 0.5, s * 0.5)); c.stroke(); } };
PT.apricot = (c, s, col) => { shaded(c, col, s * 1.4, s, () => { c.beginPath(); c.moveTo(-s * 1.4, 0); c.bezierCurveTo(-s * 1.2, -s * 1.1, s * 1.2, -s * 1.1, s * 1.4, 0); c.bezierCurveTo(s * 1.2, s * 1.1, -s * 1.2, s * 1.1, -s * 1.4, 0); }, { gloss: 0.15 }); c.strokeStyle = G.hsl(col, 0, 0, -20, 0.45); c.lineWidth = 0.8; c.beginPath(); c.moveTo(-s * 0.9, 0); c.quadraticCurveTo(0, -s * 0.3, s * 0.9, 0); c.stroke(); };
PT.coffee = (c, s, col) => { shaded(c, col, s * 1.3, s, () => { c.beginPath(); c.ellipse(0, 0, s * 1.3, s * 0.95, 0, 0, TAU); }, { gloss: 0.3 }); c.strokeStyle = G.hsl(col, 0, 0, -24, 0.9); c.lineWidth = Math.max(0.8, s * 0.14); c.beginPath(); c.moveTo(-s * 1.1, 0); c.bezierCurveTo(-s * 0.3, -s * 0.5, s * 0.3, s * 0.5, s * 1.1, 0); c.stroke(); };
PT.leaf = (c, s, col, o) => { c.strokeStyle = G.hsl(col, 0, 0, G.rr(-6, 8)); c.lineCap = 'round'; c.lineWidth = Math.max(1.2, s * G.rr(0.35, 0.8)); c.beginPath(); c.moveTo(-s * 2, 0); c.bezierCurveTo(-s, -s * 1.3, s * 0.2, s * 1.2, s * 2.2, -s * 0.5); c.stroke(); c.strokeStyle = G.hsl(col, 0, 0, 14, 0.3); c.lineWidth = Math.max(0.5, s * 0.15); c.beginPath(); c.moveTo(-s * 2, -s * 0.15); c.bezierCurveTo(-s, -s * 1.45, s * 0.2, s * 1.05, s * 2.2, -s * 0.65); c.stroke(); };
PT.herb = (c, s, col, o) => { for (let i = 0; i < 3; i++) { c.fillStyle = G.hsl(G.jit(col, 6, 8, 8)); c.beginPath(); c.ellipse(G.rr(-s, s), G.rr(-s * 0.5, s * 0.5), s * G.rr(0.5, 1.2), s * G.rr(0.25, 0.5), G.rr(0, 3), 0, TAU); c.fill(); } };
PT.chip = (c, s, col) => { shaded(c, col, s * 2, s * 1.6, () => G.smooth(c, G.blob(s * 2, s * 1.5, 0.1, 10)), { gloss: 0.12, hl: 8 }); c.fillStyle = G.hsl(col, 0, 0, 12, 0.5); for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(G.rr(-s, s), G.rr(-s * 0.8, s * 0.8), G.rr(1, 2.5), 0, TAU); c.fill(); } };
PT.cracker = (c, s, col) => { shaded(c, col, s * 1.8, s * 1.8, () => { c.beginPath(); c.roundRect(-s * 1.7, -s * 1.7, s * 3.4, s * 3.4, s * 0.3); }, { hl: 6 }); c.fillStyle = G.hsl(col, 0, 0, -22, 0.5); for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-s + (i % 3) * s, -s + Math.floor(i / 3) * s, 1.4, 0, TAU); c.fill(); } };
PT.olive = (c, s, col) => { shaded(c, col, s * 1.2, s, () => { c.beginPath(); c.ellipse(0, 0, s * 1.2, s, 0, 0, TAU); }, { gloss: 0.7 }); };
PT.chocolate = (c, s, col) => { shaded(c, col, s * 1.6, s * 1.2, () => { c.beginPath(); c.roundRect(-s * 1.6, -s * 1.1, s * 3.2, s * 2.2, s * 0.25); }, { gloss: 0.15, hl: 8 }); c.strokeStyle = G.hsl(col, 0, 0, -12, 0.6); c.beginPath(); c.moveTo(0, -s * 1.1); c.lineTo(0, s * 1.1); c.moveTo(-s * 1.6, 0); c.lineTo(s * 1.6, 0); c.stroke(); };
PT.penne = (c, s, col) => { const L = s * 3.2, W = s * 0.85; shaded(c, col, L, W * 1.2, () => { c.beginPath(); c.moveTo(-L, -W); c.lineTo(L * 0.8, -W); c.lineTo(L, W); c.lineTo(-L * 0.8, W); c.closePath(); }, { gloss: 0.15, hl: 9 }); c.strokeStyle = G.hsl(col, 0, 0, -22, 0.35); c.lineWidth = 0.7; for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(i * L * 0.22, -W); c.lineTo(i * L * 0.22 + 2, W); c.stroke(); } c.fillStyle = G.hsl(col, 0, 0, -35, 0.7); c.beginPath(); c.ellipse(L * 0.9, 0, s * 0.2, W * 0.85, 0, 0, TAU); c.fill(); };
PT.macaroni = (c, s, col) => { c.lineCap = 'round'; c.strokeStyle = G.hsl(col, 0, 0, -28); c.lineWidth = s * 1.9; c.beginPath(); c.arc(0, 0, s * 1.6, 0.3, 3.5); c.stroke(); c.strokeStyle = G.hsl(col); c.lineWidth = s * 1.6; c.beginPath(); c.arc(0, 0, s * 1.6, 0.3, 3.5); c.stroke(); c.strokeStyle = G.hsl(col, 0, 0, 14, 0.7); c.lineWidth = s * 0.4; c.beginPath(); c.arc(0, -s * 0.2, s * 1.6, 0.9, 3.0); c.stroke(); };
PT.fusilli = (c, s, col) => { const L = s * 3; shaded(c, col, L, s, () => { c.beginPath(); c.ellipse(0, 0, L, s * 0.9, 0, 0, TAU); }, { gloss: 0.1 }); c.strokeStyle = G.hsl(col, 0, 0, -26, 0.7); c.lineWidth = 1.2; for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(i * L * 0.2 - 3, -s * 0.8); c.quadraticCurveTo(i * L * 0.2 + 5, 0, i * L * 0.2 - 3, s * 0.8); c.stroke(); } };
PT.nest = (c, s, col) => { for (let k = 0; k < 7; k++) { c.strokeStyle = G.hsl(col, 0, 0, G.rr(-10, 8)); c.lineWidth = s * 0.5; c.beginPath(); for (let t = 0; t < 40; t++) { const a = t * 0.5 + k * 1.1, r = s * (1.8 + 0.9 * Math.sin(t * 0.2 + k)) * (0.5 + t / 60); t ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.85) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.85); } c.stroke(); } };
PT.sheet = (c, s, col) => { shaded(c, col, s * 4, s * 1.1, () => { c.beginPath(); c.roundRect(-s * 4, -s * 1.1, s * 8, s * 2.2, 3); }, { hl: 8 }); c.strokeStyle = G.hsl(col, 0, 0, -12, 0.4); c.beginPath(); c.moveTo(-s * 3.8, -s * 0.5); c.lineTo(s * 3.8, -s * 0.5); c.stroke(); };
PT.soft = (c, s, col) => { const g = c.createRadialGradient(-s * 0.3, -s * 0.3, 0, 0, 0, s * 1.3); g.addColorStop(0, G.hsl(col, 0, 0, 10)); g.addColorStop(1, G.hsl(col, 0, 0, -12)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, s * 1.2, 0, TAU); c.fill(); };

// ---- heap filling -------------------------------------------------------------------------------------------------
function heap(spec, x0, x1, topFn, yBottom, light) {
  const c = G.ctx, pt = spec.pt, s = spec.size, pal = spec.pal, o = spec.popts || {};
  const sp = s * (spec.pack || 1.15) * (pt === 'grain' ? (o.len || 3) * 0.55 : 1) * (o.stepScale || 1); const pts = [];
  for (let y = Math.min(...Array.from({ length: 12 }, (_, i) => topFn(x0 + (x1 - x0) * i / 11))) - sp; y < yBottom + sp; y += sp * 0.8) for (let x = x0; x < x1; x += sp) {
    const px = x + G.rr(-0.5, 0.5) * sp * 1.1, py = y + G.rr(-0.5, 0.5) * sp; const t = topFn(px); if (py < t - 1 || py > yBottom + sp * 0.2) continue; if (px < x0 - 2 || px > x1 + 2) continue; pts.push([px, py, t]);
  }
  pts.sort((a, b) => a[1] - b[1]);
  const mid = (x0 + x1) / 2, hw = (x1 - x0) / 2;
  for (const [px, py, t] of pts) {
    const depth = Math.min(1, (py - t) / 90), edge = Math.pow(Math.abs(px - mid) / hw, 3);
    const col0 = G.pick(pal); const col = [col0[0] + G.rn() * 3, col0[1] + G.rn() * 5, G.clamp(col0[2] + G.rn() * 5 - depth * 14 - edge * 16 + (light ?? 0) + (py - t < 6 ? 5 : 0), 3, 95)];
    c.save(); c.translate(px, py); c.rotate(o.upright ? G.rr(-0.25, 0.25) : G.R() * TAU); PT[pt](c, s * G.rr(0.88, 1.12), col, o); c.restore();
  }
}
function table_spill(spec, x, y, spread, n) {
  const c = G.ctx; const pal = spec.pal, o = spec.popts || {};
  const arr = []; for (let i = 0; i < n; i++) { const a = G.R() * TAU, d = Math.pow(G.R(), 0.7) * spread; arr.push([x + Math.cos(a) * d * 1.6, y + Math.sin(a) * d * 0.45]); }
  arr.sort((a, b) => a[1] - b[1]).forEach(([px, py]) => { const s = spec.size * G.rr(0.9, 1.1); c.save(); c.fillStyle = 'rgba(25,15,5,0.35)'; c.filter = 'blur(1.5px)'; c.beginPath(); c.ellipse(px + s * 0.5, py + s * 0.55, s * 1.2, s * 0.5, 0, 0, TAU); c.fill(); c.filter = 'none'; c.translate(px, py); c.rotate(G.R() * TAU); PT[spec.pt](c, s, G.jit(G.pick(pal), 3, 5, 4), o); c.restore(); });
}
function powder(spec, cx, yBase, w, h, col) {
  const c = G.ctx; c.save(); c.beginPath(); c.moveTo(cx - w / 2, yBase); c.bezierCurveTo(cx - w * 0.42, yBase - h * 0.5, cx - w * 0.22, yBase - h * 0.98, cx + 6, yBase - h * 0.98); c.bezierCurveTo(cx + w * 0.24, yBase - h * 0.96, cx + w * 0.42, yBase - h * 0.45, cx + w / 2, yBase); c.closePath();
  const g = c.createLinearGradient(cx - w / 2, yBase - h, cx + w / 2, yBase); g.addColorStop(0, G.hsl(col, 0, 0, 14)); g.addColorStop(0.5, G.hsl(col)); g.addColorStop(1, G.hsl(col, 0, 3, -22)); c.fillStyle = g; c.fill(); c.clip();
  for (let i = 0; i < 9000; i++) { const x = cx + G.rr(-w / 2, w / 2), y = yBase - G.R() * h; const l = G.rn() * 7; c.fillStyle = G.hsl(col, G.rn() * 2, G.rn() * 4, l, 0.55); c.fillRect(x, y, G.rr(0.8, 2.2), G.rr(0.8, 2)); }
  for (let i = 0; i < 12; i++) { c.strokeStyle = G.hsl(col, 0, 0, -15, 0.12); c.lineWidth = 1.2; c.beginPath(); const yy = yBase - G.R() * h * 0.8; c.moveTo(cx - w * 0.4, yy); c.quadraticCurveTo(cx, yy + G.rr(-6, 6), cx + w * 0.4, yy + G.rr(0, 20)); c.stroke(); } c.restore(); }

function paperTexture(c, x, y, w, h, a = 0.08) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); for (let i = 0; i < w * h / 70; i++) { c.fillStyle = G.R() < 0.5 ? `rgba(255,240,210,${a})` : `rgba(60,35,10,${a})`; c.fillRect(x + G.R() * w, y + G.R() * h, G.rr(1, 5), 0.8); } c.restore(); }
function label(c, x, y, w, h, text, o = {}) {
  c.save(); c.translate(x, y); c.rotate(o.rot || 0); c.shadowColor = 'rgba(0,0,0,0.3)'; c.shadowBlur = 5; c.shadowOffsetY = 2; c.fillStyle = o.bg || '#d9bd8e'; c.fillRect(-w / 2, -h / 2, w, h); c.shadowColor = 'transparent';
  const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.1)'); c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h); paperTexture(c, -w / 2, -h / 2, w, h, 0.1);
  c.strokeStyle = o.ink || 'rgba(60,40,20,0.7)'; c.lineWidth = 1.2; c.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
  c.fillStyle = o.ink || '#3b2a18'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const words = text.split(' '); const lines = []; let cur = ''; c.font = `600 ${o.fs || 24}px Georgia, 'DejaVu Serif', serif`; for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (c.measureText(t).width > w - 30 && cur) { lines.push(cur); cur = wd; } else cur = t; } lines.push(cur);
  const fs = o.fs || 24; lines.forEach((l, i) => c.fillText(l, 0, (i - (lines.length - 1) / 2) * fs * 1.15 - (o.sub ? 7 : 0)));
  if (o.sub) { c.font = `italic 400 ${fs * 0.6}px Georgia, serif`; c.fillText(o.sub, 0, h / 2 - 16); }
  c.restore(); }
G.label = label; G.paperTexture = paperTexture;

function jar(spec) {
  const c = G.ctx, cx = spec.cx ?? 340, bw = 300, hw = bw / 2; const yB = 545, yT = 215, yNeck = 160;
  const bodyPath = (k = 0) => { c.beginPath(); c.moveTo(cx - hw + k + 40, yT + k); c.quadraticCurveTo(cx - hw + k, yT + k, cx - hw + k, yT + 44 + k); c.lineTo(cx - hw + k, yB - 36); c.quadraticCurveTo(cx - hw + k, yB - k, cx - hw + 36 + k, yB - k); c.lineTo(cx + hw - 36 - k, yB - k); c.quadraticCurveTo(cx + hw - k, yB - k, cx + hw - k, yB - 36); c.lineTo(cx + hw - k, yT + 44 + k); c.quadraticCurveTo(cx + hw - k, yT + k, cx + hw - 40 - k, yT + k); c.lineTo(cx + hw - 40 - k, yNeck); c.lineTo(cx - hw + 40 + k, yNeck); c.closePath(); };
  G.shadow(cx + 70, yB - 2, hw + 40, 22, 0.5, 14);
  // light caustic on the table, tinted by the content
  c.save(); c.filter = 'blur(10px)'; const tc = spec.pal[0]; c.fillStyle = G.hsl([tc[0], Math.min(60, tc[1] + 20), 60], 0, 0, 0, 0.3); c.beginPath(); c.ellipse(cx + hw + 80, yB + 8, 70, 14, 0, 0, TAU); c.fill(); c.restore();
  // back wall of the glass
  c.save(); bodyPath(0); c.fillStyle = 'rgba(235,240,235,0.16)'; c.fill(); c.restore();
  // contents
  c.save(); bodyPath(5); c.clip(); const fillY = yT + (1 - (spec.level ?? 0.82)) * (yB - yT) + 36; const mid = cx; const dome = spec.dome ?? 22;
  const top = (x) => fillY - dome * (1 - Math.pow((x - mid) / (hw - 5), 2)) + (spec.pt === 'sticks' ? 0 : 0);
  if (spec.pt === 'sticks') {
    const n = 380; const sticks = []; for (let i = 0; i < n; i++) sticks.push([cx + G.rr(-hw + 8, hw - 8), G.rr(-0.04, 0.04), G.rr(yNeck + 40, yT + 90)]);
    c.fillStyle = 'rgba(20,10,0,0.25)'; c.fillRect(cx - hw, yT, bw, yB - yT);
    sticks.forEach(([x, a, ty], i) => { const col = G.jit(G.pick(spec.pal), 2, 4, 4); const depth = Math.abs(x - cx) / hw; c.strokeStyle = G.hsl(col, 0, 0, -depth * 16, 0.95); c.lineWidth = G.rr(2.2, 3.4); c.lineCap = 'round'; c.beginPath(); c.moveTo(x, yB); c.lineTo(x + a * (yB - ty), ty); c.stroke(); c.strokeStyle = G.hsl(col, 0, 0, 16, 0.4); c.lineWidth = 0.9; c.beginPath(); c.moveTo(x - 0.8, yB); c.lineTo(x - 0.8 + a * (yB - ty), ty); c.stroke(); });
  } else heap(spec, cx - hw + 4, cx + hw - 4, top, yB, 0);
  // ambient occlusion at the glass edges and bottom
  const ao = c.createLinearGradient(cx - hw, 0, cx + hw, 0); ao.addColorStop(0, 'rgba(0,0,0,0.38)'); ao.addColorStop(0.12, 'rgba(0,0,0,0.0)'); ao.addColorStop(0.82, 'rgba(0,0,0,0.0)'); ao.addColorStop(1, 'rgba(0,0,0,0.42)'); c.fillStyle = ao; c.fillRect(cx - hw, yT, bw, yB - yT);
  const ab = c.createLinearGradient(0, yB - 60, 0, yB); ab.addColorStop(0, 'rgba(0,0,0,0)'); ab.addColorStop(1, 'rgba(0,0,0,0.3)'); c.fillStyle = ab; c.fillRect(cx - hw, yB - 60, bw, 60);
  c.restore();
  // glass: base, edges, reflections
  c.save(); bodyPath(0); c.lineWidth = 2.2; c.strokeStyle = 'rgba(235,245,240,0.55)'; c.stroke(); bodyPath(6); c.lineWidth = 1; c.strokeStyle = 'rgba(20,30,25,0.35)'; c.stroke(); c.restore();
  c.save(); bodyPath(0); c.clip();
  let g = c.createLinearGradient(cx - hw, 0, cx - hw + 60, 0); g.addColorStop(0, 'rgba(255,255,255,0.48)'); g.addColorStop(0.35, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(cx - hw, yT - 10, 60, yB - yT + 10);
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.filter = 'blur(2px)'; c.beginPath(); c.roundRect(cx - hw + 14, yT + 36, 10, (yB - yT) * 0.62, 5); c.fill(); c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.roundRect(cx - hw + 30, yT + 50, 4, (yB - yT) * 0.3, 2); c.fill(); c.filter = 'none';
  g = c.createLinearGradient(cx + hw - 40, 0, cx + hw, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.28)'); c.fillStyle = g; c.fillRect(cx + hw - 40, yT, 40, yB - yT);
  c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(cx + hw - 22, yT + 60, 3, (yB - yT) * 0.5);
  const bg = c.createLinearGradient(0, yB - 18, 0, yB); bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(1, 'rgba(230,245,240,0.4)'); c.fillStyle = bg; c.fillRect(cx - hw, yB - 18, bw, 18);
  c.restore();
  // lid
  const lc = spec.lid || [40, 55, 42]; const lx0 = cx - hw + 36, lw = bw - 72;
  if (spec.lidType === 'cork') { c.save(); const gg = c.createLinearGradient(lx0, 0, lx0 + lw, 0); gg.addColorStop(0, '#c49a62'); gg.addColorStop(0.3, '#dbb77c'); gg.addColorStop(1, '#8c6a3a'); c.fillStyle = gg; c.beginPath(); c.roundRect(lx0 - 4, yNeck - 64, lw + 8, 70, 6); c.fill(); c.clip(); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${G.R() < 0.5 ? '70,40,15' : '240,210,150'},${G.rr(0.1, 0.4)})`; c.fillRect(lx0 + G.R() * lw, yNeck - 64 + G.R() * 70, G.rr(1, 3), G.rr(1, 2.4)); } c.restore(); }
  else { c.save(); const gg = c.createLinearGradient(lx0, 0, lx0 + lw, 0); gg.addColorStop(0, G.hsl(lc, 0, 0, -12)); gg.addColorStop(0.18, G.hsl(lc, 0, -10, 28)); gg.addColorStop(0.32, G.hsl(lc, 0, 0, 6)); gg.addColorStop(0.8, G.hsl(lc, 0, 4, -14)); gg.addColorStop(1, G.hsl(lc, 0, 6, -30)); c.fillStyle = gg; c.beginPath(); c.roundRect(lx0 - 6, yNeck - 58, lw + 12, 64, 7); c.fill(); c.clip(); for (let x = lx0; x < lx0 + lw; x += 5) { c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(x, yNeck - 52, 1.4, 52); c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(x + 1.4, yNeck - 52, 1, 52); } c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(lx0 - 6, yNeck - 6, lw + 12, 6); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(lx0 - 6, yNeck - 58, lw + 12, 2); c.restore(); }
  // label
  label(c, cx, spec.labelY ?? 420, 190, 110, spec.label || '', { rot: spec.labelRot ?? -0.02, bg: spec.labelBg, sub: spec.sub, fs: spec.fs });
}
function openContainer(spec, kind) {
  const c = G.ctx, cx = spec.cx ?? 340; const bag = kind === 'bag';
  const yTop = bag ? 250 : 330, rx = bag ? 140 : 190, ry = bag ? 26 : 46, yB = 540;
  G.shadow(cx + 60, yB - 4, rx + 60, 20, 0.5, 14);
  // back wall of opening
  const kraft = spec.kraft || [34, 42, 58]; const wall = bag ? kraft : spec.bowl || [40, 20, 90];
  const bodyTop = () => { c.beginPath(); if (bag) { c.moveTo(cx - rx, yTop); c.lineTo(cx - rx - 8, yB - 10); c.quadraticCurveTo(cx - rx - 6, yB, cx - rx + 20, yB); c.lineTo(cx + rx - 20, yB); c.quadraticCurveTo(cx + rx + 6, yB, cx + rx + 8, yB - 10); c.lineTo(cx + rx, yTop); } else { c.moveTo(cx - rx, yTop); c.bezierCurveTo(cx - rx, yTop + 180, cx - rx * 0.62, yB, cx - rx * 0.4, yB); c.lineTo(cx + rx * 0.4, yB); c.bezierCurveTo(cx + rx * 0.62, yB, cx + rx, yTop + 180, cx + rx, yTop); } };
  // interior back
  c.save(); c.beginPath(); c.ellipse(cx, yTop, rx, ry, 0, 0, TAU); c.fillStyle = G.hsl(wall, 0, 0, -22); c.fill(); c.restore();
  const dome = spec.dome ?? (bag ? 80 : 70);
  const top = (x) => { const u = (x - cx) / (rx - 8); return yTop - dome * Math.pow(Math.max(0, 1 - u * u), 0.7) + (spec.pt === 'powder' ? 0 : 0); };
  if (spec.pt === 'powder') { powder(spec, cx, yTop + ry * 0.3, rx * 2 - 40, dome * 1.7, spec.pal[0]); }
  else { c.save(); c.beginPath(); c.rect(cx - rx + 6, yTop - dome - 30, rx * 2 - 12, dome + 30 + ry + 4); c.clip(); heap(spec, cx - rx + 6, cx + rx - 6, top, yTop + ry + 4, 4); c.restore(); }
  // front wall
  c.save(); c.beginPath(); c.moveTo(cx - rx, yTop); c.ellipse(cx, yTop, rx, ry, 0, Math.PI, 0, true); c.lineTo(cx + rx, yTop); c.closePath(); c.restore();
  c.save(); c.beginPath();
  if (bag) { c.moveTo(cx - rx, yTop); c.ellipse(cx, yTop, rx, ry, 0, Math.PI, 0, true); c.lineTo(cx + rx + 8, yB - 10); c.quadraticCurveTo(cx + rx + 6, yB, cx + rx - 20, yB); c.lineTo(cx - rx + 20, yB); c.quadraticCurveTo(cx - rx - 6, yB, cx - rx - 8, yB - 10); c.closePath(); }
  else { c.moveTo(cx - rx, yTop); c.ellipse(cx, yTop, rx, ry, 0, Math.PI, 0, true); c.bezierCurveTo(cx + rx, yTop + 180, cx + rx * 0.62, yB, cx + rx * 0.4, yB); c.lineTo(cx - rx * 0.4, yB); c.bezierCurveTo(cx - rx * 0.62, yB, cx - rx, yTop + 180, cx - rx, yTop); c.closePath(); }
  const gg = c.createLinearGradient(cx - rx, 0, cx + rx, 0);
  if (bag) { gg.addColorStop(0, G.hsl(kraft, 0, 0, 2)); gg.addColorStop(0.22, G.hsl(kraft, 0, 0, 9)); gg.addColorStop(0.7, G.hsl(kraft, 0, 3, -2)); gg.addColorStop(1, G.hsl(kraft, 0, 6, -16)); } else { gg.addColorStop(0, G.hsl(wall, 0, 0, -6)); gg.addColorStop(0.25, G.hsl(wall, 0, 0, 8)); gg.addColorStop(0.75, G.hsl(wall, 0, 2, -10)); gg.addColorStop(1, G.hsl(wall, 0, 4, -28)); }
  c.fillStyle = gg; c.fill(); c.save(); c.clip();
  if (bag) { paperTexture(c, cx - rx - 10, yTop - 10, rx * 2 + 20, yB - yTop + 20, 0.13); for (let k = 0; k < 7; k++) { const x = cx + G.rr(-rx, rx); c.strokeStyle = `rgba(${G.R() < 0.5 ? '60,35,10' : '255,235,200'},0.12)`; c.lineWidth = G.rr(1, 3); c.beginPath(); c.moveTo(x, yTop); c.lineTo(x + G.rr(-14, 14), yB); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.moveTo(cx - rx - 10, yB - 40); c.lineTo(cx - rx + 70, yB); c.lineTo(cx - rx - 10, yB); c.fill(); c.beginPath(); c.moveTo(cx + rx + 10, yB - 40); c.lineTo(cx + rx - 70, yB); c.lineTo(cx + rx + 10, yB); c.fill();
    const sh = c.createLinearGradient(0, yTop, 0, yTop + 40); sh.addColorStop(0, 'rgba(0,0,0,0.25)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sh; c.fillRect(cx - rx - 10, yTop, rx * 2 + 20, 40); }
  else { c.fillStyle = 'rgba(255,255,255,0.35)'; c.filter = 'blur(6px)'; c.beginPath(); c.ellipse(cx - rx * 0.55, yTop + 110, 22, 80, 0.2, 0, TAU); c.fill(); }
  c.restore(); c.restore();
  // rim
  c.save(); c.lineWidth = bag ? 3 : 7; c.strokeStyle = bag ? G.hsl(kraft, 0, 0, 14) : G.hsl(wall, 0, 0, 12); c.beginPath(); c.ellipse(cx, yTop, rx, ry, 0, 0.0, Math.PI); c.stroke(); c.lineWidth = bag ? 1 : 2; c.strokeStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(cx, yTop + (bag ? 3 : 6), rx - 2, ry, 0, 0.05, Math.PI - 0.05); c.stroke(); if (!bag) { c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2; c.beginPath(); c.ellipse(cx, yTop - 1, rx - 3, ry - 2, 0, 2.6, 3.0); c.stroke(); } c.restore();
  if (bag) label(c, cx, 440, 170, 96, spec.label || '', { bg: '#efe6d2', ink: '#33261a', sub: spec.sub, fs: spec.fs, rot: -0.03 });
  else { c.save(); c.fillStyle = 'rgba(0,0,0,0.0)'; c.restore(); label(c, cx, 440, 150, 70, spec.label || '', { bg: '#e8dcc2', fs: 20, rot: 0 }); }
}
G.scenes.bulk = function (spec) {
  spec.cx = spec.cx ?? 330; G.ctx.save(); G.ctx.translate(400, 548); G.ctx.scale(1.1, 1.1); G.ctx.translate(-400, -548);
  if (spec.container === 'jar') jar(spec); else openContainer(spec, spec.container);
  // spill and scoop in front
  if (spec.spill !== false && spec.pt !== 'sticks') {
    if (spec.pt === 'powder') { powder(spec, 640, 548, 150, 55, spec.pal[0]); }
    else { const c = G.ctx; table_spill(spec, 630, 520, 60, Math.round(40 / Math.max(1, spec.size / 7))); }
  }
  if (spec.sprig) { const c = G.ctx; spec.sprig(c); }
  G.ctx.restore();
};
})();
