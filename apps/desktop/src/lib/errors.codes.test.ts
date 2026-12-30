import { KiloError, type KiloErrorCode } from '@kilo/db';
import { describe, expect, it } from 'vitest';
import { t } from '../i18n';
import { errorMessage } from './errors';

// Every code of the type: the compiler refuses this list when one is missing or unknown.
const CODES: Record<KiloErrorCode, true> = {
  duplicate_ticket: true,
  already_recovered: true,
  not_recoverable: true,
  day_empty: true,
  invalid_input: true,
  bad_expiry_date: true,
  not_found: true,
  delivery_not_open: true,
  line_not_found: true,
  wrong_supplier: true,
  insufficient_stock: true,
  no_stock: true,
  bin_code_taken: true,
  item_code_taken: true,
  code_taken: true,
  code_not_rememberable: true,
  code_unknown: true,
  code_same_owner: true,
  ambiguous_reference: true,
  forbidden: true,
  no_price: true,
  empty_ticket: true,
  ticket_error: true,
  refund_error: true,
  day_already_closed: true,
  earlier_day_unclosed: true,
  open_ticket_conflict: true,
  below_floor: true,
  proposal_closed: true,
  label_blocked: true,
  label_not_printed: true,
  template_invalid: true,
  label_build_failed: true,
  store_not_configured: true,
  month_already_closed: true,
  missing_z: true,
  already_closed: true,
  months_not_closed: true,
  period_not_ended: true,
  signer_required: true,
  store_not_empty: true,
  manual_weight_refused: true,
  order_price_invalid: true,
  order_state: true,
  stale_plan: true,
  already_recorded: true,
};

describe('every error code has its own French sentence', () => {
  it.each(Object.keys(CODES) as KiloErrorCode[])('%s', (code) => {
    const message = errorMessage(new KiloError(code, 'raw'));
    expect(message).not.toBe(`error.${code}`);
    expect(message).not.toBe(t('error.unknown'));
  });
});
