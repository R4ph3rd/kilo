// Contracts of the order HTTP API (K-PLT-132). Types only: shared by the server, the store site
// (public routes) and the desktop (device routes). Personal data travels here, never in events.
import type { Id, IsoDate } from '../types/entities.js';
import type { OrderError } from './validate.js';
import type {
  OpeningHours,
  OrderCancelActor,
  OrderCancelReason,
  OrderLineKind,
  OrderNumber,
  OrderRequest,
  OrderStatus,
  PickupRules,
  PickupSlot,
} from './types.js';

/** `GET /v1/public/ordering`. */
export interface PublicOrderingResponse {
  enabled: boolean;
  /** Empty when disabled. */
  slots: PickupSlot[];
  settings: PickupRules & { openingHours: OpeningHours };
  /** Months personal data is kept (`KILO_PII_RETENTION_MONTHS`), for the privacy text. */
  retentionMonths: number;
}

/** Body of `POST /v1/public/orders`. Guests send `name`, `phone` and `consent`; accounts do not. */
export interface PublicOrderRequest extends OrderRequest {
  name?: string;
  phone?: string;
  consent?: boolean;
}

export interface PublicOrderPlaced {
  orderId: Id;
  orderNumber: OrderNumber;
  /** Unguessable: needed to read the status without an account. */
  statusToken: string;
}

export type PublicOrderErrorCode = OrderError['code'] | 'offer_not_orderable';

/** `400 { error: 'invalid_order' }`. */
export interface PublicOrderErrorResponse {
  error: 'invalid_order';
  errors: { code: PublicOrderErrorCode; lineIndex?: number }[];
}

export interface PublicOrderLine {
  productId: Id;
  kind: OrderLineKind;
  /** Milli-units (`unit`) or requested grams (`weight`). */
  quantity: number;
  label: string;
  unitPriceTtcMicros: number;
  /** Estimate for the requested quantity (bulk is weighed at pickup). */
  estimatedTotalMicros: number;
  unavailable: boolean;
}

/** When each step of the order happened (UTC ISO 8601), from the order events. */
export interface PublicOrderTimes {
  placed: IsoDate;
  accepted?: IsoDate;
  ready?: IsoDate;
  collected?: IsoDate;
  /** Only when `status` is `cancelled`. */
  cancelled?: IsoDate;
}

/** Order as the customer sees it. No personal data. */
export interface PublicOrder {
  orderId: Id;
  orderNumber: OrderNumber;
  statusToken: string;
  status: OrderStatus;
  slot: PickupSlot;
  lines: PublicOrderLine[];
  estimatedTotalMicros: number;
  /** Estimate without the unavailable lines. */
  availableTotalMicros: number;
  /** Same as `times.placed`. */
  placedAt: IsoDate;
  times: PublicOrderTimes;
  /** True when the order was placed without an account. */
  guest: boolean;
  cancelledBy?: OrderCancelActor;
  cancelReason?: OrderCancelReason;
  /** True while the customer may still cancel. */
  cancellable: boolean;
}

/** `GET /v1/public/me/orders`, newest first. */
export interface PublicOrderList {
  orders: PublicOrder[];
}

/** Body of `POST /v1/public/customers`. */
export interface CustomerSignUpRequest {
  email: string;
  password: string;
  displayName: string;
  phone?: string;
  consent: boolean;
}

/** Body of `POST /v1/public/sessions`. */
export interface CustomerSignInRequest {
  email: string;
  password: string;
}

/**
 * Body of `POST /v1/public/me/password` (signed in). 204, other sessions are revoked; 403
 * `invalid_credentials` for a wrong current password.
 */
export interface CustomerPasswordChangeRequest {
  currentPassword: string;
  newPassword: string;
}

/**
 * Sign-up and sign-in answer. Same origin (https or localhost): an httpOnly cookie is set and
 * `transport` is `cookie`; otherwise `token` is returned for `Authorization: Bearer`.
 */
export interface CustomerSession {
  customerId: Id;
  transport: 'cookie' | 'bearer';
  token?: string;
  expiresAt: IsoDate;
}

/** `GET /v1/public/me`. */
export interface CustomerProfile {
  customerId: Id;
  displayName: string;
  email: string;
  phone: string | null;
}

/** `GET /v1/orders/contacts?ids=` (paired manager or register device). Never stored on a device. */
export interface OrderContact {
  orderId: Id;
  customerId: Id | null;
  displayName: string | null;
  phone: string | null;
  erased: boolean;
}

export interface OrderContactsResponse {
  contacts: OrderContact[];
}

/** `POST /v1/customers/:id/password-reset` (paired manager device). Shown once. */
export interface PasswordResetResponse {
  temporaryPassword: string;
}
