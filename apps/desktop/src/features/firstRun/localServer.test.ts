import { afterEach, describe, expect, it, vi } from 'vitest';
import { localServerAvailable, readLocalServer } from './localServer';

const invoke = vi.fn();
vi.mock('@tauri-apps/api/core', () => ({ invoke: (cmd: string) => invoke(cmd) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  invoke.mockReset();
});

describe('local_server()', () => {
  it('is absent outside Tauri', async () => {
    expect(localServerAvailable()).toBe(false);
    expect(await readLocalServer()).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('calls the Tauri command and turns empty values into null', async () => {
    vi.stubGlobal('__TAURI_INTERNALS__', {});
    invoke.mockResolvedValue({ url: 'http://127.0.0.1:3000', setupSecret: '' });
    expect(localServerAvailable()).toBe(true);
    expect(await readLocalServer()).toEqual({
      url: 'http://127.0.0.1:3000',
      setupSecret: null,
      localPairSecret: null,
    });
    expect(invoke).toHaveBeenCalledWith('local_server');
  });

  it('is null when the command is missing or fails', async () => {
    vi.stubGlobal('__TAURI_INTERNALS__', {});
    invoke.mockRejectedValue(new Error('unknown command'));
    expect(await readLocalServer()).toBeNull();
  });

  it('ignores the mock in a production build', () => {
    vi.stubGlobal('__kiloLocalServer', () => ({}));
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_KILO_SIM', '');
    expect(localServerAvailable()).toBe(false);
  });
});
