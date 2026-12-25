-- K-PLT-140: server-side AI image generation. Additive only.
-- `ai_api_keys` is configuration, not business data: one row per store holding the provider API key
-- encrypted with the server secret (AES-256-GCM). Saving replaces it and removing it sets `sealed`
-- to NULL, so no old key is kept. No row is ever deleted. Not part of the backup.
CREATE TABLE ai_api_keys (
  store_id   text   PRIMARY KEY,
  sealed     text,
  updated_at bigint NOT NULL,
  updated_by text   NOT NULL
);

-- One row per generation sent to the provider: the daily cap counts them per Europe/Paris day.
CREATE TABLE ai_image_attempts (
  store_id  text    NOT NULL,
  paris_day text    NOT NULL CHECK (paris_day ~ '^\d{4}-\d{2}-\d{2}$'),
  n         integer NOT NULL CHECK (n > 0),
  at        bigint  NOT NULL,
  PRIMARY KEY (store_id, paris_day, n)
);

-- archive_tables_reject_mutation() is defined by 0003 and refuses UPDATE, DELETE and TRUNCATE.
CREATE TRIGGER ai_image_attempts_no_update_delete
  BEFORE UPDATE OR DELETE ON ai_image_attempts
  FOR EACH ROW EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER ai_image_attempts_no_truncate
  BEFORE TRUNCATE ON ai_image_attempts
  FOR EACH STATEMENT EXECUTE FUNCTION archive_tables_reject_mutation();

REVOKE ALL ON ai_api_keys, ai_image_attempts FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kilo_app') THEN
    GRANT SELECT, INSERT, UPDATE ON ai_api_keys TO kilo_app;
    GRANT SELECT, INSERT ON ai_image_attempts TO kilo_app;
  END IF;
END
$$;
