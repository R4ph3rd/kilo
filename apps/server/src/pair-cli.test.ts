// K-PLT-146: `node dist/pair.js` runs whatever the path looks like (Windows, spaces, accents).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { afterAll, describe, expect, it } from 'vitest';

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
