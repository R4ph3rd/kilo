import { Banner, Button, Inline, Panel, Stack, TextField } from '@kilo/design-system';
import { defaultLegalMentions, STORE_SETTING_KEYS, type SettingValue } from '@kilo/core';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { Provisional } from '../Provisional';
import { errorMessage } from '../../lib/errors';
import { missingMentions, storeProfile } from '../pos/receipt';

const FIELDS = [
  'name',
  'address',
  'siret',
  'vatNumber',
  'footer',
  'vatMention',
  'returnsNotice',
  'softwareMention',
] as const;
type Field = (typeof FIELDS)[number];
type Form = Record<Field, string>;

const text = (v: SettingValue | undefined): string => (typeof v === 'string' ? v.trim() : '');

/** Form values: the saved settings, with the French default mentions where nothing is saved. */
export function setupForm(settings: Record<string, SettingValue>): Form {
  const k = STORE_SETTING_KEYS;
  const d = defaultLegalMentions();
  return {
    name: text(settings[k.name]),
    address: text(settings[k.address]),
    siret: text(settings[k.siret]),
    vatNumber: text(settings[k.vatNumber]),
    footer: text(settings[k.footer]) || d.receiptFooter,
    vatMention: text(settings[k.vatMention]) || d.vatMention,
    returnsNotice: text(settings[k.returnsNotice]) || d.returnsNotice,
    softwareMention: text(settings[k.softwareMention]) || d.softwareMention,
  };
}

const KEY_OF: Record<Field, string> = {
  name: STORE_SETTING_KEYS.name,
  address: STORE_SETTING_KEYS.address,
  siret: STORE_SETTING_KEYS.siret,
  vatNumber: STORE_SETTING_KEYS.vatNumber,
  footer: STORE_SETTING_KEYS.footer,
  vatMention: STORE_SETTING_KEYS.vatMention,
  returnsNotice: STORE_SETTING_KEYS.returnsNotice,
  softwareMention: STORE_SETTING_KEYS.softwareMention,
};

/**
 * The one store form (manager): name, address, SIRET, VAT number and the legal mentions of the
 * receipt. Guided store setup when items are missing. The store name is required: until it is set the till stays
 * closed. The legal mentions are pre-filled with the French defaults and can be changed.
 */
export function StoreSetupGuide({ onDone }: { onDone?: () => void }) {
  const { kilo } = useServices();
  const settings = useKiloQuery(async (k) => k.queries.settings());
  const [edits, setEdits] = useState<Partial<Form>>({});
  const [nameError, setNameError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!kilo || !settings) return null;
  const savedName = text(settings[STORE_SETTING_KEYS.name]);
  const base = setupForm(settings);
  const form: Form = { ...base, ...edits };
  const missing = savedName === '' ? [] : missingMentions(storeProfile(settings));

  const save = async () => {
    if (form.name.trim() === '') {
      setNameError(true);
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      // The name last: it is the item that opens the till, so everything else is saved by then.
      const order: Field[] = [...FIELDS.filter((f) => f !== 'name'), 'name'];
      for (const f of order) {
        const v = form[f].trim();
        if (v !== '' && v !== text(settings[KEY_OF[f]])) await kilo.setSetting(KEY_OF[f], v);
      }
      setEdits({});
      setSaved(true);
      onDone?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel raised title={t('setup.title')} data-testid="store-setup">
      <Stack gap={4}>
        <Provisional id="f12" />
        <Banner tone={savedName === '' ? 'warning' : 'info'} title={t('setup.intro')}>
          {savedName === '' ? t('setup.blocked') : t('setup.optional')}
        </Banner>
        {missing.length > 0 && (
          <Banner
            tone="warning"
            title={t('setup.missing', {
              list: missing.map((k) => t(`settings.store.field.${k}`)).join(', '),
            })}
          />
        )}
        {error && <Banner tone="danger" title={error} />}
        {saved && <Banner tone="success" title={t('setup.saved')} />}
        {FIELDS.map((f) => (
          <TextField
            key={f}
            label={t(`setup.field.${f}`)}
            hint={f === 'softwareMention' ? t('setup.softwareHint') : undefined}
            required={f === 'name'}
            error={
              f === 'name' && nameError && form.name.trim() === ''
                ? t('setup.nameRequired')
                : undefined
            }
            value={form[f]}
            onChange={(e) => {
              if (f === 'name') setNameError(false);
              setEdits({ ...edits, [f]: e.target.value });
            }}
          />
        ))}
        <Inline justify="end">
          <Button variant="primary" icon="check" disabled={busy} onClick={() => void save()}>
            {t('setup.save')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
