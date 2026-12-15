import { Banner, Button, Inline, Panel, Stack, TextField } from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { STORE_KEYS, missingMentions, storeProfile, type StoreProfile } from '../pos/receipt';

const FIELDS = ['name', 'address', 'siret', 'vatNumber', 'footer'] as const;

/** Manager-only form for the legal mentions printed on every receipt. */
export function StoreMentions() {
  const { kilo } = useServices();
  const settings = useKiloQuery(async (k) => k.queries.settings());
  const [edits, setEdits] = useState<Partial<StoreProfile>>({});
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  const saved = settings ? storeProfile(settings) : null;
  if (!kilo || !saved) return null;
  const form: StoreProfile = { ...saved, ...edits };

  const missing = missingMentions(saved);
  const save = async () => {
    setDone(false);
    setError(false);
    try {
      for (const f of FIELDS) {
        const v = form[f].trim();
        if (v !== saved[f]) await kilo.setSetting(STORE_KEYS[f], v);
      }
      setDone(true);
    } catch {
      setError(true);
    }
  };

  return (
    <Panel raised title={t('settings.store.title')} data-testid="store-mentions">
      <Stack gap={4}>
        {missing.length > 0 && (
          <Banner
            tone="warning"
            title={t('settings.store.missing', {
              list: missing.map((k) => t(`settings.store.field.${k}`)).join(', '),
            })}
          />
        )}
        {done && <Banner tone="success" title={t('settings.store.saved')} />}
        {error && <Banner tone="danger" title={t('settings.store.fault')} />}
        {FIELDS.map((f) => (
          <TextField
            key={f}
            label={t(`settings.store.${f}`)}
            value={form[f]}
            onChange={(e) => setEdits({ ...edits, [f]: e.target.value })}
          />
        ))}
        <Inline justify="end">
          <Button variant="primary" icon="check" onClick={() => void save()}>
            {t('settings.store.save')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
