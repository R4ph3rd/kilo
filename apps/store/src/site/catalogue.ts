/**
 * The closed section catalogue of `site/site.config.json`: every section type, its options and their
 * limits. The validator and the JSON Schema are both derived from this table, so they cannot drift.
 */

export type FieldSpec =
  | { kind: 'text'; max: number; maxWord?: number; allowEmpty?: boolean; help: string }
  | {
      kind: 'texts';
      minItems: number;
      maxItems: number;
      max: number;
      maxWord?: number;
      help: string;
    }
  | { kind: 'int'; min: number; max: number; orZero?: boolean; help: string }
  | { kind: 'bool'; help: string }
  | { kind: 'image'; help: string }
  | { kind: 'images'; minItems: number; maxItems: number; help: string };

export const SECTION_TYPES = [
  'hero',
  'banners',
  'offers',
  'categories',
  'featured',
  'text',
  'hours',
  'story',
  'footer',
] as const;

export type SectionType = (typeof SECTION_TYPES)[number];

/** Only these types may appear more than once. */
export const REPEATABLE_TYPES: readonly SectionType[] = ['text'];

export const MAX_SECTIONS = 20;
/**
 * A longer word cannot wrap and would overflow a 360 px phone. Big display texts set a lower
 * `maxWord`, measured with the widest theme fonts.
 */
export const MAX_WORD = 24;
const HERO_WORD = 8;
const HEADLINE_WORD = 12;
const TITLE_WORD = 16;
export const ID_PATTERN = '^[a-z0-9][a-z0-9-]{0,31}$';
/** Relative to `site/`: under `images/`, no `..`, no scheme, no hidden files. */
export const IMAGE_PATTERN =
  '^images/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\\.(?:png|jpe?g|webp|avif)$';

const title = {
  kind: 'text',
  max: 48,
  maxWord: TITLE_WORD,
  help: 'Titre de la section',
} as const;
const limit = (max: number) =>
  ({ kind: 'int', min: 1, max, help: 'Nombre maximal affiché (tous si absent)' }) as const;

export const SECTION_FIELDS = {
  hero: {
    headline: {
      kind: 'texts',
      minItems: 3,
      maxItems: 3,
      max: 14,
      maxWord: HERO_WORD,
      help: 'Les trois lignes du grand titre (mots de 8 lettres au plus)',
    },
    kicker: {
      kind: 'texts',
      minItems: 0,
      maxItems: 3,
      max: 48,
      help: 'Lignes cochées sous le titre',
    },
    ctaLabel: { kind: 'text', max: 32, maxWord: TITLE_WORD, help: 'Texte du bouton' },
    note: { kind: 'text', max: 80, allowEmpty: true, help: 'Petite ligne sous le bouton' },
    stamp: { kind: 'text', max: 8, allowEmpty: true, help: 'Mot décoratif sur les photos' },
    images: {
      kind: 'images',
      minItems: 2,
      maxItems: 4,
      help: 'Photos rondes (sinon les photos des produits mis en avant)',
    },
  },
  banners: {
    limit: limit(8),
    autoplaySeconds: {
      kind: 'int',
      min: 5,
      max: 30,
      orZero: true,
      help: 'Défilement automatique en secondes (0 : aucun)',
    },
  },
  offers: { title, limit: limit(12) },
  categories: { title, limit: limit(24) },
  featured: { title, limit: limit(24) },
  text: {
    eyebrow: { kind: 'text', max: 32, allowEmpty: true, help: 'Surtitre' },
    headline: { kind: 'text', max: 80, maxWord: HEADLINE_WORD, help: 'Grand titre' },
    text: { kind: 'text', max: 240, allowEmpty: true, help: 'Paragraphe' },
  },
  hours: {
    title,
    note: { kind: 'text', max: 240, allowEmpty: true, help: 'Indications d’accès' },
    showAddress: { kind: 'bool', help: 'Afficher l’adresse et le téléphone' },
    showPickup: { kind: 'bool', help: 'Afficher les informations de retrait' },
  },
  story: {
    bulkTitle: { kind: 'text', max: 80, maxWord: TITLE_WORD, help: 'Titre du bloc vrac' },
    bulkText: { kind: 'text', max: 240, help: 'Texte du bloc vrac' },
    bulkStat: { kind: 'text', max: 60, help: 'Légende du nombre de produits en vrac' },
    bulkImage: { kind: 'image', help: 'Photo du bloc vrac' },
    pickupTitle: { kind: 'text', max: 80, maxWord: TITLE_WORD, help: 'Titre du bloc retrait' },
    pickupText: { kind: 'text', max: 240, help: 'Texte du bloc retrait' },
    pickupStat: { kind: 'text', max: 60, help: 'Légende du nombre de produits' },
    pickupImage: { kind: 'image', help: 'Photo du bloc retrait' },
  },
  footer: {
    addressTitle: {
      kind: 'text',
      max: 32,
      maxWord: TITLE_WORD,
      help: 'Titre de la colonne adresse',
    },
    hoursTitle: {
      kind: 'text',
      max: 32,
      maxWord: TITLE_WORD,
      help: 'Titre de la colonne horaires',
    },
    pickupTitle: {
      kind: 'text',
      max: 32,
      maxWord: TITLE_WORD,
      help: 'Titre de la colonne retrait',
    },
    showPickup: { kind: 'bool', help: 'Afficher la colonne retrait' },
  },
} as const satisfies Record<SectionType, Record<string, FieldSpec>>;

type Value<F> = F extends { kind: 'text' | 'image' }
  ? string
  : F extends { kind: 'texts' | 'images' }
    ? string[]
    : F extends { kind: 'int' }
      ? number
      : boolean;

export type SectionOptions<T extends SectionType> = {
  -readonly [K in keyof (typeof SECTION_FIELDS)[T]]?: Value<(typeof SECTION_FIELDS)[T][K]>;
};

export type SiteSection = {
  [T in SectionType]: { id: string; type: T; visible: boolean } & SectionOptions<T>;
}[SectionType];

export type SectionOf<T extends SectionType> = Extract<SiteSection, { type: T }>;
