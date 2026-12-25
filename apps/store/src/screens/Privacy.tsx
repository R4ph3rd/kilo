import { Button, Container, ProvisionalNotice, Stack, Text } from '@kilo/design-system';
import { PageTitle } from '../components/PageTitle';
import { useStore } from '../components/context';
import { t } from '../i18n';
import { href, navigate } from '../lib/route';

/** Placeholder text (M9-6): the legal notice is for the store owner to validate. */
export function Privacy() {
  const { storefront, retentionMonths: months } = useStore();
  return (
    <Container gap={6}>
      <PageTitle title={t('page.privacy')} storeName={storefront.store.name} />
      <Stack gap={4}>
        <ProvisionalNotice title={t('provisional.title')}>
          {t('privacy.provisional')}
        </ProvisionalNotice>
        <h2 className="title">{t('privacy.title')}</h2>
        <Text>{t('privacy.what')}</Text>
        <Text>{t('privacy.why')}</Text>
        <Text>{months ? t('privacy.keepMonths', { months }) : t('privacy.keep')}</Text>
        <Button variant="secondary" onClick={() => navigate(href.home())}>
          {t('privacy.back')}
        </Button>
      </Stack>
    </Container>
  );
}
