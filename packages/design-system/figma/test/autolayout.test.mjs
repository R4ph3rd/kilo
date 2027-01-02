// @vitest-environment node
// The emulator against Figma's documented behaviour. References, as known when written (the pages
// could not be fetched from the machine that wrote this):
//   Help, « Guide to auto layout » https://help.figma.com/hc/en-us/articles/360040451373
//   Help, « Resizing: hug, fill » https://help.figma.com/hc/en-us/articles/360040451453
//   API  https://developers.figma.com/docs/plugins/api/properties/nodes-layoutwrap/
//        …/nodes-layoutsizinghorizontal/ …/nodes-minwidth/ …/nodes-primaryaxisalignitems/
//        …/nodes-strokesincludedinlayout/ …/nodes-constraints/ …/TextNode-textautoresize/
import { describe, expect, it } from 'vitest';
import { textMeasure } from '../lib/autolayout.mjs';
import { createFakeFigma } from './fakeFigma.mjs';

const figma = createFakeFigma();

function frame(w, h, props = {}) {
  const node = figma.createFrame();
  node.resize(w, h);
  Object.assign(node, props);
  return node;
}
function row(w, h, sizes, props = {}) {
  const node = frame(w, h, { layoutMode: 'HORIZONTAL', ...props });
  node.primaryAxisSizingMode = 'FIXED';
  node.counterAxisSizingMode = 'FIXED';
  for (const [cw, ch] of sizes) node.appendChild(frame(cw, ch));
  return node;
}
const boxes = (node) => node.children.map((c) => [c.x, c.y, c.width, c.height]);

describe('wrap', () => {
  const three = [
    [114.7, 56],
    [114.7, 56],
    [114.7, 56],
  ];
  it('starts a row when the next child does not fit, even by a tenth of a pixel', () => {
    const pad = row(360, 200, three, { layoutWrap: 'WRAP', itemSpacing: 8 });
    expect(boxes(pad)[2]).toEqual([0, 64, 114.7, 56]);
    pad.resize(360.2, 200);
    expect(boxes(pad)[2][1]).toBe(0);
  });
  it('separates rows by counterAxisSpacing and counts the padding', () => {
    const grid = row(
      100,
      100,
      [
        [40, 10],
        [40, 10],
        [40, 10],
      ],
      {
        layoutWrap: 'WRAP',
        itemSpacing: 4,
        counterAxisSpacing: 6,
        paddingLeft: 8,
        paddingRight: 8,
      },
    );
    expect(boxes(grid).map(([x, y]) => [x, y])).toEqual([
      [8, 0],
      [52, 0],
      [8, 16],
    ]);
  });
});

describe('hug and fill', () => {
  it('shares the free space between the children that fill', () => {
    const line = row(
      300,
      40,
      [
        [60, 20],
        [10, 20],
        [10, 20],
      ],
      { itemSpacing: 10 },
    );
    for (const c of line.children.slice(1)) c.layoutSizingHorizontal = 'FILL';
    expect(boxes(line).map(([x, , w]) => [x, w])).toEqual([
      [0, 60],
      [70, 110],
      [190, 110],
    ]);
  });
  it('turns a hugging primary axis fixed when a child fills it, and the reverse', () => {
    const line = row(300, 40, [[10, 20]]);
    line.primaryAxisSizingMode = 'AUTO';
    line.children[0].layoutSizingHorizontal = 'FILL';
    expect(line.primaryAxisSizingMode).toBe('FIXED');
    line.primaryAxisSizingMode = 'AUTO';
    expect(line.children[0].layoutSizingHorizontal).toBe('FIXED');
  });
  it('lets a hugging column keep the width of its widest child, the others filling it', () => {
    const column = frame(10, 10, { layoutMode: 'VERTICAL' });
    column.appendChild(frame(120, 20));
    column.appendChild(frame(40, 20));
    column.counterAxisSizingMode = 'AUTO';
    column.primaryAxisSizingMode = 'AUTO';
    column.children[1].layoutSizingHorizontal = 'FILL';
    expect([column.width, column.height, column.children[1].width]).toEqual([120, 40, 120]);
  });
  it('hugs padding, gaps and inside strokes when they are included', () => {
    const chip = row(
      10,
      10,
      [
        [20, 16],
        [30, 16],
      ],
      { itemSpacing: 4, paddingLeft: 8, paddingRight: 8, strokeWeight: 1.5 },
    );
    chip.strokes = [{}];
    chip.primaryAxisSizingMode = 'AUTO';
    expect(chip.width).toBe(70);
    chip.strokesIncludedInLayout = true;
    expect(chip.width).toBe(73);
    expect(chip.children[0].x).toBe(9.5);
  });
});

describe('min, max and alignment', () => {
  it('stops a filling child at its max and gives the rest to the others', () => {
    const line = row(300, 40, [
      [10, 20],
      [10, 20],
    ]);
    const [a, b] = line.children;
    a.maxWidth = 80;
    a.layoutSizingHorizontal = 'FILL';
    b.layoutSizingHorizontal = 'FILL';
    expect([a.width, b.width]).toEqual([80, 220]);
  });
  it('clamps a hug to the min height', () => {
    const line = row(100, 10, [[10, 20]], { minHeight: 48 });
    line.counterAxisSizingMode = 'AUTO';
    expect(line.height).toBe(48);
  });
  it('puts the free space between the children and ignores itemSpacing', () => {
    const line = row(
      100,
      20,
      [
        [10, 20],
        [10, 20],
        [10, 20],
      ],
      { itemSpacing: 99, primaryAxisAlignItems: 'SPACE_BETWEEN' },
    );
    expect(boxes(line).map(([x]) => x)).toEqual([0, 45, 90]);
  });
  it('leaves absolute children out of the flow', () => {
    const line = row(100, 20, [
      [10, 20],
      [10, 20],
    ]);
    line.primaryAxisSizingMode = 'AUTO';
    line.children[0].layoutPositioning = 'ABSOLUTE';
    line.children[0].x = 7;
    expect([line.width, line.children[0].x, line.children[1].x]).toEqual([10, 7, 0]);
  });
});

describe('constraints and text', () => {
  it('leaves MIN children in place when a plain frame is resized, moves the others', () => {
    const box = frame(100, 100);
    const child = frame(20, 20);
    const stretched = frame(100, 10, {
      constraints: { horizontal: 'STRETCH', vertical: 'MIN' },
    });
    box.appendChild(child);
    box.appendChild(stretched);
    box.resize(200, 100);
    expect([child.x, child.width, stretched.width]).toEqual([0, 20, 200]);
  });
  it('wraps a HEIGHT text on more lines when it is narrower', async () => {
    await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
    const text = figma.createText();
    text.characters = 'x'.repeat(20);
    const one = text.width;
    text.textAutoResize = 'HEIGHT';
    text.resize(one / 2, 20);
    const holder = frame(500, 500);
    holder.appendChild(text);
    expect(text.height).toBeGreaterThanOrEqual(30);
  });
});

describe('textMeasure', () => {
  const text = (over) => ({
    characters: '12',
    fontSize: 16,
    lineHeight: { unit: 'PIXELS', value: 24 },
    fontName: { family: 'Figtree', style: 'Regular' },
    textAutoResize: 'WIDTH_AND_HEIGHT',
    ...over,
  });
  const box = (w, h, lh) => ({ t: 'T', s: '12', fs: 16, fw: 400, ff: 'Figtree', w, h, lh });

  it('leaves out the box of a field or a block that stretched the text', () => {
    const measure = textMeasure([{ nodes: [box(500, 24, 24)] }]);
    expect(measure(text()).w).toBeCloseTo(2 * 16 * 0.52);
  });

  it('takes the line height of the layer, not that of the box it learnt the width from', () => {
    const measure = textMeasure([{ nodes: [box(17, 20, 20)] }]);
    expect(measure(text())).toEqual({ w: 17, h: 24 });
  });
});

describe('textMeasure of a wrapped text', () => {
  const text = 'Impossible de joindre le magasin.';
  const node = (width) => ({
    characters: text,
    fontSize: 16,
    lineHeight: { unit: 'PIXELS', value: 24 },
    fontName: { family: 'Figtree', style: 'Regular' },
    textAutoResize: 'HEIGHT',
    width,
  });

  it('never takes more lines than a narrower box did in the browser', () => {
    const narrow = { t: 'T', s: text, fs: 16, fw: 400, ff: 'Figtree', w: 150, h: 96, lh: 24 };
    // Only an instance captured the two lines of the wider box.
    const instance = { t: 'C', cap: [[0, 0, 289, 48, text, 16]] };
    const measure = textMeasure([{ nodes: [narrow, instance] }]);
    expect(measure(node(292)).h).toBe(48);
    expect(measure(node(200)).h).toBe(96);
  });
});
