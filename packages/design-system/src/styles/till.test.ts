import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'kilo.css'), 'utf8');

describe('till layout rules (K-DSY-055)', () => {
  it('stretches the text of a refund row, never its quantity stepper', () => {
    expect(css).toContain('.kl-refund__row>div:first-child{flex:1;');
    expect(css).not.toMatch(/\.kl-refund__row>div\{/);
  });

  it('wraps the top bar on a phone, its middle slot on a row of its own', () => {
    const phone = css
      .split('\n')
      .find((line) => line.startsWith('@media (max-width:479px){.kl-topbar'));
    expect(phone).toContain('.kl-topbar{flex-wrap:wrap');
    expect(phone).toContain('.kl-topbar__mid{order:1;flex:1 1 100%');
    expect(phone).toContain('.kl-topbar__mid:empty{display:none}');
  });

  it('right-aligns the initial of a tile in a box of the tile width, whatever the letter', () => {
    expect(css).toContain('.kl-tile__art i{position:absolute;left:0;right:8px;text-align:right;');
  });
});
