import { describe, expect, it } from 'vitest';
import {
  AUTO_SETUP_MESSAGE_KEYS,
  trialKindOfDataset,
  validateAutoSetupRequest,
  type AutoSetupRequest,
} from './auto.js';

const good: AutoSetupRequest = {
  storeName: 'Chez Odile',
  addressLines: ['12 rue des Halles', '35000 Rennes'],
  managerName: 'Odile',
  managerPin: '482913',
  dataset: 'empty',
};

const fields = (raw: unknown): string[] => {
  const r = validateAutoSetupRequest(raw);
  return r.ok ? [] : r.errors.map((e) => e.field);
};

describe('validateAutoSetupRequest', () => {
  it('accepts a complete request, trims text and drops blank address lines', () => {
    const r = validateAutoSetupRequest({
      ...good,
      storeName: '  Chez Odile ',
      addressLines: [' 12 rue des Halles ', '  ', '35000 Rennes'],
      managerName: ' Odile ',
    });
    expect(r).toEqual({ ok: true, value: good });
  });

  it('ignores unknown properties', () => {
    const r = validateAutoSetupRequest({ ...good, storeId: 'x' });
    expect(r).toEqual({ ok: true, value: good });
  });

  it('refuses a body that is not an object', () => {
    for (const raw of [null, undefined, 'x', 3, []]) expect(fields(raw)).toEqual(['body']);
  });

  it('reports every bad field with its message key', () => {
    const r = validateAutoSetupRequest({});
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.map((e) => e.field)).toEqual([
      'storeName',
      'addressLines',
      'managerName',
      'managerPin',
      'dataset',
    ]);
    for (const e of r.errors) expect(AUTO_SETUP_MESSAGE_KEYS).toContain(e.messageKey);
  });

  it('bounds text lengths and refuses control characters', () => {
    expect(fields({ ...good, storeName: 'a'.repeat(101) })).toEqual(['storeName']);
    expect(fields({ ...good, storeName: 'a\nb' })).toEqual(['storeName']);
    expect(fields({ ...good, managerName: 'a'.repeat(61) })).toEqual(['managerName']);
    expect(fields({ ...good, addressLines: [] })).toEqual(['addressLines']);
    expect(fields({ ...good, addressLines: [' '] })).toEqual(['addressLines']);
    expect(fields({ ...good, addressLines: ['1', '2', '3', '4', '5'] })).toEqual(['addressLines']);
    expect(fields({ ...good, addressLines: ['a'.repeat(101)] })).toEqual(['addressLines']);
    expect(fields({ ...good, addressLines: [12] })).toEqual(['addressLines']);
    expect(fields({ ...good, addressLines: 'rue' })).toEqual(['addressLines']);
  });

  it('wants a PIN of 6 to 8 digits', () => {
    for (const managerPin of ['1234', '123456789', '12345a', 482913]) {
      expect(fields({ ...good, managerPin })).toEqual(['managerPin']);
    }
    expect(fields({ ...good, managerPin: '12345678' })).toEqual([]);
  });

  it('knows the three datasets and the trial kind of each', () => {
    expect(fields({ ...good, dataset: 'demo' })).toEqual(['dataset']);
    expect(trialKindOfDataset('empty')).toBeNull();
    expect(trialKindOfDataset('trial-vrac')).toBe('bulk');
    expect(trialKindOfDataset('trial-primeur')).toBe('greengrocer');
  });
});
