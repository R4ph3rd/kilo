// Prompt of a generated storefront image (K-PLT-139). Pure and deterministic: the same input
// gives the same string and the same hashes. K-ANA-012 builds golden vectors from this file.
import { canonicalJson, sha256Hex } from '../events/hash.js';
import type { ProductKind, SaleUnit } from '../types/entities.js';
import { categoryLabel } from './category-label.js';
import { effectiveImage, effectiveOfferImage } from './source.js';
import type { StorefrontSource } from './types.js';

/** What the prompt says about one product. Product sheet data only, never customer data. */
export interface ImageSheet {
  name: string;
  /** `bulk`, `produce` (weighed fruit and vegetables) or `packaged`. */
  kind: ProductKind;
  category?: string;
  origin?: string;
  variety?: string;
  labelWords?: string[];
}
export interface ProductImageInput extends ImageSheet {
  type: 'product';
}
export interface BasketImageLine extends ImageSheet {
  /** Grams for `kg`, milli-units for `piece`. Positive integer. */
  quantity: number;
  unit: SaleUnit;
}
export interface BasketImageInput {
  type: 'basket';
  lines: BasketImageLine[];
}
export type ImagePromptInput = ProductImageInput | BasketImageInput;

const NAME_MAX = 80;
const FIELD_MAX = 60;
const WORD_MAX = 40;
const WORDS_MAX = 10;

// Controls, every kind of space, invisible format characters, lone surrogates, double quote.
const SEPARATORS =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0020"\u007f-\u00a0\u1680\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ud800-\udfff\ufeff]+/gu;

// Soft hyphen and bidi isolates sit inside words: they are deleted, not turned into a space.
const DELETED = /[\u00ad\u2066-\u2069]/gu;

/** NFC, deletions, separator runs to one space, trimmed, at most `max` code points. */
function text(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  const flat = v.normalize('NFC').replace(DELETED, '').replace(SEPARATORS, ' ').trim();
  return Array.from(flat).slice(0, max).join('').trim();
}

// UTF-16 code unit order (the default JavaScript order), independent of the locale.
const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function sheet(v: ImageSheet): ImageSheet {
  const name = text(v.name, NAME_MAX);
  if (!name) throw new TypeError('image prompt: empty name');
  if (v.kind !== 'bulk' && v.kind !== 'produce' && v.kind !== 'packaged')
    throw new TypeError('image prompt: unknown kind');
  const out: ImageSheet = { name, kind: v.kind };
  for (const key of ['category', 'origin', 'variety'] as const) {
    const value = text(v[key], FIELD_MAX);
    if (value) out[key] = value;
  }
  const words = [...new Set((v.labelWords ?? []).map((w) => text(w, WORD_MAX)).filter(Boolean))]
    .sort(byCodeUnit)
    .slice(0, WORDS_MAX);
  if (words.length > 0) out.labelWords = words;
  return out;
}

/**
 * The canonical form of an input: only the known fields, cleaned strings, empty ones omitted,
 * label words de-duplicated and sorted, basket lines sorted by their canonical JSON.
 * Throws `TypeError` on an input no prompt can be made from.
 */
export function canonicalImageInput(input: ImagePromptInput): ImagePromptInput {
  if (input.type === 'product') return { type: 'product', ...sheet(input) };
  if (input.type !== 'basket') throw new TypeError('image prompt: unknown type');
  if (!Array.isArray(input.lines) || input.lines.length === 0)
    throw new TypeError('image prompt: empty basket');
  const lines = input.lines.map((l): BasketImageLine => {
    if (!Number.isSafeInteger(l.quantity) || l.quantity <= 0)
      throw new TypeError('image prompt: quantity must be a positive integer');
    if (l.unit !== 'kg' && l.unit !== 'piece') throw new TypeError('image prompt: unknown unit');
    return { ...sheet(l), quantity: l.quantity, unit: l.unit };
  });
  lines.sort((a, b) => byCodeUnit(canonicalJson(a), canonicalJson(b)));
  return { type: 'basket', lines };
}

/** `1250` thousandths as `1.25`, with integers only. */
function thousandths(n: number): string {
  const whole = Math.trunc(n / 1000);
  const rest = String(n % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');
  return rest ? `${whole}.${rest}` : String(whole);
}

function quantityText(quantity: number, unit: SaleUnit): string {
  if (unit === 'kg') return quantity < 1000 ? `${quantity} g` : `${thousandths(quantity)} kg`;
  return `${thousandths(quantity)} ${quantity <= 1000 ? 'piece' : 'pieces'}`;
}

const PRODUCT_PRESENTATION: Record<ProductKind, string> = {
  bulk: 'loose bulk goods in an open kraft paper bag, some spilling onto a light wooden shelf.',
  produce: 'fresh whole produce arranged in a light wooden crate, as on a store shelf.',
  packaged: 'one item in plain unlabelled packaging, standing on a light wooden store shelf.',
};
const LINE_PRESENTATION: Record<ProductKind, string> = {
  bulk: 'loose in an open kraft paper bag',
  produce: 'fresh whole produce',
  packaged: 'in plain unlabelled packaging',
};
const STYLE =
  'Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.';
const RULES =
  'Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.';

const subject = (s: ImageSheet): string =>
  `"${s.name}"${s.variety ? `, variety "${s.variety}"` : ''}`;

function details(s: ImageSheet): string[] {
  const out: string[] = [];
  if (s.category) out.push(`category: ${s.category}`);
  if (s.origin) out.push(`origin: ${s.origin}`);
  if (s.labelWords) out.push(`characteristics: ${s.labelWords.join(', ')}`);
  return out;
}

/** The prompt sent to the image provider. Lines are joined with `\n`, no trailing newline. */
export function buildImagePrompt(input: ImagePromptInput): string {
  const c = canonicalImageInput(input);
  if (c.type === 'product') {
    const extra = details(c);
    return [
      'Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.',
      `Product: ${subject(c)}.`,
      ...(extra.length > 0 ? [`Details (never written in the image): ${extra.join('; ')}.`] : []),
      `Presentation: ${PRODUCT_PRESENTATION[c.kind]}`,
      'Show only this product.',
      STYLE,
      RULES,
    ].join('\n');
  }
  return [
    'Photorealistic photograph of one grocery basket for the online shop of a French bulk grocer and greengrocer. The product names are in French.',
    'Contents, all visible and recognisable, and nothing else (details are never written in the image):',
    ...c.lines.map((l) => {
      const extra = details(l);
      const more = extra.length > 0 ? ` (${extra.join('; ')})` : '';
      return `- ${quantityText(l.quantity, l.unit)} of ${subject(l)}${more}: ${LINE_PRESENTATION[l.kind]}.`;
    }),
    'Presentation: everything arranged together in one light wooden crate.',
    STYLE,
    RULES,
  ].join('\n');
}

/** SHA-256 hex of the canonical JSON of the canonical input. */
export function imageSourceHash(input: ImagePromptInput): Promise<string> {
  return sha256Hex(canonicalJson(canonicalImageInput(input)));
}

/** SHA-256 hex of the UTF-8 prompt. */
export function imagePromptHash(prompt: string): Promise<string> {
  return sha256Hex(prompt);
}

/** True when the sheet or the basket contents changed since the image was generated. */
export async function isGeneratedImageStale(
  sourceHash: string,
  currentInput: ImagePromptInput,
): Promise<boolean> {
  return (await imageSourceHash(currentInput)) !== sourceHash;
}

/**
 * The prompt input of a product, from the storefront projection. Every caller (server, till) must
 * use this so their hashes agree. The origin is the sheet's default origin, not a lot's. The
 * category is its readable French label (`categoryLabel`), never the internal slug.
 * Undefined when the product is unknown.
 */
export function productImageInput(
  source: StorefrontSource,
  productId: string,
): ProductImageInput | undefined {
  const p = source.products[productId];
  if (!p?.kind || !text(p.name, NAME_MAX)) return undefined;
  return {
    type: 'product',
    name: p.name,
    kind: p.kind,
    ...(p.category ? { category: categoryLabel(p.category) } : {}),
    ...(p.origin ? { origin: p.origin } : {}),
  };
}

/**
 * The prompt input of a basket offer. The title, price and dates are not part of it: only a
 * change of contents (or of a product sheet) makes the image stale. Undefined when the offer is
 * not a live basket or one of its products is unknown.
 */
export function basketImageInput(
  source: StorefrontSource,
  offerId: string,
): BasketImageInput | undefined {
  const offer = source.offers[offerId]?.value;
  if (!offer || offer.removed || offer.kind !== 'basket') return undefined;
  const lines: BasketImageLine[] = [];
  for (const item of offer.items) {
    const sheetInput = productImageInput(source, item.productId);
    const unit = source.products[item.productId]?.saleUnit;
    if (!sheetInput || !unit) return undefined;
    const { type: _type, ...rest } = sheetInput;
    void _type;
    lines.push({ ...rest, quantity: item.quantity, unit });
  }
  return { type: 'basket', lines };
}

/**
 * Products and baskets whose shown generated image no longer matches the sheet or the basket
 * contents (« À régénérer »). A target with a personal image is never listed. Ids sorted.
 */
export async function staleGeneratedTargets(
  source: StorefrontSource,
): Promise<{ productIds: string[]; offerIds: string[] }> {
  const productIds: string[] = [];
  for (const [id, g] of Object.entries(source.generatedImages ?? {})) {
    const input = productImageInput(source, id);
    if (!input || !effectiveImage(source, id)?.generated) continue;
    if (await isGeneratedImageStale(g.value.sourceHash, input)) productIds.push(id);
  }
  const offerIds: string[] = [];
  for (const [id, g] of Object.entries(source.generatedOfferImages ?? {})) {
    const input = basketImageInput(source, id);
    if (!input || !effectiveOfferImage(source, id)?.generated) continue;
    if (await isGeneratedImageStale(g.value.sourceHash, input)) offerIds.push(id);
  }
  return { productIds: productIds.sort(), offerIds: offerIds.sort() };
}
