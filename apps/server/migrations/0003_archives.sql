-- K-PLT-038 (FISCAL): signed monthly archives. Additive only. Both tables are append-only:
-- a trigger refuses UPDATE, DELETE and TRUNCATE, and the application role gets no such grant.

-- The server signing key pair (ECDSA P-256, JWK). One row: `slot = 1` makes a concurrent
-- first boot of two processes converge on the same key (INSERT ... ON CONFLICT DO NOTHING).
CREATE TABLE server_keys (
  slot           smallint PRIMARY KEY CHECK (slot = 1),
  public_jwk     jsonb  NOT NULL,
  private_jwk    jsonb  NOT NULL,
  created_at     bigint NOT NULL
);

-- One archive per store and month. `file` is the exact archive text (manifest line, then events).
CREATE TABLE month_archives (
  store_id           text   NOT NULL,
  month              text   NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  event_count        bigint NOT NULL,
  created_at         text   NOT NULL,
  manifest_signature text   NOT NULL,
  file               text   NOT NULL,
  PRIMARY KEY (store_id, month)
);

CREATE FUNCTION archive_tables_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER server_keys_no_update_delete
  BEFORE UPDATE OR DELETE ON server_keys
  FOR EACH ROW EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER server_keys_no_truncate
  BEFORE TRUNCATE ON server_keys
  FOR EACH STATEMENT EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER month_archives_no_update_delete
  BEFORE UPDATE OR DELETE ON month_archives
  FOR EACH ROW EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER month_archives_no_truncate
  BEFORE TRUNCATE ON month_archives
  FOR EACH STATEMENT EXECUTE FUNCTION archive_tables_reject_mutation();

REVOKE ALL ON server_keys, month_archives FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kilo_app') THEN
    GRANT SELECT, INSERT ON server_keys, month_archives TO kilo_app;
  END IF;
END
$$;
