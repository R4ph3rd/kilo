import type { StorefrontPickup } from '@kilo/core';
import { ActionFeedback, Banner, Button, Inline, Stack, TextField } from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';

const MAX = {
  storeName: 80,
  address: 200,
  phone: 30,
  hours: 300,
  pickupInstructions: 500,
} as const;

function PickupForm({ initial, prefilled }: { initial: StorefrontPickup; prefilled: boolean }) {
  const { kilo } = useServices();
  const [draft, setDraft] = useState(initial);
  const [nameError, setNameError] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const [savedKey, setSavedKey] = useState(0);
  const set = (patch: Partial<StorefrontPickup>) => {
    setNameError(false);
    setDraft({ ...draft, ...patch });
  };

  const save = async () => {
    if (!kilo) return;
    setFault(null);
    if (draft.storeName.trim() === '') return setNameError(true);
    try {
      await kilo.savePickupInfo(draft);
      setSaved(t('storefront.pickup.saved'));
      setSavedKey((n) => n + 1);
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const counter = (k: keyof typeof MAX) =>
    t('storefront.counter', { count: draft[k].length, max: MAX[k] });

  return (
    <Stack gap={4} data-testid="storefront-pickup">
      <small className="caption">{t('storefront.pickup.intro')}</small>
      {prefilled && <Banner tone="info" title={t('storefront.pickup.prefilled')} />}
      {fault && <Banner tone="danger" title={fault} />}
      <TextField
        label={t('storefront.pickup.storeName')}
        required
        maxLength={MAX.storeName}
        value={draft.storeName}
        error={nameError ? t('storefront.pickup.err.storeName') : undefined}
        hint={counter('storeName')}
        onChange={(e) => set({ storeName: e.target.value })}
      />
      <TextField
        label={t('storefront.pickup.address')}
        maxLength={MAX.address}
        value={draft.address}
        hint={counter('address')}
        onChange={(e) => set({ address: e.target.value })}
      />
      <TextField
        label={t('storefront.pickup.phone')}
        type="tel"
        maxLength={MAX.phone}
        value={draft.phone}
        onChange={(e) => set({ phone: e.target.value })}
      />
      <TextField
        label={t('storefront.pickup.hours')}
        maxLength={MAX.hours}
        value={draft.hours}
        hint={t('storefront.pickup.hoursHint')}
        onChange={(e) => set({ hours: e.target.value })}
      />
      <TextField
        label={t('storefront.pickup.instructions')}
        maxLength={MAX.pickupInstructions}
        value={draft.pickupInstructions}
        hint={counter('pickupInstructions')}
        onChange={(e) => set({ pickupInstructions: e.target.value })}
      />
      <Inline gap={3} justify="end">
        <Button variant="primary" icon="check" onClick={() => void save()}>
          {t('storefront.pickup.save')}
        </Button>
      </Inline>
      <ActionFeedback message={saved} triggerKey={savedKey} onDismiss={() => setSaved('')} />
    </Stack>
  );
}

/** Gestion > Boutique en ligne > Retrait: the business info shown on the store site. */
export function PickupTab() {
  const pickup = useKiloQuery(async (k) => ({ saved: await k.queries.storefrontPickup() }));
  const settings = useKiloQuery(async (k) => k.queries.settings());
  if (!pickup || !settings) return null;
  const text = (key: string) =>
    typeof settings[key] === 'string' ? (settings[key] as string) : '';
  const prefilled =
    pickup.saved === null && (text('store.name') !== '' || text('store.address') !== '');
  const initial: StorefrontPickup = pickup.saved ?? {
    storeName: text('store.name'),
    address: text('store.address'),
    phone: '',
    hours: '',
    pickupInstructions: '',
  };
  return <PickupForm initial={initial} prefilled={prefilled} />;
}
