/** Hash routes: no router dependency, same build at any base path. */
export type Route =
  | { name: 'home' }
  | { name: 'category'; id: string }
  | { name: 'search'; q: string }
  | { name: 'product'; id: string }
  | { name: 'offer'; id: string }
  | { name: 'cart' }
  | { name: 'legal' };

export const ALL_CATEGORIES = 'all';

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const [path = '', query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(safeDecode);
  const [head, arg] = parts;
  switch (head) {
    case 'categorie':
      return { name: 'category', id: arg ?? ALL_CATEGORIES };
    case 'recherche':
      return { name: 'search', q: new URLSearchParams(query).get('q') ?? '' };
    case 'produit':
      return arg ? { name: 'product', id: arg } : { name: 'home' };
    case 'offre':
      return arg ? { name: 'offer', id: arg } : { name: 'home' };
    case 'panier':
      return { name: 'cart' };
    case 'mentions-legales':
      return { name: 'legal' };
    default:
      return { name: 'home' };
  }
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export const href = {
  home: () => '#/',
  category: (id: string) => `#/categorie/${encodeURIComponent(id)}`,
  search: (q: string) => `#/recherche?q=${encodeURIComponent(q)}`,
  product: (id: string) => `#/produit/${encodeURIComponent(id)}`,
  offer: (id: string) => `#/offre/${encodeURIComponent(id)}`,
  cart: () => '#/panier',
  legal: () => '#/mentions-legales',
};

export function navigate(target: string, replace = false): void {
  if (replace) {
    const url = new URL(window.location.href);
    url.hash = target;
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}
