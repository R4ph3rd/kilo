import { Banner, Stack, Text } from '@kilo/design-system';
import type { ImportIssue } from '@kilo/core';
import { t } from '../../i18n';

export interface Swallowed {
  file: string;
  line: number;
  rows: number;
}

/** Lines a quoted field took in: they are not read, the person must know before importing. */
export const swallowedIn = (
  rows: readonly {
    file: string;
    line: number;
    issues: readonly { code: string; hiddenRows?: ImportIssue['hiddenRows'] }[];
  }[],
): Swallowed[] =>
  rows.flatMap((r) =>
    r.issues
      .filter((i) => i.code === 'swallowed_rows')
      .map((i) => ({ file: r.file, line: r.line, rows: i.hiddenRows ?? 0 })),
  );

export function SwallowedRows({ items }: { items: Swallowed[] }) {
  if (items.length === 0) return null;
  const count = items.reduce((n, i) => n + i.rows, 0);
  return (
    <Stack gap={2} data-testid="swallowed-rows">
      <Banner tone="warning" title={t('import.swallowed.title', { count })}>
        {t('import.swallowed.body')}
      </Banner>
      {items.map((i) => (
        <Text key={`${i.file}:${i.line}`}>
          {t('import.swallowed.line', { file: i.file, line: i.line, count: i.rows })}
        </Text>
      ))}
    </Stack>
  );
}
