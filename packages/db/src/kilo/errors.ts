export type KiloErrorCode =
  | 'duplicate_ticket'
  | 'already_recovered'
  | 'not_recoverable'
  | 'day_empty'
  | 'invalid_input'
  /** An expiry date that does not exist in the calendar. */
  | 'bad_expiry_date'
  | 'not_found'
  | 'delivery_not_open'
  | 'line_not_found'
  | 'wrong_supplier'
  | 'insufficient_stock'
  | 'no_stock'
  | 'bin_code_taken'
  | 'item_code_taken'
  /** A code or GTIN already owned by another product of the same supplier (`data.owner*`). */
  | 'code_taken'
  /** A scan with no stable identity (GS1 with a lot or dates only): never remembered. */
  | 'code_not_rememberable'
  /** `reassignCode`: no product of this supplier holds the code. */
  | 'code_unknown'
  /** `reassignCode`: the code already belongs to that product and nothing conflicts. */
  | 'code_same_owner'
  /** `reassignCode`: the product has several references of this supplier, name one. */
  | 'ambiguous_reference'
  | 'forbidden'
  | 'no_price'
  | 'empty_ticket'
  | 'ticket_error'
  | 'refund_error'
  | 'day_already_closed'
  | 'earlier_day_unclosed'
  | 'open_ticket_conflict'
  | 'below_floor'
  | 'proposal_closed'
  | 'label_blocked'
  | 'label_not_printed'
  | 'template_invalid'
  | 'label_build_failed'
  | 'store_not_configured'
  | 'month_already_closed'
  | 'missing_z'
  | 'already_closed'
  | 'months_not_closed'
  | 'period_not_ended'
  | 'signer_required'
  | 'store_not_empty'
  | 'manual_weight_refused'
  /** An order price refused on a ticket line (M9). */
  | 'order_price_invalid'
  /** The order is not in a state that allows the action (M9). */
  | 'order_state'
  /** The catalogue changed since the import plan was computed: plan again. */
  | 'stale_plan'
  /** Opening stock of this product from this source is already recorded. */
  | 'already_recorded';

export class KiloError extends Error {
  constructor(
    readonly code: KiloErrorCode,
    message: string,
    /** Underlying rule code from core (e.g. `insufficient_payment`), when there is one. */
    readonly detail?: string,
    /** Structured data, e.g. `{ minimumMicros }` for `below_floor`. */
    readonly data?: {
      minimumMicros?: number;
      /** `label_blocked`: the jobs waiting for a validated price. */
      jobIds?: string[];
      /** `template_invalid`: mandatory fields the template lacks (other problems in `problems`). */
      missing?: string[];
      problems?: string[];
      /** `missing_z`: business days still to close. `months_not_closed`: months still open. */
      dates?: string[];
      /** `code_taken`: who holds the code. */
      ownerProductId?: string;
      ownerProductName?: string;
      ownerSupplierProductId?: string;
    },
  ) {
    super(message);
    this.name = 'KiloError';
  }
}
