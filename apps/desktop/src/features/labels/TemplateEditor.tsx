import {
  DEFAULT_TEMPLATES,
  MANDATORY_FIELDS,
  validateTemplate,
  type LabelField,
  type LabelKind,
  type LabelTemplateConfig,
} from '@kilo/core';
import {
  Banner,
  Button,
  Grid,
  Inline,
  Panel,
  SegmentedControl,
  Stack,
  TextField,
  Toggle,
} from '@kilo/design-system';
import type { Kilo } from '@kilo/db';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { parseWhole } from '../../lib/format';
import { fieldNames, labelErrorMessage } from './errors';
import { LabelView } from './LabelView';
import { sampleDocument } from './sample';

const KINDS: LabelKind[] = ['shelf', 'weighed', 'repack'];
const PERMILLE_PER_PERCENT = 10;

interface TemplateData {
  templates: Record<LabelKind, LabelTemplateConfig>;
  /** A bin holds a product: the bin QR is then mandatory on shelf labels (same rule as the save). */
  hasBin: boolean;
}

async function readTemplates(kilo: Kilo): Promise<TemplateData> {
  const templates = await kilo.queries.labelTemplates();
  const s = await kilo.state();
  const hasBin = [...s.containers.values()].some(
    (c) =>
      (c.container.productId ?? (c.currentLotId ? s.lots.get(c.currentLotId)?.productId : null)) !=
      null,
  );
  return { templates, hasBin };
}

/** One editor per label kind with a live preview drawn by the same component as the printer. */
export function TemplateEditor({ canSave }: { canSave: boolean }) {
  const data = useKiloQuery(readTemplates);
  const [kind, setKind] = useState<LabelKind>('shelf');
  if (!data) return null;
  return (
    <Stack gap={4}>
      <SegmentedControl
        label={t('labels.tpl.kind')}
        value={kind}
        onChange={(v) => setKind(v as LabelKind)}
        options={KINDS.map((k) => ({ value: k, label: t(`labels.kind.${k}`) }))}
      />
      <TemplateForm
        key={kind}
        template={data.templates[kind]}
        hasBin={data.hasBin}
        canSave={canSave}
      />
    </Stack>
  );
}

function TemplateForm({
  template,
  hasBin,
  canSave,
}: {
  template: LabelTemplateConfig;
  hasBin: boolean;
  canSave: boolean;
}) {
  const { kilo } = useServices();
  const kind = template.kind;
  const [width, setWidth] = useState(String(template.paper.widthMm));
  const [height, setHeight] = useState(String(template.paper.heightMm));
  const [percent, setPercent] = useState(String(template.fontScalePermille / PERMILLE_PER_PERCENT));
  const [logo, setLogo] = useState(template.logo ?? '');
  // Mandatory fields are always on: a template saved without one before a bin existed is repaired here.
  const [fields, setFields] = useState<LabelField[]>(() => [
    ...new Set([
      ...template.fields,
      ...MANDATORY_FIELDS[kind],
      ...(kind === 'shelf' && hasBin ? (['binQr'] as const) : []),
    ]),
  ]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const w = parseWhole(width);
  const h = parseWhole(height);
  const p = parseWhole(percent);
  const draft: LabelTemplateConfig = {
    id: template.id,
    kind,
    paper: { widthMm: w ?? template.paper.widthMm, heightMm: h ?? template.paper.heightMm },
    fontScalePermille:
      (p ?? template.fontScalePermille / PERMILLE_PER_PERCENT) * PERMILLE_PER_PERCENT,
    ...(logo.trim() !== '' ? { logo: logo.trim() } : {}),
    fields: DEFAULT_TEMPLATES[kind].fields.filter((f) => fields.includes(f)),
  };
  const problems = validateTemplate(draft, { hasBin: kind === 'shelf' && hasBin });
  const sizeBad = w === null || h === null || problems.some((x) => x.code === 'invalid_paper');
  const fontBad = p === null || problems.some((x) => x.code === 'invalid_font_scale');
  const missing = problems.flatMap((x) => (x.code === 'missing_mandatory_fields' ? x.missing : []));
  const mandatory: readonly LabelField[] = [
    ...MANDATORY_FIELDS[kind],
    ...(kind === 'shelf' && hasBin ? (['binQr'] as const) : []),
  ];

  const toggle = (f: LabelField, on: boolean) => {
    setSaved(false);
    setFields((cur) => (on ? [...new Set([...cur, f])] : cur.filter((x) => x !== f)));
  };
  const save = async () => {
    if (!kilo) return;
    setError(null);
    setSaved(false);
    try {
      await kilo.saveLabelTemplate(draft);
      setSaved(true);
    } catch (e) {
      setError(labelErrorMessage(e));
    }
  };

  return (
    <Grid min="size-ticket-w" gap={6}>
      <Panel title={t(`labels.kind.${kind}`)} raised>
        <Stack gap={4}>
          {!canSave && <Banner tone="info" title={t('labels.tpl.managerOnly')} />}
          {error && <Banner tone="danger" title={error} />}
          {saved && <Banner tone="success" title={t('labels.tpl.saved')} />}
          {missing.length > 0 && (
            <Banner
              tone="danger"
              title={t('labels.err.template.missing', { fields: fieldNames(missing) })}
            />
          )}
          <Inline align="start" gap={4}>
            <TextField
              label={t('labels.tpl.width')}
              inputMode="numeric"
              suffix="mm"
              value={width}
              {...(sizeBad ? { error: t('labels.tpl.err.size') } : {})}
              onChange={(e) => {
                setSaved(false);
                setWidth(e.target.value);
              }}
            />
            <TextField
              label={t('labels.tpl.height')}
              inputMode="numeric"
              suffix="mm"
              value={height}
              onChange={(e) => {
                setSaved(false);
                setHeight(e.target.value);
              }}
            />
            <TextField
              label={t('labels.tpl.font')}
              inputMode="numeric"
              suffix="%"
              value={percent}
              {...(fontBad ? { error: t('labels.tpl.err.font') } : {})}
              onChange={(e) => {
                setSaved(false);
                setPercent(e.target.value);
              }}
            />
          </Inline>
          <TextField
            label={t('labels.tpl.logo')}
            hint={t('labels.tpl.logoHint')}
            value={logo}
            onChange={(e) => {
              setSaved(false);
              setLogo(e.target.value);
            }}
          />
          <Stack gap={2}>
            <b className="heading">{t('labels.tpl.fields')}</b>
            {DEFAULT_TEMPLATES[kind].fields.map((f) => {
              const must = mandatory.includes(f);
              return (
                <Toggle
                  key={f}
                  label={
                    must
                      ? t('labels.tpl.mandatory', { field: t(`labels.field.${f}`) })
                      : t(`labels.field.${f}`)
                  }
                  checked={fields.includes(f)}
                  disabled={must}
                  onChange={(on) => toggle(f, on)}
                />
              );
            })}
          </Stack>
          <Button
            variant="primary"
            size="lg"
            disabled={!canSave || sizeBad || fontBad || missing.length > 0}
            onClick={() => void save()}
          >
            {t('labels.tpl.save')}
          </Button>
        </Stack>
      </Panel>
      <Panel title={t('labels.tpl.preview')} tone="sunken">
        <LabelView template={draft} document={sampleDocument(kind)} />
      </Panel>
    </Grid>
  );
}
