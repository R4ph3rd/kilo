import { Banner, Container, Stack, Text } from '@kilo/design-system';
import { t } from '../i18n';
import { formatSiteError, type SiteError } from '../site/validate';

/** Development only: what is wrong in `site/site.config.json`. */
export function SiteErrors({ errors }: { errors: SiteError[] }) {
  return (
    <Container gap={4}>
      <Banner tone="danger" title={t('site.invalid')} data-testid="site-errors">
        <Stack gap={1}>
          <Text>{t('site.invalidText')}</Text>
          {errors.map((e, i) => (
            <Text key={i} variant="caption">
              {formatSiteError(e)}
            </Text>
          ))}
        </Stack>
      </Banner>
    </Container>
  );
}
