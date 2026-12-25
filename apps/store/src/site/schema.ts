/**
 * JSON Schema of `site/site.config.json` for editors and LLMs, built from the catalogue. The committed
 * `site.config.schema.json` must equal it (schema.test.ts). Contrast, word length, id uniqueness and
 * file existence are only checked by the validator.
 */
import { FONT_ALLOWLIST, RADIUS_SCALES, THEME_PRESETS } from '@kilo/design-system/theme';
import {
  ID_PATTERN,
  IMAGE_PATTERN,
  MAX_SECTIONS,
  SECTION_FIELDS,
  SECTION_TYPES,
  type FieldSpec,
} from './catalogue';

const image = { type: 'string', pattern: IMAGE_PATTERN };
const text = (max: number, allowEmpty = false) => ({
  type: 'string',
  maxLength: max,
  ...(allowEmpty ? {} : { minLength: 1 }),
});
const list = (items: object, minItems: number, maxItems: number) => ({
  type: 'array',
  items,
  minItems,
  maxItems,
});

function property(spec: FieldSpec): object {
  const description = spec.help;
  switch (spec.kind) {
    case 'text':
      return { description, ...text(spec.max, spec.allowEmpty) };
    case 'texts':
      return { description, ...list(text(spec.max), spec.minItems, spec.maxItems) };
    case 'int': {
      const range = { type: 'integer', minimum: spec.min, maximum: spec.max };
      return spec.orZero
        ? { description, anyOf: [{ const: 0 }, range] }
        : { description, ...range };
    }
    case 'bool':
      return { description, type: 'boolean' };
    case 'image':
      return { description, ...image };
    case 'images':
      return { description, ...list(image, spec.minItems, spec.maxItems) };
  }
}

export function buildSchema(): object {
  const color = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' };
  const fonts = (role: 'heading' | 'body') =>
    Object.entries(FONT_ALLOWLIST)
      .filter(([, f]) => (f.roles as readonly string[]).includes(role))
      .map(([id]) => id);
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Configuration de la boutique Kilo',
    type: 'object',
    additionalProperties: false,
    required: ['version', 'sections'],
    properties: {
      $schema: { type: 'string' },
      version: { const: 1 },
      logo: { description: 'Logo dans l’en-tête', ...image },
      theme: {
        type: 'object',
        additionalProperties: false,
        properties: {
          preset: { enum: Object.keys(THEME_PRESETS) },
          brand: color,
          onBrand: color,
          accent: color,
          surfaceTint: color,
          radius: { enum: Object.keys(RADIUS_SCALES) },
          headingFont: { enum: fonts('heading') },
          bodyFont: { enum: fonts('body') },
        },
      },
      sections: {
        description: 'Sections de la page d’accueil, dans l’ordre d’affichage',
        type: 'array',
        maxItems: MAX_SECTIONS,
        items: {
          anyOf: SECTION_TYPES.map((type) => ({
            type: 'object',
            additionalProperties: false,
            required: ['id', 'type', 'visible'],
            properties: {
              id: { type: 'string', pattern: ID_PATTERN },
              type: { const: type },
              visible: { type: 'boolean' },
              ...Object.fromEntries(
                Object.entries(SECTION_FIELDS[type] as Record<string, FieldSpec>).map(
                  ([key, spec]) => [key, property(spec)],
                ),
              ),
            },
          })),
        },
      },
    },
  };
}
