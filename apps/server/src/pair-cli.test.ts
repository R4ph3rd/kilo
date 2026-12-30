// K-PLT-146: `node dist/pair.js` runs whatever the path looks like (Windows, spaces, accents).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { afterAll, describe, expect, it } from 'vitest';
import { runPair } from './pair';

const root = mkdtempSync(join(tmpdir(), 'kilo pair é-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('pair entry guard', () => {
  it('runs the CLI from a path that needs URL escaping', () => {
    const source = readFileSync(new URL('./pair.ts', import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    writeFileSync(join(root, 'package.json'), '{"type":"module"}');
    writeFileSync(join(root, 'pair.js'), outputText);
    const r = spawnSync('node', [join(root, 'pair.js')], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Usage: pair --store');
  });
});

describe('runPair never quotes a secret (K-PLT-159)', () => {
  const failure = (url: string, token: string) =>
    runPair({ store: 'S', url }, token).then(
      () => '',
      (e: unknown) => (e as Error).message,
    );

  it('says in French that the admin token is missing', async () => {
    expect(await failure('http://localhost:1', '')).toBe(
      'KILO_ADMIN_TOKEN : non défini. Indiquez le jeton admin du serveur.',
    );
  });

  it.each(['zQ7x\nW9kJ', 'zQ7xW9kJ€'])('rejects the admin token %j', async (token) => {
    const message = await failure('http://localhost:1', token);
    expect(message.startsWith('KILO_ADMIN_TOKEN : ')).toBe(true);
    expect(message).not.toContain('zQ7x');
    expect(message).not.toContain('8364');
  });

  it.each(['http://user:zQ7xW9kJ@localhost:1', 'zQ7xW9kJ', 'localhost:zQ7xW9kJ'])(
    'rejects the server URL %s',
    async (url) => {
      const message = await failure(url, 'token');
      expect(message.startsWith('KILO_SERVER_URL ou --url : ')).toBe(true);
      expect(message).not.toContain('zQ7x');
    },
  );
});
