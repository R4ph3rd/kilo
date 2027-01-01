// @vitest-environment node
import { fillBits } from '../lib/screens/diff.mjs';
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
