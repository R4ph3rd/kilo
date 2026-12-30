import type { ScanMissingField } from '@kilo/db';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';

// A record over the type: a new field in @kilo/db does not typecheck until it is listed here.
const FIELDS: Record<ScanMissingField, true> = {
  product: true,
  lotNumber: true,
  expiry: true,
  expiryKind: true,
  quantity: true,
  priceMicros: true,
  origin: true,
};

describe('« À compléter » banner', () => {
  it.each(Object.keys(FIELDS))('has a text for the missing field %s', (field) => {
    const key = `receiving.missing.${field}`;
    expect(t(key)).not.toBe(key);
  });
});
