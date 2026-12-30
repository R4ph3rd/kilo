import type { DeliveryIssueKind } from '@kilo/db';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';

// Every kind of the type: the compiler refuses this list when one is missing or unknown.
const KINDS: Record<DeliveryIssueKind, true> = {
  line_not_stocked: true,
  line_changed_not_stocked: true,
  validated_twice: true,
  line_changed_twice: true,
  line_removed_but_stocked: true,
};

describe('every kind of delivery case says what happened and what to do', () => {
  it.each(Object.keys(KINDS) as DeliveryIssueKind[])('%s', (kind) => {
    for (const part of ['title', 'what', 'todo'] as const)
      expect(t(`issues.${kind}.${part}`)).not.toBe(`issues.${kind}.${part}`);
  });
});
