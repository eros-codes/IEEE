-- v14 → v15: security hardening
-- 1) Refresh-token reuse detection: each session remembers the hash of the token it replaced and when.
--    An old token that shows up again after the grace window means it was copied → the whole session is revoked.
ALTER TABLE auth_sessions ADD COLUMN prev_refresh_token_hash VARCHAR(255);
ALTER TABLE auth_sessions ADD COLUMN rotated_at TIMESTAMPTZ;
CREATE INDEX auth_sessions_prev_refresh_idx ON auth_sessions (prev_refresh_token_hash);

-- 2) OTP sends per IP (SMS-cost protection) are counted from otp_codes.
ALTER TABLE otp_codes ADD COLUMN ip VARCHAR(45);
CREATE INDEX otp_codes_ip_time_idx ON otp_codes (ip, created_at DESC);
CREATE INDEX otp_codes_channel_time_idx ON otp_codes (channel, created_at DESC);
