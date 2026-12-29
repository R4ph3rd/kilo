/* global document */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inferLayout } from '../lib/layout.mjs';
import { createBuilder } from '../lib/model.mjs';
import { serialize } from '../lib/serialize.mjs';
import { createMatcher } from '../lib/tokens.mjs';

const tokens = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../src/tokens/tokens.json'), 'utf8'),
);

const rect = (x, y, width, height) => ({ x, y, width, height });

/** jsdom has no layout: each element carries its box in data-rect. */
const env = (theme) => ({
  getRect: (el) => rect(...(el.getAttribute('data-rect') || '0,0,0,0').split(',').map(Number)),
  getTextRect: (nodes) => ({ ...rect(36, 24, 60, 16), lines: 1, nodes }),
  getStyle: (el, pseudo) => {
    if (pseudo) return { content: 'none' };
    const style = {
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      backgroundColor: 'rgba(0, 0, 0, 0)',
      fontFamily: 'Figtree, sans-serif',
      fontSize: '16px',
      fontWeight: '400',
      lineHeight: '24px',
      color: theme === 'dark' ? 'rgb(247, 245, 240)' : 'rgb(11, 5, 29)',
    };
    Object.assign(style, JSON.parse(el.getAttribute('data-style') || '{}'));
    if (theme === 'dark' && el.getAttribute('data-dark')) {
      style.backgroundColor = el.getAttribute('data-dark');
    }
    return style;
  },
});

function fixture() {
  const card = JSON.stringify({
    display: 'flex',
    flexDirection: 'row',
    columnGap: '8px',
    paddingTop: '12px',
    paddingRight: '12px',
    paddingBottom: '12px',
    paddingLeft: '12px',
    alignItems: 'center',
    backgroundColor: 'rgb(255, 255, 255)',
    borderTopLeftRadius: '16px',
    borderTopRightRadius: '16px',
    borderBottomRightRadius: '16px',
    borderBottomLeftRadius: '16px',
  });
  document.body.innerHTML = `
    <div id="root" data-rect="0,0,400,100">
      <div class="kl-card" data-rect="0,0,200,48" data-dark="rgb(27, 22, 40)" data-style='${card}'>
        <svg data-rect="12,12,24,24" viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0h24"/></svg>
        <span data-rect="44,12,60,24">Bonjour</span>
        <span data-rect="0,0,1,1" data-style='{"overflow":"hidden"}'>caché</span>
        <input data-rect="112,12,60,24" value="4,50">
      </div>
    </div>`;
  return document.getElementById('root');
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('serializer', () => {
  it('keeps boxes, text, svg and input values and skips hidden helpers', () => {
    const tree = serialize(fixture(), env('light'));
    expect(tree.rect).toEqual({ x: 0, y: 0, w: 200, h: 48 });
    const [card] = tree.children;
    expect(card.name).toBe('kl-card');
    expect(card.children.map((c) => c.type)).toEqual(['svg', 'box', 'box']);
    const [icon, span, input] = card.children;
    expect(icon.svg).toContain('width="24"');
    expect(icon.svg).not.toContain('aria-hidden');
    expect(span.children[0].text).toBe('Bonjour');
    // A text box is as tall as its line, centred on the measured glyphs.
    expect(span.children[0].rect).toMatchObject({ y: 20, h: 24 });
    expect(input.children[0].text).toBe('4,50');
  });

  it('can be rebuilt from its source, as it is injected in the browser', () => {
    const injected = new Function(`return (${serialize.toString()})`)();
    expect(injected(fixture(), env('light')).children).toHaveLength(1);
  });

  it('converts light and dark trees into token-bound layers', () => {
    const root = fixture();
    const builder = createBuilder(createMatcher(tokens));
    const index = builder.add(serialize(root, env('light')), serialize(root, env('dark')), 'Card');
    // The card fills the story: it is the variant itself.
    const card = builder.nodes[index];
    expect(card.n).toBe('kl-card');
    expect(card.f).toEqual({ v: 'surface' });
    expect(card.r).toEqual(['radius-md', 'radius-md', 'radius-md', 'radius-md']);
    expect(card.hv).toBe('size-touch');
    expect(card.l).toMatchObject({ m: 'H', gap: 8, ca: 'CENTER' });
    expect(card.l.b).toEqual({
      gap: 'space-2',
      pad: ['space-3', 'space-3', 'space-3', 'space-3'],
    });
    const text = builder.nodes[card.c[1][0]];
    expect(text).toMatchObject({ t: 'T', s: 'Bonjour', ts: 'Text/body', f: { v: 'ink' } });
  });

  it('walks past the preview decorator and keeps its background out', () => {
    const root = fixture();
    root.innerHTML = `<div data-theme="light" data-rect="0,0,400,100" data-style='{"backgroundColor":"rgb(250, 248, 242)"}'>${root.innerHTML}</div>`;
    const tree = serialize(root, env('light'));
    expect(tree.rect).toEqual({ x: 0, y: 0, w: 200, h: 48 });
    expect(tree.children.map((c) => c.name)).toEqual(['kl-card']);
  });

  it('counts values without a token', () => {
    const builder = createBuilder(createMatcher(tokens));
    const node = (style) => ({
      type: 'box',
      name: 'kl-x',
      rect: { x: 0, y: 0, w: 10, h: 10 },
      style,
      children: [],
    });
    const tree = node({ backgroundColor: 'rgb(1, 2, 3)', borderTopLeftRadius: '7px' });
    builder.add(tree, tree, 'X');
    expect(builder.ecarts().map((e) => `${e.kind} ${e.value}`)).toEqual([
      'couleur #010203',
      'rayon 7px',
    ]);
  });
});

describe('auto layout inference', () => {
  const parent = { x: 0, y: 0, w: 100, h: 100 };

  it('uses the CSS values when they reproduce the positions', () => {
    const kids = [
      { x: 30, y: 0, w: 40, h: 20 },
      { x: 30, y: 28, w: 40, h: 20 },
    ];
    const style = { display: 'flex', flexDirection: 'column', rowGap: '8px', alignItems: 'center' };
    expect(inferLayout(parent, style, kids)).toMatchObject({
      mode: 'VERTICAL',
      gap: 8,
      cross: 'CENTER',
      source: 'css',
    });
  });

  it('falls back to measured margins, then to no layout when children overlap', () => {
    const measured = inferLayout(parent, {}, [
      { x: 4, y: 4, w: 50, h: 10 },
      { x: 4, y: 20, w: 50, h: 10 },
    ]);
    expect(measured).toMatchObject({ gap: 6, pad: [4, 0, 0, 4], source: 'measured' });
    expect(
      inferLayout(parent, {}, [
        { x: 0, y: 0, w: 50, h: 50 },
        { x: 10, y: 10, w: 50, h: 50 },
      ]),
    ).toBeNull();
  });

  it('wraps grid rows', () => {
    const kids = [0, 1, 2].map((i) => ({
      x: (i % 2) * 52,
      y: Math.floor(i / 2) * 22,
      w: 48,
      h: 20,
    }));
    const style = { display: 'grid', columnGap: '4px', rowGap: '2px' };
    expect(inferLayout(parent, style, kids)).toMatchObject({ wrap: true, gap: 4, crossGap: 2 });
  });
});
