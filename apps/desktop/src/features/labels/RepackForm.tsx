import {
  Banner,
  Button,
  EmptyState,
  Grid,
  Inline,
  Panel,
  Select,
  Stack,
  TextField,
} from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { parseMilli, parseWhole } from '../../lib/format';
import { labelErrorMessage } from './errors';
import { readWeighableLots } from './lots';

/** "Reconditionner" a lot: count, net weight and ingredients queue `count` repack labels. */
export function RepackForm({ canPrint, onQueued }: { canPrint: boolean; onQueued: () => void }) {
  const { kilo } = useServices();
  const lots = useKiloQuery(readWeighableLots);
  const [choice, setChoice] = useState('');
  const [count, setCount] = useState('');
  const [weight, setWeight] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!kilo || !lots) return null;
  if (lots.length === 0) {
    return (
      <EmptyState icon="box" title={t('labels.repack.empty.title')}>
        {t('labels.repack.empty.body')}
      </EmptyState>
    );
  }
  const options = lots.map((l) => l.label);
  const lot = lots[Math.max(0, options.indexOf(choice))]!;
  const submit = async () => {
    const n = parseWhole(count);
    const grams = parseMilli(weight);
    if (n === null) return setError(t('labels.repack.err.count'));
    if (grams === null) return setError(t('labels.repack.err.weight'));
    if (ingredients.trim() === '') return setError(t('labels.repack.err.ingredients'));
    setError(null);
    try {
      await kilo.queueRepackLabels({
        lotId: lot.lotId,
        count: n,
        netGrams: grams,
        ingredients: ingredients.trim(),
      });
      setCount('');
      setWeight('');
      setIngredients('');
      onQueued();
    } catch (e) {
      setError(labelErrorMessage(e));
    }
  };
  return (
    <Panel title={t('labels.repack.title')} raised>
      <Stack gap={4} maxWidth="size-form-w">
        {error && <Banner tone="danger" title={error} />}
        <Grid min="size-field-w" gap={4}>
          <Select
            label={t('labels.repack.lot')}
            options={options}
            value={options[Math.max(0, options.indexOf(choice))]}
            onChange={(e) => setChoice(e.target.value)}
          />
          <TextField
            label={t('labels.repack.count')}
            inputMode="numeric"
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
          <TextField
            label={t('labels.repack.weight')}
            inputMode="decimal"
            suffix={t('unit.kg')}
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
          <TextField
            label={t('labels.repack.ingredients')}
            value={ingredients}
            onChange={(e) => setIngredients(e.target.value)}
          />
        </Grid>
        <Inline>
          <Button variant="primary" size="lg" disabled={!canPrint} onClick={() => void submit()}>
            {t('labels.repack.queue')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
