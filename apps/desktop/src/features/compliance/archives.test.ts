import { describe, expect, it, vi } from 'vitest';
import { createArchiveClient, type ArchiveFetch } from './archives';

const reply = (status: number, body?: unknown, text = ''): ReturnType<ArchiveFetch> =>
  Promise.resolve({ status, json: async () => body, text: async () => text });

const client = (fetch: ArchiveFetch) =>
  createArchiveClient({
    url: 'https://sync.example.test/',
    token: 'tok',
    storeId: 'store-1',
    fetch,
  });

describe('archive client (fixed server contract)', () => {
  it('lists archives with the device token', async () => {
    const fetch = vi.fn<ArchiveFetch>(() =>
      reply(200, {
        archives: [
          {
            month: '2026-03',
            deviceId: 'dev-A',
            eventCount: 12,
            createdAt: '2026-04-01T00:00:00.000Z',
            manifestSignature: 'sig',
          },
          { nope: true },
        ],
      }),
    );
    const r = await client(fetch).list();
    expect(r).toEqual({
      ok: true,
      archives: [
        {
          month: '2026-03',
          deviceId: 'dev-A',
          eventCount: 12,
          createdAt: '2026-04-01T00:00:00.000Z',
          manifestSignature: 'sig',
        },
      ],
    });
    expect(fetch).toHaveBeenCalledWith('https://sync.example.test/v1/stores/store-1/archives', {
      method: 'GET',
      headers: { authorization: 'Bearer tok' },
    });
  });

  it('downloads one month as the NDJSON text with the contract file name', async () => {
    const fetch = vi.fn<ArchiveFetch>(() => reply(200, undefined, '{"manifest":1}\n{"e":1}\n'));
    const r = await client(fetch).download('2026-03', 'dev-A');
    expect(r).toEqual({
      ok: true,
      filename: 'kilo-store-1-2026-03-dev-A.jsonl',
      text: '{"manifest":1}\n{"e":1}\n',
    });
    expect(fetch.mock.calls[0]![0]).toBe(
      'https://sync.example.test/v1/stores/store-1/archives/2026-03/dev-A',
    );
  });

  it('reports 404, refusal and network failure as results, never throws', async () => {
    expect(await client(() => reply(404)).download('2026-03', 'dev-A')).toEqual({
      ok: false,
      reason: 'missing',
    });
    expect(await client(() => reply(401)).list()).toEqual({ ok: false, reason: 'refused' });
    expect(await client(() => reply(503)).list()).toEqual({ ok: false, reason: 'offline' });
    expect(await client(() => Promise.reject(new Error('down'))).list()).toEqual({
      ok: false,
      reason: 'offline',
    });
    // A month that is not YYYY-MM never reaches the network.
    const fetch = vi.fn<ArchiveFetch>(() => reply(200));
    expect(await client(fetch).download('../etc', 'dev-A')).toEqual({
      ok: false,
      reason: 'missing',
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
