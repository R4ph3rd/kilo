// Pure validation of storefront payloads (events and commands share these rules).
import {
  STOREFRONT_DESCRIPTION_MAX,
  STOREFRONT_PERCENT_MAX_BPS,
  STOREFRONT_TEXT_MAX,
  STOREFRONT_TITLE_MAX,
} from './types.js';

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const optId = (v: unknown) => v === undefined || v === null || nonEmpty(v);
const nonNegInt = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;
const posInt = (v: unknown) => Number.isSafeInteger(v) && (v as number) > 0;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
/** UTC ISO 8601 timestamp (`...Z`) that is a real date. */
export const isIsoUtc = (v: unknown): v is string =>
  typeof v === 'string' && ISO.test(v) && !Number.isNaN(Date.parse(v));

const within = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;

export function validateProductSettings(v: unknown): string | undefined {
  if (!isObj(v)) return 'object';
  if (!nonEmpty(v.productId)) return 'productId: non-empty string';
  if (typeof v.published !== 'boolean') return 'published: boolean';
  if (v.description != null && !within(v.description, STOREFRONT_DESCRIPTION_MAX))
    return `description: at most ${STOREFRONT_DESCRIPTION_MAX} characters`;
  if (!optId(v.imageId)) return 'imageId: non-empty string';
  if (v.imageRemoved != null && typeof v.imageRemoved !== 'boolean') return 'imageRemoved: boolean';
  if (v.imageRemoved === true && v.imageId != null)
    return 'imageRemoved: not together with imageId';
  if (v.featured != null && typeof v.featured !== 'boolean') return 'featured: boolean';
  if (v.sortRank != null && !Number.isSafeInteger(v.sortRank)) return 'sortRank: integer';
  return undefined;
}

export function validateBanner(v: unknown): string | undefined {
  if (!isObj(v)) return 'object';
  if (!nonEmpty(v.id)) return 'id: non-empty string';
  if (!nonEmpty(v.title) || !within(v.title, STOREFRONT_TITLE_MAX))
    return `title: 1 to ${STOREFRONT_TITLE_MAX} characters`;
  if (!within(v.text, STOREFRONT_TEXT_MAX))
    return `text: at most ${STOREFRONT_TEXT_MAX} characters`;
  if (!optId(v.imageId)) return 'imageId: non-empty string';
  const l = v.link;
  if (!isObj(l)) return 'link: object';
  if (l.kind === 'none') {
    if (l.targetId != null) return 'link.targetId: absent for kind none';
  } else if (l.kind === 'category' || l.kind === 'product' || l.kind === 'offer') {
    if (!nonEmpty(l.targetId)) return 'link.targetId: non-empty string';
  } else return 'link.kind: none|category|product|offer';
  if (!isIsoUtc(v.startsAt)) return 'startsAt: UTC ISO 8601';
  if (!isIsoUtc(v.endsAt)) return 'endsAt: UTC ISO 8601';
  if (Date.parse(v.endsAt) <= Date.parse(v.startsAt)) return 'endsAt: must be after startsAt';
  if (typeof v.active !== 'boolean') return 'active: boolean';
  if (!Number.isSafeInteger(v.order)) return 'order: integer';
  if (v.removed != null && typeof v.removed !== 'boolean') return 'removed: boolean';
  return undefined;
}

export function validateOffer(v: unknown): string | undefined {
  if (!isObj(v)) return 'object';
  if (!nonEmpty(v.id)) return 'id: non-empty string';
  if (!nonEmpty(v.title) || !within(v.title, STOREFRONT_TITLE_MAX))
    return `title: 1 to ${STOREFRONT_TITLE_MAX} characters`;
  if (!within(v.description, STOREFRONT_DESCRIPTION_MAX))
    return `description: at most ${STOREFRONT_DESCRIPTION_MAX} characters`;
  if (!optId(v.imageId)) return 'imageId: non-empty string';
  if (!isIsoUtc(v.validFrom)) return 'validFrom: UTC ISO 8601';
  if (!isIsoUtc(v.validTo)) return 'validTo: UTC ISO 8601';
  if (Date.parse(v.validTo) <= Date.parse(v.validFrom)) return 'validTo: must be after validFrom';
  if (v.removed != null && typeof v.removed !== 'boolean') return 'removed: boolean';
  if (v.kind === 'basket') {
    if (!Array.isArray(v.items) || v.items.length === 0) return 'items: non-empty array';
    const seen = new Set<string>();
    for (const [i, it] of v.items.entries()) {
      if (!isObj(it) || !nonEmpty(it.productId)) return `items[${i}].productId: non-empty string`;
      if (!posInt(it.quantity)) return `items[${i}].quantity: integer > 0`;
      if (seen.has(it.productId)) return `items[${i}].productId: duplicate`;
      seen.add(it.productId);
    }
    if (!nonNegInt(v.priceTtcMicros)) return 'priceTtcMicros: integer >= 0';
    return undefined;
  }
  if (v.kind === 'percent') {
    if (!Array.isArray(v.productIds) || v.productIds.length === 0)
      return 'productIds: non-empty array';
    if (!v.productIds.every(nonEmpty)) return 'productIds: non-empty strings';
    if (!Number.isSafeInteger(v.percentBps) || (v.percentBps as number) < 1)
      return `percentBps: integer in [1, ${STOREFRONT_PERCENT_MAX_BPS}]`;
    if ((v.percentBps as number) > STOREFRONT_PERCENT_MAX_BPS)
      return `percentBps: integer in [1, ${STOREFRONT_PERCENT_MAX_BPS}]`;
    return undefined;
  }
  return 'kind: basket|percent';
}

export function validatePickup(v: unknown): string | undefined {
  if (!isObj(v)) return 'object';
  if (!nonEmpty(v.storeName) || v.storeName.length > 80) return 'storeName: 1 to 80 characters';
  for (const [k, max] of [
    ['address', 200],
    ['phone', 30],
    ['hours', 300],
    ['pickupInstructions', 500],
  ] as const) {
    if (typeof v[k] !== 'string' || (v[k] as string).length > max)
      return `${k}: string of at most ${max} characters`;
  }
  return undefined;
}

const HEX64 = /^[0-9a-f]{64}$/;
/** Provider and model names. Strings that look like an API key are refused. */
const isAiName = (v: unknown) =>
  typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,79}$/.test(v) && !/^(AIza|sk-)/.test(v);
export const AI_DAILY_CAP_MAX = 1000;

/** Exact field list: an unknown field (an API key, say) must never enter the event log. */
function unknownField(v: Record<string, unknown>, allowed: readonly string[]): string | undefined {
  const extra = Object.keys(v).find((k) => !allowed.includes(k));
  return extra === undefined ? undefined : `${extra}: unknown field`;
}

export function validateGeneratedImage(v: unknown): string | undefined {
  if (!isObj(v)) return 'object';
  const extra = unknownField(v, [
    'targetId',
    'imageId',
    'provider',
    'model',
    'promptHash',
    'sourceHash',
  ]);
  if (extra) return extra;
  if (!nonEmpty(v.targetId)) return 'targetId: non-empty string';
  if (!nonEmpty(v.imageId)) return 'imageId: non-empty string';
  if (!isAiName(v.provider)) return 'provider: invalid name';
  if (!isAiName(v.model)) return 'model: invalid name';
  for (const k of ['promptHash', 'sourceHash'] as const) {
    if (typeof v[k] !== 'string' || !HEX64.test(v[k] as string)) return `${k}: 64 hex`;
  }
  return undefined;
}

export function validateAiImageSettings(v: unknown): string | undefined {
  if (!isObj(v)) return 'object';
  const extra = unknownField(v, ['enabled', 'provider', 'model', 'dailyCap']);
  if (extra) return extra;
  if (typeof v.enabled !== 'boolean') return 'enabled: boolean';
  if (!isAiName(v.provider)) return 'provider: invalid name';
  if (!isAiName(v.model)) return 'model: invalid name';
  if (!nonNegInt(v.dailyCap) || (v.dailyCap as number) > AI_DAILY_CAP_MAX)
    return `dailyCap: integer in [0, ${AI_DAILY_CAP_MAX}]`;
  return undefined;
}
