// FISCAL: offline verification of a monthly archive file. No network, no database.
// CLI: `node dist/verify-archive.js <file> [--key <server-public-key.json>]`.
// Exit codes: 0 valid and key trusted; 1 invalid; 2 usage; 3 intact but origin not verified (no --key).
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import {
  auditEvents,
  canonicalJson,
  checkArchiveConsistency,
  manifestSigningBytes,
  parseArchive,
  WebCryptoVerifier,
  type ArchiveManifest,
  type ArchiveManifestBody,
  type AuditItem,
  type AuditOptions,
} from '@kilo/core';

export interface VerifyArchiveResult {
  /** True when the signature, the consistency checks and the audit (no blocking item) pass. */
  ok: boolean;
  /** Signature, format and consistency problems (not audit findings). */
  errors: string[];
  /** Items of the K-PLT-037 audit run over the archive events. */
  items: AuditItem[];
  /** True when the manifest signature is valid under the key embedded in the manifest. */
  signatureValid: boolean;
  /**
   * True only when `trustedPublicKey` was given and equals the manifest key. Without it, a valid
   * signature proves integrity but not that the server itself produced the archive.
   */
  keyTrusted: boolean;
  manifest?: ArchiveManifest;
}

export interface VerifyArchiveOptions extends AuditOptions {
  /** Server public key (from `GET /v1/server-key`), to check the embedded key against. */
  trustedPublicKey?: JsonWebKey;
}

const same = (a: unknown, b: unknown): boolean => {
  try {
    return canonicalJson(a) === canonicalJson(b);
  } catch {
    return false;
  }
};

/** Verifies an archive file (its text). Never throws on bad input. */
export async function verifyArchive(
  file: string,
  options: VerifyArchiveOptions = {},
): Promise<VerifyArchiveResult> {
  const result: VerifyArchiveResult = {
    ok: false,
    errors: [],
    items: [],
    signatureValid: false,
    keyTrusted: false,
  };
  const parsed = parseArchive(file);
  if (!parsed.ok) {
    result.errors.push(parsed.error);
    return result;
  }
  const { manifest, events } = parsed;
  result.manifest = manifest;

  const { signature, ...body } = manifest;
  try {
    const verifier = await WebCryptoVerifier.fromJwk(manifest.publicKeyJwk);
    result.signatureValid = await verifier.verify(
      manifestSigningBytes(body as ArchiveManifestBody),
      signature,
    );
  } catch {
    result.signatureValid = false;
  }
  if (!result.signatureValid) result.errors.push('manifest signature is invalid');
  if (options.trustedPublicKey) {
    result.keyTrusted = same(options.trustedPublicKey, manifest.publicKeyJwk);
    if (!result.keyTrusted) result.errors.push('manifest key is not the trusted server key');
  }

  result.errors.push(...(await checkArchiveConsistency(manifest, events)));
  const audit = await auditEvents(events, options);
  result.items = audit.items;
  result.ok = result.errors.length === 0 && audit.ok;
  return result;
}

/** Exit codes of the CLI. */
export const VERIFY_EXIT = {
  /** Archive valid and its key equals the trusted server key (`--key`). */
  ok: 0,
  /** Archive invalid: format, signature, consistency or audit failure, or key mismatch. */
  invalid: 1,
  /** Usage error: bad arguments, or an input file that cannot be read. */
  usage: 2,
  /** Archive intact but its origin is not verified (no `--key`). */
  untrusted: 3,
} as const;

export const UNTRUSTED_ORIGIN_MESSAGE =
  'archive intègre, origine non vérifiée (clé serveur non fournie)';

const USAGE = 'usage: verify-archive <archive.jsonl> [--key <server-public-key.json>]';

/** Runs the CLI on its arguments (without node and script). Resolves to the exit code. */
export async function runVerifyArchiveCli(argv: string[]): Promise<number> {
  const path = argv[0];
  if (!path || path.startsWith('--')) {
    console.error(USAGE);
    return VERIFY_EXIT.usage;
  }
  const keyIdx = argv.indexOf('--key');
  let trustedPublicKey: JsonWebKey | undefined;
  if (keyIdx >= 0) {
    const keyPath = argv[keyIdx + 1];
    if (!keyPath || keyPath.startsWith('--')) {
      console.error(USAGE);
      return VERIFY_EXIT.usage;
    }
    try {
      const raw = JSON.parse(await readFile(keyPath, 'utf8')) as {
        publicKeyJwk?: JsonWebKey;
      } & JsonWebKey;
      trustedPublicKey = raw.publicKeyJwk ?? raw;
    } catch {
      console.error(`ERROR: clé serveur illisible : ${keyPath}`);
      return VERIFY_EXIT.usage;
    }
  }
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    console.error(`ERROR: archive illisible : ${path}`);
    return VERIFY_EXIT.usage;
  }
  const res = await verifyArchive(text, trustedPublicKey ? { trustedPublicKey } : {});
  for (const e of res.errors) console.error(`ERROR: ${e}`);
  for (const i of res.items)
    console.error(`${i.severity.toUpperCase()} [${i.check}]: ${i.message}`);
  if (!res.ok) {
    console.log('archive INVALID');
    return VERIFY_EXIT.invalid;
  }
  if (!trustedPublicKey) {
    console.log(UNTRUSTED_ORIGIN_MESSAGE);
    return VERIFY_EXIT.untrusted;
  }
  console.log('archive valid');
  return res.keyTrusted ? VERIFY_EXIT.ok : VERIFY_EXIT.invalid;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runVerifyArchiveCli(process.argv.slice(2));
}
