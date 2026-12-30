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
      'Base de données inaccessible, le serveur ne démarre pas : connexion impossible à ' +
        '127.0.0.1:1 (code ECONNREFUSED). Vérifiez KILO_DATABASE_URL.',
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

  it.each([
    'postgres://kilo:12#zQ7x@localhost/kilo',
    'postgres://kilo:12/zQ7x@localhost/kilo',
    'postgres://kilo:12?zQ7x@localhost/kilo',
    'postgres://kilo:a@zQ7x/b@localhost/kilo',
  ])('gives no address when the password of %s was cut', (url) => {
    const { message } = databaseStartupError(new Error('x'), url, 'KILO_DATABASE_URL');
    expect(message).not.toContain('zQ7x');
    expect(message).not.toContain(':12');
    expect(message).toContain('connexion impossible. Vérifiez');
  });
});
