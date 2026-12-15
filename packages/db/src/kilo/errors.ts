export type KiloErrorCode =
  | 'duplicate_ticket'
  | 'day_empty'
  | 'invalid_input'
  | 'not_found'
  | 'delivery_not_open'
  | 'line_not_found'
  | 'wrong_supplier'
  | 'insufficient_stock'
  | 'no_stock'
  | 'bin_code_taken'
  | 'item_code_taken'
  | 'forbidden'
  | 'no_price'
  | 'empty_ticket'
  | 'ticket_error'
  | 'refund_error'
  | 'day_already_closed'
  | 'earlier_day_unclosed'
  | 'open_ticket_conflict'
  | 'below_floor'
  | 'proposal_closed';

export class KiloError extends Error {
  constructor(
    readonly code: KiloErrorCode,
    message: string,
    /** Underlying rule code from core (e.g. `insufficient_payment`), when there is one. */
    readonly detail?: string,
    /** Structured data, e.g. `{ minimumMicros }` for `below_floor`. */
    readonly data?: { minimumMicros?: number },
  ) {
    super(message);
    this.name = 'KiloError';
  }
}
