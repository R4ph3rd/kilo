import { useEffect, useState } from 'react';

export const ROUTES = [
  'sale',
  'orders',
  'returns',
  'closing',
  'reception',
  'stock',
  'prices',
  'labels',
  'register',
  'compliance',
  'management',
  'settings',
] as const;
export type Route = (typeof ROUTES)[number];

export const DEFAULT_ROUTE: Route = 'sale';

export function parseHash(hash: string): Route {
  const id = hash.replace(/^#\/?/, '').split('/')[0] ?? '';
  return (ROUTES as readonly string[]).includes(id) ? (id as Route) : DEFAULT_ROUTE;
}

/** Part of the hash after the route (`#/prices/review` gives `review`), or null. */
export function parseSubRoute(hash: string): string | null {
  const [, ...rest] = hash.replace(/^#\/?/, '').split('/');
  return rest.length > 0 && rest[0] ? rest.join('/') : null;
}

export function navigate(route: Route, sub?: string): void {
  window.location.hash = sub ? `/${route}/${sub}` : `/${route}`;
  // Notify synchronously so the UI does not wait for the browser's async hashchange.
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    onChange();
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
