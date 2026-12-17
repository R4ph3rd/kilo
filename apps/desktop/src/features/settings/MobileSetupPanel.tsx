import { encodeSetupPayload } from '@kilo/core';
import {
  ActionFeedback,
  Banner,
  Button,
  Inline,
  Panel,
  ProvisionalNotice,
  QrCode,
  Stack,
} from '@kilo/design-system';
import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';

interface Issued {
  payload: string;
  expiresAt: number;
}
type Problem = 'unpaired' | 'offline' | 'forbidden' | 'fault';
type FetchFn = (
  url: string,
  init: { method: string; headers: Record<string, string> },
) => Promise<{ status: number; json: () => Promise<unknown> }>;

const clock = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const s = String(total % 60).padStart(2, '0');
  return `${Math.floor(total / 60)}:${s}`;
};

/** Réglages > Application mobile: a one-time setup QR for the mobile app (K-PLT-097, checklist M7-1). */
export function MobileSetupPanel({
  fetchFn = (url, init) => globalThis.fetch(url, init),
  nowMs = () => Date.now(),
}: {
  fetchFn?: FetchFn;
  nowMs?: () => number;
}) {
  const { syncSettings, paired } = useServices();
  const [issued, setIssued] = useState<Issued | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [tick, setTick] = useState(() => nowMs());

  useEffect(() => {
    if (!issued) return;
    const id = setInterval(() => setTick(nowMs()), 1000);
    return () => clearInterval(id);
  }, [issued, nowMs]);

  const request = async () => {
    if (busy) return;
    setProblem(null);
    setFeedback('');
    if (!paired) return setProblem('unpaired');
    setBusy(true);
    try {
      const base = syncSettings.url.replace(/\/+$/, '');
      let res;
      try {
        res = await fetchFn(
          `${base}/v1/stores/${encodeURIComponent(syncSettings.storeId)}/mobile-pairing-codes`,
          { method: 'POST', headers: { authorization: `Bearer ${syncSettings.token}` } },
        );
      } catch {
        return setProblem('offline');
      }
      if (res.status === 401 || res.status === 403) return setProblem('forbidden');
      const body = (await res.json().catch(() => null)) as {
        code?: string;
        storeId?: string;
        expiresAt?: string;
      } | null;
      if (res.status < 200 || res.status >= 300 || !body?.code || !body.expiresAt) {
        return setProblem('fault');
      }
      try {
        const payload = encodeSetupPayload({
          url: syncSettings.url,
          code: body.code,
          storeId: body.storeId ?? syncSettings.storeId,
        });
        setIssued({ payload, expiresAt: Date.parse(body.expiresAt) });
        setTick(nowMs());
        setFeedback(t('settings.mobile.created'));
      } catch {
        setProblem('fault');
      }
    } finally {
      setBusy(false);
    }
  };

  const remaining = issued ? issued.expiresAt - tick : 0;
  const live = issued !== null && remaining > 0;

  return (
    <Panel raised title={t('settings.mobile.title')} data-testid="mobile-setup">
      <Stack gap={4}>
        <small className="caption">{t('settings.mobile.intro')}</small>
        <ProvisionalNotice
          title={t('provisional.title')}
          tag={t('provisional.tag')}
          compact
          data-testid="provisional-m71"
        >
          {t('settings.mobile.provisional')}
        </ProvisionalNotice>
        {problem && <Banner tone="danger" title={t(`settings.mobile.error.${problem}`)} />}
        {live && issued && (
          <Stack gap={3}>
            <QrCode value={issued.payload} size={240} label={t('settings.mobile.qrLabel')} />
            <small className="caption" data-testid="mobile-countdown">
              {t('settings.mobile.expiresIn', { time: clock(remaining) })}
            </small>
          </Stack>
        )}
        {issued && !live && <Banner tone="warning" title={t('settings.mobile.expired')} />}
        <Inline justify="end">
          <Button
            variant={issued ? 'secondary' : 'primary'}
            icon="qr"
            disabled={busy}
            onClick={() => void request()}
          >
            {busy
              ? t('settings.mobile.busy')
              : issued
                ? t('settings.mobile.renew')
                : t('settings.mobile.show')}
          </Button>
        </Inline>
        <ActionFeedback
          message={feedback}
          triggerKey={issued?.expiresAt}
          onDismiss={() => setFeedback('')}
        />
      </Stack>
    </Panel>
  );
}
