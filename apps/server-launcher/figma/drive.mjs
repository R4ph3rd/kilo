// A stand-in for `window.__TAURI__` that the steps drive by hand (no delays, no real server), then
// the helpers that bring the launcher window to one state. main.tsx keeps a bridge already present.
/* global document, window, navigator */

/** Set by `start`. */
export const live = { url: '', mock: null };

function installBridge(opts) {
  const handlers = {};
  const snapshot = {
    running: opts.running ?? false,
    lastStatus: opts.status ?? null,
    lastError: null,
    exitCode: null,
    stderrTail: opts.stderr ?? [],
  };
  let close;
  const emit = (name, payload) => (handlers[name] ?? []).forEach((h) => h({ payload }));
  window.__figma = {
    emit,
    snapshot,
    close: () => close?.({ preventDefault() {} }),
  };
  window.__TAURI__ = {
    core: {
      async invoke(cmd) {
        if (cmd === 'launcher_settings') return { port: 3000, autoStart: false };
        if (cmd === 'start_server') {
          if (opts.startFails) throw new Error('resources missing');
          snapshot.running = true;
        }
        if (cmd === 'stop_server') snapshot.running = false;
        return { ...snapshot };
      },
    },
    event: {
      async listen(name, handler) {
        (handlers[name] ??= []).push(handler);
        return () => {};
      },
    },
    window: {
      getCurrentWindow: () => ({
        async onCloseRequested(handler) {
          close = handler;
          return () => {};
        },
        async destroy() {},
      }),
    },
  };
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: () => (opts.copyFails ? Promise.reject(new Error('refused')) : Promise.resolve()),
    },
  });
}

export async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(150);
}

/** Back to the top, without the focus ring a click leaves. */
export async function toTop(page) {
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await settle(page);
}

/** Opens the window with the server stopped (nothing starts by itself). */
export async function open(page, opts = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await page.clock.install({ time: new Date('2026-06-15T09:30:00+02:00') });
  await page.addInitScript(installBridge, opts);
  await page.goto(`${live.url}/`);
  await page.getByTestId('state-badge').waitFor();
  await settle(page);
}

export const emit = (page, name, payload) =>
  page.evaluate(([n, p]) => window.__figma.emit(n, p), [name, payload]);

/** Start clicked, then the server answers `payload` (status or error). */
export async function startThen(page, payload) {
  await page.getByTestId('start-button').click();
  await emit(page, 'kilo://status', payload);
}

/** The process ends with `code`; the snapshot read afterwards carries the last messages. */
export async function exit(page, code, stderrTail) {
  await page.evaluate(
    ([c, tail]) => {
      Object.assign(window.__figma.snapshot, { running: false, exitCode: c, stderrTail: tail });
    },
    [code, stderrTail],
  );
  await emit(page, 'kilo://exit', { code });
}

/** Stops the page timers, so that a short-lived confirmation stays on screen. */
export const freeze = (page) => page.clock.pauseAt(new Date('2026-06-15T09:31:00+02:00'));
