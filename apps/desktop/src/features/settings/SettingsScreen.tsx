import {
  Banner,
  Button,
  DataTable,
  Inline,
  Panel,
  Select,
  Stack,
  TextField,
  Toggle,
} from '@kilo/design-system';
import {
  changePin,
  createUser,
  isValidPinFormat,
  listUsers,
  USER_ROLES,
  type UserRecord,
} from '@kilo/db';
import type { UserRole } from '@kilo/core';
import { useCallback, useEffect, useState } from 'react';
import { useServices, type SyncSettings } from '../../app/services';
import { storybookUrl } from '../../app/storybook';
import { useTheme } from '../../app/theme';
import { t } from '../../i18n';
import { PinPad } from '../auth/PinPad';

type PinForm = { mode: 'create' } | { mode: 'change'; user: UserRecord } | null;

function Users() {
  const { store, actor, version } = useServices();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [form, setForm] = useState<PinForm>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('cashier');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [done, setDone] = useState<string | undefined>();

  const load = useCallback(() => {
    if (store)
      listUsers(store)
        .then(setUsers)
        .catch(() => undefined);
  }, [store]);
  useEffect(load, [load, version]);

  const close = () => {
    setForm(null);
    setName('');
    setPin('');
    setRole('cashier');
    setError(undefined);
  };
  const submit = async () => {
    if (!store || !form) return;
    if (form.mode === 'create' && name.trim() === '')
      return setError(t('settings.users.nameRequired'));
    if (!isValidPinFormat(pin)) return setError(t('settings.users.pinFormat'));
    try {
      if (form.mode === 'create') {
        await createUser(store, { name, role, pin, actor });
        setDone(t('settings.users.created', { name: name.trim() }));
      } else {
        await changePin(store, form.user.id, pin, actor);
        setDone(t('settings.users.pinChanged', { name: form.user.name }));
      }
      close();
      load();
    } catch (e) {
      setError(t('settings.users.fault', { reason: e instanceof Error ? e.message : String(e) }));
    }
  };

  return (
    <Panel raised title={t('settings.users.title')}>
      <Stack gap={4}>
        {done && <Banner tone="success" title={done} />}
        <DataTable
          caption={t('settings.users.title')}
          columns={[
            { key: 'name', label: t('settings.users.name') },
            { key: 'role', label: t('settings.users.role') },
            { key: 'actions', label: '' },
          ]}
          rows={users.map((u) => ({
            name: u.name,
            role: t(`auth.role.${u.role}`),
            actions: (
              <Button
                variant="secondary"
                icon="edit"
                onClick={() => {
                  setDone(undefined);
                  setError(undefined);
                  setPin('');
                  setForm({ mode: 'change', user: u });
                }}
              >
                {t('settings.users.changePin')}
              </Button>
            ),
          }))}
        />
        {form === null && (
          <Inline>
            <Button
              variant="secondary"
              icon="plus"
              onClick={() => {
                setDone(undefined);
                setForm({ mode: 'create' });
              }}
            >
              {t('settings.users.new')}
            </Button>
          </Inline>
        )}
        {form && (
          <Panel tone="sunken" data-testid="user-form">
            <Stack gap={4}>
              {error && <Banner tone="danger" title={error} />}
              {form.mode === 'create' ? (
                <>
                  <TextField
                    label={t('settings.users.name')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <Select
                    label={t('settings.users.role')}
                    options={USER_ROLES.map((r) => ({ value: r, label: t(`auth.role.${r}`) }))}
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                  />
                </>
              ) : (
                <b className="heading">
                  {t('settings.users.changePinTitle', { name: form.user.name })}
                </b>
              )}
              <small className="caption">{t('auth.pin.hint')}</small>
              <PinPad value={pin} onChange={setPin} onSubmit={() => void submit()} />
              <Inline justify="end">
                <Button variant="ghost" onClick={close}>
                  {t('common.cancel')}
                </Button>
                <Button variant="primary" icon="check" onClick={() => void submit()}>
                  {form.mode === 'create'
                    ? t('settings.users.create')
                    : t('settings.users.savePin')}
                </Button>
              </Inline>
            </Stack>
          </Panel>
        )}
      </Stack>
    </Panel>
  );
}

function SyncPanel() {
  const { syncSettings, saveSyncSettings, syncConfigured, syncNow, sync } = useServices();
  const [draft, setDraft] = useState<SyncSettings>(syncSettings);
  const [saved, setSaved] = useState(false);
  const stateText = t(`sync.state.${sync.state}`);
  return (
    <Panel raised title={t('settings.sync.title')}>
      <Stack gap={4}>
        {!syncConfigured && <Banner tone="info" title={t('settings.sync.notConfigured')} />}
        {saved && <Banner tone="success" title={t('settings.sync.saved')} />}
        <TextField
          label={t('settings.sync.url')}
          type="url"
          value={draft.url}
          onChange={(e) => setDraft({ ...draft, url: e.target.value })}
        />
        <TextField
          label={t('settings.sync.token')}
          type="password"
          hint={t('settings.sync.tokenHint')}
          value={draft.token}
          onChange={(e) => setDraft({ ...draft, token: e.target.value })}
        />
        <TextField
          label={t('settings.sync.storeId')}
          value={draft.storeId}
          onChange={(e) => setDraft({ ...draft, storeId: e.target.value })}
        />
        <small className="caption">
          {t('settings.sync.state', { state: stateText, pending: sync.pending })}
        </small>
        <Inline justify="end">
          <Button
            variant="secondary"
            icon="sync"
            disabled={!syncConfigured}
            onClick={() => void syncNow()}
          >
            {t('settings.sync.now')}
          </Button>
          <Button
            variant="primary"
            icon="check"
            onClick={() => {
              saveSyncSettings({
                url: draft.url.trim(),
                token: draft.token.trim(),
                storeId: draft.storeId.trim() || syncSettings.storeId,
              });
              setSaved(true);
            }}
          >
            {t('settings.sync.save')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}

export function SettingsScreen() {
  const { theme, setTheme } = useTheme();
  const storybook = storybookUrl();
  return (
    <Stack gap={6}>
      <Toggle
        label={t('settings.theme.dark')}
        checked={theme === 'dark'}
        onChange={(on) => setTheme(on ? 'dark' : 'light')}
      />
      <Users />
      <SyncPanel />
      {storybook && (
        <Inline align="start">
          <Button
            variant="secondary"
            iconEnd="external"
            onClick={() => window.open(storybook, '_blank', 'noopener')}
          >
            {t('settings.storybook')}
          </Button>
        </Inline>
      )}
    </Stack>
  );
}
