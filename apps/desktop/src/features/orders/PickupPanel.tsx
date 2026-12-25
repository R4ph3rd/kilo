import type { PickupContext, PickupWeighLine } from '@kilo/core';
import { Badge, Button, Inline, Panel, Stack, Text } from '@kilo/design-system';
import { t } from '../../i18n';
import { gramsLabel } from './model';

/**
 * Above the catalogue while an order is being collected: its weighed products. Every row stays
 * for the whole ticket, so weighing one never moves the tiles below.
 */
export function PickupPanel({
  order,
  pending,
  onWeigh,
  onSkip,
}: {
  order: PickupContext;
  pending: PickupWeighLine[];
  onWeigh: (productId: string) => void;
  onSkip: (productId: string) => void;
}) {
  const open = new Set(pending.map((w) => w.productId));
  return (
    <Panel title={t('orders.pickup.title', { number: order.number })} data-testid="pickup-panel">
      <Stack gap={3}>
        {order.weigh.map((w) => {
          const todo = open.has(w.productId);
          const skipped = order.skipped.includes(w.productId);
          return (
            <Inline key={w.productId} justify="between" align="center">
              <Inline align="center">
                <Text>
                  {t('orders.pickup.line', {
                    name: w.label,
                    weight: gramsLabel(w.requestedGrams),
                  })}
                </Text>
                {todo ? (
                  <Badge tone="amber" icon="scale">
                    {t('orders.pickup.todo')}
                  </Badge>
                ) : (
                  <Badge tone={skipped ? 'neutral' : 'leaf'} icon={skipped ? 'x' : 'check'}>
                    {t(skipped ? 'orders.pickup.skipped' : 'orders.pickup.done')}
                  </Badge>
                )}
              </Inline>
              <Inline>
                <Button
                  variant="secondary"
                  icon="scale"
                  disabled={!todo}
                  aria-label={t('orders.pickup.weighOne', { name: w.label })}
                  onClick={() => onWeigh(w.productId)}
                >
                  {t('orders.pickup.weigh')}
                </Button>
                <Button
                  variant="ghost"
                  disabled={!todo}
                  aria-label={t('orders.pickup.skipOne', { name: w.label })}
                  onClick={() => onSkip(w.productId)}
                >
                  {t('orders.pickup.skip')}
                </Button>
              </Inline>
            </Inline>
          );
        })}
      </Stack>
    </Panel>
  );
}
