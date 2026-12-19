-- v35 → v36: six months of security records.
-- Six months of security records (the privacy policy's promise). The app can't update or delete audit_logs and
-- security_events (database/security/db-hardening.sql: a hacked API mustn't wipe its tracks), so their part of the
-- daily purge is this function, run with its owner's rights. It only ever touches rows older than 183 days, so it
-- can't be used to hide anything recent. Returns how many security events went and how many audit entries lost their IP.
CREATE OR REPLACE FUNCTION purge_old_security_logs(OUT events bigint, OUT audit_ips bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM security_events WHERE created_at < now() - interval '183 days';
  GET DIAGNOSTICS events = ROW_COUNT;
  UPDATE audit_logs SET ip = NULL WHERE created_at < now() - interval '183 days' AND ip IS NOT NULL;
  GET DIAGNOSTICS audit_ips = ROW_COUNT;
END $$;
REVOKE ALL ON FUNCTION purge_old_security_logs() FROM PUBLIC;
