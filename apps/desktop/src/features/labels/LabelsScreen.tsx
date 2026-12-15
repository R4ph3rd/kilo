import { Banner, SegmentedControl, Stack } from '@kilo/design-system';
import { can } from '@kilo/db';
import { useEffect, useState } from 'react';
import { usePrint } from '../../app/print';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { useLabelSheet } from './browserPrinter';
import { LabelSheet } from './LabelSheet';
import { PrintQueue } from './PrintQueue';
import { RepackForm } from './RepackForm';
import { ShelfWeighing } from './ShelfWeighing';
import { TemplateEditor } from './TemplateEditor';

type Tab = 'queue' | 'weigh' | 'repack' | 'templates';
const TABS: Tab[] = ['queue', 'weigh', 'repack', 'templates'];

/** Étiquettes: print queue, weighing at the shelf, repack and templates. */
export function LabelsScreen() {
  const { session, kilo } = useServices();
  const { setPrinting } = usePrint();
  const sheet = useLabelSheet();
  const [tab, setTab] = useState<Tab>('queue');
  // Lifted here: the queue unmounts while the print sheet shows, its confirmation must not.
  const [done, setDone] = useState<string | null>(null);
  // While the browser prints, the shell shows this screen alone: only the paper is on the page.
  useEffect(() => {
    setPrinting(sheet !== null);
  }, [sheet, setPrinting]);
  if (sheet) return <LabelSheet job={sheet} />;
  const role = session.user?.role;
  const canPrint = role !== undefined && can(role, 'label.print');
  const canSave = role !== undefined && can(role, 'settings');
  if (!kilo) return null;
  return (
    <Stack gap={4}>
      {!canPrint && <Banner tone="info" title={t('labels.noRight')} />}
      <SegmentedControl
        label={t('labels.tabs')}
        value={tab}
        onChange={(v) => {
          setDone(null);
          setTab(v as Tab);
        }}
        options={TABS.map((v) => ({ value: v, label: t(`labels.tab.${v}`) }))}
      />
      {tab === 'queue' && <PrintQueue canPrint={canPrint} done={done} onDone={setDone} />}
      {tab === 'weigh' && <ShelfWeighing canPrint={canPrint} />}
      {tab === 'repack' && <RepackForm canPrint={canPrint} onQueued={() => setTab('queue')} />}
      {tab === 'templates' && <TemplateEditor canSave={canSave} />}
    </Stack>
  );
}
