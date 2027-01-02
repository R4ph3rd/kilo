// The variant audit: what a designer meets as a conflict or as a property that does nothing.

import { EXAMPLE } from './variants-names.mjs';

const order = (props, properties) => properties.filter((p) => props[p] !== undefined).join();

/**
 * @param data {components: {name, properties, variants: {props, node}[]}[]}
 * @returns {string[]} one line per problem
 */
export function auditVariants(data) {
  const problems = [];
  for (const component of data.components) {
    const say = (text) => problems.push(`${component.name} : ${text}`);
    const names = Object.keys(component.properties || {});
    const lower = names.map((n) => n.toLowerCase());
    if (new Set(lower).size !== lower.length) say('noms de propriétés en double');
    for (const name of names) {
      const twin = /^default([A-Z].*)$/.exec(name);
      if (twin && names.includes(twin[1][0].toLowerCase() + twin[1].slice(1)))
        say(`« ${name} » double une autre propriété`);
    }
    const combos = new Set();
    for (const v of component.variants) {
      const keys = Object.keys(v.props);
      if (!keys.length) say('variante sans propriété');
      if (keys.join() !== order(v.props, names)) say(`ordre des propriétés : ${keys.join()}`);
      for (const [key, value] of Object.entries(v.props))
        if (/[=,]/.test(key) || /[=,]/.test(value) || value === '')
          say(`nom non conforme ${key}=${value}`);
      const combo = JSON.stringify(Object.entries(v.props).sort());
      if (combos.has(combo)) say(`combinaison en double ${combo}`);
      combos.add(combo);
    }
    // Two sets: the real props, and the examples. Within each, the same properties everywhere.
    const examples = component.variants.filter((v) => v.props[EXAMPLE] !== undefined);
    const main = component.variants.filter((v) => v.props[EXAMPLE] === undefined);
    if (examples.some((v) => Object.keys(v.props).length > 1))
      say('un exemple porte d’autres propriétés que « Exemple »');
    const shape = (v) => Object.keys(v.props).join();
    if (new Set(main.map(shape)).size > 1) say('les variantes n’ont pas les mêmes propriétés');
    const drawn = new Map(main.map((v) => [v.node, v]));
    for (const v of examples) {
      const known = drawn.get(v.node);
      if (known)
        say(`l’exemple « ${v.props[EXAMPLE]} » répète ${Object.values(known.props).join(' ')}`);
      drawn.set(v.node, v);
    }
    // Every value draws something the other values of its property do not, somewhere.
    for (const property of names.filter((n) => n !== EXAMPLE)) {
      const values = [...new Set(main.map((v) => v.props[property]))].filter(
        (v) => v !== undefined,
      );
      if (values.length === 1) say(`« ${property} » n’a qu’une valeur`);
      const rest = (v) =>
        Object.entries(v.props)
          .filter(([k]) => k !== property)
          .join();
      const groups = new Map();
      for (const v of main) groups.set(rest(v), [...(groups.get(rest(v)) || []), v]);
      for (const value of values) {
        const changes = [...groups.values()].some((group) => {
          const own = group.find((v) => v.props[property] === value);
          return own && group.some((v) => v !== own && v.node !== own.node);
        });
        const compared = [...groups.values()].some(
          (g) => g.length > 1 && g.some((v) => v.props[property] === value),
        );
        if (!changes && compared) say(`« ${property}=${value} » ne change rien`);
        if (!compared && values.length > 1)
          say(`« ${property}=${value} » n’a pas de variante voisine`);
      }
    }
  }
  return problems;
}
