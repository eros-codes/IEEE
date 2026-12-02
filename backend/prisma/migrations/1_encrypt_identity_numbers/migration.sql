-- v9 → v10: national_code and foreign_id are no longer stored in plain text.
--   *_enc  : AES-256-GCM ciphertext written by the app ("v1:<iv>:<ciphertext>:<tag>", base64url)
--   *_hash : HMAC-SHA256 (hex) of the normalized value with a separate key — keeps UNIQUE and exact-match search
-- Keys live only in the app's env (PII_KEY), never in the database.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE national_code IS NOT NULL OR foreign_id IS NOT NULL) THEN
    RAISE EXCEPTION 'users already holds plain-text national_code / foreign_id; they would be lost. Encrypt them with the app first.';
  END IF;
END $$;

ALTER TABLE users DROP CONSTRAINT users_national_code_fmt;
ALTER TABLE users DROP COLUMN national_code;
ALTER TABLE users DROP COLUMN foreign_id;

ALTER TABLE users ADD COLUMN national_code_enc VARCHAR(255);
ALTER TABLE users ADD COLUMN national_code_hash CHAR(64) UNIQUE;
ALTER TABLE users ADD COLUMN foreign_id_enc VARCHAR(255);
ALTER TABLE users ADD COLUMN foreign_id_hash CHAR(64) UNIQUE;

ALTER TABLE users ADD CONSTRAINT users_national_code_pair
  CHECK ((national_code_enc IS NULL) = (national_code_hash IS NULL));
ALTER TABLE users ADD CONSTRAINT users_foreign_id_pair
  CHECK ((foreign_id_enc IS NULL) = (foreign_id_hash IS NULL));
ALTER TABLE users ADD CONSTRAINT users_identity_hash_fmt
  CHECK ((national_code_hash IS NULL OR national_code_hash ~ '^[0-9a-f]{64}$')
     AND (foreign_id_hash IS NULL OR foreign_id_hash ~ '^[0-9a-f]{64}$'));
ALTER TABLE users ADD CONSTRAINT users_one_identity
  CHECK (national_code_hash IS NULL OR foreign_id_hash IS NULL);

COMMENT ON COLUMN users.national_code_enc IS 'کد ملی, AES-256-GCM, key in app env (PII_KEY)';
COMMENT ON COLUMN users.national_code_hash IS 'HMAC-SHA256 of the 10-digit code: uniqueness + exact lookup';
COMMENT ON COLUMN users.foreign_id_enc IS 'non-Iranian ID / passport, AES-256-GCM';
COMMENT ON COLUMN users.foreign_id_hash IS 'HMAC-SHA256 of the uppercased ID';
