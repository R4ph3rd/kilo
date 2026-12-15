import { useEffect, useState } from 'react';

export const ROUTES = [
  'sale',
  'returns',
  'closing',
  'reception',
  'stock',
  'prices',
  'labels',
  'register',
  'settings',
] as const;
export type Route = (typeof ROUTES)[number];

export const DEFAULT_ROUTE: Route = 'sale';

export function parseHash(hash: string): Route {
  const id = hash.replace(/^#\/?/, '');
  return (ROUTES as readonly string[]).includes(id) ? (id as Route) : DEFAULT_ROUTE;
}

export function navigate(route: Route): void {
  window.location.hash = `/${route}`;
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
