import type { AiImageSettings } from '@kilo/core';
import {
  ActionFeedback,
  Banner,
  Button,
  Dialog,
  Inline,
  Panel,
  SecretField,
  Select,
  Stack,
  TextField,
  Toggle,
} from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { parseWhole } from '../../lib/format';
import { Provisional } from '../Provisional';
import { AiAvailability, GenerateMissing } from '../storefront/AiImageControls';
import type { AiFailure } from '../storefront/aiImagesApi';
import { useAiImages, type AiImages } from '../storefront/useAiImages';

const DEFAULT_CAP = 50;
const CAP_MAX = 1000;

interface Form {
  provider: string;
  model: string;
  cap: string;
}
interface Note {
  text: string;
  tone: 'success' | 'error';
}

/** 0 to 1000, or null. `parseWhole` refuses zero, which is a valid cap. */
function parseCap(text: string): number | null {
  if (text.trim() === '0') return 0;
  const n = parseWhole(text);
  return n !== null && n <= CAP_MAX ? n : null;
}

const providerName = (id: string) => {
  const key = `ai.provider.${id}`;
  const name = t(key);
  return name === key ? id : name;
};

function AiSettingsForm({ ai }: { ai: AiImages }) {
  const { syncNow } = useServices();
  const { api, status } = ai;
  const [edits, setEdits] = useState<Partial<Form>>({});
  const [capError, setCapError] = useState(false);
  const [fault, setFault] = useState<AiFailure | null>(null);
  const [saved, setSaved] = useState('');
  const [savedKey, setSavedKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [keyNote, setKeyNote] = useState<Note | null>(null);
  const [keyNoteKey, setKeyNoteKey] = useState(0);
  const [removing, setRemoving] = useState(false);

  const settings = status?.settings;
  const providers = status?.providers ?? [];
  const form: Form = {
    provider:
      edits.provider ??
      (settings && providers.includes(settings.provider)
        ? settings.provider
        : (providers[0] ?? '')),
    model: edits.model ?? settings?.model ?? '',
    cap: edits.cap ?? String(settings?.dailyCap ?? DEFAULT_CAP),
  };
  const offline = !api || !!ai.problem || !status;
  const note = (text: string, tone: Note['tone']) => {
    setKeyNote({ text, tone });
    setKeyNoteKey((n) => n + 1);
  };

  const save = async (enabled: boolean) => {
    if (!api || !settings) return;
    const cap = parseCap(form.cap);
    setCapError(cap === null);
    setFault(null);
    setSaved('');
    if (cap === null) return;
    const model = form.model.trim();
    const next: AiImageSettings = { enabled, provider: form.provider, model, dailyCap: cap };
    setBusy(true);
    const r = await api.saveSettings(next);
    setBusy(false);
    if (!r.ok) return setFault(r.error);
    setSaved(t('ai.settings.saved'));
    setSavedKey((n) => n + 1);
    await ai.refresh();
    setEdits({});
    void syncNow();
  };

  const keyAction = async (run: () => Promise<{ ok: true } | { ok: false; error: AiFailure }>) => {
    setBusy(true);
    setFault(null);
    const r = await run();
    setBusy(false);
    await ai.refresh();
    return r;
  };

  const test = async () => {
    if (!api) return;
    setTesting(true);
    setKeyNote(null);
    const r = await api.testKey();
    setTesting(false);
    note(r.ok ? t('ai.key.ok') : t(`ai.error.${r.error}`), r.ok ? 'success' : 'error');
  };

  return (
    <Stack gap={4} maxWidth="size-form-w">
      <Toggle
        label={t('ai.settings.enabled')}
        checked={settings?.enabled === true}
        disabled={offline || busy}
        onChange={(on) => void save(on)}
      />
      <Select
        label={t('ai.settings.provider')}
        value={form.provider}
        disabled={offline}
        options={providers.map((p) => ({ value: p, label: providerName(p) }))}
        onChange={(e) => setEdits({ ...edits, provider: e.target.value })}
      />
      <TextField
        label={t('ai.settings.model')}
        value={form.model}
        disabled={offline}
        onChange={(e) => setEdits({ ...edits, model: e.target.value })}
      />
      <Provisional id="aiModel" compact />
      <TextField
        label={t('ai.settings.cap')}
        hint={
          status
            ? t('ai.settings.used', { used: status.usedToday, cap: status.settings.dailyCap })
            : t('ai.settings.capHint')
        }
        inputMode="numeric"
        value={form.cap}
        disabled={offline}
        error={capError ? t('ai.settings.capError') : undefined}
        onChange={(e) => {
          setCapError(false);
          setEdits({ ...edits, cap: e.target.value });
        }}
      />
      {fault && <Banner tone="danger" title={t(`ai.error.${fault}`)} />}
      <Inline gap={3}>
        <Button
          variant="primary"
          icon="check"
          disabled={offline || busy || form.model.trim() === ''}
          onClick={() => void save(settings?.enabled === true)}
        >
          {t('ai.settings.save')}
        </Button>
        <ActionFeedback message={saved} triggerKey={savedKey} onDismiss={() => setSaved('')} />
      </Inline>

      <SecretField
        data-testid="ai-key"
        saved={status?.keySaved === true}
        disabled={offline || busy || status?.secretConfigured === false}
        testing={testing}
        hint={t('ai.key.hint')}
        feedback={keyNote?.text}
        feedbackTone={keyNote?.tone}
        feedbackKey={keyNoteKey}
        labels={{
          label: t('ai.key.label'),
          saved: t('ai.key.saved'),
          save: t('ai.key.save'),
          cancel: t('common.cancel'),
          replace: t('ai.key.replace'),
          remove: t('ai.key.remove'),
          test: t('ai.key.test'),
          testing: t('ai.key.testing'),
        }}
        onSave={(value) => {
          if (!api) return;
          setKeyNote(null);
          void keyAction(() => api.saveKey(value)).then((r) =>
            note(
              r.ok
                ? t('ai.key.savedDone')
                : r.error === 'invalid'
                  ? t('ai.key.invalid')
                  : t(`ai.error.${r.error}`),
              r.ok ? 'success' : 'error',
            ),
          );
        }}
        onTest={() => void test()}
        onRemove={() => setRemoving(true)}
      />
      <GenerateMissing ai={ai} />

      {removing && (
        <Dialog
          title={t('ai.key.removeTitle')}
          confirmLabel={t('ai.key.remove')}
          danger
          onCancel={() => setRemoving(false)}
          onConfirm={() => {
            setRemoving(false);
            if (!api) return;
            void keyAction(() => api.removeKey()).then((r) =>
              note(
                r.ok ? t('ai.key.removed') : t(`ai.error.${r.error}`),
                r.ok ? 'success' : 'error',
              ),
            );
          }}
        >
          {t('ai.key.removeBody')}
        </Dialog>
      )}
    </Stack>
  );
}

function AiImages() {
  const ai = useAiImages();
  return (
    <Panel raised title={t('ai.settings.title')} data-testid="ai-images">
      <Stack gap={4}>
        <small className="caption">{t('ai.settings.intro')}</small>
        {ai.problem === 'unpaired' && <Banner tone="info" title={t('ai.error.unpaired')} />}
        {ai.status?.secretConfigured === false && (
          <Banner tone="danger" title={t('ai.error.secret_unset')} />
        )}
        {ai.problem && <AiAvailability ai={ai} />}
        <AiSettingsForm ai={ai} />
      </Stack>
    </Panel>
  );
}

/** Réglages > Boutique > « Images IA » (manager only). Never blocks the till (invariant 2). */
export function AiImagesPanel() {
  const { session } = useServices();
  return session.user?.role === 'manager' ? <AiImages /> : null;
}
