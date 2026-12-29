import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as ds from './index';

const indexMd = readFileSync(
  resolve(import.meta.dirname, '../../../docs/design-system/INDEX.md'),
  'utf8',
);

/** First cell of each markdown table body row: | `Name` | ... */
function indexedNames(md: string): string[] {
  const out: string[] = [];
  for (const line of md.split('\n')) {
    const m = line.match(/^\|\s*`([A-Za-z0-9_]+)`\s*\|/);
    if (m?.[1]) out.push(m[1]);
  }
  return out;
}

/** Runtime exports that are components (capitalised functions) or the eur formatter. */
const exported = Object.entries(ds)
  .filter(([k, v]) => typeof v === 'function' && (/^[A-Z]/.test(k) || k === 'eur'))
  .map(([k]) => k);

describe('public API', () => {
  it('exports the 43 hand-off components, the 3 checkout additions (DiscountDialog, HeldTicketList, RefundSelector), AuditCheckRow, AuditList, ProvisionalNotice, ProgressBar, KeyValueList, eur the layout primitives and the 15 storefront components (K-DSY-024) the 5 landing components (K-DSY-030) Tabs (K-DSY-032) SecretField, GuideSteps, PromptBlock (K-DSY-038) and ChoiceCardGroup, JoinCode, ReadyState (K-DSY-044)', () => {
    expect(exported).toHaveLength(
      43 + 3 + 1 + 1 + 1 + 1 + 1 + 1 + 5 + 2 + 1 + 15 + 2 + 1 + 3 + 5 + 1 + 3 + 3,
    );
    for (const n of [
      'Icon',
      'Button',
      'ProductTile',
      'TicketPanel',
      'PrintQueueItem',
      'DiscountDialog',
      'ActionFeedback',
      'QrCode',
      'CameraPreview',
      'HeldTicketList',
      'RefundSelector',
      'AuditCheckRow',
      'AuditList',
      'eur',
      'Stack',
      'PageLayout',
      'Show',
      'TextArea',
      'FileField',
      'DateTimeField',
      'ProductDetail',
      'Text',
      'CategoryTile',
      'SidebarLayout',
      'Container',
      'StoreHeader',
      'HeroBanner',
      'ProductCard',
      'PriceTag',
      'OfferCard',
      'CartDrawer',
      'CartLine',
      'CartSummary',
      'CategoryNav',
      'CategoryIllustration',
      'ProductImage',
      'StoreFooter',
      'BrandHero',
      'PlateCluster',
      'TickerBand',
      'SectionIntro',
      'StoryBlock',
      'SecretField',
      'GuideSteps',
      'PromptBlock',
      'ChoiceCardGroup',
      'JoinCode',
      'ReadyState',
    ]) {
      expect(exported).toContain(n);
    }
  });
  it('INDEX.md lists exactly the exported components (no drift)', () => {
    const indexed = indexedNames(indexMd);
    expect(new Set(indexed).size).toBe(indexed.length);
    expect([...indexed].sort()).toEqual([...exported].sort());
  });
  it('does not export internal helpers', () => {
    expect(Object.keys(ds)).not.toContain('Barcode');
    expect(Object.keys(ds)).not.toContain('ean13');
  });
  it('exposes the token name lists and the icon names', () => {
    expect(ds.colorTokens).toContain('leaf');
    expect(ds.iconNames).toHaveLength(56);
  });
  it('exports the DataTable sort and reorder types', () => {
    const sort: ds.DataTableSort = { key: 'date', dir: 'asc' };
    const event: ds.DataTableReorderEvent = { type: 'drop', from: 0, to: 1, row: {} };
    expect(sort.dir).toBe('asc');
    expect(event.type).toBe('drop');
  });
});
