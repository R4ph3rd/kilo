import {
  ActionFeedback,
  Banner,
  Button,
  Inline,
  Panel,
  Stack,
  TextField,
} from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { Provisional } from '../Provisional';
import { serverBase, storeSiteUrl } from './serverLinks';

/** Gestion > Boutique en ligne > Aperçu: where the store site lives and how to open it. */
export function PreviewPanel() {
  const { syncSettings } = useServices();
  const base = serverBase(syncSettings);
  const url = base === null ? null : storeSiteUrl(base);
  const [copied, setCopied] = useState('');
  const [copyKey, setCopyKey] = useState(0);
  const [copyFailed, setCopyFailed] = useState(false);

  const copy = async () => {
    if (url === null) return;
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(t('storefront.preview.copied'));
      setCopyKey((n) => n + 1);
    } catch {
      setCopied('');
      setCopyFailed(true);
    }
  };

  return (
    <Panel raised title={t('storefront.preview.title')} data-testid="storefront-preview">
      <Stack gap={4}>
        <small className="caption">{t('storefront.preview.intro')}</small>
        <small className="caption">{t('storefront.preview.network')}</small>
        <Provisional id="m8d2" />
        {url === null ? (
          <Banner tone="warning" title={t('storefront.preview.unpaired')} />
        ) : (
          <>
            <TextField
              label={t('storefront.preview.url')}
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              data-testid="storefront-url"
            />
            <Inline gap={3}>
              <Button variant="secondary" icon="copy" onClick={() => void copy()}>
                {t('storefront.preview.copy')}
              </Button>
              <Button
                variant="primary"
                iconEnd="external"
                onClick={() => window.open(url, '_blank', 'noopener')}
              >
                {t('storefront.preview.open')}
              </Button>
            </Inline>
            <ActionFeedback message={copied} triggerKey={copyKey} onDismiss={() => setCopied('')} />
            {copyFailed && <Banner tone="warning" title={t('storefront.preview.copyFailed')} />}
          </>
        )}
      </Stack>
    </Panel>
  );
}
