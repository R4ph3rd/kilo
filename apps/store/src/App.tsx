import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { Storefront, StorefrontProduct } from '@kilo/core';
import {
  Banner,
  Button,
  CartDrawer,
  Container,
  ProgressBar,
  SearchField,
  StoreFooter,
  StoreHeader,
  Text,
} from '@kilo/design-system';
import { CartLines, CartSummaryBox } from './components/CartView';
import { NoticeDialog } from './components/NoticeDialog';
import { PageTitle } from './components/PageTitle';
import { StoreContext, type CartApi, type StoreContextValue } from './components/context';
import { t } from './i18n';
import { footerLabels, headerLabels } from './i18n/labels';
import {
  StoreLoadError,
  fetchStorefront,
  imageUrl,
  loadConfig,
  type LoadFailure,
  type StoreConfig,
  type StorefrontSnapshot,
} from './lib/api';
import { cartReducer, cartTotals, lineKey, loadCart, resolveCart, saveCart } from './lib/cart';
import { demoPhotoSrc } from './lib/demoPhotos';
import { parseHours, splitAddress } from './lib/footer';
import { toStoreCategory } from './lib/illustration';
import { href, navigate, parseRoute, type Route } from './lib/route';
import { CartPage } from './screens/CartPage';
import { Category } from './screens/Category';
import { Home } from './screens/Home';
import { Offer } from './screens/Offer';
import { Product } from './screens/Product';
import { Search } from './screens/Search';

const REFRESH_MS = 60_000;

type Load =
  | { state: 'loading' }
  | { state: 'error'; reason: LoadFailure }
  | { state: 'ready'; config: StoreConfig; snapshot: StorefrontSnapshot };

function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function App({ fetchImpl }: { fetchImpl?: typeof fetch } = {}) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const config = await loadConfig(window.location.search, fetchImpl);
        const snapshot = await fetchStorefront(config, fetchImpl);
        if (!cancelled) setLoad({ state: 'ready', config, snapshot });
      } catch (e) {
        const reason = e instanceof StoreLoadError ? e.reason : 'network';
        if (!cancelled) setLoad({ state: 'error', reason });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt, fetchImpl]);

  // Refresh when the tab comes back after a while: revalidates with the ETag, keeps the page on failure.
  const ready = load.state === 'ready' ? load : null;
  useEffect(() => {
    if (!ready) return;
    let last = Date.now();
    let snapshot = ready.snapshot;
    const onVisible = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < REFRESH_MS) return;
      last = Date.now();
      try {
        const next = await fetchStorefront(ready.config, fetchImpl, snapshot);
        if (next !== snapshot) {
          snapshot = next;
          setLoad({ state: 'ready', config: ready.config, snapshot: next });
        }
      } catch {
        // Keep showing the last storefront; the next visit tries again.
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [ready, fetchImpl]);

  if (load.state === 'ready')
    return <Shop config={load.config} storefront={load.snapshot.storefront} />;
  return (
    <main>
      <Container gap={6}>
        <PageTitle title={t('error.siteName')} storeName="" manageFocus={false} />
        {load.state === 'loading' ? (
          <ProgressBar label={t('status.loading')} />
        ) : (
          <Banner
            tone={load.reason === 'not_configured' ? 'info' : 'danger'}
            title={t(load.reason === 'not_configured' ? 'error.notConfiguredTitle' : 'error.title')}
            data-testid="load-error"
            action={
              <Button
                onClick={() => {
                  setLoad({ state: 'loading' });
                  setAttempt((n) => n + 1);
                }}
              >
                {t('error.retry')}
              </Button>
            }
          >
            {t(`error.${load.reason}`)}
          </Banner>
        )}
      </Container>
    </main>
  );
}

function Shop({ config, storefront }: { config: StoreConfig; storefront: Storefront }) {
  const route = useHashRoute();
  const [lines, dispatch] = useReducer(cartReducer, undefined, () => loadCart());
  const [drawer, setDrawer] = useState(false);
  const [notice, setNotice] = useState(false);
  const [query, setQuery] = useState(() => (route.name === 'search' ? route.q : ''));

  useEffect(() => saveCart(lines), [lines]);
  // Any navigation closes the cart panel.
  useEffect(() => {
    const close = () => setDrawer(false);
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, []);

  const resolved = useMemo(() => resolveCart(lines, storefront), [lines, storefront]);
  const totals = useMemo(() => cartTotals(resolved), [resolved]);

  const cart = useMemo<CartApi>(
    () => ({
      lines: resolved,
      totals,
      find: (kind, id) => resolved.find((r) => r.state.key === lineKey(kind, id)),
      addProduct: (product: StorefrontProduct, opts) =>
        dispatch({
          type: 'add',
          line: {
            kind: 'product',
            id: product.id,
            name: product.name,
            quantity: opts?.quantity,
            weight: product.unit === 'kg' ? (opts?.weight ?? 500) : undefined,
          },
        }),
      addOffer: (id, name) => dispatch({ type: 'add', line: { kind: 'offer', id, name } }),
      setQuantity: (key, quantity) => dispatch({ type: 'setQuantity', key, quantity }),
      setWeight: (key, weight) => dispatch({ type: 'setWeight', key, weight }),
      remove: (keys) => dispatch({ type: 'remove', keys }),
    }),
    [resolved, totals],
  );

  const categoryMap = useMemo(
    () => new Map(storefront.categories.map((c) => [c.id, toStoreCategory(c.illustration)])),
    [storefront],
  );
  const ctx = useMemo<StoreContextValue>(
    () => ({
      storefront,
      imageSrc: (id, size) => demoPhotoSrc(id, size) ?? imageUrl(config, id),
      categoryOf: (categoryId) => categoryMap.get(categoryId) ?? 'autre',
      categoryName: (categoryId) =>
        storefront.categories.find((c) => c.id === categoryId)?.name ?? categoryId,
      cart,
      openCart: () => setDrawer(true),
      closeCart: () => setDrawer(false),
      showNotice: () => {
        setDrawer(false);
        setNotice(true);
      },
    }),
    [storefront, config, categoryMap, cart],
  );

  const onSearch = useCallback((value: string) => {
    setQuery(value);
    if (value.trim()) navigate(href.search(value), true);
    else if (parseRoute(window.location.hash).name === 'search') navigate(href.home(), true);
  }, []);

  const { store } = storefront;
  const address = [
    ...splitAddress(store.address),
    ...(store.phone ? [t('footer.phone', { phone: store.phone })] : []),
  ];

  let page;
  switch (route.name) {
    case 'category':
      page = <Category key={`c:${route.id}`} id={route.id} />;
      break;
    case 'search':
      page = <Search key="search" q={route.q} />;
      break;
    case 'product':
      page = <Product key={`p:${route.id}`} id={route.id} />;
      break;
    case 'offer':
      page = <Offer key={`o:${route.id}`} id={route.id} />;
      break;
    case 'cart':
      page = <CartPage key="cart" />;
      break;
    default:
      page = <Home key="home" />;
  }

  return (
    <StoreContext.Provider value={ctx}>
      <StoreHeader
        name={store.name}
        homeHref={href.home()}
        labels={headerLabels}
        cartCount={totals.count}
        onCartClick={() => setDrawer(true)}
        search={
          <SearchField
            fullWidth
            placeholder={t('header.search')}
            value={query}
            onChange={(e) => onSearch(e.target.value)}
          />
        }
        accountLabel={t('header.signIn')}
        onAccountClick={() => setNotice(true)}
      />
      <main>{page}</main>
      <StoreFooter
        name={store.name}
        address={address}
        hours={parseHours(store.hours)}
        pickupInfo={store.pickupInfo ? <Text>{store.pickupInfo}</Text> : undefined}
        labels={footerLabels}
      />
      <CartDrawer
        open={drawer}
        title={t('cart.title')}
        closeLabel={t('cart.close')}
        onClose={() => setDrawer(false)}
        footer={cart.lines.length > 0 ? <CartSummaryBox /> : undefined}
      >
        <CartLines inDrawer />
      </CartDrawer>
      {notice && <NoticeDialog onClose={() => setNotice(false)} />}
    </StoreContext.Provider>
  );
}
