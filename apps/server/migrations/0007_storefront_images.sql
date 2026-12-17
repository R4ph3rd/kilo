-- K-PLT-117 (M8): product, banner and offer images of the online store (D6). Additive only.
-- Append-only like the other business tables (invariant 10): a replaced image stays stored, it is
-- simply no longer referenced by the latest storefront event. Content addressed: one row per
-- distinct byte string (`sha256` is unique), so uploading the same bytes twice returns the same id.
CREATE TABLE storefront_images (
  id           uuid   PRIMARY KEY,
  sha256       text   NOT NULL UNIQUE CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  content_type text   NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  bytes        bytea  NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 2097152),
  width        integer CHECK (width IS NULL OR width > 0),
  height       integer CHECK (height IS NULL OR height > 0),
  created_at   bigint NOT NULL,
  created_by   text   NOT NULL
);

-- archive_tables_reject_mutation() is defined by 0003 and refuses UPDATE, DELETE and TRUNCATE.
CREATE TRIGGER storefront_images_no_update_delete
  BEFORE UPDATE OR DELETE ON storefront_images
  FOR EACH ROW EXECUTE FUNCTION archive_tables_reject_mutation();
CREATE TRIGGER storefront_images_no_truncate
  BEFORE TRUNCATE ON storefront_images
  FOR EACH STATEMENT EXECUTE FUNCTION archive_tables_reject_mutation();

REVOKE ALL ON storefront_images FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kilo_app') THEN
    GRANT SELECT, INSERT ON storefront_images TO kilo_app;
  END IF;
END
$$;
