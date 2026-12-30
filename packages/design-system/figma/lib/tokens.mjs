// Token mapping: tokens.json -> Figma variables and styles, and computed CSS value -> token name.

const px = (v) => parseFloat(String(v));

/** Any computed or token colour -> [r, g, b, a] in 0..1, or null when not a colour. */
export function parseColor(input) {
  const s = String(input).trim().toLowerCase();
  if (!s || s === 'none') return null;
  if (s === 'transparent') return [0, 0, 0, 0];
  const hex = s.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    const at = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
    return [at(0), at(2), at(4), h.length === 8 ? at(6) : 1];
  }
  const rgb = s.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const p = rgb[1].split(/[\s,/]+/).filter(Boolean);
    const ch = (v) => (v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v) / 255);
    const a = p[3] === undefined ? 1 : p[3].endsWith('%') ? parseFloat(p[3]) / 100 : +p[3];
    return [ch(p[0]), ch(p[1]), ch(p[2]), a];
  }
  const srgb = s.match(/^color\(srgb ([^)]+)\)$/);
  if (srgb) {
    const p = srgb[1]
      .split(/[\s/]+/)
      .filter(Boolean)
      .map(Number);
    return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]];
  }
  return null;
}

export const colorKey = (c) =>
  c.map((v, i) => (i === 3 ? Math.round(v * 100) : Math.round(v * 255))).join(',');

export const toHex = (c) =>
  '#' +
  c
    .slice(0, 3)
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

/** Box-shadow list (token or computed syntax) -> [{x, y, blur, spread, color, inset}]. */
export function parseShadow(css) {
  if (!css || css === 'none') return [];
  return String(css)
    .split(/,(?![^(]*\))/)
    .map((part) => {
      const colorMatch = part.match(/(rgba?\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8}\b)/i);
      const rest = part.replace(colorMatch ? colorMatch[0] : '', '');
      const inset = /\binset\b/.test(rest);
      const n = rest.replace('inset', '').trim().split(/\s+/).map(px);
      return {
        x: n[0] || 0,
        y: n[1] || 0,
        blur: n[2] || 0,
        spread: n[3] || 0,
        color: parseColor(colorMatch ? colorMatch[0] : '#000') || [0, 0, 0, 1],
        inset,
      };
    });
}

export const shadowKey = (list) =>
  list
    .map((s) => [s.x, s.y, s.blur, s.spread, colorKey(s.color), s.inset ? 1 : 0].join(' '))
    .join('|');

const variable = (name, type, values, usage, token) => ({
  name,
  type,
  values,
  description: usage || '',
  token,
});

const ratio = (v) => {
  const m = String(v).match(/^([\d.]+)\s*\/\s*([\d.]+)$/);
  return m ? +(Number(m[1]) / Number(m[2])).toFixed(4) : px(v);
};

const isTouch = (name) => name.startsWith('size-touch');

/** The full variable / style description built from tokens.json only. */
export function buildTokenModel(tokens) {
  const themes = tokens.color.themes.map((t) => t.id);
  const single = (name, list, prefix) => ({
    name,
    modes: ['Valeur'],
    variables: list.map((t) =>
      variable(
        `${prefix}/${t.name}`,
        'FLOAT',
        [ratio(t.value)],
        String(t.value).match(/^[\d.]+px$/) ? t.usage : `${t.usage} (valeur CSS : ${t.value})`,
        t.name,
      ),
    ),
  });
  const sizes = tokens.size.tokens;

  const typography = [];
  const textStyles = [];
  for (const [key, stack] of Object.entries(tokens.type.families)) {
    const family = stack.split(',')[0].replace(/"/g, '').trim();
    typography.push(variable(`typo/famille/${key}`, 'STRING', [family], stack, `font-${key}`));
  }
  for (const group of tokens.type.groups) {
    const family = tokens.type.families[group.family].split(',')[0].replace(/"/g, '').trim();
    for (const st of group.styles) {
      const base = `typo/${st.name}`;
      typography.push(
        variable(`${base}/taille`, 'FLOAT', [px(st.fontSize)], st.usage, st.name),
        variable(`${base}/interligne`, 'FLOAT', [px(st.lineHeight)], st.usage, st.name),
        variable(`${base}/graisse`, 'FLOAT', [st.fontWeight], st.usage, st.name),
      );
      const letterSpacing = st.letterSpacing ? parseFloat(st.letterSpacing) * 100 : 0;
      if (st.letterSpacing)
        typography.push(
          variable(`${base}/approche-pct`, 'FLOAT', [letterSpacing], st.usage, st.name),
        );
      textStyles.push({
        name: `${group.name}/${st.name}`,
        token: st.name,
        family,
        size: px(st.fontSize),
        lineHeight: px(st.lineHeight),
        weight: st.fontWeight,
        letterSpacing,
        description: st.usage,
      });
    }
  }

  const collections = [
    {
      name: 'Couleurs',
      modes: ['Clair', 'Sombre'],
      variables: tokens.color.tokens.map((t) =>
        variable(
          `couleur/${t.name}`,
          'COLOR',
          themes.map((th) => parseColor(t.value[th])),
          t.usage,
          t.name,
        ),
      ),
    },
    single('Espacements', tokens.spacing.tokens, 'espacement'),
    single('Rayons', tokens.radius.tokens, 'rayon'),
    single(
      'Tailles',
      sizes.filter((t) => !isTouch(t.name)),
      'taille',
    ),
    single(
      'Cibles tactiles',
      sizes.filter((t) => isTouch(t.name)),
      'cible',
    ),
    { name: 'Typographie', modes: ['Valeur'], variables: typography },
    single('Points de rupture', tokens.breakpoint ? tokens.breakpoint.tokens : [], 'rupture'),
  ];

  return {
    collections,
    textStyles,
    effectStyles: tokens.shadow.tokens.map((t) => ({
      name: `ombre/${t.name}`,
      token: t.name,
      description: t.usage,
      shadows: parseShadow(t.value),
    })),
    gridStyles: (tokens.breakpoint ? tokens.breakpoint.tokens : []).map((t) => ({
      name: `grille/${t.name}`,
      width: px(t.value),
      description: t.usage,
    })),
  };
}

// When several tokens share both theme values, the role of the paint decides.
const ROLE_PREFERENCE = {
  text: [/^ink/, /-ink$/, /^on-/],
  fill: [/^surface/, /^bg$/, /-soft$/, /^(leaf|blush|citrus|danger|hero|label|scrim)/],
  stroke: [/^line/, /^focus$/, /^ink/],
};

export function createMatcher(tokens) {
  const colours = tokens.color.tokens.map((t) => ({
    name: t.name,
    light: colorKey(parseColor(t.value.light)),
    dark: colorKey(parseColor(t.value.dark)),
  }));
  const byPx = (list) => new Map(list.map((t) => [px(t.value), t.name]));
  const spacing = byPx(tokens.spacing.tokens);
  const radius = byPx(tokens.radius.tokens);
  const pill = tokens.radius.tokens.find((t) => t.name === 'radius-pill');
  const shadows = new Map(
    tokens.shadow.tokens.map((t) => [shadowKey(parseShadow(t.value)), t.name]),
  );
  const sizes = tokens.size.tokens
    .filter((t) => /^[\d.]+px$/.test(t.value))
    .map((t) => ({ name: t.name, v: px(t.value) }));
  const styles = buildTokenModel(tokens).textStyles;

  return {
    /** light and dark are computed colours; both must equal the token's values. */
    color(light, dark, role = 'fill') {
      const l = parseColor(light);
      const d = parseColor(dark);
      if (!l || !d) return null;
      const lk = colorKey(l);
      const dk = colorKey(d);
      const found = colours.filter((c) => c.light === lk && c.dark === dk).map((c) => c.name);
      if (!found.length) return null;
      for (const re of ROLE_PREFERENCE[role] || []) {
        const hit = found.find((n) => re.test(n));
        if (hit) return hit;
      }
      return found[0];
    },
    space: (v) => spacing.get(v) || null,
    radius: (v) => (pill && v >= px(pill.value) ? pill.name : radius.get(v) || null),
    shadow: (css) => shadows.get(shadowKey(parseShadow(css))) || null,
    /** axis is 'width' or 'height'; a *-w token never binds a height and conversely. */
    size(v, axis) {
      const skip = axis === 'width' ? /-h$/ : /-w$/;
      const hit = sizes.find((s) => s.v === v && !skip.test(s.name) && !/nav-compact/.test(s.name));
      return hit ? hit.name : null;
    },
    /**
     * For a text that matches no whole style: the closest role, and for each property the role whose
     * variable holds exactly its value (the closest one when it does, else any role that does).
     */
    typography({ family, size, weight, lineHeight }) {
      const distance = (s) =>
        (s.family === family ? 0 : 1000) +
        Math.abs(s.size - size) * 100 +
        Math.abs(s.weight - weight) / 10 +
        Math.abs(s.lineHeight - lineHeight);
      const ranked = styles.slice().sort((a, b) => distance(a) - distance(b));
      const bind = {};
      const pick = (field, matches) => {
        const hit = ranked.find(matches);
        if (hit) bind[field] = hit.token;
      };
      pick('fontSize', (s) => s.size === size);
      pick('lineHeight', (s) => Math.abs(s.lineHeight - lineHeight) < 0.5);
      pick('fontWeight', (s) => s.weight === weight);
      return { nearest: ranked[0].name, bind };
    },
    textStyle({ family, size, weight, lineHeight, letterSpacing }) {
      const hit = styles.find(
        (s) =>
          s.family === family &&
          s.size === size &&
          s.weight === weight &&
          Math.abs(s.lineHeight - lineHeight) < 0.5 &&
          Math.abs((s.letterSpacing / 100) * s.size - letterSpacing) < 0.1,
      );
      return hit ? hit.name : null;
    },
  };
}
