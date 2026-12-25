// Personal data store (M9, D1): customer accounts, sessions and order contacts. Kept outside the
// event log and the hash chain. Nothing here is ever deleted; erasure blanks the personal fields.

export interface CustomerRecord {
  storeId: string;
  customerId: string;
  displayName: string | null;
  phone: string | null;
  /** Lower case. Null once erased, so the address can be used again. */
  email: string | null;
  passwordHash: string | null;
  /** Epoch milliseconds. */
  consentAt: number;
  createdAt: number;
  erasedAt: number | null;
}

export interface SessionRecord {
  /** SHA-256 hex of the session token. The token itself is never stored. */
  tokenHash: string;
  storeId: string;
  customerId: string;
  createdAt: number;
  expiresAt: number;
}

export interface OrderContactRecord {
  storeId: string;
  orderId: string;
  /** Null for a guest. */
  customerId: string | null;
  guestName: string | null;
  guestPhone: string | null;
  consentAt: number | null;
  createdAt: number;
  erasedAt: number | null;
  /** SHA-256 hex of the idempotency key, and of the request it was used for. */
  idemHash: string | null;
  requestHash: string | null;
}

export interface CustomerStore {
  /** False when the email is already used in the store. */
  createCustomer(record: CustomerRecord): Promise<boolean>;
  findCustomer(storeId: string, customerId: string): Promise<CustomerRecord | undefined>;
  findCustomerByEmail(storeId: string, email: string): Promise<CustomerRecord | undefined>;
  setPasswordHash(storeId: string, customerId: string, passwordHash: string): Promise<void>;
  /** RGPD: blanks the personal fields of the account and of its orders, revokes its sessions. */
  eraseCustomer(storeId: string, customerId: string, now: number): Promise<void>;
  saveSession(record: SessionRecord): Promise<void>;
  /** The session unless revoked or expired at `now`. */
  findSession(tokenHash: string, now: number): Promise<SessionRecord | undefined>;
  revokeSession(tokenHash: string, now: number): Promise<void>;
  /** Revokes every session of the account, except `keepTokenHash` when given. */
  revokeSessions(
    storeId: string,
    customerId: string,
    now: number,
    keepTokenHash?: string,
  ): Promise<void>;
  /**
   * Retention (D7): accounts not yet erased whose last order (account creation when they never
   * ordered) is before `before`.
   */
  expiredCustomers(storeId: string, before: number): Promise<string[]>;
  /** Retention (D7): guest order contacts not yet erased and created before `before`. */
  expiredGuestOrders(storeId: string, before: number): Promise<string[]>;
  /** RGPD: blanks the name and phone of one guest order. Account orders are left alone. */
  eraseOrderContact(storeId: string, orderId: string, now: number): Promise<void>;
  /** False when the order or the idempotency key already has a contact. */
  saveOrderContact(record: OrderContactRecord): Promise<boolean>;
  findOrderContactByKey(storeId: string, idemHash: string): Promise<OrderContactRecord | undefined>;
  orderContacts(storeId: string, orderIds: string[]): Promise<OrderContactRecord[]>;
}

type Row = Record<string, unknown>;

export const customerRow = (c: CustomerRecord): Row => ({
  customer_id: c.customerId,
  store_id: c.storeId,
  display_name: c.displayName,
  phone: c.phone,
  email: c.email,
  password_hash: c.passwordHash,
  consent_at: c.consentAt,
  created_at: c.createdAt,
  erased_at: c.erasedAt,
});

export const customerFromRow = (r: Row): CustomerRecord => ({
  customerId: r.customer_id as string,
  storeId: r.store_id as string,
  displayName: r.display_name as string | null,
  phone: r.phone as string | null,
  email: r.email as string | null,
  passwordHash: r.password_hash as string | null,
  consentAt: r.consent_at as number,
  createdAt: r.created_at as number,
  erasedAt: r.erased_at as number | null,
});

export const contactRow = (c: OrderContactRecord): Row => ({
  store_id: c.storeId,
  order_id: c.orderId,
  customer_id: c.customerId,
  guest_name: c.guestName,
  guest_phone: c.guestPhone,
  consent_at: c.consentAt,
  created_at: c.createdAt,
  erased_at: c.erasedAt,
  idem_hash: c.idemHash,
  request_hash: c.requestHash,
});

export const contactFromRow = (r: Row): OrderContactRecord => ({
  storeId: r.store_id as string,
  orderId: r.order_id as string,
  customerId: r.customer_id as string | null,
  guestName: r.guest_name as string | null,
  guestPhone: r.guest_phone as string | null,
  consentAt: r.consent_at as number | null,
  createdAt: r.created_at as number,
  erasedAt: r.erased_at as number | null,
  idemHash: r.idem_hash as string | null,
  requestHash: r.request_hash as string | null,
});

/** In-memory implementation (tests, dev, setup mode). */
export class MemoryCustomerStore implements CustomerStore {
  protected readonly customers = new Map<string, CustomerRecord>();
  protected readonly sessions = new Map<string, SessionRecord & { revokedAt: number | null }>();
  protected readonly contacts = new Map<string, OrderContactRecord>();

  private key(storeId: string, id: string): string {
    return `${storeId}#${id}`;
  }

  async createCustomer(record: CustomerRecord): Promise<boolean> {
    const key = this.key(record.storeId, record.customerId);
    if (this.customers.has(key)) return false;
    if (record.email !== null && (await this.findCustomerByEmail(record.storeId, record.email)))
      return false;
    this.customers.set(key, { ...record });
    return true;
  }

  async findCustomer(storeId: string, customerId: string): Promise<CustomerRecord | undefined> {
    const c = this.customers.get(this.key(storeId, customerId));
    return c && { ...c };
  }

  async findCustomerByEmail(storeId: string, email: string): Promise<CustomerRecord | undefined> {
    for (const c of this.customers.values())
      if (c.storeId === storeId && c.email === email) return { ...c };
    return undefined;
  }

  async setPasswordHash(storeId: string, customerId: string, passwordHash: string): Promise<void> {
    const c = this.customers.get(this.key(storeId, customerId));
    if (c && c.erasedAt === null) c.passwordHash = passwordHash;
  }

  async eraseCustomer(storeId: string, customerId: string, now: number): Promise<void> {
    const c = this.customers.get(this.key(storeId, customerId));
    if (c)
      Object.assign(c, {
        displayName: null,
        phone: null,
        email: null,
        passwordHash: null,
        erasedAt: c.erasedAt ?? now,
      });
    for (const o of this.contacts.values())
      if (o.storeId === storeId && o.customerId === customerId)
        Object.assign(o, { guestName: null, guestPhone: null, erasedAt: o.erasedAt ?? now });
    await this.revokeSessions(storeId, customerId, now);
  }

  async saveSession(record: SessionRecord): Promise<void> {
    this.sessions.set(record.tokenHash, { ...record, revokedAt: null });
  }

  async findSession(tokenHash: string, now: number): Promise<SessionRecord | undefined> {
    const s = this.sessions.get(tokenHash);
    if (!s || s.revokedAt !== null || s.expiresAt <= now) return undefined;
    const { tokenHash: hash, storeId, customerId, createdAt, expiresAt } = s;
    return { tokenHash: hash, storeId, customerId, createdAt, expiresAt };
  }

  async revokeSession(tokenHash: string, now: number): Promise<void> {
    const s = this.sessions.get(tokenHash);
    if (s) s.revokedAt ??= now;
  }

  async revokeSessions(
    storeId: string,
    customerId: string,
    now: number,
    keepTokenHash?: string,
  ): Promise<void> {
    for (const s of this.sessions.values())
      if (s.storeId === storeId && s.customerId === customerId && s.tokenHash !== keepTokenHash)
        s.revokedAt ??= now;
  }

  async expiredCustomers(storeId: string, before: number): Promise<string[]> {
    const lastOrder = new Map<string, number>();
    for (const o of this.contacts.values())
      if (o.storeId === storeId && o.customerId !== null)
        lastOrder.set(o.customerId, Math.max(o.createdAt, lastOrder.get(o.customerId) ?? 0));
    return [...this.customers.values()]
      .filter(
        (c) =>
          c.storeId === storeId &&
          c.erasedAt === null &&
          (lastOrder.get(c.customerId) ?? c.createdAt) < before,
      )
      .map((c) => c.customerId);
  }

  async expiredGuestOrders(storeId: string, before: number): Promise<string[]> {
    return [...this.contacts.values()]
      .filter(
        (o) =>
          o.storeId === storeId &&
          o.customerId === null &&
          o.erasedAt === null &&
          o.createdAt < before,
      )
      .map((o) => o.orderId);
  }

  async eraseOrderContact(storeId: string, orderId: string, now: number): Promise<void> {
    const o = this.contacts.get(this.key(storeId, orderId));
    if (o && o.customerId === null)
      Object.assign(o, { guestName: null, guestPhone: null, erasedAt: o.erasedAt ?? now });
  }

  async saveOrderContact(record: OrderContactRecord): Promise<boolean> {
    const key = this.key(record.storeId, record.orderId);
    if (this.contacts.has(key)) return false;
    if (
      record.idemHash !== null &&
      (await this.findOrderContactByKey(record.storeId, record.idemHash))
    )
      return false;
    this.contacts.set(key, { ...record });
    return true;
  }

  async findOrderContactByKey(
    storeId: string,
    idemHash: string,
  ): Promise<OrderContactRecord | undefined> {
    for (const c of this.contacts.values())
      if (c.storeId === storeId && c.idemHash === idemHash) return { ...c };
    return undefined;
  }

  async orderContacts(storeId: string, orderIds: string[]): Promise<OrderContactRecord[]> {
    return orderIds.flatMap((id) => {
      const c = this.contacts.get(this.key(storeId, id));
      return c ? [{ ...c }] : [];
    });
  }

  get hasCustomerData(): boolean {
    return this.customers.size + this.sessions.size + this.contacts.size > 0;
  }

  /** Backup rows in the PostgreSQL column layout. */
  exportCustomerRows(): Record<'customer_pii' | 'customer_sessions' | 'order_contacts', Row[]> {
    return {
      customer_pii: [...this.customers.values()].map(customerRow),
      customer_sessions: [...this.sessions.values()].map((s) => ({
        token_hash: s.tokenHash,
        store_id: s.storeId,
        customer_id: s.customerId,
        created_at: s.createdAt,
        expires_at: s.expiresAt,
        revoked_at: s.revokedAt,
      })),
      order_contacts: [...this.contacts.values()].map(contactRow),
    };
  }

  importCustomerRows(t: Record<string, Row[]>): void {
    for (const r of t.customer_pii ?? []) {
      const c = customerFromRow(r);
      this.customers.set(this.key(c.storeId, c.customerId), c);
    }
    for (const r of t.customer_sessions ?? [])
      this.sessions.set(r.token_hash as string, {
        tokenHash: r.token_hash as string,
        storeId: r.store_id as string,
        customerId: r.customer_id as string,
        createdAt: r.created_at as number,
        expiresAt: r.expires_at as number,
        revokedAt: r.revoked_at as number | null,
      });
    for (const r of t.order_contacts ?? []) {
      const c = contactFromRow(r);
      this.contacts.set(this.key(c.storeId, c.orderId), c);
    }
  }
}
