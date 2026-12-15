import { useCallback, useState } from 'react';
import { useServices } from '../../app/services';
import { DEFAULT_SETTINGS, type PosSettings } from './model';

const KEY = 'kilo.pos.settings';

function load(): PosSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<PosSettings> | null;
    return {
      pinned: Array.isArray(raw?.pinned) ? raw.pinned.filter((x) => typeof x === 'string') : [],
      itemCodes: raw?.itemCodes && typeof raw.itemCodes === 'object' ? { ...raw.itemCodes } : {},
      layout: raw?.layout === 'weight' ? 'weight' : 'price',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * Till settings: pinned tiles, weighed-label item codes and layout. Each change is recorded as a
 * `settings.changed` event (syncs, keeps history); the local copy answers reads until the
 * database exposes a settings projection.
 */
export function usePosSettings(): [PosSettings, (patch: Partial<PosSettings>) => void] {
  const { store, actor } = useServices();
  const [settings, setSettings] = useState<PosSettings>(load);
  const update = useCallback(
    (patch: Partial<PosSettings>) => {
      setSettings((cur) => {
        const next = { ...cur, ...patch };
        try {
          localStorage.setItem(KEY, JSON.stringify(next));
        } catch {
          // storage refused: the setting still applies for this session
        }
        for (const [k, v] of Object.entries(patch)) {
          void store
            ?.append({
              type: 'settings.changed',
              actor,
              payload: { key: `pos.${k}`, value: JSON.stringify(v) },
            })
            .catch(() => undefined);
        }
        return next;
      });
    },
    [store, actor],
  );
  return [settings, update];
}
