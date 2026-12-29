import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, 'components');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.tsx?$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name) ? [p] : [];
  });
}

/** Components that carry money. They must not do float arithmetic on it. */
const MONEY = [
  'eur',
  'TicketPanel',
  'TicketLine',
  'PaymentPanel',
  'DayClose',
  'DiscountDialog',
  'HeldTicketList',
  'RefundSelector',
  'WeighingLabel',
  'ScaleReadout',
  'ProductTile',
  'PriceBreakdown',
  'PriceReviewCard',
  'ShelfLabel',
  'RepackLabel',
  'OrderSummary',
  'AccountOrdersList',
  'OrderCard',
  'OrderDetail',
  'ReceptionLineCard',
];

const BANNED = [
  /Math\.(round|floor|ceil|trunc)\b/,
  /\bparseFloat\b/,
  /\btoFixed\b/,
  /\btoLocale\w*String\b/,
  /\*\s*100\b/,
  /\/\s*100\b/,
];

describe('money components use integer micro-euro arithmetic only', () => {
  for (const name of MONEY) {
    it(`${name} has no float rounding, parsing or formatting`, () => {
      for (const file of sources(join(root, name))) {
        const code = readFileSync(file, 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/(^|[^:])\/\/.*$/gm, '$1');
        for (const re of BANNED) expect(code, `${file} matches ${re}`).not.toMatch(re);
      }
    });
  }
});
