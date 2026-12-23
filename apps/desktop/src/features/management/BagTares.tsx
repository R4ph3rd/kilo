import {
  ActionFeedback,
  Banner,
  Button,
  Inline,
  Panel,
  Stack,
  TextField,
} from '@kilo/design-system';
import { MAX_BAG_TARE_GRAMS } from '@kilo/core';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { Provisional } from '../Provisional';

/** Whole grams from a typed value, or null when it is not an integer from 0 to 200. */
function grams(text: string): number | null {
  if (!/^\d{1,3}$/.test(text.trim())) return null;
  const n = Number(text.trim());
  return n <= MAX_BAG_TARE_GRAMS ? n : null;
}

/** Manager-only « Sacs » section: the tare of a kraft and of a plastic bag, used by the weighing step. */
export function BagTares() {
  const { kilo, session } = useServices();
  const [version, setVersion] = useState(0);
  const saved = useKiloQuery(async (k) => k.queries.bagTares(), [version]);
  const [kraft, setKraft] = useState<string | null>(null);
  const [plastic, setPlastic] = useState<string | null>(null);
  const [done, setDone] = useState<{ message: string; n: number } | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  if (!kilo || !saved || session.user?.role !== 'manager') return null;

  const kraftText = kraft ?? String(saved.kraftGrams);
  const plasticText = plastic ?? String(saved.plasticGrams);
  const k = grams(kraftText);
  const p = grams(plasticText);
  const save = async () => {
    if (k === null || p === null) return;
    try {
      await kilo.saveBagTares({ kraftGrams: k, plasticGrams: p });
      setFault(null);
      setKraft(null);
      setPlastic(null);
      setVersion((n) => n + 1);
      setDone((d) => ({ message: t('management.bags.saved'), n: (d?.n ?? 0) + 1 }));
    } catch (e) {
      setFault(errorMessage(e));
    }
  };
  return (
    <Panel title={t('management.bags.title')} data-testid="bag-tares">
      <Stack gap={3}>
        <small className="caption">{t('management.bags.intro')}</small>
        {fault && <Banner tone="danger" title={fault} />}
        <Inline align="end" gap={4}>
          <TextField
            label={t('management.bags.kraft')}
            suffix="g"
            inputMode="numeric"
            value={kraftText}
            error={k === null ? t('management.bags.err') : undefined}
            onChange={(e) => setKraft(e.target.value)}
          />
          <TextField
            label={t('management.bags.plastic')}
            suffix="g"
            inputMode="numeric"
            value={plasticText}
            error={p === null ? t('management.bags.err') : undefined}
            onChange={(e) => setPlastic(e.target.value)}
          />
          <Button variant="primary" disabled={k === null || p === null} onClick={() => void save()}>
            {t('management.bags.save')}
          </Button>
          <ActionFeedback
            message={done?.message}
            triggerKey={done?.n ?? 0}
            onDismiss={() => setDone(null)}
          />
        </Inline>
        <Provisional id="m816" compact />
      </Stack>
    </Panel>
  );
}
