/* global IDBDatabase, crypto, document, indexedDB, location, navigator, sessionStorage, window */
// Runs in the page before any app script. Everything here removes a source of nondeterminism or
// puts the browser into the condition a screen state needs. Flags are written by `reset()`.
export function initScript() {
  if (location.pathname === '/__blank') return;
  const flags = JSON.parse(sessionStorage.getItem('figma.flags') || '{}');

  // Ids and random values: seeded, with a new sequence per page load so ids never collide.
  const load = Number(sessionStorage.getItem('figma.load') || '0') + 1;
  sessionStorage.setItem('figma.load', String(load));
  let s = (0x9e3779b9 * load) >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  Math.random = () => next() / 4294967296;
  crypto.getRandomValues = (a) => {
    const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < bytes.length; i++) bytes[i] = next() & 255;
    return a;
  };
  crypto.randomUUID = () => {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };

  // Signatures and the public key of the register: fixed, so chain hashes are stable.
  const subtle = crypto.subtle;
  const isEc = (alg) => (alg?.name ?? alg) === 'ECDSA';
  const fake = async (data) => {
    const a = new Uint8Array(await subtle.digest('SHA-256', data));
    const out = new Uint8Array(64);
    out.set(a);
    out.set(a, 32);
    return out;
  };
  const realGenerate = subtle.generateKey.bind(subtle);
  const realExport = subtle.exportKey.bind(subtle);
  const realImport = subtle.importKey.bind(subtle);
  const realSign = subtle.sign.bind(subtle);
  const realVerify = subtle.verify.bind(subtle);
  subtle.generateKey = (alg, ...rest) =>
    flags.noSigner ? Promise.reject(new Error('no key')) : realGenerate(alg, ...rest);
  subtle.exportKey = (format, key) =>
    format === 'jwk' && key.type === 'public' && key.algorithm.name === 'ECDSA'
      ? Promise.resolve({
          kty: 'EC',
          crv: 'P-256',
          x: 'kiloFigmaPublicKeyXkiloFigmaPublicKeyXkil',
          y: 'kiloFigmaPublicKeyYkiloFigmaPublicKeyYkil',
          ext: true,
          key_ops: ['verify'],
        })
      : realExport(format, key);
  subtle.importKey = (format, data, alg, ...rest) =>
    format === 'jwk' && isEc(alg)
      ? realGenerate({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']).then(
          (p) => p.publicKey,
        )
      : realImport(format, data, alg, ...rest);
  subtle.sign = (alg, key, data) => (isEc(alg) ? fake(data) : realSign(alg, key, data));
  subtle.verify = async (alg, key, signature, data) => {
    if (!isEc(alg)) return realVerify(alg, key, signature, data);
    const a = new Uint8Array(signature);
    const b = await fake(data);
    return a.length === b.length && a.every((x, i) => x === b[i]);
  };
  if (flags.noSigner) {
    // The stored key pair is not read either: the till is closed.
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = (name, ...rest) => {
      if (String(name).includes('key') || String(name).includes('signer'))
        throw new Error('key store unavailable');
      return open(name, ...rest);
    };
  }

  // Database states: never opens (loading) or refuses to open (storage error).
  if (flags.idb === 'hang') {
    const real = indexedDB.open.bind(indexedDB);
    indexedDB.open = () => {
      const request = real('figma-hang');
      request.addEventListener = () => {};
      return request;
    };
  }
  // Fault injection switched on later by a scenario (unprotected ticket).
  const tx = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (...args) {
    if (window.__figmaFailDrafts && this.name === 'kilo-drafts') throw new Error('stockage plein');
    return tx.apply(this, args);
  };

  // Confirmations and toasts stay on screen instead of leaving after 2.5 s or 4 s.
  const timeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...args) =>
    ms === 2500 || ms === 4000 ? 0 : timeout(fn, ms, ...args);

  // Print views leave the screen as soon as the dialog opens: keep a still copy of the paper.
  // Only the scenarios whose frame is the paper ask for it; elsewhere the dialog is just closed.
  window.print = () => {
    if (!window.__figmaKeepPrint) return;
    // The paper is what is not hidden at this moment (app/print.tsx hides the rest).
    const html = [...document.body.children]
      .filter((el) => !el.hidden && el.tagName !== 'SCRIPT')
      .map((el) => el.innerHTML)
      .join('');
    const root = document.getElementById('root');
    window.__figmaPrintSnapshot();
    timeout(() => {
      root.innerHTML = html;
      root.dataset.figmaPrinted = '1';
    }, 400);
  };

  if (flags.capacitor) window.Capacitor = { isNativePlatform: () => true };
  if (flags.camera) {
    window.BarcodeDetector = class {
      async detect() {
        return [];
      }
    };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          if (flags.camera === 'refused') throw new Error('NotAllowedError');
          const c = document.createElement('canvas');
          c.width = 640;
          c.height = 480;
          const g = c.getContext('2d');
          g.fillStyle = '#444';
          g.fillRect(0, 0, 640, 480);
          const stream = c.captureStream(5);
          timeout(() => g.fillRect(0, 0, 640, 480), 200);
          return stream;
        },
      },
    });
  }

  // React component names on screen, for the coverage test (the build is not minified).
  const roots = new Set();
  const printed = new Set();
  const drawn = (fiber) => {
    if (typeof fiber.type === 'string') return true;
    for (let c = fiber.child; c; c = c.sibling) if (drawn(c)) return true;
    return false;
  };
  const names = (into) => {
    for (const root of roots) {
      const stack = [root.current];
      while (stack.length) {
        const f = stack.pop();
        const type = f.type;
        // A component that rendered nothing was mounted, not shown: it does not count.
        if (typeof type === 'function' && type.name && drawn(f))
          into.add(type.name.replace(/\$\d+$/, ''));
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
    }
    return into;
  };
  window.__figmaComponents = () => [...names(new Set(printed))];
  window.__figmaPrintSnapshot = () => names(printed);
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    isDisabled: false,
    supportsFiber: true,
    renderers: new Map(),
    inject: () => 1,
    checkDCE() {},
    onScheduleFiberRoot() {},
    onCommitFiberRoot: (_id, root) => roots.add(root),
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
  };
}
