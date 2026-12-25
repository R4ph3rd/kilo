import tokens from '../tokens/tokens.json';
import { contrastRatio, HEX_COLOR, mix } from './color';
import { FONT_ALLOWLIST, type FontId, type FontRole } from './fonts';

/**
 * Theme override contract of a shop site (K-DSY-039, RULES section T). A site supplies a
 * `SiteTheme`; only the variables of `OVERRIDABLE_VARIABLES` are ever written. Everything else is
 * locked. Colours apply to the light theme only; the dark theme keeps the Kilo palette.
 */
export interface SiteTheme {
  /** Fill of the primary action (buttons). `#rrggbb`. */
  brand?: string;
  /** Text on `brand`. Picked (white or Kilo ink) when absent. */
  onBrand?: string;
  /** Hero and highlight ground. A light colour: the text on it is always Kilo ink. */
  accent?: string;
  /** Page background tint. A very light colour; sunken, hover and divider shades derive from it. */
  surfaceTint?: string;
  radius?: RadiusScale;
  headingFont?: FontId;
  bodyFont?: FontId;
}

/** Radius steps per scale. `default` is the token scale; `radius-pill` is locked (R-F1). */
export const RADIUS_SCALES = {
  default: Object.fromEntries(
    tokens.radius.tokens.filter((t) => t.name !== 'radius-pill').map((t) => [t.name, t.value]),
  ),
  soft: {
    'radius-xs': '4px',
    'radius-sm': '8px',
    'radius-md': '12px',
    'radius-lg': '16px',
    'radius-xl': '24px',
  },
  square: {
    'radius-xs': '0px',
    'radius-sm': '2px',
    'radius-md': '4px',
    'radius-lg': '6px',
    'radius-xl': '8px',
  },
} as Record<'default' | 'soft' | 'square', Record<string, string>>;

export type RadiusScale = keyof typeof RADIUS_SCALES;

const COLOR_VARIABLES = [
  '--brand',
  '--on-brand',
  '--hero',
  '--blush',
  '--blush-soft',
  '--blush-ink',
  '--bg',
  '--surface-sunken',
  '--surface-hover',
  '--surface-sunken-hover',
  '--line',
] as const;
const SHAPE_VARIABLES = [
  '--radius-xs',
  '--radius-sm',
  '--radius-md',
  '--radius-lg',
  '--radius-xl',
  '--font-display',
  '--font-sans',
] as const;

/** The closed list of CSS custom properties a site theme can change. */
export const OVERRIDABLE_VARIABLES: readonly string[] = [...COLOR_VARIABLES, ...SHAPE_VARIABLES];

const THEME_FIELDS = [
  'brand',
  'onBrand',
  'accent',
  'surfaceTint',
  'radius',
  'headingFont',
  'bodyFont',
] as const;

export type ThemeField = (typeof THEME_FIELDS)[number];

export type ThemeErrorCode =
  'not-an-object' | 'unknown-field' | 'invalid-color' | 'invalid-choice' | 'contrast';

export interface ThemeError {
  code: ThemeErrorCode;
  /** Field to fix (the unknown key for `unknown-field`, empty for `not-an-object`). */
  field: string;
  /** French, ready to show. */
  message: string;
  /** Contrast errors only. */
  ratio?: number;
  required?: number;
}

const light = (name: string): string =>
  tokens.color.tokens.find((t) => t.name === name)?.value.light as string;

/** Text contrast (WCAG AA) and control boundary contrast (R-D7). */
const AA_TEXT = 4.5;
const AA_BOUNDARY = 3;

const onBrandFor = (brand: string): string =>
  contrastRatio('#ffffff', brand) >= contrastRatio(light('ink'), brand) ? '#ffffff' : light('ink');

const tintShades = (tint: string) => ({
  '--bg': tint,
  '--surface-hover': mix(tint, light('ink'), 0.02),
  '--surface-sunken': mix(tint, light('ink'), 0.04),
  '--surface-sunken-hover': mix(tint, light('ink'), 0.08),
  '--line': mix(tint, light('ink'), 0.11),
});

/** Promo ground and its text, derived from the accent; the ink darkens until it reads. */
function promoShades(accent: string) {
  const soft = mix(accent, '#ffffff', 0.6);
  let ink = light('ink');
  for (let k = 0.4; k <= 1; k += 0.05) {
    const candidate = mix(accent, light('ink'), k);
    if (contrastRatio(candidate, soft) >= AA_TEXT) {
      ink = candidate;
      break;
    }
  }
  return { '--blush-soft': soft, '--blush-ink': ink };
}

/** Returns every problem of a theme (an empty list means it is valid). Pure; never throws. */
export function validateTheme(input: unknown): ThemeError[] {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return [{ code: 'not-an-object', field: '', message: 'Le thème doit être un objet.' }];
  }
  const theme = input as Record<string, unknown>;
  const errors: ThemeError[] = [];
  const colors: Partial<Record<ThemeField, string>> = {};

  for (const key of Object.keys(theme)) {
    if (!(THEME_FIELDS as readonly string[]).includes(key)) {
      errors.push({
        code: 'unknown-field',
        field: key,
        message: `Réglage « ${key} » non modifiable.`,
      });
    }
  }
  for (const field of ['brand', 'onBrand', 'accent', 'surfaceTint'] as const) {
    const value = theme[field];
    if (value === undefined) continue;
    if (typeof value === 'string' && HEX_COLOR.test(value)) colors[field] = value.toLowerCase();
    else {
      errors.push({
        code: 'invalid-color',
        field,
        message: `« ${field} » doit être une couleur au format #rrggbb.`,
      });
    }
  }
  const choice = (field: ThemeField, allowed: string[]) => {
    const value = theme[field];
    if (value === undefined || allowed.includes(value as string)) return;
    errors.push({
      code: 'invalid-choice',
      field,
      message: `« ${field} » : choisissez parmi ${allowed.join(', ')}.`,
    });
  };
  const fontsFor = (role: FontRole) =>
    Object.entries(FONT_ALLOWLIST)
      .filter(([, f]) => (f.roles as readonly string[]).includes(role))
      .map(([id]) => id);
  choice('radius', Object.keys(RADIUS_SCALES));
  choice('headingFont', fontsFor('heading'));
  choice('bodyFont', fontsFor('body'));

  const check = (field: ThemeField, fg: string, bg: string, required: number, what: string) => {
    const ratio = contrastRatio(fg, bg);
    if (ratio >= required || errors.some((e) => e.field === field && e.code === 'contrast')) return;
    errors.push({
      code: 'contrast',
      field,
      ratio,
      required,
      message: `${what} : contraste ${ratio.toFixed(2).replace('.', ',')}, il faut au moins ${String(required).replace('.', ',')}.`,
    });
  };

  const tinted = colors.surfaceTint ? tintShades(colors.surfaceTint) : undefined;
  const bg = tinted ? tinted['--bg'] : light('bg');

  if (tinted) {
    // Every text colour that sits on the page ground or a recessed area must still read.
    for (const ground of [
      tinted['--bg'],
      tinted['--surface-hover'],
      tinted['--surface-sunken'],
      tinted['--surface-sunken-hover'],
    ]) {
      check('surfaceTint', light('ink-muted'), ground, AA_TEXT, 'Texte secondaire sur le fond');
      check('surfaceTint', light('line-strong'), ground, AA_BOUNDARY, 'Contour des champs');
    }
    for (const name of ['leaf', 'danger']) {
      check('surfaceTint', light(name), bg, AA_TEXT, 'Texte d’état sur le fond');
    }
  }
  const brand = colors.brand ?? light('brand');
  if (colors.brand || colors.onBrand) {
    check(
      colors.onBrand ? 'onBrand' : 'brand',
      colors.onBrand ?? onBrandFor(brand),
      brand,
      AA_TEXT,
      'Texte sur la couleur principale',
    );
  }
  if (colors.brand || tinted) {
    for (const ground of [light('surface'), bg]) {
      check(
        colors.brand ? 'brand' : 'surfaceTint',
        brand,
        ground,
        AA_BOUNDARY,
        'Bouton principal sur le fond',
      );
    }
  }
  if (colors.accent) {
    check('accent', light('ink'), colors.accent, AA_TEXT, 'Texte sur la couleur d’accent');
  }
  return errors;
}

/**
 * CSS custom properties of a theme, split into colours (light theme only) and shape (both).
 * Throws when the theme is invalid: an invalid theme is never applied.
 */
export function themeVariables(theme: SiteTheme): {
  colors: Record<string, string>;
  shape: Record<string, string>;
} {
  const errors = validateTheme(theme);
  if (errors.length) throw new Error(errors.map((e) => e.message).join(' '));
  const colors: Record<string, string> = {};
  if (theme.brand || theme.onBrand) {
    const brand = theme.brand ?? light('brand');
    colors['--brand'] = brand;
    colors['--on-brand'] = theme.onBrand ?? onBrandFor(brand);
  }
  if (theme.accent) {
    Object.assign(colors, {
      '--hero': theme.accent,
      '--blush': theme.accent,
      ...promoShades(theme.accent),
    });
  }
  if (theme.surfaceTint) Object.assign(colors, tintShades(theme.surfaceTint));
  const shape: Record<string, string> = {};
  if (theme.radius) {
    for (const [name, value] of Object.entries(RADIUS_SCALES[theme.radius])) {
      shape[`--${name}`] = value;
    }
  }
  if (theme.headingFont) shape['--font-display'] = FONT_ALLOWLIST[theme.headingFont].stack;
  if (theme.bodyFont) shape['--font-sans'] = FONT_ALLOWLIST[theme.bodyFont].stack;
  return { colors, shape };
}

/**
 * Stylesheet text applying a theme to the whole document (portals included). Put it in a
 * `<style>` element after the design-system stylesheet.
 */
export function themeCss(theme: SiteTheme): string {
  const { colors, shape } = themeVariables(theme);
  const block = (selector: string, vars: Record<string, string>) =>
    Object.keys(vars).length
      ? `${selector} {\n${Object.entries(vars)
          .map(([k, v]) => `  ${k}: ${v};`)
          .join('\n')}\n}\n`
      : '';
  return (
    block(
      "html:root:not([data-theme='dark']),\nhtml:root:not([data-theme='dark']) [data-theme='light']",
      colors,
    ) + block('html:root', shape)
  );
}
