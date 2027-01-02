// @vitest-environment node
import { createDiff, fillBits } from '../lib/screens/diff.mjs';
import { markFill } from '../lib/screens/match.mjs';
import { describe, expect, it } from 'vitest';
import { capturedRows, fitWrap, inferLayout } from '../lib/layout.mjs';

const box = (x, y, w, h) => ({ x, y, w, h });

describe('wrapping that gives the captured columns', () => {
  it('reads the rows from the boxes', () => {
    const grid = [0, 1, 2, 3].map((i) => box((i % 3) * 122, Math.floor(i / 3) * 64, 114, 56));
    expect(capturedRows(grid)).toEqual([[0, 1, 2], [3]]);
  });

  it('narrows the padding, or the children, when three columns fit exactly', () => {
    const widths = Array(9).fill(114.7);
    const rows = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
    ];
    // 3 × 114.7 + 2 × 8 = 360.1 in 360: a little less room would give two columns.
    const padded = fitWrap(376, widths, rows, 8, 8, 8, 0);
    expect(376 - 8 - padded.right).toBeGreaterThan(360.1);
    expect(padded.shrink).toBe(0);
    const bare = fitWrap(360, widths, rows, 8, 0, 0, 0);
    expect(3 * (114.7 - bare.shrink) + 16).toBeLessThan(360);
  });

  it('keeps the next child from coming up, and gives up when no width does', () => {
    const fit = fitWrap(200, [60, 60, 60], [[0, 1], [2]], 8, 0, 0, 0);
    expect(200 - fit.right).toBeLessThan(128 + 68);
    // The first row has room for the child the browser put below.
    expect(fitWrap(200, [60, 60, 60], [[0], [1, 2]], 8, 0, 0, 0)).toBeNull();
  });
});

describe('auto layout inference', () => {
  it('refuses a layout that would move a box by more than a pixel', () => {
    const style = { display: 'flex', flexDirection: 'row' };
    const parent = box(0, 0, 100, 20);
    expect(inferLayout(parent, style, [box(0, 0, 20, 20), box(20, 0, 20, 20)])).not.toBeNull();
    expect(
      inferLayout(parent, style, [box(0, 0, 20, 20), box(20, 0, 20, 20), box(41.4, 0, 20, 20)]),
    ).toBeNull();
  });
});

describe('fill of screen layers', () => {
  it('lets a control text follow its field, with the padding the capture leaves', () => {
    const field = { t: 'F', w: 186, h: 44, l: { m: 'V', pad: [10, 0, 0, 2] }, c: [[1, 2, 10]] };
    const nodes = [field, { t: 'T', s: 'Lot', fx: 1, w: 182, h: 24 }];
    markFill(nodes);
    expect(field.l.pad).toEqual([10, 2, 0, 2]);
    expect(field.c[0][4]).toBe(1);
  });

  it('lets what a photo box holds follow the box on both axes', () => {
    const box = { t: 'F', n: 'kl-pimg', w: 320, h: 320, l: { m: 'V', hug: [1, 1] } };
    expect(fillBits(box, { t: 'F', w: 320, h: 320 }, 0, 1)).toBe(3);
  });
});

describe('fill through a filled box', () => {
  it('lets the children of a box that fills its parent fill it in turn', () => {
    const nodes = [
      { t: 'F', w: 200, h: 24 },
      { t: 'F', w: 200, h: 24, l: { m: 'V', hug: [1, 1] }, c: [[0, 0, 0]] },
      { t: 'F', w: 200, h: 24, l: { m: 'V', hug: [1, 0] }, c: [[1, 0, 0]] },
    ];
    markFill(nodes);
    expect(nodes[2].c[0][4] & 1).toBe(1);
    expect(nodes[1].l.hug).toEqual([1, 0]);
    expect(nodes[1].c[0][4] & 1).toBe(1);
  });
});

describe('matching a screen element on a variant', () => {
  const col = (w, extra) => ({ t: 'F', n: 'col', w, h: 40, l: { m: 'V', hug: [1, 0] }, ...extra });
  const compare = (variant, screen) =>
    createDiff({ nodes: variant }, { nodes: screen }, {})(variant.at(-1), screen.at(-1));

  it('refuses a variant whose filling column would stretch past the screen’s', () => {
    const icon = { t: 'F', n: 'icon', w: 20, h: 20, f: { v: 'ink' } };
    const row = (kid, ref) => ({
      t: 'F',
      n: 'row',
      w: 600,
      h: 40,
      l: { m: 'H', gap: 10, hug: [0, 0] },
      c: [
        [0, 0, 0],
        [kid, 30, 0, 0, ref],
      ],
    });
    const result = compare([icon, col(570), row(1, 1)], [icon, col(200), row(1, 0)]);
    expect(result.fail).toBe('dimension interne fixe');
  });

  it('fixes the size of a box the variant sizes to its content, before the content changes', () => {
    const root = (kid) => ({
      t: 'F',
      n: 'root',
      w: 200,
      h: 48,
      l: { m: 'V', hug: [0, 0] },
      c: [[kid, 0, 0]],
    });
    const result = compare(
      [{ ...col(200), h: 48, l: { m: 'V', hug: [1, 0] } }, root(0)],
      [{ ...col(200), h: 48, l: { m: 'V', hug: [0, 0] } }, root(0)],
    );
    expect(result.ops).toContainEqual({ p: [0], x: [null, 'FIXED'] });
  });
});

describe('inferLayout across browser builds', () => {
  const row = { x: 0, y: 0, w: 100, h: 20 };
  const kid = [{ x: 60, y: 0, w: 40, h: 20 }];
  const full = [{ x: 0, y: 0, w: 100, h: 20 }];
  const css = (justifyContent, alignItems) => ({ display: 'flex', justifyContent, alignItems });

  it('reads flow-end, as Chrome 158 reports flex-end, like flex-end', () => {
    for (const end of ['flex-end', 'flow-end']) {
      expect(inferLayout(row, css(end), kid).primary).toBe('MAX');
      // A child that fills the row: only the CSS tells where it is aligned.
      expect(inferLayout(row, css(end, end), full)).toMatchObject({ primary: 'MAX', cross: 'MAX' });
    }
  });
});
