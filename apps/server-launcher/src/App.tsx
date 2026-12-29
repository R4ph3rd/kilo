import {
  Badge,
  Banner,
  Button,
  Dialog,
  Inline,
  PageLayout,
  Panel,
  ProvisionalNotice,
  Stack,
  TextField,
  Toggle,
  type Tone,
} from '@kilo/design-system';
import { useEffect, useRef, useState } from 'react';
import { CopyRow } from './CopyRow';
import { SetupToken } from './SetupToken';
import { t } from './i18n';
import { describeError, parsePort, viewState, type ViewState } from './model';
import { bridge } from './tauri';
import { useServer } from './useServer';

const BADGE: Record<ViewState, { tone: Tone; label: string }> = {
  stopped: { tone: 'neutral', label: 'launcher.state.stopped' },
  starting: { tone: 'info', label: 'launcher.state.starting' },
  setup: { tone: 'amber', label: 'launcher.state.setup' },
  running: { tone: 'leaf', label: 'launcher.state.running' },
  error: { tone: 'danger', label: 'launcher.state.error' },
};

export function App() {
  const { model, savedPort, start, stop, startAtLogin, startAtLoginFailed, setStartAtLogin } =
    useServer();
  const [portText, setPortText] = useState('3000');
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmReinstall, setConfirmReinstall] = useState(false);
  const runningRef = useRef(false);
  const edited = useRef(false);
  const view = viewState(model);
  const status = model.status;
  const locked = model.running || model.pending;
  const port = parsePort(portText);
  // The last used port fills the field once known.
  useEffect(() => {
    if (savedPort !== null && !edited.current) setPortText(String(savedPort));
  }, [savedPort]);
  useEffect(() => {
    runningRef.current = locked;
  }, [locked]);

  // Window close: ask first while the server runs (the Rust side does not intercept it).
  useEffect(() => {
    const win = bridge()?.window?.getCurrentWindow();
    if (!win) return;
    let off: (() => void) | undefined;
    let cancelled = false;
    void win
      .onCloseRequested((e) => {
        if (runningRef.current) {
          e.preventDefault();
          setConfirmClose(true);
        } else {
          // Explicit: a registered handler replaces the default close in Tauri.
          void win.destroy();
        }
      })
      .then((fn) => (cancelled ? fn() : (off = fn)));
    return () => {
      cancelled = true;
      off?.();
    };
  }, []);

  const quit = async () => {
    await stop();
    setConfirmClose(false);
    try {
      await bridge()?.window?.getCurrentWindow().destroy();
    } catch {
      /* window already closing */
    }
  };

  const errorView = view === 'error' ? describeError(model, status?.port ?? port ?? 3000) : null;
  const primaryAddress = status ? (status.lanUrls[0] ?? status.localUrl) : null;
  const showAddresses = status !== null;
  const version = status?.version ?? __LAUNCHER_VERSION__;

  return (
    <PageLayout>
      <Stack gap={4}>
        <Inline justify="between" align="center">
          <Stack gap={1}>
            <h1 className="title">{t('launcher.title')}</h1>
            <small className="caption" data-testid="version">
              {t('launcher.version', { version })}
            </small>
          </Stack>
          <Badge tone={BADGE[view].tone} data-testid="state-badge">
            {t(BADGE[view].label as 'launcher.state.stopped')}
          </Badge>
        </Inline>

        {errorView && (
          <Banner tone="danger" title={errorView.title} data-testid="error-banner">
            <Stack gap={2}>
              <small className="caption">{errorView.body}</small>
              {errorView.reinstall && (
                <Button
                  variant="secondary"
                  onClick={() => setConfirmReinstall(true)}
                  data-testid="reinstall-button"
                >
                  {t('launcher.reinstall')}
                </Button>
              )}
            </Stack>
          </Banner>
        )}

        <Panel raised>
          <Stack gap={3}>
            <TextField
              label={t('launcher.port')}
              hint={t('launcher.port.hint')}
              {...(port === null && !locked ? { error: t('launcher.port.invalid') } : {})}
              inputMode="numeric"
              autoComplete="off"
              value={locked && status ? String(status.port) : portText}
              disabled={locked}
              onChange={(e) => {
                edited.current = true;
                setPortText(e.target.value.trim());
              }}
              data-testid="port-field"
            />
            {model.running || model.pending ? (
              <Button
                variant="secondary"
                block
                disabled={model.pending && !model.running}
                onClick={() => void stop()}
                data-testid="stop-button"
              >
                {t('launcher.stop')}
              </Button>
            ) : (
              <Button
                variant="primary"
                block
                disabled={port === null}
                onClick={() => port !== null && void start(port)}
                data-testid="start-button"
              >
                {t('launcher.start')}
              </Button>
            )}
          </Stack>
        </Panel>

        {startAtLogin !== null && (
          <Panel raised>
            <Stack gap={3}>
              <Toggle
                label={t('launcher.startAtLogin')}
                checked={startAtLogin}
                onChange={(on) => void setStartAtLogin(on)}
              />
              <small className="caption">{t('launcher.startAtLogin.hint')}</small>
              {startAtLoginFailed && (
                <Banner tone="danger" title={t('launcher.startAtLogin.failed')} />
              )}
            </Stack>
          </Panel>
        )}

        {showAddresses && primaryAddress && (
          <Panel raised>
            <Stack gap={3}>
              <b className="heading">{t('launcher.address.title')}</b>
              <Stack gap={2} data-testid="addresses">
                <CopyRow
                  value={primaryAddress}
                  doneMessage={t('launcher.copied.address')}
                  testId="address-primary"
                />
                {status.lanUrls.slice(1).map((url, i) => (
                  <CopyRow
                    key={url}
                    value={url}
                    doneMessage={t('launcher.copied.address')}
                    testId={`address-lan-${i + 1}`}
                  />
                ))}
              </Stack>
              {status.otherAddresses.length > 0 && (
                <Stack gap={2}>
                  <small className="caption">{t('launcher.address.other')}</small>
                  {status.otherAddresses.map((a, i) => (
                    <CopyRow
                      key={a}
                      value={a}
                      suffix={t('launcher.address.httpsRequired')}
                      doneMessage={t('launcher.copied.address')}
                      testId={`address-other-${i}`}
                    />
                  ))}
                </Stack>
              )}
            </Stack>
          </Panel>
        )}

        {view === 'setup' && status?.setupToken && (
          <Panel raised>
            <Stack gap={3}>
              <b className="heading">{t('launcher.setup.title')}</b>
              <Stack gap={1} data-testid="setup-steps">
                <small className="caption">1. {t('launcher.setup.step1')}</small>
                <small className="caption">2. {t('launcher.setup.step2')}</small>
                <small className="caption">3. {t('launcher.setup.step3')}</small>
              </Stack>
              <SetupToken token={status.setupToken} />
              <ProvisionalNotice
                compact
                title={t('launcher.provisional.title')}
                tag={t('launcher.provisional.tag')}
                data-testid="provisional-token-http"
              >
                {t('launcher.provisional.lan')}
              </ProvisionalNotice>
            </Stack>
          </Panel>
        )}

        <Panel tone="sunken">
          <Stack gap={2}>
            <b className="label">{t('launcher.postgres.title')}</b>
            <small className="caption">{t('launcher.postgres.body')}</small>
            <CopyRow
              value={t('launcher.postgres.url')}
              doneMessage={t('launcher.copied.address')}
              testId="postgres-url"
            />
          </Stack>
        </Panel>

        {(view === 'error' || model.stderrTail.length > 0) && (
          <details data-testid="details">
            <summary className="caption">{t('launcher.details')}</summary>
            <Panel tone="sunken">
              <Stack gap={1}>
                {model.stderrTail.length === 0 ? (
                  <small className="caption">{t('launcher.details.empty')}</small>
                ) : (
                  model.stderrTail.map((line, i) => (
                    <small key={i} className="caption">
                      {line}
                    </small>
                  ))
                )}
              </Stack>
            </Panel>
          </details>
        )}

        {confirmReinstall && (
          <Dialog
            title={t('launcher.reinstall.title')}
            confirmLabel={t('launcher.reinstall.confirm')}
            cancelLabel={t('launcher.reinstall.cancel')}
            onConfirm={() => {
              setConfirmReinstall(false);
              void start(port ?? 3000, { resetConfig: true });
            }}
            onCancel={() => setConfirmReinstall(false)}
          >
            {t('launcher.reinstall.body')}
          </Dialog>
        )}

        {confirmClose && (
          <Dialog
            title={t('launcher.close.title')}
            confirmLabel={t('launcher.close.confirm')}
            cancelLabel={t('launcher.close.cancel')}
            onConfirm={() => void quit()}
            onCancel={() => setConfirmClose(false)}
          >
            {t('launcher.close.body')}
          </Dialog>
        )}
      </Stack>
    </PageLayout>
  );
}
