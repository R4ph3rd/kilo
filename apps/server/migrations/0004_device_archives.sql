-- K-PLT-048 (FISCAL), decision D-F3: one archive per register (device) and month. Additive only.
-- `month_archives` (one per store and month) stays as it is, append-only, and is no longer
-- written. Same guarantees on the new table: a trigger refuses UPDATE, DELETE and TRUNCATE and
-- the application role gets no such grant.
CREATE TABLE device_month_archives (
  store_id           text   NOT NULL,
  device_id          text   NOT NULL,
  month              text   NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  event_count        bigint NOT NULL,
  created_at         text   NOT NULL,
  manifest_signature text   NOT NULL,
  file               text   NOT NULL,
  PRIMARY KEY (store_id, device_id, month)
);

-- Carry over the archives already built: the closing device is named in the manifest line.
INSERT INTO device_month_archives
  (store_id, device_id, month, event_count, created_at, manifest_signature, file)
SELECT store_id,
       split_part(file, E'\n', 1)::jsonb -> 'closure' ->> 'deviceId',
       month, event_count, created_at, manifest_signature, file
FROM month_archives
WHERE split_part(file, E'\n', 1)::jsonb -> 'closure' ->> 'deviceId' IS NOT NULL;

CREATE TRIGGER device_month_archives_no_update_delete
  BEFORE UPDATE OR DELETE ON device_month_archives
  FOR EACH ROW EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER device_month_archives_no_truncate
  BEFORE TRUNCATE ON device_month_archives
  FOR EACH STATEMENT EXECUTE FUNCTION archive_tables_reject_mutation();

REVOKE ALL ON device_month_archives FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kilo_app') THEN
    GRANT SELECT, INSERT ON device_month_archives TO kilo_app;
  END IF;
END
$$;
