-- K-PLT-132 (M9): customer accounts, sessions and order contacts. Additive only.
-- D1: personal data (name, phone, email, password hash) lives ONLY in these tables, never in
-- `events`. It is not part of the hash chain. The only UPDATE paths are RGPD erasure (blanks the
-- personal fields), a password reset and session revocation. No row is ever deleted.
CREATE TABLE customer_pii (
  customer_id   text   PRIMARY KEY,
  store_id      text   NOT NULL,
  display_name  text,
  phone         text,
  email         text,
  password_hash text,
  consent_at    bigint NOT NULL,
  created_at    bigint NOT NULL,
  erased_at     bigint,
  UNIQUE (store_id, email)
);

CREATE TABLE customer_sessions (
  token_hash  text   PRIMARY KEY,
  store_id    text   NOT NULL,
  customer_id text   NOT NULL,
  created_at  bigint NOT NULL,
  expires_at  bigint NOT NULL,
  revoked_at  bigint
);
CREATE INDEX customer_sessions_customer ON customer_sessions (store_id, customer_id);

-- One row per order: the account (`customer_id`) or the guest name and phone, plus the
-- idempotency key of the request (hashes only).
CREATE TABLE order_contacts (
  store_id     text   NOT NULL,
  order_id     text   NOT NULL,
  customer_id  text,
  guest_name   text,
  guest_phone  text,
  consent_at   bigint,
  created_at   bigint NOT NULL,
  erased_at    bigint,
  idem_hash    text,
  request_hash text,
  PRIMARY KEY (store_id, order_id),
  UNIQUE (store_id, idem_hash)
);

-- archive_tables_reject_mutation() is defined by 0003: rows are never deleted.
CREATE TRIGGER customer_pii_no_delete BEFORE DELETE ON customer_pii
  FOR EACH ROW EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER customer_pii_no_truncate BEFORE TRUNCATE ON customer_pii
  FOR EACH STATEMENT EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER customer_sessions_no_delete BEFORE DELETE ON customer_sessions
  FOR EACH ROW EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER customer_sessions_no_truncate BEFORE TRUNCATE ON customer_sessions
  FOR EACH STATEMENT EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER order_contacts_no_delete BEFORE DELETE ON order_contacts
  FOR EACH ROW EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER order_contacts_no_truncate BEFORE TRUNCATE ON order_contacts
  FOR EACH STATEMENT EXECUTE FUNCTION archive_tables_reject_mutation();

REVOKE ALL ON customer_pii, customer_sessions, order_contacts FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kilo_app') THEN
    GRANT SELECT, INSERT, UPDATE ON customer_pii, customer_sessions, order_contacts TO kilo_app;
  END IF;
END
$$;
