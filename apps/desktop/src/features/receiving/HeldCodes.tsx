import { Banner, Button, Inline, Stack } from '@kilo/design-system';
import { useEffect, useId } from 'react';
import { t } from '../../i18n';

const SHOWN = 24;

export interface HeldCode {
  raw: string;
  /** The line editor whose « N° de lot » the scanner was typing in. */
  lotEditor?: string;
}

/** The code as a person can read it: separators as spaces, cut so that a phone does not overflow. */
export function shortCode(raw: string): string {
  // eslint-disable-next-line no-control-regex
  const text = raw.replace(/\x1d/g, ' ').trim();
  return text.length > SHOWN ? `${text.slice(0, SHOWN)}…` : text;
}

/** Codes scanned while they could not be handled: named, never applied by themselves. */
export function HeldCodes({
  codes,
  lineOpen = false,
  onContinue,
  onDiscard,
  onUseAsLot,
}: {
  codes: HeldCode[];
  /** A line or a form is waiting: the code can only be continued after it. */
  lineOpen?: boolean;
  /** Absent before a delivery is open. */
  onContinue?: () => void;
  onDiscard: () => void;
  /** Present when the first code was read in « N° de lot ». */
  onUseAsLot?: () => void;
}) {
  const id = useId();
  // A scan is typed far down the form on a phone: bring the banner into view.
  useEffect(() => {
    if (codes.length > 0) document.getElementById(id)?.scrollIntoView?.({ block: 'nearest' });
  }, [codes.length, id]);
  const first = codes[0];
  if (first === undefined) return null;
  const body = !onContinue
    ? 'receiving.held.start'
    : lineOpen
      ? 'receiving.held.line'
      : 'receiving.held.ready';
  return (
    <Stack gap={2} id={id} data-testid="held-codes">
      <Banner
        tone="warning"
        title={
          codes.length > 1
            ? t('receiving.held.count', { count: codes.length })
            : t('receiving.held.title')
        }
      >
        {t(body, { code: shortCode(first.raw) })}
      </Banner>
      <Inline justify="end" gap={3}>
        <Button variant="ghost" onClick={onDiscard}>
          {t('receiving.held.discard')}
        </Button>
        {onUseAsLot && (
          <Button variant="secondary" size="lg" onClick={onUseAsLot}>
            {t('receiving.held.useAsLot')}
          </Button>
        )}
        {onContinue && !lineOpen && (
          <Button variant="secondary" size="lg" icon="check" onClick={onContinue}>
            {t('receiving.held.continue')}
          </Button>
        )}
      </Inline>
    </Stack>
  );
}
