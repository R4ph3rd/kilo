/**
 * Validator of `site/site.config.json` (no React, no browser API, no ajv). Entry point for the store
 * and for `site:check`: `checkSiteConfigText(text, { imageExists })`. Messages are French and carry
 * the JSON path. Texts are plain text; image paths stay under `site/images/`.
 */
import {
  THEME_PRESETS,
  validateTheme,
  type SiteTheme,
  type ThemePresetId,
} from '@kilo/design-system/theme';
import {
  ID_PATTERN,
  IMAGE_PATTERN,
  MAX_SECTIONS,
  MAX_WORD,
  REPEATABLE_TYPES,
  SECTION_FIELDS,
  SECTION_TYPES,
  type FieldSpec,
  type SectionType,
  type SiteSection,
} from './catalogue';
import { SECTION_DEFAULTS, type SiteConfig } from './defaults';

export interface SiteError {
  /** JSON path, `$` being the whole file (`$.sections[2].title`). */
  path: string;
  /** French, ready to show. */
  message: string;
}

export interface SiteCheck {
  /** Null as soon as there is one error: an invalid file is never partly applied. */
  config: SiteConfig | null;
  errors: SiteError[];
}

export interface CheckOptions {
  /** Says whether `images/...` exists under `site/`. Without it, existence is not checked. */
  imageExists?: (path: string) => boolean;
}

type Report = (path: string, message: string) => void;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const has = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key);

function checkText(
  value: unknown,
  path: string,
  { max, maxWord = MAX_WORD, allowEmpty }: { max: number; maxWord?: number; allowEmpty?: boolean },
  report: Report,
): void {
  if (typeof value !== 'string') return report(path, 'Un texte entre guillemets est attendu.');
  if (!allowEmpty && !value.trim()) return report(path, 'Le texte ne doit pas être vide.');
  if (value.length > max)
    report(path, `Texte trop long : ${value.length} caractères, ${max} au maximum.`);
  if (/<\s*[a-z!/]/i.test(value)) report(path, 'Texte simple seulement : pas de HTML.');
  if (/\p{Cc}/u.test(value))
    report(path, 'Texte sur une seule ligne : pas de retour à la ligne ni de caractère invisible.');
  if (value.split(/\s+/).some((word) => word.length > maxWord))
    report(path, `Un mot dépasse ${maxWord} caractères et déborderait sur un téléphone.`);
}

function checkImage(value: unknown, path: string, opts: CheckOptions, report: Report): void {
  if (typeof value !== 'string' || !new RegExp(IMAGE_PATTERN).test(value))
    return report(
      path,
      'Image attendue sous la forme « images/nom.jpg » (png, jpg, webp ou avif ; pas de svg), dans le dossier site/images/.',
    );
  if (opts.imageExists && !opts.imageExists(value))
    report(path, `Fichier introuvable : site/${value}.`);
}

function checkList(
  value: unknown,
  path: string,
  min: number,
  max: number,
  item: (v: unknown, p: string) => void,
  report: Report,
): void {
  if (!Array.isArray(value)) return report(path, 'Une liste entre crochets est attendue.');
  if (value.length < min || value.length > max) {
    const count = min === max ? String(min) : `de ${min} à ${max}`;
    report(path, `La liste doit contenir ${count} éléments.`);
  }
  value.forEach((v, i) => item(v, `${path}[${i}]`));
}

function checkField(
  spec: FieldSpec,
  value: unknown,
  path: string,
  opts: CheckOptions,
  report: Report,
): void {
  switch (spec.kind) {
    case 'text':
      return checkText(value, path, spec, report);
    case 'texts':
      return checkList(
        value,
        path,
        spec.minItems,
        spec.maxItems,
        (v, p) => checkText(v, p, { max: spec.max, maxWord: spec.maxWord }, report),
        report,
      );
    case 'int': {
      const ok =
        Number.isInteger(value) &&
        (((value as number) >= spec.min && (value as number) <= spec.max) ||
          (!!spec.orZero && value === 0));
      if (!ok)
        report(
          path,
          `Un nombre entier de ${spec.min} à ${spec.max}${spec.orZero ? ' (ou 0)' : ''} est attendu.`,
        );
      return;
    }
    case 'bool':
      if (typeof value !== 'boolean') report(path, 'Valeur attendue : true ou false.');
      return;
    case 'image':
      return checkImage(value, path, opts, report);
    case 'images':
      return checkList(
        value,
        path,
        spec.minItems,
        spec.maxItems,
        (v, p) => checkImage(v, p, opts, report),
        report,
      );
  }
}

function checkThemeBlock(input: unknown, report: Report): SiteTheme {
  if (!isObject(input)) {
    report('$.theme', 'Le thème doit être un objet.');
    return {};
  }
  const { preset, ...overrides } = input;
  let base: SiteTheme = {};
  if (preset !== undefined) {
    if (typeof preset === 'string' && has(THEME_PRESETS, preset))
      base = THEME_PRESETS[preset as ThemePresetId].theme;
    else
      report(
        '$.theme.preset',
        `Préréglage inconnu : choisissez parmi ${Object.keys(THEME_PRESETS).join(', ')}.`,
      );
  }
  const theme = { ...base, ...overrides };
  for (const e of validateTheme(theme))
    report(e.field ? `$.theme.${e.field}` : '$.theme', e.message);
  return theme as SiteTheme;
}

function checkSections(input: unknown, opts: CheckOptions, report: Report): SiteSection[] {
  if (!Array.isArray(input)) {
    report('$.sections', 'La liste des sections est obligatoire.');
    return [];
  }
  if (input.length > MAX_SECTIONS)
    report('$.sections', `Trop de sections : ${MAX_SECTIONS} au maximum.`);
  const ids = new Set<string>();
  const seen = new Set<SectionType>();
  const sections: SiteSection[] = [];
  input.forEach((raw: unknown, i) => {
    const path = `$.sections[${i}]`;
    if (!isObject(raw)) return report(path, 'Une section est un objet entre accolades.');
    const { id, type, visible, ...options } = raw;
    if (typeof id !== 'string' || !new RegExp(ID_PATTERN).test(id))
      report(
        `${path}.id`,
        'Identifiant obligatoire : minuscules, chiffres et tirets (32 au plus).',
      );
    else if (ids.has(id)) report(`${path}.id`, `Identifiant déjà utilisé : « ${id} ».`);
    else ids.add(id);
    if (typeof visible !== 'boolean') report(`${path}.visible`, '« visible » vaut true ou false.');
    if (!(SECTION_TYPES as readonly unknown[]).includes(type))
      return report(
        `${path}.type`,
        `Type de section inconnu : choisissez parmi ${SECTION_TYPES.join(', ')}.`,
      );
    const kind = type as SectionType;
    if (seen.has(kind) && !REPEATABLE_TYPES.includes(kind))
      report(`${path}.type`, `Une seule section « ${kind} » est possible.`);
    seen.add(kind);
    if (kind === 'footer' && i !== input.length - 1)
      report(path, 'Le pied de page doit être la dernière section.');
    const fields: Record<string, FieldSpec> = SECTION_FIELDS[kind];
    for (const [key, value] of Object.entries(options)) {
      const spec = has(fields, key) ? fields[key] : undefined;
      if (!spec) report(`${path}.${key}`, `Réglage inconnu pour une section « ${kind} ».`);
      else checkField(spec, value, `${path}.${key}`, opts, report);
    }
    sections.push({ ...SECTION_DEFAULTS[kind], ...raw } as SiteSection);
  });
  return sections;
}

/** Checks an already parsed value. Pure; never throws. */
export function checkSiteConfig(input: unknown, opts: CheckOptions = {}): SiteCheck {
  const errors: SiteError[] = [];
  const report: Report = (path, message) => errors.push({ path, message });
  if (!isObject(input)) {
    return {
      config: null,
      errors: [{ path: '$', message: 'Le fichier doit contenir un objet entre accolades.' }],
    };
  }
  for (const key of Object.keys(input)) {
    if (!['$schema', 'version', 'logo', 'theme', 'sections'].includes(key))
      report(`$.${key}`, 'Réglage inconnu.');
  }
  if (input.version !== 1) report('$.version', 'La version du fichier doit valoir 1.');
  if (input.logo !== undefined) checkImage(input.logo, '$.logo', opts, report);
  const theme = input.theme === undefined ? {} : checkThemeBlock(input.theme, report);
  const sections = checkSections(input.sections, opts, report);
  if (errors.length) return { config: null, errors };
  return {
    config: { theme, sections, ...(input.logo ? { logo: input.logo as string } : {}) },
    errors,
  };
}

/** Checks the text of the file, including JSON syntax. */
export function checkSiteConfigText(text: string, opts: CheckOptions = {}): SiteCheck {
  let input: unknown;
  try {
    input = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return {
      config: null,
      errors: [
        { path: '$', message: `JSON illisible (virgule, guillemet ou accolade) : ${detail}` },
      ],
    };
  }
  return checkSiteConfig(input, opts);
}

/** « $.sections[1].title : Texte trop long… », for a console or a terminal. */
export function formatSiteError(e: SiteError): string {
  return `${e.path} : ${e.message}`;
}
