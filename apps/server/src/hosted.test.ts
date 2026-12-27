// K-PLT-146: hosted mode (no setup routes). The refusal to start is in `package.test.ts`.
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { parseHostedMode } from './hosted.js';
import { MemoryServerEventRepository } from './repository.js';
import { SetupController } from './setup.js';
import { switchableRepository } from './switchable-repository.js';

describe('KILO_HOSTED', () => {
  it('reads 1/0 and stops on anything else', () => {
    expect([undefined, '', '0', 'false'].map(parseHostedMode)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(['1', ' true ', 'TRUE'].map(parseHostedMode)).toEqual([true, true, true]);
    expect(() => parseHostedMode('yes')).toThrow('KILO_HOSTED');
  });

  const setup = () =>
    new SetupController({
      configPath: '/nonexistent/kilo-server.json',
      configured: true,
      repository: switchableRepository(new MemoryServerEventRepository()),
      version: '0.0.0',
      port: 3000,
    });

  it('registers no /setup/* route', async () => {
    const app = buildApp({ setup: setup(), hosted: true });
    expect((await app.inject('/setup/status')).statusCode).toBe(404);
    for (const route of ['precheck', 'plan', 'delete-existing', 'apply']) {
      const r = await app.inject({ method: 'POST', url: `/setup/${route}`, payload: {} });
      expect(r.statusCode, route).toBe(404);
    }
    expect((await app.inject('/health')).statusCode).toBe(200);
    await app.close();
    const open = buildApp({ setup: setup(), hosted: false });
    expect((await open.inject('/setup/status')).statusCode).toBe(200);
    await open.close();
  });
});
