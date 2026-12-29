// Pure rule (no I/O): the payload of the setup QR code a manager shows in Réglages and the
// iOS/Android app scans (K-PLT-094). It carries a ONE-TIME pairing code, never a long-lived token.
import { isLanHost } from '../network/lan-host.js';

/** Device roles known to the server. Only a `manager` device may issue a mobile setup code. */
export const DEVICE_ROLES = ['manager', 'register', 'mobile'] as const;
export type DeviceRole = (typeof DEVICE_ROLES)[number];

/** 200 of `POST /v1/stores/:storeId/mobile-pairing-codes`. */
export interface MobilePairingCodeResult {
  code: string;
  storeId: string;
  role: 'mobile';
  /** UTC ISO 8601. */
  expiresAt: string;
  /** Same list as `JoinCodeResult.lanUrls`. */
  lanUrls: string[];
}

export const SETUP_PAYLOAD_SCHEME = 'kilo-setup';
export const SETUP_PAYLOAD_VERSION = 1;
/** Same alphabet and length as the server pairing codes (no 0/O, 1/I/L). */
export const SETUP_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const SETUP_CODE_LENGTH = 8;
const MAX_PAYLOAD_LENGTH = 600;
const STORE_ID = /^[A-Za-z0-9._-]{1,64}$/;

export interface SetupPayload {
  /** Server base URL: https anywhere, http only on the store LAN. */
  url: string;
  /** One-time pairing code, 8 characters of SETUP_CODE_ALPHABET. */
  code: string;
  storeId: string;
}

export class SetupPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SetupPayloadError';
  }
}

/** Same rule as pairing: https, or http to a store-LAN host. No credentials in the URL. */
function checkServerUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SetupPayloadError('invalid server url');
  }
  if (url.username !== '' || url.password !== '') {
    throw new SetupPayloadError('server url must not hold credentials');
  }
  if (url.search !== '' || url.hash !== '') {
    throw new SetupPayloadError('server url must not hold a query or fragment');
  }
  if (url.protocol === 'https:' || (url.protocol === 'http:' && isLanHost(url.hostname))) {
    return url;
  }
  throw new SetupPayloadError('server url must be https, or http on the store LAN');
}

function checkCode(code: string): string {
  if (
    code.length !== SETUP_CODE_LENGTH ||
    ![...code].every((c) => SETUP_CODE_ALPHABET.includes(c))
  ) {
    throw new SetupPayloadError('invalid pairing code');
  }
  return code;
}

/** `kilo-setup:1?url=<url>&code=<code>&store=<storeId>`. Throws SetupPayloadError on bad input. */
export function encodeSetupPayload(p: SetupPayload): string {
  const url = checkServerUrl(p.url);
  const code = checkCode(p.code);
  if (!STORE_ID.test(p.storeId)) throw new SetupPayloadError('invalid store id');
  const q = new URLSearchParams();
  q.set('url', url.href.replace(/\/+$/, ''));
  q.set('code', code);
  q.set('store', p.storeId);
  return `${SETUP_PAYLOAD_SCHEME}:${SETUP_PAYLOAD_VERSION}?${q.toString()}`;
}

/** Validates a scanned string. Never trusts it: throws SetupPayloadError on anything unexpected. */
export function parseSetupPayload(raw: string): SetupPayload {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_PAYLOAD_LENGTH) {
    throw new SetupPayloadError('invalid payload');
  }
  const m = /^kilo-setup:(\d+)\?(.*)$/s.exec(raw.trim());
  if (!m) throw new SetupPayloadError('not a Kilo setup code');
  if (Number(m[1]) !== SETUP_PAYLOAD_VERSION) {
    throw new SetupPayloadError(`unsupported setup version ${m[1]}`);
  }
  const q = new URLSearchParams(m[2]);
  const keys = [...q.keys()];
  if (keys.length !== 3 || new Set(keys).size !== 3) {
    throw new SetupPayloadError('unexpected fields');
  }
  const url = q.get('url');
  const code = q.get('code');
  const storeId = q.get('store');
  if (url === null || code === null || storeId === null) {
    throw new SetupPayloadError('missing field');
  }
  if (!STORE_ID.test(storeId)) throw new SetupPayloadError('invalid store id');
  return {
    url: checkServerUrl(url).href.replace(/\/+$/, ''),
    code: checkCode(code),
    storeId,
  };
}
