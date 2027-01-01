import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// jsdom does no layout: these check the rules that keep overlays inside a 390 px screen.
const kilo = readFileSync(resolve(import.meta.dirname, 'kilo.css'), 'utf8');
const store = readFileSync(resolve(import.meta.dirname, 'storefront.css'), 'utf8');

/** All declarations of the rules whose selector is exactly `selector`. */
const rule = (css: string, selector: string) =>
  [...css.matchAll(/(?:^|\})\s*([^{}]+?)\s*\{([^{}]*)\}/gm)]
    .filter((m) => m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim() === selector)
    .map((m) => m[2]!.replace(/\s+/g, ''))
    .join(';');

describe('overlays fit small screens', () => {
  it('the dialog stays within the viewport minus the gutter', () => {
    expect(rule(kilo, '.kl-scrim')).toContain('grid-template-columns:minmax(0,1fr)');
    expect(rule(kilo, '.kl-scrim')).toContain('padding:var(--space-4)');
    expect(rule(kilo, '.kl-dialog')).toContain('min-width:0');
  });
  it('long titles wrap', () => {
    expect(rule(kilo, '.kl-dialog__head h2')).toContain('overflow-wrap:anywhere');
    expect(rule(store, '.kl-drawer__title')).toContain('overflow-wrap:anywhere');
  });
  it('dialog actions stack when they do not fit, and a long label wraps', () => {
    expect(rule(kilo, '.kl-dialog__actions')).toContain('flex-wrap:wrap');
    const action = rule(kilo, '.kl-dialog__actions>*');
    expect(action).toContain('min-width:fit-content');
    expect(action).toContain('white-space:normal');
    expect(rule(kilo, '.kl-btn--lg')).toContain('min-height:var(--size-touch-lg)');
  });
  it('a block segmented control fits inside a dialog on a 360 px phone', () => {
    expect(rule(kilo, '.kl-dialog .kl-seg.kl-block button')).toContain(
      'padding-inline:var(--space-3)',
    );
  });
  it('the toast and the overlay feedback never exceed their container', () => {
    expect(rule(kilo, '.kl-toast')).toContain('max-width:min(100%,');
    expect(rule(kilo, '.kl-toast>span')).toContain('min-width:0');
    expect(rule(kilo, '.kl-toast button')).toContain('min-height:var(--size-touch)');
    const overlay = rule(kilo, '.kl-feedback--overlay');
    expect(overlay).toContain('max-width:100%');
    expect(overlay).not.toContain('nowrap');
  });
});
