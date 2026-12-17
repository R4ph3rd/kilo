import { closeSync, openSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import {
  LAUNCHER_PREFIX,
  LauncherReporter,
  buildStatus,
  errorMessage,
  formatLauncherLine,
  isLauncherMode,
  isControlPipe,
  hasStdinStopChannel,
  watchStopRequests,
  type LauncherMessage,
} from './launcher';
import { SetupController } from './setup';
import { switchableRepository } from './switchable-repository';
import { MemoryServerEventRepository } from './repository';

const base = {
  version: '0.0.2',
  port: 3000,
  addresses: ['192.168.1.20', '100.64.0.5'],
  configPath: '/data/kilo-server.json',
};

describe('isLauncherMode', () => {
  it('reads the flag or the env', () => {
    expect(isLauncherMode(['--launcher'], {})).toBe(true);
    expect(isLauncherMode([], { KILO_LAUNCHER: '1' })).toBe(true);
    expect(isLauncherMode([], {})).toBe(false);
    expect(isLauncherMode([], { KILO_LAUNCHER: '0' })).toBe(false);
  });
});

describe('buildStatus', () => {
  it('setup mode carries the token and classifies addresses', () => {
    expect(buildStatus({ ...base, configured: false, token: 'tok' })).toEqual({
      type: 'status',
      version: '0.0.2',
      state: 'setup',
      port: 3000,
      localUrl: 'http://localhost:3000',
      lanUrls: ['http://192.168.1.20:3000'],
      otherAddresses: ['100.64.0.5'],
      setupToken: 'tok',
      configPath: '/data/kilo-server.json',
    });
  });
  it('running mode has no token', () => {
    const s = buildStatus({ ...base, configured: true, token: 'tok' });
    expect(s.state).toBe('running');
    expect(s.setupToken).toBeNull();
  });
});

describe('lines', () => {
  it('are prefixed single-line JSON', () => {
    const line = formatLauncherLine(
      errorMessage(Object.assign(new Error('busy'), { code: 'EADDRINUSE' })),
    );
    expect(line.startsWith(LAUNCHER_PREFIX)).toBe(true);
    expect(line).not.toContain('\n');
    expect(JSON.parse(line.slice(LAUNCHER_PREFIX.length))).toEqual({
      type: 'error',
      message: 'busy',
      code: 'EADDRINUSE',
    });
  });
  it('error without a code has code null', () => {
    expect(errorMessage(new Error('x')).code).toBeNull();
  });
});

describe('status follows the setup state', () => {
  it('prints setup with token, then running with null token after install, once each', () => {
    const lines: string[] = [];
    const reporter = new LauncherReporter((l) => lines.push(l));
    const report = (): void =>
      reporter.status(buildStatus({ ...base, configured: ctl.configured, token: ctl.token }));
    const ctl: SetupController = new SetupController({
      configPath: base.configPath,
      configured: false,
      repository: switchableRepository(new MemoryServerEventRepository()),
      version: base.version,
      port: base.port,
      token: 'secret-token',
      onStateChange: report,
    });
    report();
    report(); // unchanged: not repeated
    ctl.markConfigured(); // simulated end of the guided install
    const parsed = lines.map((l) => JSON.parse(l.slice(LAUNCHER_PREFIX.length)) as LauncherMessage);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ state: 'setup', setupToken: 'secret-token' });
    expect(parsed[1]).toMatchObject({ state: 'running', setupToken: null });
  });
});

describe('watchStopRequests (graceful stop on stdin)', () => {
  const tick = () => new Promise((r) => setTimeout(r, 10));

  it('stops once on a `stop` line', async () => {
    const input = new PassThrough();
    const onStop = vi.fn();
    watchStopRequests(input, onStop);
    input.write('hello\n');
    await tick();
    expect(onStop).not.toHaveBeenCalled();
    input.write('stop\r\n');
    input.write('stop\n');
    await tick();
    input.end();
    await tick();
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledWith('stop');
  });

  it('stops when stdin ends (launcher gone)', async () => {
    const input = new PassThrough();
    const onStop = vi.fn();
    watchStopRequests(input, onStop);
    input.end();
    await tick();
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('reports eof as the reason', async () => {
    const input = new PassThrough();
    const onStop = vi.fn();
    watchStopRequests(input, onStop);
    input.end();
    await tick();
    expect(onStop).toHaveBeenCalledWith('eof');
  });
});

describe('isControlPipe', () => {
  it('is false for a closed fd and for /dev/null', () => {
    expect(isControlPipe(987654)).toBe(false);
    const fd = openSync('/dev/null', 'r');
    try {
      expect(isControlPipe(fd)).toBe(false);
    } finally {
      closeSync(fd);
    }
  });
});

describe('hasStdinStopChannel', () => {
  it('is on with KILO_LAUNCHER_STDIN=1 whatever fstat says', () => {
    expect(hasStdinStopChannel({ KILO_LAUNCHER_STDIN: '1' }, 987654)).toBe(true);
  });
  it('is off without the env when fd is not a pipe', () => {
    expect(hasStdinStopChannel({}, 987654)).toBe(false);
    expect(hasStdinStopChannel({ KILO_LAUNCHER_STDIN: '0' }, 987654)).toBe(false);
  });
});
