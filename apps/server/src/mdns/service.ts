// Wiring of the LAN announce: when it is on, and where the store name comes from.
import { createHash } from 'node:crypto';
import { hostname } from 'node:os';
import { STORE_SETTING_KEYS } from '@kilo/core';
import type { ServerEventRepository } from '../repository.js';
import { MdnsAdvertiser, type AdvertiserOptions } from './advertiser.js';

/** On in embedded-database mode (unless `KILO_MDNS=0`), else only with `KILO_MDNS=1`. */
export function isMdnsEnabled(env: NodeJS.ProcessEnv, embedded: boolean): boolean {
  if (env.KILO_MDNS === '1') return true;
  if (env.KILO_MDNS === '0') return false;
  return embedded;
}

const PAGE = 500;

/**
 * Latest `store.name` setting (latest write wins by time then id). Keeps a cursor, so each call
 * only reads the new events. Without a configured store, the only store of the server is used.
 */
export function storeNameReader(
  repo: ServerEventRepository,
  storeId?: string,
): () => Promise<string> {
  let cursor = 0;
  let origin: unknown;
  let read: string | undefined;
  let best = { at: '', id: '', name: '' };
  return async () => {
    let id = storeId;
    if (id === undefined) {
      const ids = await repo.storeIds();
      id = ids.length === 1 ? ids[0] : undefined;
    }
    if (id === undefined) return '';
    // The guided installer may replace the repository under us.
    const current = (repo as { current?: unknown }).current ?? repo;
    if (current !== origin || id !== read) {
      origin = current;
      read = id;
      cursor = 0;
      best = { at: '', id: '', name: '' };
    }
    for (;;) {
      const { items, more } = await repo.page(id, cursor, PAGE);
      for (const { serverSeq, event } of items) {
        cursor = serverSeq;
        if (event.type !== 'settings.changed' || event.payload.key !== STORE_SETTING_KEYS.name) {
          continue;
        }
        if (event.at < best.at || (event.at === best.at && event.id < best.id)) continue;
        const { value } = event.payload;
        best = { at: event.at, id: event.id, name: typeof value === 'string' ? value : '' };
      }
      if (!more || items.length === 0) return best.name;
    }
  };
}

export function createAdvertiser(
  repo: ServerEventRepository,
  storeId: string | undefined,
  options: Pick<AdvertiserOptions, 'port' | 'version'>,
): MdnsAdvertiser {
  const hostId = createHash('sha256')
    .update(`${hostname()}:${options.port}`)
    .digest('hex')
    .slice(0, 8);
  return new MdnsAdvertiser({ ...options, hostId, storeName: storeNameReader(repo, storeId) });
}
