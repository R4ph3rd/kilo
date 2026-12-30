import { Banner, Button, Inline, Panel, Stack, Text } from '@kilo/design-system';
import { t } from '../../i18n';
import type { CaseText } from './model';

/** One case. `onSettle` is left out for someone who cannot close it. */
export function CaseCard({ text, onSettle }: { text: CaseText; onSettle?: () => void }) {
  return (
    <Panel padding={3} data-testid="issue-case">
      <Stack gap={2}>
        <Banner tone="warning" title={text.title}>
          {text.what}
        </Banner>
        <Text variant="caption">{text.devices}</Text>
        {text.goods.map((g, i) => (
          <Text key={i}>{g}</Text>
        ))}
        <Text>{t('issues.todo', { todo: text.todo })}</Text>
        {onSettle && (
          <Inline>
            <Button variant="secondary" icon="check" onClick={onSettle}>
              {t('issues.settle')}
            </Button>
          </Inline>
        )}
      </Stack>
    </Panel>
  );
}
