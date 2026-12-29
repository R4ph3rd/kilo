/* global window, document, localStorage, crypto, history, location, URL */
// GitHub Pages test build only (K-PLT-137). scripts/build-pages.mjs copies this file next to the
// app and loads it before the bundle. It never ships in the Tauri, Capacitor or server builds.
(function () {
  var base = new URL('./', document.currentScript.src).pathname;

  // The scale simulator needs ?sim=1 on top of the VITE_KILO_SIM=1 build.
  var url = new URL(location.href);
  if (url.searchParams.get('sim') !== '1') {
    url.searchParams.set('sim', '1');
    history.replaceState(history.state, '', url);
  }

  // There is no server behind a static site, so there is nothing to pair with. Give a fresh browser
  // a local identity: the app then opens on the manager account creation. An existing identity is
  // never replaced.
  try {
    var known = ['kilo.identity', 'kilo.sync', 'kilo.deviceId'].some(function (key) {
      return localStorage.getItem(key);
    });
    if (!known) {
      localStorage.setItem(
        'kilo.identity',
        JSON.stringify({
          storeId: 'local-' + crypto.randomUUID().slice(0, 8),
          deviceId: crypto.randomUUID(),
        }),
      );
    }
  } catch {
    // Storage refused: the app shows its usual pairing screen.
  }

  // Links from the index to the download page and the two shop demonstrations. Closable: it sits over the till.
  document.addEventListener('DOMContentLoaded', function () {
    var nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Installation et démonstrations de la boutique');
    nav.style.cssText =
      'position:fixed;left:8px;bottom:8px;z-index:9999;display:flex;gap:12px;align-items:center;' +
      'flex-wrap:wrap;max-width:calc(100% - 16px);' +
      'padding:0 12px;border:1px solid var(--line, #ccc);border-radius:999px;' +
      'background:var(--surface, #fff);color:var(--ink, #222);font-size:14px';
    var add = function (node, label) {
      node.textContent = label;
      node.style.cssText =
        'display:inline-flex;align-items:center;justify-content:center;min-height:48px;' +
        'min-width:48px;color:inherit;background:none;border:0;cursor:pointer;font:inherit';
      nav.appendChild(node);
      return node;
    };
    add(document.createElement('a'), 'Installer Kilo').href = base + 'install/';
    add(document.createElement('a'), 'Boutique').href = base + 'store/';
    add(document.createElement('a'), 'Boutique primeur').href = base + 'store-theme/';
    var close = add(document.createElement('button'), '×');
    close.setAttribute('aria-label', 'Masquer ces liens');
    close.addEventListener('click', function () {
      nav.remove();
    });
    document.body.appendChild(nav);
  });

  // Réglages opens the design system at /storybook/, which is under the sub-path here.
  var open = window.open;
  window.open = function (target) {
    var rest = Array.prototype.slice.call(arguments, 1);
    return open.apply(
      window,
      [target === '/storybook/' ? base + 'storybook/' : target].concat(rest),
    );
  };
})();
