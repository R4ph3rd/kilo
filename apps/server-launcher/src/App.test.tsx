import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { createMockBridge } from './mock';
import type { LauncherStatus } from './tauri';

const status = (over: Partial<LauncherStatus> = {}): LauncherStatus => ({
  type: 'status',
  version: '0.0.3',
  state: 'setup',
  port: 3000,
  localUrl: 'http://localhost:3000',
  lanUrls: ['http://192.168.1.42:3000', 'http://10.0.0.5:3000'],
  otherAddresses: ['100.64.0.7'],
  setupToken: 'TOKEN-SECRET-123',
  configPath: '/x/kilo-server.json',
  ...over,
});

function install(opts: Parameters<typeof createMockBridge>[0] = {}) {
  const bridge = createMockBridge({ delayMs: 1000000, autoStart: false, ...opts });
  const invoke = vi.spyOn(bridge.core, 'invoke');
  let closeHandler: ((e: { preventDefault(): void }) => void) | undefined;
  const destroy = vi.fn().mockResolvedValue(undefined);
  window.__TAURI__ = {
    ...bridge,
    window: {
      getCurrentWindow: () => ({
        onCloseRequested: async (h) => {
          closeHandler = h;
          return () => {};
        },
        destroy,
      }),
    },
  };
  return { bridge, invoke, destroy, close: () => closeHandler };
}

afterEach(() => {
  delete window.__TAURI__;
});

describe('Kilo Serveur window', () => {
  it('shows the stopped state, title, version and an editable port', () => {
    install();
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Kilo Serveur' })).toBeInTheDocument();
    expect(screen.getByTestId('version')).toHaveTextContent('Version');
    expect(screen.getByTestId('state-badge')).toHaveTextContent('Arrêté');
    expect(screen.getByLabelText(/Port/)).toHaveValue('3000');
    expect(screen.getByLabelText(/Port/)).toBeEnabled();
  });

  it('starts with the chosen port, then goes setup then running', async () => {
    const { bridge, invoke } = install();
    const user = userEvent.setup();
    render(<App />);
    const port = screen.getByLabelText(/Port/);
    await user.clear(port);
    await user.type(port, '3100');
    await user.click(screen.getByTestId('start-button'));
    expect(invoke).toHaveBeenCalledWith('start_server', { port: 3100 });
    expect(screen.getByTestId('state-badge')).toHaveTextContent('Démarrage');
    expect(screen.getByLabelText(/Port/)).toBeDisabled();

    act(() => bridge.emit('kilo://status', status({ port: 3100 })));
    expect(screen.getByTestId('state-badge')).toHaveTextContent('Installation à terminer');
    expect(screen.getByText('Adresse à saisir dans l’app Kilo')).toBeInTheDocument();
    expect(screen.getByTestId('address-primary-value')).toHaveTextContent(
      'http://192.168.1.42:3000',
    );
    expect(screen.getByTestId('address-other-0-value')).toHaveTextContent(
      '100.64.0.7 (https requis)',
    );
    expect(screen.getByTestId('setup-steps')).toHaveTextContent('Installer le serveur');
    expect(screen.getByTestId('provisional-token-http')).toBeInTheDocument();

    act(() => bridge.emit('kilo://status', status({ state: 'running', setupToken: null })));
    expect(screen.getByTestId('state-badge')).toHaveTextContent('En service');
    expect(screen.queryByTestId('token-field')).not.toBeInTheDocument();
    expect(screen.queryByText('TOKEN-SECRET-123')).not.toBeInTheDocument();
    expect(screen.getByTestId('stop-button')).toBeEnabled();
  });

  it('falls back to the local URL when there is no LAN address', async () => {
    const { bridge } = install();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('start-button'));
    act(() =>
      bridge.emit('kilo://status', status({ lanUrls: [], state: 'running', setupToken: null })),
    );
    expect(screen.getByTestId('address-primary-value')).toHaveTextContent('http://localhost:3000');
  });

  it('masks the token, reveals it and copies with a feedback', async () => {
    const { bridge } = install();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('start-button'));
    act(() => bridge.emit('kilo://status', status()));
    const field = screen.getByTestId('token-field');
    expect(field).toHaveAttribute('type', 'password');
    await user.click(screen.getByTestId('token-toggle'));
    expect(field).toHaveAttribute('type', 'text');
    await user.click(screen.getByTestId('token-copy'));
    expect(await navigator.clipboard.readText()).toBe('TOKEN-SECRET-123');
    expect(await screen.findByText('Code d’installation copié')).toBeInTheDocument();
  });

  it('copies an address and confirms under its own button', async () => {
    const { bridge } = install();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('start-button'));
    act(() => bridge.emit('kilo://status', status()));
    await user.click(screen.getByTestId('address-primary-copy'));
    expect(await navigator.clipboard.readText()).toBe('http://192.168.1.42:3000');
    expect(await screen.findByText('Adresse copiée')).toBeInTheDocument();
  });

  it('maps EADDRINUSE to a plain French port message and lists stderr in the details', async () => {
    const { bridge, invoke } = install();
    invoke.mockImplementation(async (cmd) =>
      cmd === 'server_state'
        ? {
            running: false,
            lastStatus: null,
            lastError: null,
            exitCode: 1,
            stderrTail: ['listen EADDRINUSE :::3000'],
          }
        : {},
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('start-button'));
    act(() => {
      bridge.emit('kilo://status', {
        type: 'error',
        message: 'listen EADDRINUSE: address already in use :::3000',
        code: 'EADDRINUSE',
      });
      bridge.emit('kilo://exit', { code: 1 });
    });
    await waitFor(() => expect(screen.getByTestId('state-badge')).toHaveTextContent('Erreur'));
    expect(
      within(screen.getByTestId('error-banner')).getByText('Le port 3000 est déjà occupé'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('details')).toHaveTextContent('Détails');
    await waitFor(() =>
      expect(screen.getByTestId('details')).toHaveTextContent('listen EADDRINUSE :::3000'),
    );
    expect(screen.getByLabelText(/Port/)).toBeEnabled();
  });

  const emitError = async (code: string | null, message: string) => {
    const ctx = install();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('start-button'));
    act(() => ctx.bridge.emit('kilo://status', { type: 'error', message, code }));
    return { ...ctx, user };
  };

  it('a missing database is not PostgreSQL introuvable and offers Réinstaller', async () => {
    await emitError('3D000', 'database "kilo" does not exist');
    const banner = screen.getByTestId('error-banner');
    expect(within(banner).getByText('La base de données Kilo est introuvable')).toBeInTheDocument();
    expect(banner).toHaveTextContent('Elle a peut-être été supprimée.');
    expect(screen.queryByText('PostgreSQL est introuvable')).not.toBeInTheDocument();
    expect(screen.getByTestId('reinstall-button')).toBeInTheDocument();
  });

  it.each(['28P01', '28000'])('login refused %s offers Réinstaller', async (code) => {
    await emitError(code, 'password authentication failed for user "kilo_app"');
    expect(screen.getByText('PostgreSQL refuse le compte Kilo')).toBeInTheDocument();
    expect(screen.getByTestId('reinstall-button')).toBeInTheDocument();
  });

  it('an unreachable PostgreSQL keeps the hint and has no Réinstaller', async () => {
    await emitError('57P03', 'the database system is starting up');
    expect(screen.getByText('PostgreSQL est introuvable')).toBeInTheDocument();
    expect(screen.queryByTestId('reinstall-button')).not.toBeInTheDocument();
  });

  it('an other error shows the generic message with its code', async () => {
    await emitError('XX000', 'boom');
    expect(screen.getByText('Le serveur a rencontré une erreur')).toBeInTheDocument();
    expect(screen.getByTestId('error-banner')).toHaveTextContent('Code pour l’assistance : XX000.');
    expect(screen.queryByTestId('reinstall-button')).not.toBeInTheDocument();
  });

  it('Réinstaller asks for confirmation, then restarts with resetConfig', async () => {
    const { invoke, user } = await emitError('3D000', 'database "kilo" does not exist');
    await user.click(screen.getByTestId('reinstall-button'));
    expect(screen.getByText('Réinstaller le serveur ?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(invoke).not.toHaveBeenCalledWith(
      'start_server',
      expect.objectContaining({ resetConfig: true }),
    );
    await user.click(screen.getByTestId('reinstall-button'));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Réinstaller' }));
    expect(invoke).toHaveBeenCalledWith('start_server', { port: 3000, resetConfig: true });
    expect(screen.queryByTestId('reinstall-button')).not.toBeInTheDocument();
  });

  it('maps database errors to PostgreSQL introuvable', async () => {
    const { bridge } = install();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('start-button'));
    act(() =>
      bridge.emit('kilo://status', {
        type: 'error',
        message: 'connect ECONNREFUSED 127.0.0.1:5432',
        code: 'ECONNREFUSED',
      }),
    );
    expect(screen.getByText('PostgreSQL est introuvable')).toBeInTheDocument();
    expect(screen.getByTestId('postgres-url-value')).toHaveTextContent(
      'https://www.postgresql.org/download/',
    );
  });

  it('shows an error when the start command fails', async () => {
    const { invoke } = install();
    invoke.mockRejectedValue('resources missing');
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('start-button'));
    await waitFor(() => expect(screen.getByTestId('state-badge')).toHaveTextContent('Erreur'));
    expect(screen.getByText('Le serveur n’a pas pu démarrer')).toBeInTheDocument();
  });

  it('refuses an invalid port', async () => {
    install();
    const user = userEvent.setup();
    render(<App />);
    const port = screen.getByLabelText(/Port/);
    await user.clear(port);
    await user.type(port, '99999');
    expect(screen.getByTestId('start-button')).toBeDisabled();
    expect(screen.getByText('Saisissez un port entre 1 et 65535.')).toBeInTheDocument();
  });

  it('asks for confirmation when closing while running, and stops then quits on confirm', async () => {
    const { bridge, invoke, destroy, close } = install();
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(close()).toBeDefined());
    await user.click(screen.getByTestId('start-button'));
    act(() => bridge.emit('kilo://status', status({ state: 'running', setupToken: null })));
    const preventDefault = vi.fn();
    act(() => close()!({ preventDefault }));
    expect(preventDefault).toHaveBeenCalled();
    expect(screen.getByText('Arrêter le serveur et quitter ?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Rester' }));
    expect(screen.queryByText('Arrêter le serveur et quitter ?')).not.toBeInTheDocument();
    expect(destroy).not.toHaveBeenCalled();

    act(() => close()!({ preventDefault }));
    await user.click(screen.getByRole('button', { name: 'Arrêter et quitter' }));
    await waitFor(() => expect(destroy).toHaveBeenCalled());
    expect(invoke).toHaveBeenCalledWith('stop_server');
  });

  it('closes without asking when the server is stopped', async () => {
    const { destroy, close } = install();
    render(<App />);
    await waitFor(() => expect(close()).toBeDefined());
    const preventDefault = vi.fn();
    act(() => close()!({ preventDefault }));
    expect(preventDefault).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalled();
  });

  describe('auto start on open (K-PLT-110)', () => {
    it('starts with the last used port without any click', async () => {
      const { invoke } = install({ autoStart: true, savedPort: 3100 });
      render(<App />);
      await waitFor(() => expect(invoke).toHaveBeenCalledWith('start_server', { port: 3100 }));
      expect(screen.getByLabelText(/Port/)).toBeDisabled();
      expect(screen.getByLabelText(/Port/)).toHaveValue('3100');
      expect(screen.getByTestId('state-badge')).toHaveTextContent('Démarrage');
      expect(invoke.mock.calls.filter(([c]) => c === 'start_server')).toHaveLength(1);
    });

    it('does not start again when the server already runs', async () => {
      const { invoke } = install({ autoStart: true });
      invoke.mockImplementation(async (cmd) =>
        cmd === 'launcher_settings'
          ? { port: 3000, autoStart: true }
          : { running: true, lastStatus: status({ state: 'running', setupToken: null }) },
      );
      render(<App />);
      await waitFor(() =>
        expect(screen.getByTestId('state-badge')).toHaveTextContent('En service'),
      );
      expect(invoke).not.toHaveBeenCalledWith('start_server', expect.anything());
    });

    it('shows the error and the start button when the port is busy', async () => {
      const bridge = createMockBridge({ scenario: 'error-port', delayMs: 0, savedPort: 3000 });
      window.__TAURI__ = bridge;
      render(<App />);
      await waitFor(() => expect(screen.getByTestId('state-badge')).toHaveTextContent('Erreur'));
      expect(screen.getByText('Le port 3000 est déjà occupé')).toBeInTheDocument();
      expect(screen.getByTestId('start-button')).toBeEnabled();
      expect(screen.getByLabelText(/Port/)).toBeEnabled();
    });

    it('shows the error and the start button when the start command fails', async () => {
      const { invoke } = install({ autoStart: true });
      invoke.mockImplementation(async (cmd) => {
        if (cmd === 'launcher_settings') return { port: 3000, autoStart: true };
        if (cmd === 'start_server') throw 'resources missing';
        return { running: false };
      });
      render(<App />);
      await waitFor(() => expect(screen.getByTestId('state-badge')).toHaveTextContent('Erreur'));
      expect(screen.getByText('Le serveur n’a pas pu démarrer')).toBeInTheDocument();
      expect(screen.getByTestId('start-button')).toBeEnabled();
    });

    it('does not start when the settings are unavailable', async () => {
      const { invoke } = install();
      invoke.mockRejectedValue('nope');
      render(<App />);
      await new Promise((r) => setTimeout(r, 20));
      expect(invoke).not.toHaveBeenCalledWith('start_server', expect.anything());
      expect(screen.getByTestId('start-button')).toBeInTheDocument();
    });
  });
});

describe('Démarrer avec l’ordinateur', () => {
  const toggle = () => screen.findByRole('switch', { name: 'Démarrer avec l’ordinateur' });

  it('shows the saved choice and changes it', async () => {
    const { invoke } = install({ scenario: 'running' });
    const user = userEvent.setup();
    render(<App />);
    const sw = await toggle();
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await user.click(sw);
    expect(invoke).toHaveBeenCalledWith('set_start_at_login', { enabled: false });
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'false'));
    await user.click(sw);
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'true'));
  });

  it('is hidden where the computer cannot do it', async () => {
    const { invoke } = install({ startAtLoginSupported: false });
    render(<App />);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('launcher_settings'));
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('keeps the choice and says so when the change fails', async () => {
    const { bridge } = install({ startAtLogin: false });
    const real = bridge.core.invoke;
    window.__TAURI__!.core = {
      invoke: (cmd, args) =>
        cmd === 'set_start_at_login' ? Promise.reject(new Error('no')) : real(cmd, args),
    };
    const user = userEvent.setup();
    render(<App />);
    const sw = await toggle();
    await user.click(sw);
    expect(await screen.findByText(/n’a pas pu être modifié/)).toBeInTheDocument();
    expect(sw).toHaveAttribute('aria-checked', 'false');
  });
});
