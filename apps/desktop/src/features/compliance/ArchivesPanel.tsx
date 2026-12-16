import { Banner, Button, DataTable, Inline, Panel, Stack } from '@kilo/design-system';
import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { Provisional } from '../Provisional';
import { frDateTime } from '../../lib/format';
import { downloadText } from '../../lib/download';
import type { ArchiveInfo } from './archives';

type Notice = { tone: 'info' | 'warning' | 'success'; text: string };

/**
 * Monthly archives held by the server. Needs the network and the pairing; offline it only shows a
 * notice: nothing else on the screen, and no sale, ever waits for it.
 */
export function ArchivesPanel() {
  const { archives, kilo, sync } = useServices();
  const [list, setList] = useState<ArchiveInfo[] | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = useCallback((r: Awaited<ReturnType<NonNullable<typeof archives>['list']>>) => {
    setBusy(false);
    if (r.ok) {
      setList(r.archives);
      setNotice(null);
    } else {
      setNotice({
        tone: r.reason === 'refused' ? 'warning' : 'info',
        text: t(`compliance.archives.err.${r.reason}`),
      });
    }
  }, []);
  const refresh = async () => {
    if (!archives) return;
    setBusy(true);
    apply(await archives.list());
  };
  useEffect(() => {
    if (!archives) return;
    let alive = true;
    void archives.list().then((r) => {
      if (alive) apply(r);
    });
    return () => {
      alive = false;
    };
  }, [archives, apply]);

  const download = async (month: string, deviceId: string) => {
    if (!archives) return;
    setBusy(true);
    const r = await archives.download(month, deviceId);
    setBusy(false);
    if (!r.ok) {
      setNotice({ tone: 'warning', text: t(`compliance.archives.err.${r.reason}`) });
      return;
    }
    downloadText(r.filename, r.text, 'application/x-ndjson');
    // JET: the download is an export. Best effort, never blocks the file.
    void kilo?.recordExport(`archive ${month} ${deviceId}`).catch(() => undefined);
    setNotice({
      tone: 'success',
      text: t('compliance.archives.downloaded', { month, device: deviceId }),
    });
  };

  return (
    <Panel raised title={t('compliance.archives.title')} data-testid="archives-panel">
      <Stack gap={4}>
        <Provisional id="f6" />
        {!archives ? (
          <Banner tone="info" title={t('compliance.archives.unpaired')}>
            {t('compliance.archives.unpairedBody')}
          </Banner>
        ) : (
          <>
            {sync.state === 'offline' && !notice && (
              <Banner tone="info" title={t('compliance.archives.err.offline')} />
            )}
            {notice && <Banner tone={notice.tone} title={notice.text} />}
            {list && list.length === 0 && !notice && (
              <small className="caption">{t('compliance.archives.none')}</small>
            )}
            {list && list.length > 0 && (
              <DataTable
                caption={t('compliance.archives.title')}
                columns={[
                  { key: 'month', label: t('compliance.archives.col.month') },
                  { key: 'device', label: t('compliance.archives.col.device') },
                  { key: 'count', label: t('compliance.archives.col.count'), num: true },
                  { key: 'at', label: t('compliance.archives.col.createdAt') },
                  { key: 'action', label: '' },
                ]}
                rows={list.map((a) => ({
                  month: a.month,
                  device: a.deviceId,
                  count: a.eventCount,
                  at: frDateTime(a.createdAt),
                  action: (
                    <Button
                      variant="secondary"
                      icon="download"
                      disabled={busy}
                      onClick={() => void download(a.month, a.deviceId)}
                    >
                      {t('compliance.archives.download', { month: a.month, device: a.deviceId })}
                    </Button>
                  ),
                }))}
              />
            )}
            <Inline>
              <Button variant="ghost" icon="sync" disabled={busy} onClick={() => void refresh()}>
                {t('compliance.archives.refresh')}
              </Button>
            </Inline>
          </>
        )}
      </Stack>
    </Panel>
  );
}
