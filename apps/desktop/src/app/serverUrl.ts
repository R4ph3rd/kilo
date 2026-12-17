/**
 * Canonical form of a server address: `new URL(raw).origin` plus the path, with no trailing slash,
 * query or fragment. `http:10.1.2.3:3000` (no `//`) parses as an absolute URL but, concatenated
 * raw, a webview resolves it against its own origin: every request is built from this form.
 * Null when the address does not parse as an absolute URL.
 */
export function normalizeServerUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.origin === 'null') return null;
    return u.origin + u.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}
