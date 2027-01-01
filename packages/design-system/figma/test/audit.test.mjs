// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditVariants } from '../lib/audit.mjs';

const data = JSON.parse(readFileSync(resolve(import.meta.dirname, '../kilo-ds.json'), 'utf8'));
const component = (properties, variants) => ({
  components: [{ name: 'X', properties, variants }],
});
const v = (props, node) => ({ props, node });

describe('variant audit', () => {
  it('accepts real props and examples apart', () => {
    const set = component({ size: ['md', 'lg'], Exemple: ['Long'] }, [
      v({ size: 'md' }, 1),
      v({ size: 'lg' }, 2),
      v({ Exemple: 'Long' }, 3),
    ]);
    expect(auditVariants(set)).toEqual([]);
  });

  it.each([
    [
      'a story next to the props',
      { story: ['A', 'B'], size: ['md', 'lg'] },
      [v({ story: 'A', size: 'md' }, 1), v({ story: 'B', size: 'lg' }, 2)],
      'n’a pas de variante voisine',
    ],
    [
      'a value that draws nothing',
      { eager: ['false', 'true'] },
      [v({ eager: 'false' }, 1), v({ eager: 'true' }, 1)],
      'ne change rien',
    ],
    [
      'an uncontrolled twin of a property',
      { checked: ['false', 'true'], defaultChecked: ['false'] },
      [v({ checked: 'false', defaultChecked: 'false' }, 1)],
      'double une autre propriété',
    ],
    [
      'the same combination twice',
      { size: ['md'] },
      [v({ size: 'md' }, 1), v({ size: 'md' }, 2)],
      'combinaison en double',
    ],
    [
      'properties out of order',
      { a: ['1'], b: ['1'] },
      [v({ b: '1', a: '1' }, 1)],
      'ordre des propriétés',
    ],
    [
      'an example that repeats a variant',
      { size: ['md', 'lg'], Exemple: ['Large'] },
      [v({ size: 'md' }, 1), v({ size: 'lg' }, 2), v({ Exemple: 'Large' }, 2)],
      'répète',
    ],
  ])('reports %s', (title, properties, variants, message) => {
    expect(auditVariants(component(properties, variants)).join('\n')).toContain(message);
  });

  // Data generated before K-DSY-058 (no `meta.layout`) is what the human found fault with.
  it('finds nothing in the committed component sets once regenerated', () => {
    const problems = auditVariants(data);
    if (data.meta.layout >= 2) expect(problems).toEqual([]);
    else expect(problems.join('\n')).toContain('n’a pas de variante voisine');
  });
});
