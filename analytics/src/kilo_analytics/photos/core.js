// K-ANA-011 procedural photo engine (runs inside Chromium). Canvas 2D, seeded, no external asset.
(function () {
const TAU = Math.PI * 2;
const G = (window.KP = {});
G.hash = function (s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
G.mulberry = function (a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
G.W = 800; G.H = 600;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
G.clamp = clamp;
G.rr = (a, b) => a + (b - a) * G.R();
G.rn = () => { let s = 0; for (let i = 0; i < 4; i++) s += G.R(); return (s - 2) / 0.58; };
G.pick = (arr) => arr[Math.floor(G.R() * arr.length)];
G.hsl = (c, dh = 0, ds = 0, dl = 0, a = 1) => `hsla(${(c[0] + dh + 360) % 360},${clamp(c[1] + ds, 0, 100)}%,${clamp(c[2] + dl, 1, 99)}%,${a})`;
G.jit = (c, h = 4, s = 6, l = 5) => [c[0] + G.rn() * h, clamp(c[1] + G.rn() * s, 0, 100), clamp(c[2] + G.rn() * l, 4, 96)];
const LX = -0.55, LY = -0.83; G.LX = LX; G.LY = LY;

G.shadow = function (x, y, rx, ry, a = 0.4, blur) {
  const c = G.ctx; c.save();
  c.filter = `blur(${blur ?? Math.max(2, ry * 0.55)}px)`;
  c.fillStyle = `rgba(28,18,8,${a})`;
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
  c.filter = `blur(${Math.max(1, ry * 0.18)}px)`;
  c.fillStyle = `rgba(14,8,2,${a * 0.9})`;
  c.beginPath(); c.ellipse(x - rx * 0.08, y - ry * 0.25, rx * 0.8, ry * 0.45, 0, 0, TAU); c.fill();
  c.restore();
};

// smooth closed curve through points (Catmull-Rom)
G.smooth = function (c, pts) {
  const n = pts.length; c.beginPath();
  c.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  c.closePath();
};
G.blob = function (rx, ry, irr = 0.08, n = 18, f) {
  const pts = []; const ph = G.R() * 6, ph2 = G.R() * 6;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; let k = 1 + irr * (Math.sin(a * 2 + ph) * 0.6 + Math.sin(a * 3 + ph2) * 0.4) + irr * 0.5 * G.rn() * 0.5; let px = Math.cos(a), py = Math.sin(a); if (f) [px, py] = f(px, py); pts.push([px * rx * k, py * ry * k]); }
  return pts;
};

// shaded ellipsoid; texture callback gets local circle frame (radius rx, scaled in y)
G.ball = function (x, y, rx, ry, col, o = {}) {
  const c = G.ctx; c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot);
  c.scale(1, ry / rx);
  const R0 = rx;
  const g = c.createRadialGradient(-0.36 * R0, -0.42 * R0, 0.04 * R0, -0.12 * R0, -0.14 * R0, 1.32 * R0);
  g.addColorStop(0, G.hsl(col, 0, -6, 17)); g.addColorStop(0.3, G.hsl(col, 0, 0, 5)); g.addColorStop(0.62, G.hsl(col, 0, 2, -8));
  g.addColorStop(0.88, G.hsl(col, -3, 4, -20)); g.addColorStop(1, G.hsl(col, -5, 6, -30));
  c.fillStyle = g;
  if (o.path) { G.smooth(c, o.path); } else { c.beginPath(); c.arc(0, 0, R0, 0, TAU); }
  c.fill(); c.save(); c.clip();
  if (o.mottle) { for (let i = 0; i < o.mottle; i++) { const a = G.R() * TAU, d = Math.sqrt(G.R()) * R0 * 0.9, bx = Math.cos(a) * d, by = Math.sin(a) * d, br = R0 * G.rr(0.2, 0.5); const m = c.createRadialGradient(bx, by, 0, bx, by, br); const cc = o.mcol ? G.pick(o.mcol) : G.jit(col, 10, 10, 8); m.addColorStop(0, G.hsl(cc, 0, 0, 0, o.malpha ?? 0.28)); m.addColorStop(1, G.hsl(cc, 0, 0, 0, 0)); c.fillStyle = m; c.fillRect(bx - br, by - br, br * 2, br * 2); } }
  if (o.tex) o.tex(c, R0);
  if (o.speck) { for (let i = 0; i < o.speck; i++) { const a = G.R() * TAU, d = Math.sqrt(G.R()) * R0; c.fillStyle = G.hsl(o.speckCol || [col[0], col[1], col[2] - 25], 0, 0, 0, G.rr(0.15, 0.5)); c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, G.rr(0.5, (o.speckSize || 1.4)), 0, TAU); c.fill(); } }
  // re-apply shade so textures sit inside the lighting
  const sh = c.createRadialGradient(-0.3 * R0, -0.38 * R0, 0.1 * R0, 0, 0, 1.25 * R0);
  sh.addColorStop(0, 'rgba(255,248,230,0.08)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(0.85, 'rgba(20,8,0,0.22)'); sh.addColorStop(1, 'rgba(10,4,0,0.42)');
  c.fillStyle = sh; c.fillRect(-R0 * 1.5, -R0 * 1.5, R0 * 3, R0 * 3);
  const bl = c.createRadialGradient(0.62 * R0, 0.7 * R0, 0, 0.62 * R0, 0.7 * R0, 0.65 * R0);
  const bc = o.bounce || [30, 50, 70]; bl.addColorStop(0, G.hsl(bc, 0, 0, 0, 0.2)); bl.addColorStop(1, G.hsl(bc, 0, 0, 0, 0));
  c.fillStyle = bl; c.fillRect(-R0 * 1.5, -R0 * 1.5, R0 * 3, R0 * 3);
  c.restore();
  const gl = o.gloss ?? 0.3;
  if (gl > 0) {
    c.save(); c.filter = `blur(${Math.max(0.6, R0 * 0.05)}px)`; c.rotate(-0.7);
    c.fillStyle = `rgba(255,252,240,${gl * 0.85})`; c.beginPath(); c.ellipse(-0.1 * R0, -0.56 * R0 - 0.1 * R0 * 0, 0.24 * R0, 0.095 * R0, 0, 0, TAU); c.fill();
    c.filter = `blur(${R0 * 0.18}px)`; c.fillStyle = `rgba(255,250,235,${gl * 0.25})`; c.beginPath(); c.ellipse(-0.05 * R0, -0.4 * R0, 0.5 * R0, 0.22 * R0, 0, 0, TAU); c.fill();
    c.restore();
  }
  c.restore();
};

G.tube = function (x, y, ang, L, w1, w2, col, o = {}) {
  const c = G.ctx; c.save(); c.translate(x, y); c.rotate(ang);
  const ca = Math.cos(-ang), sa = Math.sin(-ang);
  const lx = LX * ca - LY * sa, ly = LX * sa + LY * ca;
  const wm = Math.max(w1, w2) / 2;
  const g = c.createLinearGradient(L * 0.5 + lx * wm * 0.9, ly * wm * 0.9, L * 0.5 - lx * wm * 1.1, -ly * wm * 1.1);
  g.addColorStop(0, G.hsl(col, 0, -4, 16)); g.addColorStop(0.28, G.hsl(col, 0, 0, 5)); g.addColorStop(0.65, G.hsl(col, 0, 2, -8)); g.addColorStop(1, G.hsl(col, -3, 5, -26));
  const ba = o.bulge ?? 0.12, capA = o.capA ?? 0.5, capB = o.capB ?? 0.5;
  const path = () => {
    c.beginPath(); c.moveTo(0, -w1 / 2);
    c.quadraticCurveTo(L * 0.5, -(w1 + w2) / 2 * (0.5 + ba), L, -w2 / 2);
    c.quadraticCurveTo(L + capB * w2, 0, L, w2 / 2);
    c.quadraticCurveTo(L * 0.5, (w1 + w2) / 2 * (0.5 + ba), 0, w1 / 2);
    c.quadraticCurveTo(-capA * w1, 0, 0, -w1 / 2); c.closePath();
  };
  path(); c.fillStyle = g; c.fill(); c.save(); c.clip();
  if (o.tex) o.tex(c, L, wm);
  const sh = c.createLinearGradient(L * 0.5 + lx * wm, ly * wm, L * 0.5 - lx * wm, -ly * wm);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.7, 'rgba(10,4,0,0.08)'); sh.addColorStop(1, 'rgba(10,4,0,0.3)');
  c.fillStyle = sh; c.fillRect(-wm * 2, -wm * 2, L + wm * 4, wm * 4);
  c.restore();
  const gl = o.gloss ?? 0.25;
  if (gl > 0) { c.save(); path(); c.clip(); c.filter = `blur(${Math.max(0.8, wm * 0.1)}px)`; c.strokeStyle = `rgba(255,252,240,${gl})`; c.lineWidth = Math.max(1.2, wm * 0.2); c.lineCap = 'round'; c.beginPath(); c.moveTo(L * 0.14, lx * wm * 0.5 * -1 + ly * wm * 0.5 * -1 * 0 + (ly * wm * 0.55)); c.lineTo(L * 0.8, ly * wm * 0.5); c.stroke(); c.restore(); }
  c.restore();
};

G.wood = function (x0, y0, x1, y1, base, o = {}) {
  const c = G.ctx; const w = x1 - x0, h = y1 - y0;
  c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
  const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, G.hsl(base, 0, 0, 5)); g.addColorStop(1, G.hsl(base, 0, 0, -6)); c.fillStyle = g; c.fillRect(x0, y0, w, h);
  const plank = o.plank ?? 70; let y = y0; let k = 0;
  while (y < y1) {
    const ph = plank * G.rr(0.85, 1.15); const tone = G.rn() * 3.2;
    c.fillStyle = G.hsl(base, G.rn() * 2, 0, tone, 0.35); c.fillRect(x0, y, w, ph);
    const lines = Math.floor(ph / 2.2);
    for (let i = 0; i < lines; i++) {
      const ly = y + G.R() * ph, a = G.rr(0.05, 0.16), dark = G.R() < 0.6;
      c.strokeStyle = G.hsl(base, 0, 4, dark ? -16 : 10, a); c.lineWidth = G.rr(0.5, 1.8);
      c.beginPath(); const amp = G.rr(0.6, 3), f = G.rr(0.002, 0.007), ph0 = G.R() * 6; c.moveTo(x0, ly);
      for (let xx = x0; xx <= x1; xx += 20) c.lineTo(xx, ly + Math.sin(xx * f + ph0) * amp); c.stroke();
    }
    if (G.R() < 0.7) { const kx = x0 + G.R() * w, ky = y + ph * G.rr(0.3, 0.7), kr = G.rr(4, 9); for (let r = 3; r > 0; r--) { c.strokeStyle = G.hsl(base, 0, 5, -14, 0.22); c.lineWidth = 1; c.beginPath(); c.ellipse(kx, ky, kr * r * 0.9, kr * r * 0.4, 0, 0, TAU); c.stroke(); } c.fillStyle = G.hsl(base, 0, 6, -22, 0.3); c.beginPath(); c.ellipse(kx, ky, kr * 0.6, kr * 0.28, 0, 0, TAU); c.fill(); }
    y += ph; const sg = c.createLinearGradient(0, y - 3, 0, y + 1); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.75, 'rgba(15,8,2,0.5)'); sg.addColorStop(1, 'rgba(255,230,190,0.18)'); c.fillStyle = sg; c.fillRect(x0, y - 3, w, 4);
    k++;
  }
  c.restore();
};

G.backdrop = function (spec) {
  const c = G.ctx, W = G.W, H = G.H; const hz = H * (spec.horizon ?? 0.3);
  const tone = spec.wall || [32, 10, 74];
  const wg = c.createLinearGradient(0, 0, 0, hz); wg.addColorStop(0, G.hsl(tone, 0, 0, -6)); wg.addColorStop(1, G.hsl(tone, 0, 0, 4)); c.fillStyle = wg; c.fillRect(0, 0, W, H);
  // soft out-of-focus props on the wall
  c.save(); c.filter = 'blur(14px)';
  for (let i = 0; i < 4; i++) { c.fillStyle = G.hsl(spec.bokeh ? G.pick(spec.bokeh) : [tone[0] + 10, 18, 60], 0, 0, 0, G.rr(0.1, 0.28)); c.beginPath(); c.ellipse(G.rr(0, W), G.rr(hz * 0.2, hz * 0.9), G.rr(30, 90), G.rr(30, 80), 0, 0, TAU); c.fill(); }
  c.restore();
  // table
  const surf = spec.surface || 'wood';
  c.save();
  if (surf === 'wood' || surf === 'darkwood' || surf === 'palewood') { const base = surf === 'wood' ? [30, 30, 46] : surf === 'darkwood' ? [24, 28, 26] : [34, 24, 66]; c.filter = 'blur(0.9px)'; G.wood(0, hz - 2, W, H + 4, spec.tableCol || base, { plank: surf === 'darkwood' ? 90 : 76 }); }
  else if (surf === 'linen') { const b = spec.tableCol || [38, 20, 78]; const g = c.createLinearGradient(0, hz, 0, H); g.addColorStop(0, G.hsl(b, 0, 0, 3)); g.addColorStop(1, G.hsl(b, 0, 0, -8)); c.fillStyle = g; c.fillRect(0, hz - 2, W, H); c.globalAlpha = 0.12; for (let y = hz; y < H; y += 2) { c.fillStyle = (y / 2) % 2 ? '#000' : '#fff'; c.fillRect(0, y, W, 1); } for (let x = 0; x < W; x += 3) { c.fillStyle = (x / 3) % 2 ? '#000' : '#fff'; c.globalAlpha = 0.05; c.fillRect(x, hz, 1, H - hz); } }
  else { const b = spec.tableCol || (surf === 'slate' ? [210, 6, 24] : [0, 0, 86]); const g = c.createLinearGradient(0, hz, 0, H); g.addColorStop(0, G.hsl(b, 0, 0, 4)); g.addColorStop(1, G.hsl(b, 0, 0, -7)); c.fillStyle = g; c.fillRect(0, hz - 2, W, H); for (let i = 0; i < 14; i++) { c.strokeStyle = G.hsl(b, 0, 0, surf === 'slate' ? 8 : -12, 0.12); c.lineWidth = G.rr(0.5, 2); c.beginPath(); let x = G.rr(0, W), y = G.rr(hz, H); c.moveTo(x, y); for (let j = 0; j < 4; j++) { x += G.rr(-80, 160); y += G.rr(-30, 40); c.lineTo(x, y); } c.stroke(); } }
  c.restore();
  // horizon softness and key-light pool
  const hg = c.createLinearGradient(0, hz - 10, 0, hz + 24); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.4, 'rgba(20,10,0,0.22)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = hg; c.fillRect(0, hz - 10, W, 34);
  const pool = c.createRadialGradient(W * 0.38, H * 0.55, 20, W * 0.45, H * 0.6, W * 0.7); pool.addColorStop(0, 'rgba(255,240,215,0.30)'); pool.addColorStop(0.5, 'rgba(255,235,205,0.06)'); pool.addColorStop(1, 'rgba(0,0,0,0.18)'); c.fillStyle = pool; c.fillRect(0, 0, W, H);
};

G.finish = function (spec) {
  const c = G.ctx, W = G.W, H = G.H;
  const v = c.createRadialGradient(W * 0.46, H * 0.5, H * 0.35, W / 2, H / 2, W * 0.78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,5,0,0.46)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
  // warm grade + grain
  c.fillStyle = 'rgba(255,196,120,0.04)'; c.fillRect(0, 0, W, H);
  const id = c.getImageData(0, 0, W, H), d = id.data; const amp = spec.grain ?? 3.6; const rnd = G.mulberry(G.seed ^ 0x9e3779b9);
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() + rnd() + rnd() - 1.5) * amp * 1.6; d[i] += n; d[i + 1] += n * 0.95; d[i + 2] += n * 1.05; }
  c.putImageData(id, 0, 0);
};

G.render = function (spec, seed) {
  G.seed = G.hash(spec.key) ^ seed; G.R = G.mulberry(G.seed);
  const cv = document.createElement('canvas'); cv.width = G.W; cv.height = G.H; G.cv = cv; G.ctx = cv.getContext('2d');
  G.backdrop(spec);
  const f = G.scenes[spec.scene]; if (!f) throw new Error('scene ' + spec.scene);
  f(spec);
  G.finish(spec);
  return cv;
};
G.scenes = {};
})();
