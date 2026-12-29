import {
  JOIN_CODE_LENGTH,
  JOIN_DEVICE_NAME_MAX,
  normalizeDeviceName,
  type DiscoveredServer,
} from '@kilo/core';
import type { PairedIdentity } from '@kilo/db';
import {
  Banner,
  Button,
  ChoiceCardGroup,
  EmptyState,
  Inline,
  Numpad,
  ProgressBar,
  Stack,
  StepIndicator,
  TextField,
} from '@kilo/design-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isMobileIdentity } from '../../app/access';
import { loadMobileDeviceId } from '../../app/identity';
import { LanHttpNotice } from '../../app/LanHttpNotice';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { lockoutMinutes } from '../../lib/lockout';
import { pullUsers } from '../firstRun/finish';
import { WizardFrame } from '../firstRun/WizardFrame';
import { isMobileApp } from '../installer/MobileScan';
import { discoverServers, discoveryAvailable, serverUrls } from './discovery';
import { JoinFailure, joinStore, typedServerUrl } from './joinClient';
import { endJoin } from './joinSession';

type Screen = 'store' | 'name' | 'code';
const STEP_OF: Record<Screen, number> = { store: 0, name: 1, code: 2 };

type Failure =
  | { kind: 'invalid' | 'network' | 'lanOnly' | 'fault' | 'foreign' | 'phoneCode' }
  | { kind: 'locked'; waitSeconds: number };

/**
 * A new device joins the store with the 6-digit code shown on the main till. One question per
 * screen: which store (found on the network, or its address), the name of this device, the code.
 */
export function JoinScreen() {
  const services = useServices();
  const latest = useRef(services);
  useEffect(() => {
    latest.current = services;
  });
  const { paired, identity } = services;
  const mobileApp = isMobileApp();
  const canDiscover = !mobileApp && discoveryAvailable();

  const [screen, setScreen] = useState<Screen>('store');
  const [servers, setServers] = useState<DiscoveredServer[] | null>(canDiscover ? null : []);
  const [chosen, setChosen] = useState<string | null>(null);
  const [manual, setManual] = useState(!canDiscover);
  const [address, setAddress] = useState('');
  const [addressProblem, setAddressProblem] = useState<'badUrl' | 'insecure' | null>(null);
  const [name, setName] = useState(() =>
    t(mobileApp ? 'join.name.defaultPhone' : 'join.name.defaultTill'),
  );
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const running = useRef(false);

  const show = useCallback((found: DiscoveredServer[]) => {
    setServers(found);
    setChosen((now) =>
      found.some((s) => s.instance === now) ? now : found.length === 1 ? found[0]!.instance : null,
    );
    if (found.length === 0) setManual(true);
  }, []);
  useEffect(() => {
    if (canDiscover) void discoverServers().then(show);
  }, [canDiscover, show]);

  // Too many attempts: the screen opens again once the server's wait is over.
  const locked = failure?.kind === 'locked';
  const waitSeconds = failure?.kind === 'locked' ? failure.waitSeconds : 0;
  useEffect(() => {
    if (!waitSeconds) return;
    const id = setTimeout(() => setFailure(null), waitSeconds * 1000);
    return () => clearTimeout(id);
  }, [waitSeconds]);

  /** Paired: the store's accounts arrive, then the usual sign-in takes over. */
  const finish = useCallback(() => {
    void pullUsers(latest).then(endJoin, () => setSyncFailed(true));
  }, []);
  const started = useRef(false);
  useEffect(() => {
    if (!paired || started.current) return;
    started.current = true;
    // A phone has no account to wait for.
    if (isMobileIdentity(identity)) endJoin();
    else finish();
  }, [paired, identity, finish]);

  const urls = (): string[] | null => {
    if (!manual) {
      const server = servers?.find((s) => s.instance === chosen);
      return server ? serverUrls(server) : null;
    }
    const typed = typedServerUrl(address);
    if (!typed.ok) {
      setAddressProblem(typed.reason);
      return null;
    }
    return [typed.url];
  };

  const join = async () => {
    const targets = urls();
    const deviceName = normalizeDeviceName(name);
    if (running.current || locked || !targets || !deviceName) return;
    if (code.length !== JOIN_CODE_LENGTH) return;
    running.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const previous = mobileApp ? (loadMobileDeviceId() ?? undefined) : undefined;
      const { url, grant } = await joinStore(
        targets,
        { code, deviceName, ...(previous ? { deviceId: previous } : {}) },
        latest.current.request,
      );
      await adopt(url, grant);
    } catch (e) {
      const failed = e instanceof JoinFailure ? e : new JoinFailure('fault');
      setFailure(
        failed.kind === 'locked'
          ? { kind: 'locked', waitSeconds: failed.waitSeconds }
          : { kind: failed.kind },
      );
      if (failed.kind === 'invalid') setCode('');
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const adopt = async (url: string, grant: PairedIdentity) => {
    // The phone app only works as a phone: nothing is stored for another kind of code.
    if (mobileApp && grant.role !== 'mobile') {
      setCode('');
      return setFailure({ kind: 'phoneCode' });
    }
    const outcome = await latest.current.adoptPairing(url, grant);
    if (!outcome.ok) setFailure({ kind: 'foreign' });
  };

  if (paired) {
    return (
      <WizardFrame>
        {syncFailed ? (
          <Banner
            tone="danger"
            title={t('join.sync.failed')}
            action={
              <Button
                variant="secondary"
                icon="sync"
                onClick={() => {
                  setSyncFailed(false);
                  finish();
                }}
              >
                {t('firstRun.retry')}
              </Button>
            }
          />
        ) : (
          <Stack gap={4}>
            <EmptyState icon="lock" title={t('join.sync.title')}>
              {t('join.sync.body')}
            </EmptyState>
            <ProgressBar label={t('join.sync.title')} />
          </Stack>
        )}
      </WizardFrame>
    );
  }

  const go = (to: Screen) => {
    setFailure((f) => (f?.kind === 'locked' ? f : null));
    setScreen(to);
  };
  const back = (onClick: () => void) => (
    <Button variant="ghost" icon="chevron-left" disabled={busy} onClick={onClick}>
      {t('firstRun.back')}
    </Button>
  );
  const fromStore = () => {
    setAddressProblem(null);
    if (urls()) go('name');
  };

  return (
    <WizardFrame>
      <StepIndicator
        steps={[t('join.step.store'), t('join.step.device'), t('join.step.code')]}
        current={STEP_OF[screen]}
      />
      {screen === 'store' && (
        <Stack gap={4}>
          <h1 className="display-lg">{t('join.store.title')}</h1>
          <small className="caption">{t('join.store.sameNetwork')}</small>
          {servers === null && <ProgressBar label={t('join.store.searching')} />}
          {!manual && servers !== null && (
            <ChoiceCardGroup
              label={t('join.store.title')}
              hideLabel
              value={chosen}
              onChange={setChosen}
              options={servers.map((s) => ({
                value: s.instance,
                title: s.storeName,
                description: s.addresses[0]!,
                icon: 'box' as const,
              }))}
            />
          )}
          {manual && (
            <>
              {canDiscover && servers?.length === 0 && (
                <Banner tone="info" title={t('join.store.none')} />
              )}
              <TextField
                label={t('join.store.address')}
                hint={t('join.store.addressHint')}
                error={addressProblem ? t(`join.store.error.${addressProblem}`) : undefined}
                type="text"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setAddressProblem(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && fromStore()}
              />
              <LanHttpNotice url={/^https?:/i.test(address) ? address : `http://${address}`} />
            </>
          )}
          {canDiscover && (
            <Inline justify="start">
              <Button
                variant="secondary"
                icon="sync"
                disabled={servers === null}
                onClick={() => {
                  setServers(null);
                  setManual(false);
                  void discoverServers().then(show);
                }}
              >
                {t('join.store.refresh')}
              </Button>
              {!manual && (
                <Button variant="ghost" icon="edit" onClick={() => setManual(true)}>
                  {t('join.store.manual')}
                </Button>
              )}
            </Inline>
          )}
          {mobileApp && (
            <Inline justify="start">
              <Button variant="secondary" icon="qr" onClick={endJoin}>
                {t('join.store.scan')}
              </Button>
            </Inline>
          )}
          <Inline justify="between">
            {back(endJoin)}
            <Button
              variant="primary"
              disabled={manual ? address.trim() === '' : chosen === null}
              onClick={fromStore}
            >
              {t('firstRun.next')}
            </Button>
          </Inline>
        </Stack>
      )}
      {screen === 'name' && (
        <Stack gap={4}>
          <h1 className="display-lg">{t('join.name.title')}</h1>
          <TextField
            label={t('join.name.label')}
            hint={t('join.name.hint')}
            required
            maxLength={JOIN_DEVICE_NAME_MAX}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && normalizeDeviceName(name) && go('code')}
          />
          <Inline justify="between">
            {back(() => go('store'))}
            <Button
              variant="primary"
              disabled={!normalizeDeviceName(name)}
              onClick={() => go('code')}
            >
              {t('firstRun.next')}
            </Button>
          </Inline>
        </Stack>
      )}
      {screen === 'code' && (
        <Stack gap={4}>
          <h1 className="display-lg">{t('join.code.title')}</h1>
          <small className="caption">{t('join.code.where')}</small>
          {failure && failure.kind !== 'invalid' && (
            <Banner
              tone="danger"
              title={
                failure.kind === 'locked'
                  ? t('join.error.locked', { minutes: lockoutMinutes(failure.waitSeconds) })
                  : t(`join.error.${failure.kind}`)
              }
            />
          )}
          <Numpad
            label={t('join.code.label')}
            codeLength={JOIN_CODE_LENGTH}
            value={code}
            disabled={busy || locked}
            error={failure?.kind === 'invalid' ? t('join.error.invalid') : undefined}
            onChange={(v) => {
              setCode(v);
              setFailure((f) => (f?.kind === 'locked' ? f : null));
            }}
            onSubmit={() => void join()}
          />
          {busy && <ProgressBar label={t('join.working')} />}
          <Inline justify="between">
            {back(() => go('name'))}
            <Button
              variant="primary"
              disabled={busy || locked || code.length !== JOIN_CODE_LENGTH}
              onClick={() => void join()}
            >
              {t('join.submit')}
            </Button>
          </Inline>
        </Stack>
      )}
    </WizardFrame>
  );
}
