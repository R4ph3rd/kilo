import { Button, Inline, KeyValueList, Panel, ProvisionalNotice, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { BUILD_INFO, SOFTWARE_VERSION } from '../../app/version';
import { t } from '../../i18n';
import { frDate } from '../../lib/format';

/** A full instant is shown as its Europe/Paris day; a bare day (older builds) is kept as is. */
function buildDay(date: string): string {
  return date.includes('T') ? frDate(date) : date;
}

/** Réglages « À propos »: version, channel, build and release notes address. Every role. */
export function AboutPanel({ build: info = BUILD_INFO }: { build?: typeof BUILD_INFO } = {}) {
  const [copied, setCopied] = useState(false);
  const url = t('about.notes.url');
  const copy = () => {
    const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (!clip) return;
    clip
      .writeText(url)
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };
  const build =
    info.date || info.commit
      ? t('about.build.value', {
          date: info.date ? buildDay(info.date) : '–',
          commit: info.commit ?? '–',
        })
      : t('about.build.unknown');
  return (
    <Panel raised title={t('about.title')} data-testid="about-panel">
      <Stack gap={4}>
        <ProvisionalNotice
          compact
          title={t('provisional.title')}
          tag={t('provisional.tag')}
          data-testid="provisional-about"
        >
          {t('about.unsigned')}
        </ProvisionalNotice>
        <KeyValueList
          data-testid="about-details"
          items={[
            {
              key: 'version',
              label: t('about.version'),
              value: <Inline data-testid="about-version">{SOFTWARE_VERSION}</Inline>,
            },
            { key: 'channel', label: t('about.channel'), value: t('about.channel.value') },
            {
              key: 'build',
              label: t('about.build'),
              value: <Inline data-testid="about-build">{build}</Inline>,
            },
            {
              key: 'notes',
              label: t('about.notes'),
              value: <Inline data-testid="about-notes">{url}</Inline>,
            },
          ]}
        />
        <Inline align="start">
          <Button variant="secondary" icon="copy" onClick={copy}>
            {copied ? t('about.copied') : t('about.copyNotes')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
