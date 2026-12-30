import type { SalesIssueCode } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { issueText } from './report';

// Every code of the type: the compiler refuses this list when one is missing or unknown.
const CODES: Record<SalesIssueCode, true> = {
  unsupported_encoding: true,
  unterminated_quote: true,
  swallowed_rows: true,
  extra_cells: true,
  file_too_large: true,
  scientific_notation: true,
  invalid_gtin: true,
  invalid_item_code: true,
  invalid_number: true,
  too_many_decimals: true,
  negative_value: true,
  price_not_cents: true,
  invalid_vat: true,
  invalid_date: true,
  ambiguous_date: true,
  invalid_siret: true,
  unknown_value: true,
  unsupported_unit: true,
  missing_value: true,
  personal_data_column: true,
};

describe('every import issue has its own French sentence', () => {
  it.each(Object.keys(CODES) as SalesIssueCode[])('%s', (code) => {
    expect(issueText({ code, column: null })).not.toBe(`import.issue.${code}`);
    expect(t(`import.issue.${code}`)).not.toBe('');
  });
});
