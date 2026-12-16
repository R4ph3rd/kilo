// FISCAL: offline verification of a monthly archive file. No network, no database.
// CLI: `node dist/verify-archive.js <file> [--key <server-public-key.json>]`; exit 0 when valid.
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

async function main(argv: string[]): Promise<number> {
  const path = argv[0];
  if (!path || path.startsWith('--')) {
    console.error('usage: verify-archive <archive.jsonl> [--key <server-public-key.json>]');
    return 2;
  }
  const keyIdx = argv.indexOf('--key');
  let trustedPublicKey: JsonWebKey | undefined;
  if (keyIdx >= 0) {
    const raw = JSON.parse(await readFile(argv[keyIdx + 1] ?? '', 'utf8')) as {
      publicKeyJwk?: JsonWebKey;
    } & JsonWebKey;
    trustedPublicKey = raw.publicKeyJwk ?? raw;
  }
  const res = await verifyArchive(
    await readFile(path, 'utf8'),
    trustedPublicKey ? { trustedPublicKey } : {},
  );
  for (const e of res.errors) console.error(`ERROR: ${e}`);
  for (const i of res.items)
    console.error(`${i.severity.toUpperCase()} [${i.check}]: ${i.message}`);
  console.log(res.ok ? 'archive valid' : 'archive INVALID');
  if (res.ok && !res.keyTrusted)
    console.log('note: signing key not checked against a trusted key (use --key)');
  return res.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
