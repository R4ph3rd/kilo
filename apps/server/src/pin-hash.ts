// Same PIN credential format as `hashPin` of @kilo/db (users/pin.ts), which the server cannot
// import at run time. `local-setup.test.ts` checks that @kilo/db verifies what this produces.
import { pbkdf2, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import type { PinCredential } from '@kilo/core';

const derive = promisify(pbkdf2);
const ITERATIONS = 100_000;

export async function hashManagerPin(pin: string): Promise<PinCredential> {
  const salt = randomBytes(16);
  const hash = await derive(pin, salt, ITERATIONS, 32, 'sha256');
  return {
    algo: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    salt: salt.toString('hex'),
    hash: hash.toString('hex'),
  };
}
