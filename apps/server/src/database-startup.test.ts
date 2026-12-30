import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { databaseStartupError } from './database-startup';
import { errorCode } from './launcher';

async function failure(url: string) {
  const client = new pg.Pool({ connectionString: url, max: 1 });
  try {
    (await client.connect()).release();
  } catch (err) {
    return databaseStartupError(err, url, 'KILO_DATABASE_URL');
  } finally {
    await client.end();
  }
  throw new Error('expected the connection to fail');
}

describe('databaseStartupError (K-PLT-163)', () => {
  it('names host and port only for an unreachable database, and keeps the code', async () => {
    const err = await failure('postgres://kilo:zQ7xW9kJ@127.0.0.1:1/kilo');
    expect(err.message).toBe(
      'Le serveur ne démarre pas : serveur de base de données injoignable à 127.0.0.1:1 ' +
        '(code ECONNREFUSED). Vérifiez KILO_DATABASE_URL.',
    );
    expect(errorCode(err)).toBe('ECONNREFUSED');
    expect(err.cause).toBeUndefined();
  });

  it('reports an unparsable URL without quoting it', async () => {
    const err = await failure('postgres://kilo:zQ7x#W9kJ@localhost/kilo');
    expect(err.message.startsWith('Adresse de base de données invalide')).toBe(true);
    expect(err.message).toContain('KILO_DATABASE_URL');
    expect(err.message).not.toContain('zQ7x');
    expect(err.message).not.toContain('\n');
  });

  const message = (url: string, code?: string) =>
    databaseStartupError(
      Object.assign(new Error('x'), code ? { code } : {}),
      url,
      'KILO_DATABASE_URL',
    ).message;

  it.each([
    ['postgres://kilo:12#zQ7x@localhost/kilo', '12#zQ7x'],
    ['postgres://kilo:12/zQ7x@localhost/kilo', '12/zQ7x'],
    ['postgres://kilo:12?zQ7x@localhost/kilo', '12?zQ7x'],
    ['postgres://kilo:a@zQ7x/b@localhost/kilo', 'a@zQ7x/b'],
    // Review round 4, F1: `pg` escapes these before parsing and reads a piece as the host.
    ['postgres://kilo:Pa@ss w/rd@localhost/kilo', 'Pa@ss w/rd'],
    ['postgres://kilo:a@b^c%zz/d@localhost/kilo', 'a@b^c%zz/d'],
    // The `@host` part forgotten: the password reads as a port.
    ['postgres://kilo:5917', '5917'],
  ])('never quotes the password of %s', (url, password) => {
    const line = message(url, 'ENOTFOUND');
    for (let i = 0; i + 3 <= password.length; i++) {
      expect(line).not.toContain(password.slice(i, i + 3));
    }
    expect(line).not.toContain(' à ');
  });

  it.each([
    ['postgres://kilo:p%40ss@db.example.fr:5433/kilo', 'db.example.fr:5433'],
    ['postgresql://kilo:p@ss@127.0.0.1:1/kilo', '127.0.0.1:1'],
    ['postgres://kilo:mot de passe@localhost:5432/kilo', 'localhost:5432'],
  ])('names the address of %s', (url, expected) => {
    expect(message(url)).toContain(` à ${expected}. `);
  });

  it.each([
    ['28P01', 'utilisateur ou mot de passe refusé'],
    ['28000', 'utilisateur ou mot de passe refusé'],
    ['3D000', "la base de données demandée n'existe pas"],
    ['ECONNREFUSED', 'serveur de base de données injoignable'],
    ['ENOTFOUND', 'serveur de base de données injoignable'],
    ['57P03', 'connexion à la base de données impossible'],
  ])('words the code %s', (code, words) => {
    const line = message('postgres://kilo:pw@localhost:5432/kilo', code);
    expect(line).toContain(words);
    expect(line).toContain(`à localhost:5432 (code ${code})`);
  });

  it('never quotes any 3 characters of a password, on random URLs (fixed seed)', () => {
    let seed = 164;
    const random = (n: number): number => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const pick = (list: readonly string[]): string => list[random(list.length)]!;
    // Letters and digits that no fixed part of the message or of the hosts can spell.
    const marks = ['q', 'z', 'w', 'j', 'Q', 'Z', 'W', 'J', '7', '8', '9'];
    const specials = ['#', '/', '?', '@', ':', '%', '[', ']', ' ', '\\', '^', '&', '=', '%40'];
    const part = (): string => (random(2) ? pick(marks) : pick(specials));
    let shown = 0;
    for (let i = 0; i < 4000; i++) {
      const password = 'Qz' + Array.from({ length: 1 + random(8) }, part).join('') + 'w7';
      const host = pick(['localhost', '127.0.0.1', 'db.example.fr:5433', '[::1]:5432', '']);
      const tail = pick(['/kilo', '', '/kilo?sslmode=disable', '?x=1']);
      const url = `postgres://kilo:${password}@${host}${tail}`;
      const line = message(url, 'ECONNREFUSED');
      if (line.includes(' à ')) shown++;
      for (let k = 0; k + 3 <= password.length; k++) {
        const window = password.slice(k, k + 3);
        if (marks.some((m) => window.includes(m))) {
          expect(line.includes(window), `${url} -> ${line}`).toBe(false);
        }
      }
    }
    // The property is not met by hiding every address.
    expect(shown).toBeGreaterThan(400);
  });
});
