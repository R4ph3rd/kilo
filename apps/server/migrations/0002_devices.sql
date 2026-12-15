-- K-PLT-028: device provisioning. Only hashes are stored, never codes or tokens.
-- Pairing codes are consumed and tokens revoked by stamping a column, never by DELETE.
CREATE TABLE pairing_codes (
  code_hash   text   PRIMARY KEY,
  store_id    text   NOT NULL,
  device_id   text   NOT NULL,
  label       text,
  expires_at  bigint NOT NULL,
  consumed_at bigint
);

CREATE TABLE device_tokens (
  token_hash text   PRIMARY KEY,
  store_id   text   NOT NULL,
  device_id  text   NOT NULL,
  label      text,
  created_at bigint NOT NULL,
  revoked_at bigint
);
CREATE INDEX device_tokens_device ON device_tokens (device_id, store_id);

REVOKE ALL ON pairing_codes, device_tokens FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kilo_app') THEN
    GRANT SELECT, INSERT, UPDATE ON pairing_codes, device_tokens TO kilo_app;
  END IF;
END
$$;
