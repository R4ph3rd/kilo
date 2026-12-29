import { Grid, Panel, Select, Stack, Text } from '@kilo/design-system';
import { t } from '../../i18n';
import { FIELDS, REQUIRED, missingGroups } from './mapping';
import type { FileSummary, Mapping, Target } from './parser';

function fieldLabel(target: Target, field: string): string {
  const label = t(`import.field.${field}`);
  const group = REQUIRED[target].find((g) => g.includes(field));
  if (!group) return label;
  return t(group.length === 1 ? 'import.field.required' : 'import.field.requiredOne', { label });
}

/** The column of each field of one file, with sample values. */
export function MappingPanel({
  target,
  file,
  title,
  mapping,
  reused,
  onChange,
}: {
  target: Target;
  file: FileSummary;
  title: string;
  mapping: Mapping;
  reused: boolean;
  onChange: (mapping: Mapping) => void;
}) {
  const options = [
    { value: '', label: t('import.mapping.none') },
    ...file.headers.flatMap((header, i) => {
      if (file.hiddenColumns.includes(i)) return [];
      const repeated = file.headers.indexOf(header) !== file.headers.lastIndexOf(header);
      const label =
        header === '' || repeated ? t('import.mapping.column', { header, number: i + 1 }) : header;
      return [{ value: String(i), label }];
    }),
  ];
  const hidden = file.hiddenColumns.map((i) => file.headers[i]).filter(Boolean);
  return (
    <Panel title={title} data-testid={`mapping-${target}`}>
      {reused && <Text variant="caption">{t('import.mapping.reused')}</Text>}
      {hidden.length > 0 && (
        <Text variant="caption">{t('import.mapping.hidden', { columns: hidden.join(', ') })}</Text>
      )}
      <Grid min="size-card-w" gap={3}>
        {FIELDS[target].map((field) => {
          const column = mapping[field];
          const samples = column === undefined ? [] : (file.samples[column] ?? []);
          return (
            <Select
              key={field}
              label={fieldLabel(target, field)}
              options={options}
              value={column === undefined ? '' : String(column)}
              hint={
                samples.length > 0
                  ? t('import.mapping.samples', { values: samples.join(' · ') })
                  : undefined
              }
              onChange={(e) => {
                const next = { ...mapping };
                if (e.target.value === '') delete next[field];
                else next[field] = Number(e.target.value);
                onChange(next);
              }}
            />
          );
        })}
      </Grid>
      <Stack gap={1}>
        {missingGroups(target, mapping).map((group) => (
          <Text key={group.join()} variant="caption">
            {t('import.mapping.missing', {
              fields: group.map((f) => t(`import.field.${f}`)).join(', '),
            })}
          </Text>
        ))}
      </Stack>
    </Panel>
  );
}
