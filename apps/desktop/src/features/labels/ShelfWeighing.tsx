import {
  Banner,
  Button,
  EmptyState,
  Panel,
  Select,
  Stack,
  eur,
  formatGrams,
} from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { useScale } from '../pos/useScale';
import { labelErrorMessage } from './errors';
import { readWeighableLots } from './lots';
import { useLabelPrinting } from './usePrinting';

/**
 * Weighing at the shelf: the weight comes from the scale exactly as read (never rounded or
 * edited), becomes a weighed label job, and is printed at once. The price to pay is the one on
 * the label document.
 */
export function ShelfWeighing({ canPrint }: { canPrint: boolean }) {
  const { kilo, devices } = useServices();
  const lots = useKiloQuery(readWeighableLots);
  const { reading, latest } = useScale(devices.scale);
  const { printJobs } = useLabelPrinting();
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  if (!kilo || !lots) return null;
  if (lots.length === 0) {
    return (
      <EmptyState icon="scale" title={t('labels.weigh.empty.title')}>
        {t('labels.weigh.empty.body')}
      </EmptyState>
    );
  }
  const options = lots.map((l) => l.label);
  const lot = lots[Math.max(0, options.indexOf(choice))]!;
  const disconnected = devices.scale.status === 'disconnected';
  const stable = !disconnected && reading !== null && reading.stable && reading.grams > 0;

  const weighAndPrint = async () => {
    const r = latest.current;
    if (!r || !r.stable || r.grams <= 0 || disconnected) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      // The grams go to the command exactly as the scale delivered them (invariant 4).
      const job = await kilo.queueWeighedLabel({
        productId: lot.productId,
        lotId: lot.lotId,
        netGrams: r.grams,
      });
      const [batch] = await printJobs([job.id]);
      const toPay = batch?.document.priceToPayMicros;
      setResult(
        t('labels.weigh.done', {
          weight: formatGrams(r.grams),
          total: toPay === null || toPay === undefined ? '' : eur(toPay),
        }),
      );
    } catch (e) {
      setError(labelErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={t('labels.weigh.title')} raised>
      <Stack gap={4}>
        {error && <Banner tone="danger" title={error} />}
        {result && (
          <Banner tone="success" title={result}>
            {t('labels.weigh.doneBody')}
          </Banner>
        )}
        <Select
          label={t('labels.weigh.lot')}
          options={options}
          value={options[Math.max(0, options.indexOf(choice))]}
          onChange={(e) => setChoice(e.target.value)}
        />
        <output className="display-xl" data-testid="shelf-weight">
          {disconnected || !reading ? '—' : formatGrams(reading.grams)}
          <small> {t('unit.kg')}</small>
        </output>
        <small className="caption">
          {disconnected
            ? t('labels.weigh.disconnected')
            : stable
              ? t('labels.weigh.stable')
              : t('labels.weigh.settling')}
        </small>
        <Button
          variant="primary"
          size="lg"
          icon="printer"
          disabled={!canPrint || !stable || busy}
          onClick={() => void weighAndPrint()}
        >
          {t('labels.weigh.print')}
        </Button>
      </Stack>
    </Panel>
  );
}
