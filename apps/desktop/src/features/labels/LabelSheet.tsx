import { Stack } from '@kilo/design-system';
import { useEffect } from 'react';
import { browserLabelPrinter, type LabelSheetJob } from './browserPrinter';
import { LabelView } from './LabelView';

/** The paper: only the label documents, then the browser print dialog. */
export function LabelSheet({ job }: { job: LabelSheetJob }) {
  useEffect(() => {
    if (typeof window.print === 'function') window.print();
    browserLabelPrinter.finish();
  }, [job]);
  return (
    <Stack gap={1} data-testid="label-sheet">
      {job.documents.map((document, i) => (
        <LabelView key={i} template={job.template} document={document} />
      ))}
    </Stack>
  );
}
