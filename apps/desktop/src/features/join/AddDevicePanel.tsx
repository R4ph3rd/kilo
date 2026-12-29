import { encodeSetupPayload, JOIN_ROLES, type JoinRole } from '@kilo/core';
import {
  Banner,
  Button,
  ChoiceCardGroup,
  Inline,
  JoinCode,
  KeyValueList,
  Panel,
  QrCode,
  Stack,
  type IconName,
} from '@kilo/design-system';
import { useEffect, useRef, useState } from 'react';
import { normalizeServerUrl } from '../../app/serverUrl';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { createJoinCode, type JoinCodeProblem } from './joinClient';
import { lanAddress } from './lanAddress';

const ICON_OF: Record<JoinRole, IconName> = {
  till: 'grid',
  'back-office': 'chart',
  phone: 'qr',
};

interface Issued {
  role: JoinRole;
  code: string;
  expiresAt: number;
  /** Address the new device can reach, null when it cannot be told. */
  address: string | null;
  /** Phones only: the setup QR the mobile app scans, with its own shorter expiry. */
  qr: { payload: string; expiresAt: number } | null;
}

const clock = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** Réglages > « Ajouter un appareil » (manager): a join code, and the QR for a phone. */
export function AddDevicePanel({ nowMs = () => Date.now() }: { nowMs?: () => number }) {
  const { syncSettings, paired, session, request } = useServices();
  const [role, setRole] = useState<JoinRole>('till');
  const [issued, setIssued] = useState<Issued | null>(null);
  const [problem, setProblem] = useState<JoinCodeProblem | 'unpaired' | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(() => nowMs());
  const running = useRef(false);

  useEffect(() => {
    if (!issued) return;
    const id = setInterval(() => setTick(nowMs()), 1000);
    return () => clearInterval(id);
  }, [issued, nowMs]);

  if (session.user?.role !== 'manager') return null;

  /** The setup QR of the mobile app; without it the 6-digit code still works. */
  const phoneQr = async (base: string, fallback: string): Promise<Issued['qr']> => {
    try {
      const res = await request(
        `${base}/v1/stores/${encodeURIComponent(syncSettings.storeId)}/mobile-pairing-codes`,
        { method: 'POST', headers: { authorization: `Bearer ${syncSettings.token}` } },
      );
      const body = (await res.json()) as {
        code?: string;
        storeId?: string;
        expiresAt?: string;
        lanUrls?: unknown;
      };
      if (res.status !== 200 || !body.code || !body.expiresAt) return null;
      const address = body.lanUrls
        ? ((await lanAddress(base, body.lanUrls)) ?? fallback)
        : fallback;
      return {
        payload: encodeSetupPayload({
          url: address,
          code: body.code,
          storeId: body.storeId ?? syncSettings.storeId,
        }),
        expiresAt: Date.parse(body.expiresAt),
      };
    } catch {
      return null;
    }
  };

  const create = async () => {
    if (running.current) return;
    const base = paired ? normalizeServerUrl(syncSettings.url) : null;
    if (base === null) return setProblem('unpaired');
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const made = await createJoinCode(
        base,
        syncSettings.token,
        syncSettings.storeId,
        role,
        request,
      );
      if (typeof made === 'string') {
        setIssued(null);
        return setProblem(made);
      }
      const address = await lanAddress(base, made.lanUrls);
      const qr = role === 'phone' && address ? await phoneQr(base, address) : null;
      setTick(nowMs());
      setIssued({ role, code: made.code, expiresAt: Date.parse(made.expiresAt), address, qr });
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const remaining = issued ? issued.expiresAt - tick : 0;

  return (
    <Panel raised title={t('addDevice.title')} data-testid="add-device">
      <Stack gap={4}>
        <small className="caption">{t('addDevice.intro')}</small>
        <ChoiceCardGroup
          label={t('addDevice.role')}
          value={role}
          disabled={busy}
          onChange={(v) => {
            setRole(v as JoinRole);
            setIssued(null);
            setProblem(null);
          }}
          options={JOIN_ROLES.map((value) => ({
            value,
            title: t(`addDevice.role.${value}.title`),
            description: t(`addDevice.role.${value}.description`),
            icon: ICON_OF[value],
          }))}
        />
        {problem && <Banner tone="danger" title={t(`addDevice.error.${problem}`)} />}
        {issued && (
          <Stack gap={4}>
            <Banner tone="info" title={t('addDevice.sameNetwork')}>
              {t('addDevice.steps')}
            </Banner>
            <JoinCode
              label={t('addDevice.code.label')}
              code={issued.code}
              hint={t('addDevice.code.hint')}
              countdown={t('addDevice.code.expiresIn', { time: clock(remaining) })}
              expired={remaining <= 0}
              action={
                <Button
                  variant="secondary"
                  icon="sync"
                  disabled={busy}
                  onClick={() => void create()}
                >
                  {t('addDevice.code.renew')}
                </Button>
              }
            />
            {issued.address && (
              <KeyValueList
                density="compact"
                items={[{ key: 'address', label: t('addDevice.address'), value: issued.address }]}
              />
            )}
            {issued.qr && issued.qr.expiresAt > tick && (
              <Stack gap={2}>
                <b className="heading">{t('addDevice.qr.title')}</b>
                <QrCode value={issued.qr.payload} size={240} label={t('addDevice.qr.label')} />
                <small className="caption">
                  {t('addDevice.code.expiresIn', { time: clock(issued.qr.expiresAt - tick) })}
                </small>
              </Stack>
            )}
            {issued.role === 'phone' && !(issued.qr && issued.qr.expiresAt > tick) && (
              <Banner tone="warning" title={t('addDevice.qr.unavailable')} />
            )}
          </Stack>
        )}
        {!issued && (
          <Inline justify="end">
            <Button variant="primary" icon="plus" disabled={busy} onClick={() => void create()}>
              {t('addDevice.create')}
            </Button>
          </Inline>
        )}
      </Stack>
    </Panel>
  );
}
