import type {
  SetupApplyResult,
  SetupCheckItem,
  SetupPlan,
  SetupPrecheckResult,
  SetupStepResult,
} from '@kilo/core';
import {
  RECOMMENDED_APP_ROLE,
  RECOMMENDED_DATABASE,
  RECOMMENDED_OWNER_ROLE,
  SETUP_DELETE_CONFIRMATION,
} from '@kilo/core';
import {
  ActionFeedback,
  AuditCheckRow,
  AuditList,
  Banner,
  Button,
  Checkbox,
  Dialog,
  Inline,
  Panel,
  ProvisionalNotice,
  SegmentedControl,
  Stack,
  StepIndicator,
  TextField,
} from '@kilo/design-system';
import { useCallback, useState } from 'react';
import { LanHttpNotice } from '../../app/LanHttpNotice';
import { useServices, type PairFailure } from '../../app/services';
import { t } from '../../i18n';
import {
  buildAdminUrl,
  createSetupApi,
  serverUrlProblem,
  SetupApiError,
  type InstallerFetch,
  type SetupApi,
} from './api';
import { SecretField } from './SecretField';

/** Default server address, same port the server listens on out of the box. */
export const DEFAULT_SERVER_URL = 'http://localhost:3000';
const STEPS = ['welcome', 'database', 'checks', 'accounts', 'summary', 'install', 'done'] as const;
type StepId = (typeof STEPS)[number];

const windowFetch: InstallerFetch = (url, init) => window.fetch(url, init);

function waitText(seconds: number | undefined): string {
  if (seconds === undefined) return t('installer.error.tooManyUnknown');
  const wait =
    seconds < 90
      ? t('installer.error.wait.seconds', { n: seconds })
      : t('installer.error.wait.minutes', { n: Math.ceil(seconds / 60) });
  return t('installer.error.tooMany', { wait });
}

/** French explanation of a failed `/setup/*` call. */
function errorText(e: SetupApiError): string {
  switch (e.kind) {
    case 'tooMany':
      return waitText(e.retryAfterS);
    case 'applyFailed':
      return t('installer.error.applyFailed');
    default:
      return t(`installer.error.${e.kind}`);
  }
}
const asError = (e: unknown): SetupApiError =>
  e instanceof SetupApiError ? e : new SetupApiError('other', 0);

const LEVEL = { ok: 'ok', warn: 'warning', fail: 'fail' } as const;

function itemParams(item: SetupCheckItem): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(item.details)) out[k] = v === null ? '' : String(v);
  return out;
}

/** A translated check, with its fix hint when there is one. Never the raw server text. */
function CheckList({ items, label }: { items: SetupCheckItem[]; label: string }) {
  return (
    <AuditList aria-label={label}>
      {items.map((item) => {
        const hintKey = `installer.hint.${item.messageKey}`;
        const hint = t(hintKey);
        return (
          <AuditCheckRow
            key={`${item.id}-${item.messageKey}`}
            name={t(`installer.msg.${item.messageKey}`, itemParams(item))}
            status={LEVEL[item.level]}
            {...(item.level !== 'ok' && hint !== hintKey ? { detail: hint } : {})}
          />
        );
      })}
    </AuditList>
  );
}

/**
 * Guided installation of the store server over `/setup/*`. The setup token and the administrator
 * password live in component state only: never stored, never logged.
 */
export function InstallerScreen({
  onClose,
  fetch: fetchFn = windowFetch,
}: {
  onClose?: () => void;
  fetch?: InstallerFetch;
}) {
  const { pair } = useServices();
  const [step, setStep] = useState<StepId>('welcome');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadyInstalled, setAlreadyInstalled] = useState(false);

  const [url, setUrl] = useState(DEFAULT_SERVER_URL);
  const [token, setToken] = useState('');
  const [host, setHost] = useState('localhost');
  const [port, setPort] = useState('5432');
  const [adminUser, setAdminUser] = useState('postgres');
  const [adminPassword, setAdminPassword] = useState('');

  const [precheck, setPrecheck] = useState<SetupPrecheckResult | null>(null);
  const [warnConfirmed, setWarnConfirmed] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [typedWord, setTypedWord] = useState('');
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiveFeedback, setArchiveFeedback] = useState('');

  const [mode, setMode] = useState<'recommended' | 'custom'>('recommended');
  const [appUrl, setAppUrl] = useState('');
  const [migrationUrl, setMigrationUrl] = useState('');
  const [plan, setPlan] = useState<SetupPlan | null>(null);

  const [applySteps, setApplySteps] = useState<SetupStepResult[]>([]);
  const [failedStep, setFailedStep] = useState<string | null>(null);
  const [result, setResult] = useState<SetupApplyResult | null>(null);

  const [pairing, setPairing] = useState(false);
  const [pairFailed, setPairFailed] = useState<PairFailure | null>(null);

  const api = useCallback(
    (): SetupApi => createSetupApi(url, token, fetchFn),
    [url, token, fetchFn],
  );
  const dbName = RECOMMENDED_DATABASE;
  const ownerName = RECOMMENDED_OWNER_ROLE;
  const appName = RECOMMENDED_APP_ROLE;
  const adminUrl = () => buildAdminUrl(host, port, adminUser, adminPassword);
  const index = STEPS.indexOf(step);

  const fail = (e: unknown) => setError(errorText(asError(e)));

  // Welcome: contact the server, refuse an installed one.
  const checkServer = async () => {
    setError(null);
    const problem = serverUrlProblem(url);
    if (problem !== null) {
      setError(t(`installer.error.${problem}`));
      return;
    }
    setBusy(true);
    try {
      const status = await api().status();
      if (status.configured) setAlreadyInstalled(true);
      else {
        setAlreadyInstalled(false);
        setStep('database');
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const runPrecheck = useCallback(async () => {
    setBusy(true);
    setError(null);
    setPrecheck(null);
    setWarnConfirmed(false);
    try {
      setPrecheck(
        await api().precheck({ adminUrl: buildAdminUrl(host, port, adminUser, adminPassword) }),
      );
    } catch (e) {
      setError(errorText(asError(e)));
    } finally {
      setBusy(false);
    }
  }, [api, host, port, adminUser, adminPassword]);

  /** « Repartir de zéro »: deletes what exists (typed confirmation), then checks again. */
  const runArchive = async () => {
    if (typedWord !== SETUP_DELETE_CONFIRMATION) return;
    setConfirmArchive(false);
    setTypedWord('');
    setBusy(true);
    setError(null);
    setArchiveError(null);
    try {
      const r = await api().deleteExisting({
        adminUrl: adminUrl(),
        confirm: SETUP_DELETE_CONFIRMATION,
      });
      const roles = r.roles.filter((x) => x.deleted).length;
      const parts = [
        r.database.deleted ? t('installer.archive.done.database') : '',
        roles > 0 ? t('installer.archive.done.roles', { n: roles }) : '',
        r.config.deleted ? t('installer.archive.done.config') : '',
      ].filter((x) => x !== '');
      const list = parts.length > 0 ? parts.join(', ') : t('installer.archive.done.nothing');
      setArchiveFeedback(t('installer.archive.done', { list }));
      setBusy(false);
      await runPrecheck();
    } catch (e) {
      setArchiveError(errorText(asError(e)));
    } finally {
      setBusy(false);
    }
  };

  const loadRecommendedPlan = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setPlan(
        await api().plan({
          mode: 'recommended',
          adminUrl: buildAdminUrl(host, port, adminUser, adminPassword),
        }),
      );
    } catch (e) {
      setError(errorText(asError(e)));
    } finally {
      setBusy(false);
    }
  }, [api, host, port, adminUser, adminPassword]);

  const chooseMode = (m: string) => {
    const next = m === 'custom' ? 'custom' : 'recommended';
    setMode(next);
    setPlan(null);
    setError(null);
    // The server generates the passwords of the recommended plan.
    if (next === 'recommended') void loadRecommendedPlan();
  };
  const goChecks = () => {
    setStep('checks');
    void runPrecheck();
  };
  const goAccounts = () => {
    setStep('accounts');
    if (mode === 'recommended') void loadRecommendedPlan();
  };

  const planCustom = async () => {
    setBusy(true);
    setError(null);
    try {
      const mig = migrationUrl.trim();
      const p = await api().plan({
        mode: 'custom',
        appUrl: appUrl.trim(),
        ...(mig === '' ? {} : { migrationUrl: mig }),
      });
      setPlan(p);
      setStep('summary');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const runApply = async () => {
    if (!plan || busy) return;
    setStep('install');
    setBusy(true);
    setError(null);
    setFailedStep(null);
    setApplySteps([]);
    try {
      const r = await api().apply({
        plan,
        ...(plan.mode === 'recommended' ? { adminUrl: adminUrl() } : {}),
      });
      setApplySteps(r.steps);
      setResult(r);
      // Secrets no longer needed: drop them from memory.
      setAdminPassword('');
      setToken('');
      setPlan(null);
    } catch (e) {
      const err = asError(e);
      setApplySteps(err.steps);
      setFailedStep(err.failedStep ?? null);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const pairNow = async () => {
    if (!result) return;
    setPairing(true);
    setPairFailed(null);
    const outcome = await pair(url, result.pairingCode.code);
    setPairing(false);
    if (!outcome.ok) setPairFailed(outcome.reason);
  };

  const dbValid =
    host.trim() !== '' &&
    adminUser.trim() !== '' &&
    /^\d{1,5}$/.test(port.trim()) &&
    Number(port) >= 1 &&
    Number(port) <= 65535;
  const existingFound =
    precheck?.items.some(
      (i) =>
        (i.id === 'databaseExists' || i.id === 'ownerRoleExists' || i.id === 'appRoleExists') &&
        i.details.exists === true &&
        i.level !== 'fail',
    ) ?? false;
  const hasWarn = precheck?.items.some((i) => i.level === 'warn') ?? false;
  const checksPass = precheck !== null && precheck.ok && (!hasWarn || warnConfirmed);

  const back = (to: StepId) => {
    setError(null);
    setStep(to);
  };

  const stepName = (id: string) => {
    const k = `installer.stepname.${id}`;
    const v = t(k);
    return v === k ? id : v;
  };

  const nav = (
    prev: StepId | null,
    next: { label: string; disabled: boolean; run: () => void },
  ) => (
    <Inline justify={prev ? 'between' : 'end'}>
      {prev ? (
        <Button variant="secondary" icon="arrow-left" disabled={busy} onClick={() => back(prev)}>
          {t('installer.previous')}
        </Button>
      ) : null}
      <Button
        variant="primary"
        iconEnd="chevron-right"
        disabled={busy || next.disabled}
        onClick={next.run}
      >
        {next.label}
      </Button>
    </Inline>
  );

  return (
    <Stack gap={6}>
      <Inline justify="between">
        <h1 className="display-lg">{t('installer.title')}</h1>
        {onClose && step !== 'install' && step !== 'done' && (
          <Button variant="ghost" icon="arrow-left" onClick={onClose}>
            {t('installer.back')}
          </Button>
        )}
      </Inline>
      <StepIndicator steps={STEPS.map((s) => t(`installer.step.${s}`))} current={index} />
      {error && step !== 'install' && <Banner tone="danger" title={error} />}

      {step === 'welcome' && (
        <Panel raised>
          <Stack gap={4}>
            <b className="heading">{t('installer.welcome.title')}</b>
            <small className="caption">{t('installer.welcome.what')}</small>
            <small className="caption">{t('installer.welcome.needs')}</small>
            <small className="caption">{t('installer.welcome.tokenWhere')}</small>
            {alreadyInstalled && (
              <Banner tone="warning" title={t('installer.welcome.configured')}>
                {t('installer.welcome.configuredBody')}
              </Banner>
            )}
            <TextField
              label={t('installer.welcome.url')}
              hint={t('installer.welcome.urlHint')}
              type="url"
              inputMode="url"
              autoComplete="off"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <LanHttpNotice url={url} />
            <TextField
              label={t('installer.welcome.token')}
              hint={t('installer.welcome.tokenHint')}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            {nav(null, {
              label: busy ? t('installer.welcome.checking') : t('installer.next'),
              disabled: url.trim() === '' || token.trim() === '',
              run: () => void checkServer(),
            })}
          </Stack>
        </Panel>
      )}

      {step === 'database' && (
        <Panel raised>
          <Stack gap={4}>
            <b className="heading">{t('installer.db.title')}</b>
            <small className="caption">{t('installer.db.intro')}</small>
            <TextField
              label={t('installer.db.host')}
              autoComplete="off"
              value={host}
              onChange={(e) => setHost(e.target.value)}
            />
            <TextField
              label={t('installer.db.port')}
              inputMode="numeric"
              autoComplete="off"
              value={port}
              onChange={(e) => setPort(e.target.value)}
            />
            <TextField
              label={t('installer.db.user')}
              autoComplete="off"
              value={adminUser}
              onChange={(e) => setAdminUser(e.target.value)}
            />
            <TextField
              label={t('installer.db.password')}
              hint={t('installer.db.passwordHint')}
              type="password"
              autoComplete="off"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
            />
            {!dbValid && <small className="caption">{t('installer.db.invalid')}</small>}
            {nav('welcome', {
              label: t('installer.next'),
              disabled: !dbValid,
              run: goChecks,
            })}
          </Stack>
        </Panel>
      )}

      {step === 'checks' && (
        <Panel raised>
          <Stack gap={4}>
            <b className="heading">{t('installer.checks.title')}</b>
            {busy && <small className="caption">{t('installer.checks.running')}</small>}
            {precheck && <CheckList items={precheck.items} label={t('installer.checks.title')} />}
            {precheck && !precheck.ok && (
              <Banner tone="danger" title={t('installer.checks.failBlocks')} />
            )}
            {precheck && precheck.ok && hasWarn && (
              <Checkbox
                label={t('installer.checks.warnConfirm')}
                checked={warnConfirmed}
                onChange={(e) => setWarnConfirmed(e.target.checked)}
              />
            )}
            <Inline justify="start">
              <Button
                variant="secondary"
                icon="sync"
                disabled={busy}
                onClick={() => void runPrecheck()}
              >
                {t('installer.checks.rerun')}
              </Button>
            </Inline>
            {existingFound && (
              <Stack gap={2}>
                <small className="caption">{t('installer.archive.found')}</small>
                <Inline justify="start">
                  <Button
                    variant="secondary"
                    icon="box"
                    disabled={busy}
                    onClick={() => setConfirmArchive(true)}
                  >
                    {t('installer.archive.button')}
                  </Button>
                </Inline>
              </Stack>
            )}
            <ActionFeedback message={archiveFeedback} onDismiss={() => setArchiveFeedback('')} />
            {archiveError && <Banner tone="danger" title={archiveError} />}
            {confirmArchive && (
              <Dialog
                title={t('installer.archive.confirmTitle')}
                confirmLabel={t('installer.archive.confirm')}
                cancelLabel={t('installer.archive.cancel')}
                danger
                dismissOnScrim={false}
                confirmDisabled={typedWord !== SETUP_DELETE_CONFIRMATION}
                onConfirm={() => void runArchive()}
                onCancel={() => {
                  setConfirmArchive(false);
                  setTypedWord('');
                }}
              >
                <Stack gap={2}>
                  <small className="caption">{t('installer.archive.explain')}</small>
                  <Stack gap={1}>
                    <small className="caption">
                      {t('installer.archive.target.database', { name: dbName })}
                    </small>
                    <small className="caption">
                      {t('installer.archive.target.roles', { owner: ownerName, app: appName })}
                    </small>
                    <small className="caption">{t('installer.archive.target.config')}</small>
                  </Stack>
                  <Banner tone="danger" title={t('installer.archive.warning')} />
                  <small className="caption">{t('installer.archive.recommend')}</small>
                  <ProvisionalNotice
                    title={t('installer.provisional.title')}
                    tag={t('installer.provisional.tag')}
                  >
                    {t('installer.archive.provisional')}
                  </ProvisionalNotice>
                  <TextField
                    label={t('installer.archive.typeLabel', { word: SETUP_DELETE_CONFIRMATION })}
                    autoComplete="off"
                    value={typedWord}
                    onChange={(e) => setTypedWord(e.target.value)}
                  />
                </Stack>
              </Dialog>
            )}
            {nav('database', {
              label: t('installer.next'),
              disabled: !checksPass,
              run: goAccounts,
            })}
          </Stack>
        </Panel>
      )}

      {step === 'accounts' && (
        <Stack gap={4}>
          <ProvisionalNotice
            title={t('installer.provisional.title')}
            tag={t('installer.provisional.tag')}
          >
            {t('installer.provisional.accounts')}
          </ProvisionalNotice>
          <Panel raised>
            <Stack gap={4}>
              <b className="heading">{t('installer.accounts.title')}</b>
              <SegmentedControl
                label={t('installer.accounts.mode')}
                value={mode}
                onChange={chooseMode}
                options={[
                  { value: 'recommended', label: t('installer.accounts.recommended') },
                  { value: 'custom', label: t('installer.accounts.custom') },
                ]}
              />
              {mode === 'recommended' ? (
                <Stack gap={4}>
                  <small className="caption">{t('installer.accounts.why')}</small>
                  <small className="caption">{t('installer.accounts.ownerWhy')}</small>
                  <small className="caption">{t('installer.accounts.appWhy')}</small>
                  {plan === null && busy && (
                    <small className="caption">{t('installer.accounts.planning')}</small>
                  )}
                  {plan && (
                    <Stack gap={4}>
                      <small className="caption">{t('installer.accounts.shownOnce')}</small>
                      <SecretField
                        label={t('installer.accounts.ownerPassword')}
                        value={plan.ownerPassword ?? ''}
                      />
                      <SecretField
                        label={t('installer.accounts.appPassword')}
                        value={plan.appPassword ?? ''}
                      />
                    </Stack>
                  )}
                </Stack>
              ) : (
                <Stack gap={4}>
                  <TextField
                    label={t('installer.accounts.appUrl')}
                    hint={t('installer.accounts.appUrlHint')}
                    autoComplete="off"
                    spellCheck={false}
                    value={appUrl}
                    onChange={(e) => setAppUrl(e.target.value)}
                  />
                  <TextField
                    label={t('installer.accounts.migrationUrl')}
                    hint={t('installer.accounts.migrationUrlHint')}
                    autoComplete="off"
                    spellCheck={false}
                    value={migrationUrl}
                    onChange={(e) => setMigrationUrl(e.target.value)}
                  />
                  {migrationUrl.trim() === '' && (
                    <Banner tone="warning" title={t('installer.accounts.singleWarn')}>
                      {t('installer.accounts.singleWarnBody')}
                    </Banner>
                  )}
                </Stack>
              )}
              {nav('checks', {
                label: t('installer.next'),
                disabled: mode === 'recommended' ? plan === null : appUrl.trim() === '',
                run: () => (mode === 'recommended' ? back('summary') : void planCustom()),
              })}
            </Stack>
          </Panel>
        </Stack>
      )}

      {step === 'summary' && plan && (
        <Panel raised>
          <Stack gap={4}>
            <b className="heading">{t('installer.summary.title')}</b>
            <small className="caption">{t('installer.summary.intro')}</small>
            <Stack gap={2}>
              <b className="body">{`${t('installer.summary.server')} : ${url}`}</b>
              <b className="body">{`${t('installer.summary.mode')} : ${plan.mode === 'recommended' ? t('installer.accounts.recommended') : t('installer.accounts.custom')}`}</b>
              <b className="body">{`${t('installer.summary.store')} : ${plan.storeId}`}</b>
              <b className="body">{`${t('installer.summary.port')} : ${plan.port}`}</b>
              {plan.mode === 'recommended' && (
                <>
                  <b className="body">{`${t('installer.summary.database')} : ${plan.database ?? ''}`}</b>
                  <b className="body">{`${t('installer.summary.owner')} : ${plan.ownerRole ?? ''}`}</b>
                  <b className="body">{`${t('installer.summary.app')} : ${plan.appRole ?? ''}`}</b>
                </>
              )}
              {plan.singleAccount && <b className="body">{t('installer.summary.single')}</b>}
            </Stack>
            {plan.items.length > 0 && (
              <CheckList items={plan.items} label={t('installer.summary.title')} />
            )}
            {nav('accounts', {
              label: t('installer.summary.install'),
              disabled: false,
              run: () => void runApply(),
            })}
          </Stack>
        </Panel>
      )}

      {step === 'install' && (
        <Panel raised>
          <Stack gap={4}>
            <b className="heading">{t('installer.install.title')}</b>
            {busy && <small className="caption">{t('installer.install.running')}</small>}
            {applySteps.length > 0 && (
              <AuditList aria-label={t('installer.install.title')}>
                {applySteps.map((s) => (
                  <AuditCheckRow
                    key={s.id}
                    name={stepName(s.id)}
                    status={s.status === 'failed' ? 'fail' : 'ok'}
                    detail={t(`installer.install.status.${s.status}`)}
                  />
                ))}
              </AuditList>
            )}
            {error && (
              <Banner
                tone="danger"
                title={error}
                action={
                  <Button
                    variant="secondary"
                    icon="sync"
                    disabled={busy}
                    onClick={() => void runApply()}
                  >
                    {t('installer.install.retry')}
                  </Button>
                }
              >
                {failedStep
                  ? t('installer.install.failedStep', { step: stepName(failedStep) })
                  : undefined}
              </Banner>
            )}
            {error && <small className="caption">{t('installer.install.retryHint')}</small>}
            {error && (
              <Inline justify="start">
                <Button
                  variant="secondary"
                  icon="arrow-left"
                  disabled={busy}
                  onClick={() => back('summary')}
                >
                  {t('installer.previous')}
                </Button>
              </Inline>
            )}
            {result && (
              <Inline justify="end">
                <Button variant="primary" iconEnd="chevron-right" onClick={() => setStep('done')}>
                  {t('installer.next')}
                </Button>
              </Inline>
            )}
          </Stack>
        </Panel>
      )}

      {step === 'done' && result && (
        <Stack gap={4}>
          <Banner tone="success" title={t('installer.done.title')} />
          <ProvisionalNotice
            title={t('installer.provisional.title')}
            tag={t('installer.provisional.tag')}
          >
            {t('installer.provisional.done')}
          </ProvisionalNotice>
          {result.restartRequired && <Banner tone="warning" title={t('installer.done.restart')} />}
          <Panel raised>
            <Stack gap={4}>
              <Banner tone="warning" title={t('installer.done.noteNow')} />
              {result.adminToken ? (
                <SecretField
                  label={t('installer.done.adminToken')}
                  value={result.adminToken}
                  startRevealed
                />
              ) : (
                <small className="caption">{t('installer.done.adminTokenEnv')}</small>
              )}
              <SecretField
                label={t('installer.done.pairingCode')}
                value={result.pairingCode.code}
                hint={t('installer.done.pairingExpires', {
                  date: result.pairingCode.expiresAt,
                })}
                startRevealed
              />
              <small className="caption">
                {t('installer.done.config', { path: result.configPath })}
              </small>
            </Stack>
          </Panel>
          <Panel raised>
            <Stack gap={4}>
              <b className="heading">{t('installer.done.next')}</b>
              {pairFailed && (
                <Banner tone="danger" title={t(`settings.sync.pair.error.${pairFailed}`)}>
                  {pairFailed === 'foreign' ? t('settings.sync.pair.error.foreignBody') : undefined}
                </Banner>
              )}
              <Inline justify="start">
                <Button
                  variant="primary"
                  icon="sync"
                  disabled={pairing}
                  onClick={() => void pairNow()}
                >
                  {pairing ? t('installer.done.pairing') : t('installer.done.pairNow')}
                </Button>
              </Inline>
              <small className="caption">{t('installer.done.backups')}</small>
            </Stack>
          </Panel>
        </Stack>
      )}
    </Stack>
  );
}
