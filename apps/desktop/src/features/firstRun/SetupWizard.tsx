import {
  AUTO_SETUP_DATASETS,
  trialKindOfDataset,
  validateAutoSetupRequest,
  type AutoSetupDataset,
  type AutoSetupField,
  type AutoSetupRequest,
  type AutoSetupResult,
} from '@kilo/core';
import type { PilotDataset, UserRecord } from '@kilo/db';
import {
  Banner,
  Button,
  ChoiceCardGroup,
  Dialog,
  Inline,
  ProgressBar,
  ReadyState,
  Stack,
  StepIndicator,
  TextArea,
  TextField,
  type IconName,
} from '@kilo/design-system';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { PinPad } from '../auth/PinPad';
import { LoadBlocker, TrialAccounts } from '../settings/TrialDatasetPanel';
import { loadTrial, pullUsers, sleep } from './finish';
import { clearPendingTrial, notePendingTrial } from './pendingTrial';
import { SetupFailure, autoSetup, localPair, setupFailureText } from './setupApi';
import { WizardFrame } from './WizardFrame';

const RETRY_IN_PROGRESS_MS = 2000;
const IN_PROGRESS_TRIES = 30;

export interface WizardDraft {
  storeName: string;
  address: string;
  managerName: string;
  pin: string;
  again: string;
  dataset: AutoSetupDataset | null;
}

export const EMPTY_DRAFT: WizardDraft = {
  storeName: '',
  address: '',
  managerName: '',
  pin: '',
  again: '',
  dataset: null,
};

type Screen = 'store' | 'name' | 'pin' | 'confirm' | 'dataset';

const STEP_OF: Record<Screen, number> = { store: 0, name: 1, pin: 1, confirm: 1, dataset: 2 };

const SCREEN_OF_FIELD: Partial<Record<AutoSetupField, Screen>> = {
  storeName: 'store',
  addressLines: 'store',
  managerName: 'name',
  managerPin: 'pin',
  dataset: 'dataset',
};

const ICON_OF: Record<AutoSetupDataset, IconName> = {
  empty: 'box',
  'trial-vrac': 'scale',
  'trial-primeur': 'leaf',
};

const requestOf = (d: WizardDraft): Record<string, unknown> => ({
  storeName: d.storeName,
  addressLines: d.address.split('\n'),
  managerName: d.managerName,
  managerPin: d.pin,
  dataset: d.dataset,
});

/** i18n key of each invalid field of the draft, from the shared contract validation. */
function errorsOf(d: WizardDraft): Partial<Record<AutoSetupField, string>> {
  const checked = validateAutoSetupRequest(requestOf(d));
  if (checked.ok) return {};
  return Object.fromEntries(checked.errors.map((e) => [e.field, e.messageKey]));
}

/** What is left to do once the server accepted: kept so « Réessayer » never sets up twice. */
interface Pending {
  url: string;
  grant: AutoSetupResult['pairing'];
  managerUserId?: string;
  trialKind: AutoSetupResult['trialKind'];
  adopted: boolean;
}

type Phase =
  | { name: 'form' }
  | { name: 'working' }
  | { name: 'trial'; done: number; total: number }
  | {
      name: 'ready';
      manager: UserRecord;
      trialFailed: boolean;
      accounts: PilotDataset['users'];
    };

export function SetupWizard({
  draft,
  onDraft,
  onAdvanced,
  onDone,
  backupLine,
}: {
  draft: WizardDraft;
  onDraft: (next: WizardDraft) => void;
  /** « Installation avancée »: today's manual flow. */
  onAdvanced: () => void;
  /** « Ouvrir la caisse ». */
  onDone: (manager: UserRecord) => void;
  /** Where the backups are written (K-PLT-166). */
  backupLine?: ReactNode;
}) {
  const services = useServices();
  const latest = useRef(services);
  useEffect(() => {
    latest.current = services;
  });
  const [screen, setScreen] = useState<Screen>('store');
  const [phase, setPhase] = useState<Phase>({ name: 'form' });
  const [errors, setErrors] = useState<Partial<Record<AutoSetupField, string>>>({});
  const [mismatch, setMismatch] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const pending = useRef<Pending | null>(null);
  const running = useRef(false);
  const [asking, setAsking] = useState(false);
  /** The trial choice the manager has confirmed: « Réessayer » does not ask again. */
  const confirmed = useRef<AutoSetupDataset | null>(null);

  const set = (patch: Partial<WizardDraft>) => {
    setErrors({});
    setMismatch(false);
    onDraft({ ...draft, ...patch });
  };

  /** Moves on when the fields of this screen are valid. */
  const next = (to: Screen, ...fields: AutoSetupField[]) => {
    const all = errorsOf(draft);
    const mine = Object.fromEntries(
      fields.filter((f) => all[f] !== undefined).map((f) => [f, all[f]!]),
    );
    setErrors(mine);
    if (Object.keys(mine).length === 0) setScreen(to);
  };

  const confirmPin = () => {
    if (draft.again !== draft.pin) {
      onDraft({ ...draft, again: '' });
      return setMismatch(true);
    }
    setScreen('dataset');
  };

  const setUp = async (input: AutoSetupRequest): Promise<Pending> => {
    const { request } = latest.current;
    for (let i = 0; ; i++) {
      try {
        const { url, result } = await autoSetup(input, request);
        return {
          url,
          grant: result.pairing,
          managerUserId: result.managerUserId,
          trialKind: result.trialKind,
          adopted: false,
        };
      } catch (e) {
        if (!(e instanceof SetupFailure)) throw e;
        if (e.kind === 'alreadySetUp') {
          // An earlier answer was lost: the store exists, only pair this till.
          const { url, grant } = await localPair(request);
          return { url, grant, trialKind: trialKindOfDataset(input.dataset), adopted: false };
        }
        if (e.kind !== 'inProgress' || i >= IN_PROGRESS_TRIES) throw e;
        await sleep(RETRY_IN_PROGRESS_MS);
      }
    }
  };

  /** « Continuer » and « Réessayer »: a trial store cannot be undone, so it is confirmed first. */
  const proceed = () => {
    const chosen = draft.dataset;
    if (chosen && trialKindOfDataset(chosen) && confirmed.current !== chosen) setAsking(true);
    else void submit();
  };

  const submit = async () => {
    if (running.current) return;
    const checked = validateAutoSetupRequest(requestOf(draft));
    if (!checked.ok) {
      setErrors(errorsOf(draft));
      setScreen(SCREEN_OF_FIELD[checked.errors[0]!.field] ?? 'store');
      return;
    }
    const input = checked.value;
    running.current = true;
    setFailure(null);
    setPhase({ name: 'working' });
    try {
      const job = (pending.current ??= await setUp(input));
      // Noted until the dataset is in: a start that was cut short loads it then (no secret kept).
      if (job.trialKind) {
        notePendingTrial({
          storeId: job.grant.storeId,
          kind: job.trialKind,
          storeName: input.storeName,
          addressLines: input.addressLines,
        });
      }
      if (!job.adopted) {
        const outcome = await latest.current.adoptPairing(job.url, job.grant);
        if (!outcome.ok) throw new SetupFailure('fault');
        job.adopted = true;
      }
      const users = await pullUsers(latest, job.managerUserId);
      const manager =
        users.find((u) => u.id === job.managerUserId) ?? users.find((u) => u.role === 'manager');
      if (!manager) throw new SetupFailure('fault');
      let trialFailed = false;
      let accounts: PilotDataset['users'] = [];
      if (job.trialKind) {
        setPhase({ name: 'trial', done: 0, total: 0 });
        const trial = await loadTrial(latest, manager, job.trialKind, input, (done, total) =>
          setPhase({ name: 'trial', done, total }),
        );
        trialFailed = !trial.loaded;
        accounts = trial.accounts;
        clearPendingTrial();
      }
      setPhase({ name: 'ready', manager, trialFailed, accounts });
    } catch (e) {
      const failed = e instanceof SetupFailure ? e : new SetupFailure('fault');
      if (failed.kind === 'invalid' && failed.fields.length > 0) {
        setErrors(Object.fromEntries(failed.fields.map((f) => [f.field, f.messageKey])));
        setScreen(SCREEN_OF_FIELD[failed.fields[0]!.field] ?? 'store');
      } else setFailure(setupFailureText(failed));
      setPhase({ name: 'form' });
    } finally {
      running.current = false;
    }
  };

  if (phase.name === 'ready') {
    return (
      <ReadyState
        title={t('firstRun.ready.title')}
        actionLabel={t('firstRun.ready.open')}
        onAction={() => onDone(phase.manager)}
        details={
          phase.accounts.length > 0 ? (
            <Stack gap={4}>
              <Banner tone="warning" title={t('firstRun.ready.pins.title')}>
                {t('firstRun.ready.pins.body', { name: phase.manager.name })}
              </Banner>
              <Inline justify="center">
                <TrialAccounts accounts={phase.accounts} />
              </Inline>
              {backupLine}
            </Stack>
          ) : (
            backupLine
          )
        }
        data-testid="setup-ready"
      >
        {phase.trialFailed ? t('firstRun.ready.trialFailed') : t('firstRun.ready.body')}
      </ReadyState>
    );
  }

  const fieldError = (f: AutoSetupField) => (errors[f] ? t(errors[f]!) : undefined);
  const busy = phase.name !== 'form';
  const back = (to: Screen) => (
    <Button
      variant="ghost"
      icon="chevron-left"
      disabled={busy}
      onClick={() => {
        setErrors({});
        setMismatch(false);
        setFailure(null);
        setScreen(to);
      }}
    >
      {t('firstRun.back')}
    </Button>
  );
  const continueButton = (onClick: () => void) => (
    <Button variant="primary" disabled={busy} onClick={onClick}>
      {t('firstRun.next')}
    </Button>
  );

  return (
    <WizardFrame>
      <StepIndicator
        steps={[t('firstRun.step.store'), t('firstRun.step.manager'), t('firstRun.step.data')]}
        current={STEP_OF[screen]}
      />
      {screen === 'store' && (
        <Stack gap={4}>
          <h1 className="display-lg">{t('firstRun.store.title')}</h1>
          <TextField
            label={t('firstRun.store.name')}
            required
            autoFocus
            autoComplete="off"
            value={draft.storeName}
            error={fieldError('storeName')}
            onChange={(e) => set({ storeName: e.target.value })}
          />
          <TextArea
            label={t('firstRun.store.address')}
            hint={t('firstRun.store.addressHint')}
            required
            rows={4}
            value={draft.address}
            error={fieldError('addressLines')}
            onChange={(e) => set({ address: e.target.value })}
          />
          <Inline justify="between">
            <Button variant="ghost" icon="settings" onClick={onAdvanced}>
              {t('firstRun.advanced')}
            </Button>
            {continueButton(() => next('name', 'storeName', 'addressLines'))}
          </Inline>
        </Stack>
      )}
      {screen === 'name' && (
        <Stack gap={4}>
          <h1 className="display-lg">{t('firstRun.manager.title')}</h1>
          <TextField
            label={t('auth.bootstrap.name')}
            required
            autoFocus
            autoComplete="off"
            value={draft.managerName}
            error={fieldError('managerName')}
            onChange={(e) => set({ managerName: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && next('pin', 'managerName')}
          />
          <Inline justify="between">
            {back('store')}
            {continueButton(() => next('pin', 'managerName'))}
          </Inline>
        </Stack>
      )}
      {screen === 'pin' && (
        <Stack gap={4}>
          <h1 className="display-lg">{t('auth.bootstrap.pin1')}</h1>
          <small className="caption">{t('auth.pin.hint')}</small>
          {errors.managerPin && <Banner tone="danger" title={t(errors.managerPin)} />}
          <PinPad
            key="pin"
            value={draft.pin}
            onChange={(pin) => set({ pin, again: '' })}
            onSubmit={() => next('confirm', 'managerPin')}
          />
          <Inline justify="between">
            {back('name')}
            {continueButton(() => next('confirm', 'managerPin'))}
          </Inline>
        </Stack>
      )}
      {screen === 'confirm' && (
        <Stack gap={4}>
          <h1 className="display-lg">{t('auth.bootstrap.pin2')}</h1>
          {mismatch && <Banner tone="danger" title={t('auth.bootstrap.mismatch')} />}
          <PinPad
            key="confirm"
            label={t('auth.bootstrap.pin2')}
            value={draft.again}
            onChange={(again) => set({ again })}
            onSubmit={confirmPin}
          />
          <Inline justify="between">
            {back('pin')}
            {continueButton(confirmPin)}
          </Inline>
        </Stack>
      )}
      {screen === 'dataset' && (
        <Stack gap={4}>
          <h1 className="display-lg">{t('firstRun.data.title')}</h1>
          <ChoiceCardGroup
            label={t('firstRun.data.title')}
            hideLabel
            disabled={busy}
            value={draft.dataset}
            options={AUTO_SETUP_DATASETS.map((value) => ({
              value,
              title: t(`firstRun.data.${value}.title`),
              description: t(`firstRun.data.${value}.description`),
              icon: ICON_OF[value],
            }))}
            onChange={(v) => set({ dataset: v as AutoSetupDataset })}
          />
          {errors.dataset && <Banner tone="danger" title={t(errors.dataset)} />}
          {failure && (
            <Banner
              tone="danger"
              title={failure}
              action={
                <Button variant="secondary" icon="sync" onClick={proceed}>
                  {t('firstRun.retry')}
                </Button>
              }
            />
          )}
          {phase.name === 'working' && <ProgressBar label={t('firstRun.working')} />}
          <Inline justify="between">
            {back('confirm')}
            {!failure && (
              <Button variant="primary" disabled={busy} onClick={proceed}>
                {t('firstRun.next')}
              </Button>
            )}
          </Inline>
        </Stack>
      )}
      {asking && trialKindOfDataset(draft.dataset!) && (
        <Dialog
          title={t('trial.confirm.title', {
            kind: t(`trial.kind.${trialKindOfDataset(draft.dataset!)}`),
          })}
          confirmLabel={t('trial.confirm.action')}
          danger
          onConfirm={() => {
            confirmed.current = draft.dataset;
            setAsking(false);
            void submit();
          }}
          onCancel={() => setAsking(false)}
        >
          {t('trial.confirm.body')}
        </Dialog>
      )}
      {phase.name === 'trial' && <LoadBlocker done={phase.done} total={phase.total} />}
    </WizardFrame>
  );
}
