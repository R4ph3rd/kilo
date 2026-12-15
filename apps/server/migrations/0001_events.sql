-- K-PLT-028: append-only event log (invariants 1 and 10).
CREATE TABLE events (
  store_id   text    NOT NULL,
  server_seq bigint  NOT NULL CHECK (server_seq > 0),
  event_id   text    NOT NULL,
  device_id  text    NOT NULL,
  seq        bigint  NOT NULL CHECK (seq > 0),
  hash       text    NOT NULL,
  prev_hash  text    NOT NULL,
  event      jsonb   NOT NULL,
  PRIMARY KEY (store_id, server_seq),
  UNIQUE (store_id, event_id),
  UNIQUE (store_id, device_id, seq)
);

CREATE FUNCTION events_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'events is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER events_no_update_delete
  BEFORE UPDATE OR DELETE ON events
  FOR EACH ROW EXECUTE FUNCTION events_reject_mutation();

CREATE TRIGGER events_no_truncate
  BEFORE TRUNCATE ON events
  FOR EACH STATEMENT EXECUTE FUNCTION events_reject_mutation();

-- The application role may only append and read. Create it as `kilo_app` before the first
-- migration (or re-run the GRANT by hand for another role name). See apps/server/README.md.
REVOKE ALL ON events FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kilo_app') THEN
    GRANT SELECT, INSERT ON events TO kilo_app;
  END IF;
END
$$;
